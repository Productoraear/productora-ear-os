import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3007';

async function verifyPortalProveedor(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const serverErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('response', (res) => {
    if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
  });

  await page.goto(`${BASE_URL}/portal/proveedor`, { waitUntil: 'networkidle', timeout: 60000 });
  const bodyText = await page.locator('body').innerText();
  if (bodyText.includes('Acceso restringido a proveedores')) {
    throw new Error('PORTAL_BLOCKED: /portal/proveedor sigue mostrando Acceso restringido en localhost:3007');
  }

  // Verificar panel de importación por URL Bodas.net
  const urlInput = page.locator('input[placeholder*="bodas.net" i], input[type="url"]').first();
  const hasUrlInput = (await urlInput.count()) > 0;
  if (!hasUrlInput) {
    throw new Error('PORTAL_NO_URL_IMPORTER: no se encontró el input de importación Bodas.net por URL');
  }

  // Cambiar a la pestaña de Ficha Universal (380 Campos)
  const fieldsTab = page.getByRole('button', { name: /380\s*campos|ficha\s*universal|campos/i }).first();
  if ((await fieldsTab.count()) > 0) {
    await fieldsTab.click();
    await page.waitForTimeout(300);
  }

  // Localizar primer campo editable de texto/textarea de la ficha (excluyendo sliders/buscadores/URL)
  const formInputs = page.locator(
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="url"]):not([type="search"]):not([type="range"]):not([type="number"]), textarea',
  );
  const inputCount = await formInputs.count();
  if (inputCount === 0) {
    throw new Error('PORTAL_NO_EDITABLE_INPUTS: no se encontraron campos editables en /portal/proveedor');
  }

  // Elegir un campo de texto/textarea limpio para probar persistencia real en PostgreSQL
  let targetInput = null;
  let originalValue = '';
  for (let i = 0; i < Math.min(inputCount, 20); i++) {
    const candidate = formInputs.nth(i);
    if (!(await candidate.isVisible()) || !(await candidate.isEnabled())) continue;
    const ph = (await candidate.getAttribute('placeholder')) || '';
    if (/buscar|filtrar|bodas\.net|http/i.test(ph)) continue;
    targetInput = candidate;
    originalValue = await candidate.inputValue();
    break;
  }
  if (!targetInput) {
    throw new Error('PORTAL_NO_VISIBLE_FIELD: ningún campo editable visible encontrado');
  }

  const marker = `S-Class CAD E2E ${new Date().toISOString().slice(11, 19)}`;
  const testValue = originalValue ? `${originalValue.replace(/\s*\|\s*S-Class CAD E2E.*$/, '')} | ${marker}` : marker;
  await targetInput.fill(testValue);

  // Pulsar botón Guardar
  const saveBtn = page.getByRole('button', { name: /guardar/i }).first();
  await saveBtn.click();

  // Esperar Toast/Banner de éxito (role="status")
  const statusBanner = page.locator('[role="status"]').filter({ hasText: /guardad|persistid|postgresql|actualizad|campo/i }).first();
  await statusBanner.waitFor({ state: 'visible', timeout: 20000 });
  const toastText = (await statusBanner.innerText()).replace(/\s+/g, ' ').trim();

  // Recargar, abrir pestaña de campos y verificar persistencia real en PostgreSQL
  await page.reload({ waitUntil: 'networkidle', timeout: 60000 });
  const fieldsTabAfter = page.getByRole('button', { name: /380\s*campos|ficha\s*universal|campos/i }).first();
  if ((await fieldsTabAfter.count()) > 0) {
    await fieldsTabAfter.click();
    await page.waitForTimeout(300);
  }
  const restoreInputs = page.locator(
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="url"]):not([type="search"]):not([type="range"]):not([type="number"]), textarea',
  );
  const totalRestore = await restoreInputs.count();
  let persistedInDb = false;
  for (let i = 0; i < Math.min(totalRestore, 25); i++) {
    const c = restoreInputs.nth(i);
    if (await c.isVisible()) {
      const val = await c.inputValue();
      if (val.includes(marker)) {
        persistedInDb = true;
        // Restaurar valor original para dejar la BD limpia
        await c.fill(originalValue);
        await page.getByRole('button', { name: /guardar/i }).first().click();
        await page.locator('[role="status"]').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
        break;
      }
    }
  }
  if (!persistedInDb) {
    throw new Error(`PORTAL_NOT_PERSISTED: el valor '${marker}' no apareció tras recargar /portal/proveedor`);
  }

  return {
    loaded: true,
    hasUrlImporter: hasUrlInput,
    toastText,
    persistedInDb,
    consoleErrors,
    pageErrors,
    serverErrors,
  };
}

async function verifySeatingPlannerCad(page) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(`${BASE_URL}/seating-planner`, { waitUntil: 'networkidle', timeout: 60000 });

  // Verificar las 7 pestañas de biblioteca CAD
  const expectedTabs = [
    'decor-tab-arquitectura',
    'decor-tab-mesas',
    'decor-tab-silleria',
    'decor-tab-ceremonia',
    'decor-tab-wow',
    'decor-tab-iluminacion',
    'decor-tab-paisajismo',
  ];
  for (const tid of expectedTabs) {
    const tab = page.getByTestId(tid);
    if ((await tab.count()) === 0) {
      throw new Error(`SEATING_MISSING_TAB: falta la pestaña ${tid}`);
    }
  }

  const undoBtn = page.getByTestId('seating-undo');
  const redoBtn = page.getByTestId('seating-redo');
  await undoBtn.waitFor({ state: 'visible', timeout: 15000 });

  const initialUndoText = await undoBtn.innerText();

  // 1. Insertar Carpa beduina (Arquitectura)
  await page.getByTestId('decor-tab-arquitectura').click();
  await page.getByTestId('decor-item-bedouin-10x15').click();

  // 2. Insertar Mesa redonda Ø180 cm (Mesas y Banquete)
  await page.getByTestId('decor-tab-mesas').click();
  await page.getByTestId('table-preset-round-180').click();

  // 3. Insertar Arco floral + Alfombra blanca (Ceremonia y Flores)
  await page.getByTestId('decor-tab-ceremonia').click();
  await page.getByTestId('decor-item-arch-floral').click();
  await page.getByTestId('decor-item-aisle-white').click();

  const afterInsertUndoText = await undoBtn.innerText();
  const parseCount = (txt) => {
    const m = txt.match(/(\d+)/);
    return m ? Number(m[1]) : 0;
  };
  const undoAfterInsert = parseCount(afterInsertUndoText);
  if (undoAfterInsert < 4) {
    throw new Error(`SEATING_UNDO_COUNT_LOW: esperado >= 4 tras 4 inserciones, obtenido '${afterInsertUndoText}'`);
  }

  // 4. Probar Ctrl+D (duplicar elemento seleccionado)
  await page.keyboard.press('Control+d');
  await page.waitForTimeout(250);
  const afterDupUndoText = await undoBtn.innerText();
  const undoAfterDup = parseCount(afterDupUndoText);
  if (undoAfterDup <= undoAfterInsert) {
    throw new Error(`SEATING_CTRL_D_FAIL: Ctrl+D no incrementó historial (${undoAfterInsert} -> ${undoAfterDup})`);
  }

  // 5. Probar Ctrl+Z (Deshacer)
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(250);
  const afterUndoText = await undoBtn.innerText();
  const afterUndoRedoText = await redoBtn.innerText();
  const undoAfterCtrlZ = parseCount(afterUndoText);
  const redoAfterCtrlZ = parseCount(afterUndoRedoText);
  if (undoAfterCtrlZ >= undoAfterDup || redoAfterCtrlZ < 1) {
    throw new Error(
      `SEATING_CTRL_Z_FAIL: Ctrl+Z falló (undo ${undoAfterDup}->${undoAfterCtrlZ}, redo=${redoAfterCtrlZ})`,
    );
  }

  // 6. Probar Ctrl+Y (Rehacer)
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(250);
  const afterCtrlYUndo = parseCount(await undoBtn.innerText());
  if (afterCtrlYUndo !== undoAfterDup) {
    throw new Error(`SEATING_CTRL_Y_FAIL: Ctrl+Y no recuperó el paso (${afterCtrlYUndo} vs ${undoAfterDup})`);
  }

  return {
    tabsVerified: expectedTabs.length,
    initialUndoText,
    undoAfterInsert,
    undoAfterDup,
    undoAfterCtrlZ,
    redoAfterCtrlZ,
    afterCtrlYUndo,
    consoleErrors,
    pageErrors,
  };
}

async function main() {
  let browser;
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      browser = await chromium.launch(channel ? { headless: true, channel } : { headless: true });
      break;
    } catch {
      // try next installed browser channel
    }
  }
  if (!browser) throw new Error('NO_BROWSER_EXECUTABLE_AVAILABLE');
  try {
    const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page1 = await ctx1.newPage();
    const portal = await verifyPortalProveedor(page1);
    await ctx1.close();

    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page2 = await ctx2.newPage();
    const seating = await verifySeatingPlannerCad(page2);
    await ctx2.close();

    console.log(JSON.stringify({ portal, seating }, null, 2));

    if (
      portal.consoleErrors.length > 0 ||
      portal.pageErrors.length > 0 ||
      portal.serverErrors.length > 0 ||
      seating.consoleErrors.length > 0 ||
      seating.pageErrors.length > 0
    ) {
      throw new Error('LIVE_E2E_CONSOLE_OR_SERVER_ERRORS_DETECTED');
    }

    console.log(
      'SIGMA://CAD_DECORATOR/v1 | PORTAL_SAVE:DB_PERSISTED | SEATING_CAD:7_TABS_CTRL_D_CTRL_Z_PASS | CONSOLE_ERRORS:0 | EXIT:0',
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('LIVE_E2E_FAIL:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});

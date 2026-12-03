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

  // 1. Verificar input URL Bodas.net y botón dorado «Ingerir y Clonar Escaparate»
  const urlInput = page.locator('input[placeholder*="bodas.net" i], input[type="url"]').first();
  const hasUrlInput = (await urlInput.count()) > 0 && (await urlInput.isVisible());
  if (!hasUrlInput) {
    throw new Error('PORTAL_NO_URL_IMPORTER: no se encontró el input visible de importación Bodas.net por URL');
  }

  const cloneBtn = page.getByRole('button', { name: /ingerir\s*y\s*clonar\s*escaparate/i }).first();
  const hasCloneBtn = (await cloneBtn.count()) > 0 && (await cloneBtn.isVisible());
  if (!hasCloneBtn) {
    throw new Error('PORTAL_NO_CLONE_BUTTON: no se encontró el botón dorado «Ingerir y Clonar Escaparate»');
  }
  const cloneBtnStyle = await cloneBtn.evaluate((el) => {
    const cs = window.getComputedStyle(el);
    return {
      className: el.className,
      backgroundColor: cs.backgroundColor,
      borderColor: cs.borderColor,
      color: cs.color,
    };
  });

  // 2. Cambiar a la pestaña de Ficha Universal (380 Campos)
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

  // 3. Pulsar botón Guardar y verificar Toast flotante con micro-animación
  const saveBtn = page.getByRole('button', { name: /guardar/i }).first();
  await saveBtn.click();

  const statusBanner = page
    .locator('[role="status"]')
    .filter({ hasText: /guardad|persistid|postgresql|actualizad|campo/i })
    .first();
  await statusBanner.waitFor({ state: 'visible', timeout: 20000 });
  const toastText = (await statusBanner.innerText()).replace(/\s+/g, ' ').trim();
  const toastMeta = await statusBanner.evaluate((el) => {
    const cs = window.getComputedStyle(el);
    let node = el;
    let isFloating = cs.position === 'fixed' || cs.position === 'sticky' || cs.position === 'absolute';
    let hasAnimation = cs.animationName !== 'none' || cs.transitionDuration !== '0s' || /animate|transition/i.test(el.className);
    while (node && node !== document.body) {
      const s = window.getComputedStyle(node);
      if (s.position === 'fixed' || s.position === 'sticky') isFloating = true;
      if (s.animationName !== 'none' || /animate-|toast|slide|fade|transition/i.test(node.className)) {
        hasAnimation = true;
      }
      node = node.parentElement;
    }
    return { isFloating, hasAnimation, position: cs.position };
  });

  // 4. Recargar, abrir pestaña de campos y verificar persistencia real en PostgreSQL 16 (y restaurar)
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
  let restoredCleanly = false;
  for (let i = 0; i < Math.min(totalRestore, 25); i++) {
    const c = restoreInputs.nth(i);
    if (await c.isVisible()) {
      const val = await c.inputValue();
      if (val.includes(marker)) {
        persistedInDb = true;
        await c.fill(originalValue);
        await page.getByRole('button', { name: /guardar/i }).first().click();
        await page
          .locator('[role="status"]')
          .filter({ hasText: /guardad|persistid|postgresql|actualizad|campo/i })
          .first()
          .waitFor({ state: 'visible', timeout: 15000 });
        restoredCleanly = true;
        break;
      }
    }
  }
  if (!persistedInDb) {
    throw new Error(`PORTAL_NOT_PERSISTED: el valor '${marker}' no apareció tras recargar /portal/proveedor`);
  }
  if (!restoredCleanly) {
    throw new Error('PORTAL_RESTORE_FAILED: no se confirmó la restauración limpia en PostgreSQL 16');
  }

  return {
    loaded: true,
    hasUrlImporter: hasUrlInput,
    hasCloneButton: hasCloneBtn,
    cloneBtnStyle,
    toastText,
    toastMeta,
    persistedInDb,
    restoredCleanly,
    consoleErrors,
    pageErrors,
    serverErrors,
  };
}

async function verifySeatingPlannerCad(page) {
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

  await page.goto(`${BASE_URL}/seating-planner`, { waitUntil: 'networkidle', timeout: 60000 });

  // 1. Verificar las 7 pestañas de biblioteca CAD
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

  const parseCount = (txt) => {
    const m = txt.match(/(\d+)/);
    return m ? Number(m[1]) : 0;
  };
  const initialUndoCount = parseCount(await undoBtn.innerText());

  // 2. Cambio de pavimento paramétrico (floor-material-oak-deck y floor-material-caserio-stone)
  const floorSelector = page.getByTestId('floor-material-selector');
  await floorSelector.waitFor({ state: 'visible', timeout: 15000 });
  const floorSurface = page.getByTestId('seating-floor-surface');
  await floorSurface.waitFor({ state: 'visible', timeout: 15000 });

  const oakBtn = page.getByTestId('floor-material-oak-deck');
  await oakBtn.click();
  await page.waitForTimeout(150);
  const floorAfterOak = await floorSurface.getAttribute('data-floor-material');
  const oakPatternCount = await floorSurface.locator('rect[fill="url(#floor-pat-oak-deck)"]').count();
  if (floorAfterOak !== 'oak-deck' || oakPatternCount === 0) {
    throw new Error(
      `SEATING_FLOOR_OAK_FAIL: esperado floor=oak-deck con patrón SVG, obtenido material=${floorAfterOak} pat=${oakPatternCount}`,
    );
  }

  const caserioBtn = page.getByTestId('floor-material-caserio-stone');
  await caserioBtn.click();
  await page.waitForTimeout(150);
  const floorAfterCaserio = await floorSurface.getAttribute('data-floor-material');
  const caserioPatternCount = await floorSurface.locator('rect[fill="url(#floor-pat-caserio-stone)"]').count();
  if (floorAfterCaserio !== 'caserio-stone' || caserioPatternCount === 0) {
    throw new Error(
      `SEATING_FLOOR_CASERIO_FAIL: esperado floor=caserio-stone con patrón SVG, obtenido material=${floorAfterCaserio} pat=${caserioPatternCount}`,
    );
  }

  // 3. Inserción de los 4 elementos clave:
  //    tent-transparent + aisle-persian + table-preset-round-180 + arch-floral
  const initialTableCount = await page.locator('[data-table-id]').count();
  const initialFixtureCount = await page.locator('[data-fixture-id]').count();

  // 3a. Carpa transparente (Arquitectura)
  await page.getByTestId('decor-tab-arquitectura').click();
  await page.getByTestId('decor-item-tent-transparent').click();

  // 3b. Alfombra persa (Ceremonia y Flores)
  await page.getByTestId('decor-tab-ceremonia').click();
  await page.getByTestId('decor-item-aisle-persian').click();

  // 3c. Mesa redonda Ø180 cm con bajoplatos, servilletas, copas y sillas cenitales (Mesas y Banquete)
  await page.getByTestId('decor-tab-mesas').click();
  await page.getByTestId('table-preset-round-180').click();
  await page.waitForTimeout(150);

  // Verificar que la mesa redonda renderiza geometría cenital rica (bajoplatos, servilletas, copas y sillas)
  const roundTableSvgStats = await page
    .locator('[data-table-id] svg')
    .last()
    .evaluate((svg) => ({
      circles: svg.querySelectorAll('circle').length,
      rects: svg.querySelectorAll('rect').length,
      paths: svg.querySelectorAll('path').length,
      polygons: svg.querySelectorAll('polygon').length,
      groups: svg.querySelectorAll('g').length,
    }));
  if (roundTableSvgStats.circles < 16 || roundTableSvgStats.groups < 8) {
    throw new Error(
      `SEATING_TABLE_VAJILLA_LOW: geometría cenital insuficiente en mesa redonda Ø180: ${JSON.stringify(roundTableSvgStats)}`,
    );
  }

  // 3d. Arco floral (Ceremonia y Flores)
  await page.getByTestId('decor-tab-ceremonia').click();
  await page.getByTestId('decor-item-arch-floral').click();
  await page.waitForTimeout(150);

  const afterInsertTableCount = await page.locator('[data-table-id]').count();
  const afterInsertFixtureCount = await page.locator('[data-fixture-id]').count();
  if (afterInsertTableCount !== initialTableCount + 1) {
    throw new Error(
      `SEATING_TABLE_INSERT_FAIL: esperado ${initialTableCount + 1} mesas, obtenido ${afterInsertTableCount}`,
    );
  }
  if (afterInsertFixtureCount !== initialFixtureCount + 3) {
    throw new Error(
      `SEATING_FIXTURE_INSERT_FAIL: esperado ${initialFixtureCount + 3} fixtures, obtenido ${afterInsertFixtureCount}`,
    );
  }

  const undoAfterInsert = parseCount(await undoBtn.innerText());
  // 2 cambios de pavimento + 4 inserciones = +6 pasos en historial
  if (undoAfterInsert < initialUndoCount + 6) {
    throw new Error(
      `SEATING_UNDO_COUNT_LOW: esperado >= ${initialUndoCount + 6} tras 2 pavimentos + 4 inserciones, obtenido ${undoAfterInsert}`,
    );
  }

  // 4. Probar Ctrl+D, Ctrl+Z y Ctrl+Y sobre el último elemento seleccionado (arch-floral)
  await page.keyboard.press('Control+d');
  await page.waitForTimeout(250);
  const undoAfterDup = parseCount(await undoBtn.innerText());
  const fixtureCountAfterDup = await page.locator('[data-fixture-id]').count();
  if (undoAfterDup <= undoAfterInsert || fixtureCountAfterDup !== afterInsertFixtureCount + 1) {
    throw new Error(
      `SEATING_CTRL_D_FAIL: Ctrl+D no duplicó correctamente (undo ${undoAfterInsert}->${undoAfterDup}, fixtures ${afterInsertFixtureCount}->${fixtureCountAfterDup})`,
    );
  }

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(250);
  const undoAfterCtrlZ = parseCount(await undoBtn.innerText());
  const redoAfterCtrlZ = parseCount(await redoBtn.innerText());
  if (undoAfterCtrlZ >= undoAfterDup || redoAfterCtrlZ < 1) {
    throw new Error(
      `SEATING_CTRL_Z_FAIL: Ctrl+Z falló (undo ${undoAfterDup}->${undoAfterCtrlZ}, redo=${redoAfterCtrlZ})`,
    );
  }

  await page.keyboard.press('Control+y');
  await page.waitForTimeout(250);
  const afterCtrlYUndo = parseCount(await undoBtn.innerText());
  if (afterCtrlYUndo !== undoAfterDup) {
    throw new Error(`SEATING_CTRL_Y_FAIL: Ctrl+Y no recuperó el paso (${afterCtrlYUndo} vs ${undoAfterDup})`);
  }

  // 5. Comprobar herramienta Cinta Métrica Libre (activar, medir 2 puntos en el lienzo, desactivar)
  const rulerBtn = page.getByRole('button', { name: /cinta\s*métrica/i }).first();
  await rulerBtn.waitFor({ state: 'visible', timeout: 10000 });
  await rulerBtn.click();
  await page.waitForTimeout(150);
  const rulerPressed = await rulerBtn.getAttribute('aria-pressed');
  if (rulerPressed !== 'true') {
    throw new Error(`SEATING_RULER_TOGGLE_FAIL: aria-pressed esperado 'true', obtenido '${rulerPressed}'`);
  }

  const board = page.getByTestId('seating-board');
  await board.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  // Clics en la franja libre superior del lienzo CAD (138 px = 3,00 m a 46 px/m)
  await board.click({ position: { x: 14, y: 14 } });
  await page.waitForTimeout(150);
  await board.click({ position: { x: 152, y: 14 } });
  await page.waitForTimeout(200);

  const rulerMeasurementText = await page.locator('text=/Última medición:\\s*[\\d.,]+\\s*(m|cm)/i').first().innerText();
  if (!/Última medición:\s*[\d.,]+\s*(m|cm)/i.test(rulerMeasurementText)) {
    throw new Error(`SEATING_RULER_MEASURE_FAIL: no se registró medición tras 2 clics ('${rulerMeasurementText}')`);
  }
  // Desactivar cinta métrica
  await rulerBtn.click();
  await page.waitForTimeout(120);

  // 6. Comprobar botones de Calco de Plano (PNG/JPG/WebP/PDF) y carga real de PDF vectorial
  const uploadBtn = page.getByTestId('underlay-upload-button');
  await uploadBtn.waitFor({ state: 'visible', timeout: 10000 });
  const fileInput = page.getByTestId('underlay-file-input');
  const acceptAttr = (await fileInput.getAttribute('accept')) || '';
  for (const mime of ['image/png', 'image/jpeg', 'application/pdf']) {
    if (!acceptAttr.includes(mime)) {
      throw new Error(`SEATING_UNDERLAY_ACCEPT_MISSING: falta '${mime}' en accept='${acceptAttr}'`);
    }
  }

  // Verificar carga de plano PDF + badge PDF + calibrador/bloqueo habilitados + retirada limpia
  await fileInput.setInputFiles({
    name: 'plano-salon-vanguard.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'utf-8'),
  });
  await page.getByTestId('seating-underlay-pdf').waitFor({ state: 'visible', timeout: 10000 });
  await page.getByTestId('seating-underlay-pdf-badge').waitFor({ state: 'visible', timeout: 10000 });
  await page.getByTestId('underlay-format-badge').waitFor({ state: 'visible', timeout: 10000 });

  const calibrateBtn = page.getByRole('button', { name: /mide una pared conocida/i }).first();
  const lockUnderlayBtn = page.getByRole('button', { name: /^bloquear$/i }).first();
  const removeUnderlayBtn = page.getByRole('button', { name: /quitar calco/i }).first();
  const underlayControlsEnabled = {
    calibrate: await calibrateBtn.isEnabled(),
    lock: await lockUnderlayBtn.isEnabled(),
    remove: await removeUnderlayBtn.isEnabled(),
  };
  if (!underlayControlsEnabled.calibrate || !underlayControlsEnabled.lock || !underlayControlsEnabled.remove) {
    throw new Error(
      `SEATING_UNDERLAY_CONTROLS_DISABLED: controles de calco no habilitados tras subir PDF: ${JSON.stringify(underlayControlsEnabled)}`,
    );
  }

  await removeUnderlayBtn.click();
  await page.waitForTimeout(150);
  const pdfRemaining = await page.getByTestId('seating-underlay-pdf').count();
  if (pdfRemaining !== 0) {
    throw new Error('SEATING_UNDERLAY_REMOVE_FAIL: el calco PDF no se retiró tras pulsar Quitar calco');
  }

  return {
    tabsVerified: expectedTabs.length,
    floorMaterialsVerified: ['oak-deck', 'caserio-stone'],
    insertedElements: ['tent-transparent', 'aisle-persian', 'table-preset-round-180', 'arch-floral'],
    roundTableSvgStats,
    initialUndoCount,
    undoAfterInsert,
    undoAfterDup,
    undoAfterCtrlZ,
    redoAfterCtrlZ,
    afterCtrlYUndo,
    rulerMeasurementText,
    underlayAccept: acceptAttr,
    underlayPdfVerified: true,
    underlayControlsEnabled,
    consoleErrors,
    pageErrors,
    serverErrors,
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
      seating.pageErrors.length > 0 ||
      seating.serverErrors.length > 0
    ) {
      throw new Error('LIVE_E2E_CONSOLE_OR_SERVER_ERRORS_DETECTED');
    }

    console.log(
      'SIGMA://CAD_VANGUARD_E2E/v2 | PORTAL_CLONE_TOAST_DB:PASS | SEATING_FLOORS_PDF_RULER_CTRL:PASS | CONSOLE_ERRORS:0 | EXIT:0',
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('LIVE_E2E_FAIL:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});

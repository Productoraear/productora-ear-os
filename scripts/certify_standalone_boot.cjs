/**
 * ════════════════════════════════════════════════════════════════════════════
 * §3 · CERTIFICACIÓN DE ARRANQUE STANDALONE (Next.js `output: "standalone"`)
 * ════════════════════════════════════════════════════════════════════════════
 * Levanta `.next/standalone/server.js` en un puerto de producción, sondea `/`
 * y `/api/health` con timeout duro y persiste la evidencia. Después mata el
 * proceso (cero servidores huérfanos · INV-18).
 *
 * Uso: node scripts/certify_standalone_boot.cjs [puerto]
 * Exit 0 solo si ambas rutas responden HTTP 200.
 * ════════════════════════════════════════════════════════════════════════════
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, '.antigravity', 'evidence');
const OUT = path.join(EVIDENCE, '_standalone.txt');
const PORT = Number(process.argv[2] || 4311);
const SERVER = path.join(ROOT, '.next', 'standalone', 'server.js');

const lines = [];
function log(line) {
  lines.push(line);
  fs.writeFileSync(OUT, `${lines.join('\n')}\n`, 'utf8');
}

if (!fs.existsSync(SERVER)) {
  log('STANDALONE_BOOT=SIN_EVIDENCIA motivo=server.js_no_existe');
  process.exit(1);
}

log(`SERVER=${SERVER}`);
log(`PORT=${PORT}`);

const child = spawn(process.execPath, [SERVER], {
  cwd: path.dirname(SERVER),
  env: { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stderr = '';
child.stderr.on('data', (d) => {
  stderr += String(d);
});
child.stdout.on('data', (d) => {
  stderr += String(d);
});

async function probe(routePath) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000); // INV-17
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}${routePath}`, {
      signal: controller.signal,
      redirect: 'manual',
    });
    return { route: routePath, status: res.status };
  } catch (error) {
    return { route: routePath, status: 0, error: String(error && error.name) };
  } finally {
    clearTimeout(timer);
  }
}

(async () => {
  // Espera acotada a que el socket acepte conexiones (máx. 45 s).
  let ready = false;
  for (let i = 0; i < 45; i += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    const ping = await probe('/');
    if (ping.status !== 0) {
      ready = true;
      log(`FIRST_RESPONSE status=${ping.status} route=/`);
      if (ping.status === 200) {
        log('ROOT_200=OK');
      }
      break;
    }
  }

  if (!ready) {
    log('STANDALONE_BOOT=FAIL motivo=sin_respuesta_en_45s');
    try {
      child.kill('SIGKILL');
    } catch {}
    process.exit(1);
  }

  const routes = ['/', '/api/health'];
  let allOk = true;
  for (const route of routes) {
    const result = await probe(route);
    log(`PROBE route=${result.route} status=${result.status}${result.error ? ` error=${result.error}` : ''}`);
    if (result.status !== 200) allOk = false;
  }

  try {
    child.kill('SIGKILL');
  } catch {}
  log('SERVER_KILLED=OK');
  log(`STANDALONE_BOOT=${allOk ? 'PASS' : 'FAIL'}`);
  log(`STDERR_TAIL=${stderr.trim().split(/\r?\n/).slice(-3).join(' | ').slice(0, 400) || 'vacio'}`);
  process.exit(allOk ? 0 : 1);
})();

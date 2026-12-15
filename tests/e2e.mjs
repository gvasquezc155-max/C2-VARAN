// Pruebas E2E de VARAN C2 en Chromium con un backend Supabase simulado.
// Uso: npm test   (no toca la base de datos de producción: la red externa se bloquea)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };
const storage = new Map();

const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/__mock_storage/')) {
        const key = url.pathname.slice(16);
        if (req.method === 'PUT') {
            const chunks = [];
            req.on('data', (c) => chunks.push(c));
            req.on('end', () => { storage.set(key, Buffer.concat(chunks)); res.end('ok'); });
            return;
        }
        if (!storage.has(key)) { res.statusCode = 404; return res.end(); }
        res.setHeader('Content-Type', 'image/jpeg');
        return res.end(storage.get(key));
    }
    let file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (url.pathname === '/vendor/supabase/supabase.js') file = path.join(ROOT, 'tests/mock-supabase.js');
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const results = [];
let failed = 0;
async function test(name, fn) {
    try { await fn(); results.push(`  ✓ ${name}`); }
    catch (e) { failed++; results.push(`  ✗ ${name}\n      ${String(e.message).split('\n')[0]}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

const browser = await chromium.launch();
const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 }, permissions: ['geolocation', 'notifications'],
    geolocation: { latitude: -33.0251, longitude: -71.5523, accuracy: 12 }, locale: 'es-CL', timezoneId: 'America/Santiago',
});
await ctx.addInitScript(() => {
    window.__osc = 0;
    const C = window.AudioContext;
    if (C) {
        const orig = C.prototype.createOscillator;
        C.prototype.createOscillator = function () { window.__osc++; return orig.call(this); };
    }
});
// Red externa bloqueada: teselas con PNG vacío, todo lo demás abortado.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
await ctx.route((url) => !url.href.startsWith(BASE), (route) => {
    if (route.request().url().includes('tile.openstreetmap.org')) return route.fulfill({ body: PNG, contentType: 'image/png' });
    return route.abort();
});

const problems = [];
function watch(page, label) {
    page.on('pageerror', (e) => problems.push(`[${label}] pageerror: ${e.message}`));
    page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const t = m.text();
        if (/ERR_FAILED|ERR_INTERNET_DISCONNECTED|net::/.test(t)) return; // red externa bloqueada a propósito
        problems.push(`[${label}] console: ${t}`);
    });
}
const PERFIL_DE = { admin: 'administrador', operador: 'puesto_mando', pat1: 'patrullero', alcalde: 'alcalde', susp: 'patrullero' };
async function login(page, user, { dual = false, perfil = PERFIL_DE[user] } = {}) {
    await page.goto(BASE + '/index.html');
    await page.selectOption('#login-profile', perfil);
    await page.fill('#login-username', user);
    await page.fill('#login-password', 'clave-segura-1');
    if (dual) await page.check('#login-dual-mode');
    await page.click('#btn-login-submit');
    await page.waitForSelector('#app-header:not([hidden])', { timeout: 5000 });
}

const c2 = await ctx.newPage(); watch(c2, 'c2');
const pat = await ctx.newPage(); watch(pat, 'patrullero');

// Datos maliciosos sembrados directamente en la "base"
await c2.goto(BASE + '/index.html');
await c2.evaluate(() => {
    localStorage.clear();
    window.__mockSeed({
        areas_patrulla: [{ id: 'A-1', nombre: '<img src=x onerror="window.__xss=1">', color: 'red;" onmouseover="window.__xss=2', unidad_asignada: '', coords: [[-33.02, -71.55], [-33.03, -71.55], [-33.03, -71.56]] }],
        novedades: [{ id: "x');window.__xss=3;('", folio: 1, unidad_id: 'MOVIL-99', operador: '<b>x</b>', categoria: 'TRANSITO', subtipo: 'Estacionamiento', descripcion: '<script>window.__xss=4</script>',
            lat: -33.021, lng: -71.551, creado_at: new Date(Date.now() - 3600e3).toISOString(), estado_c2: '<img src=x onerror="window.__xss=5">', unidad_asignada: '', foto: 'data:image/svg+xml,<svg onload="window.__xss=6">' }],
    });
});

console.log('VARAN C2 · pruebas E2E');

await test('Credenciales inválidas muestran error y no entran', async () => {
    await c2.goto(BASE + '/index.html');
    await c2.click('#btn-login-submit');
    await c2.waitForFunction(() => document.querySelector('#login-error-msg').textContent.includes('Elige tu perfil'));
    await c2.selectOption('#login-profile', 'administrador');
    await c2.fill('#login-username', 'admin');
    await c2.fill('#login-password', 'incorrecta');
    await c2.click('#btn-login-submit');
    await c2.waitForSelector('#login-error-msg:not(.hidden)');
    assert((await c2.textContent('#login-error-msg')).includes('incorrectos'), 'mensaje de error');
    assert(await c2.isHidden('#app-header'), 'header visible sin sesión');
});

await test('No hay funciones globales para saltarse el login', async () => {
    const g = await c2.evaluate(() => ['enterWorkspace', 'handleLogin', 'state', 'sb', 'supabaseClient'].filter((k) => k in window));
    assert(g.length === 0, `globales expuestas: ${g}`);
});

await test('Usuario suspendido no puede entrar', async () => {
    await c2.selectOption('#login-profile', 'patrullero');
    await c2.fill('#login-username', 'susp');
    await c2.fill('#login-password', 'clave-segura-1');
    await c2.click('#btn-login-submit');
    await c2.waitForFunction(() => document.querySelector('#login-error-msg').textContent.includes('suspendida'));
});

await test('C2 ingresa, ve el mapa y los datos sembrados sin ejecutar XSS', async () => {
    await login(c2, 'admin');
    await c2.waitForSelector('#c2-reports-list li button[data-action="open-report"]');
    await c2.waitForSelector('#c2-map .leaflet-tile-container img', { state: 'attached' });
    await c2.hover('#c2-map path.leaflet-interactive').catch(() => {});
    await c2.click('[data-action="open-report"]');
    await c2.waitForSelector('#c2-report-modal:not([hidden])');
    await c2.waitForTimeout(400);
    await c2.keyboard.press('Escape');
    const xss = await c2.evaluate(() => window.__xss);
    assert(xss === undefined, `XSS ejecutado: ${xss}`);
    const color = await c2.$eval('#c2-areas-sidebar span[aria-hidden]', (e) => e.getAttribute('style'));
    assert(color === 'background:#10B981', `color no saneado: ${color}`);
});

await test('Patrullero inicia turno, GPS y reporta una novedad con foto', async () => {
    await login(pat, 'pat1');
    assert(await pat.isHidden('#panel-c2-view'), 'patrullero ve el panel C2');
    await pat.fill('#mob-cfg-id', 'movil-01');
    await pat.click('#mob-shift-form button[type="submit"]');
    await pat.waitForSelector('#mob-tab-tactica:not([hidden])');
    await pat.waitForFunction(() => document.querySelector('#mob-gps-badge').textContent.includes('en vivo'));
    await pat.click('[data-cat="SEGURIDAD"]');
    await pat.selectOption('#mob-subtype-select', { index: 0 });
    // Foto generada en el navegador (JPEG real)
    const jpeg = await pat.evaluate(async () => {
        const c = document.createElement('canvas'); c.width = 64; c.height = 48;
        const g = c.getContext('2d'); g.fillStyle = '#c00'; g.fillRect(0, 0, 64, 48);
        const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
        return Array.from(new Uint8Array(await b.arrayBuffer()));
    });
    await pat.setInputFiles('#mob-photo-input', { name: 'f.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg) });
    await pat.waitForSelector('#mob-photo-preview-box:not([hidden])');
    await pat.fill('#mob-report-desc', '=HYPERLINK("http://evil") Persona sospechosa #3');
    await pat.click('#mob-report-form button[type="submit"]');
    await pat.waitForFunction(() => window.__rpcLog?.includes('registrar_novedad'));
    await pat.waitForFunction(() => document.querySelector('#mob-outbox-badge').hidden);
});

await test('C2 recibe la novedad en vivo y verifica la integridad de la foto', async () => {
    await c2.waitForFunction(() => [...document.querySelectorAll('#c2-reports-list li')].some((li) => li.textContent.includes('Persona sospechosa')), null, { timeout: 5000 });
    const li = c2.locator('#c2-reports-list li', { hasText: 'Persona sospechosa' });
    await li.locator('[data-action="open-report"]').click();
    await c2.waitForFunction(() => document.querySelector('#modal-rep-photo-meta').textContent.includes('Integridad verificada'), null, { timeout: 5000 });
    assert((await c2.textContent('#modal-nearest-list')).includes('MOVIL-01'), 'ranking sin MOVIL-01');
});

await test('C2 despacha; el patrullero recibe la orden con sonido y acusa recibo', async () => {
    const before = await pat.evaluate(() => window.__osc);
    await c2.click('#modal-nearest-list [data-action="quick-dispatch"]');
    await c2.waitForFunction(() => document.querySelector('#modal-rep-timeline').textContent.includes('Asignado'));
    await c2.keyboard.press('Escape');
    await pat.waitForSelector('#mob-assignment-banner:not([hidden])', { timeout: 5000 });
    assert((await pat.evaluate(() => window.__osc)) > before, 'sin aviso sonoro de orden');
    await pat.click('[data-action="mob-open-latest-order"]');
    await pat.waitForSelector('#mob-order-detail-modal:not([hidden])');
    await pat.click('[data-action="mob-ack-order"]');
    await c2.click('#c2-nav-ordenes');
    await c2.waitForFunction(() => document.querySelector('#c2-ordenes-units-list').textContent.includes('Leída'), null, { timeout: 5000 });
    await c2.click('#c2-nav-tactica');
});

await test('C2 responde con texto libre y la patrulla contesta en el mismo hilo', async () => {
    const li = c2.locator('#c2-reports-list li', { hasText: 'Persona sospechosa' });
    await li.locator('[data-action="open-report"]').click();
    await c2.waitForSelector('#c2-report-modal:not([hidden])');
    const osc0 = await pat.evaluate(() => window.__osc);
    await c2.fill('#modal-rep-chat-input', 'Confirme si la persona <b>sigue</b> en el lugar');
    await c2.press('#modal-rep-chat-input', 'Enter');
    await c2.waitForFunction(() => document.querySelector('#modal-rep-chat').textContent.includes('sigue'), null, { timeout: 5000 });
    assert(await c2.evaluate(() => !document.querySelector('#modal-rep-chat b')), 'HTML del mensaje interpretado');
    assert((await c2.inputValue('#modal-rep-chat-input')) === '', 'el campo no se limpió');
    await c2.keyboard.press('Escape');

    // Patrullero: aviso con sonido y lectura del hilo
    await pat.waitForFunction(() => document.querySelector('#mob-banner-title').textContent.includes('Mensaje de Central C2')
        && !document.querySelector('#mob-assignment-banner').hidden, null, { timeout: 5000 });
    assert((await pat.evaluate(() => window.__osc)) > osc0, 'sin aviso sonoro del mensaje');
    assert((await pat.textContent('#mob-banner-text')).includes('<b>sigue</b> en el lugar'), 'texto del aviso (literal, sin HTML)');
    await pat.click('#mob-banner-open');
    await pat.waitForSelector('#mob-chat-modal:not([hidden])');
    assert((await pat.textContent('#mob-chat-list')).includes('Confirme si la persona'), 'hilo sin el mensaje de C2');
    await pat.fill('#mob-chat-input', 'Sí, sigue frente al local 12');
    await pat.click('#mob-chat-form button[type="submit"]');
    await pat.waitForFunction(() => document.querySelector('#mob-chat-list').textContent.includes('frente al local 12'));

    // C2: aviso y contador en la tarjeta; al abrir se marca leído
    await c2.waitForFunction(() => document.querySelector('#toast-container').textContent.includes('frente al local 12'), null, { timeout: 5000 });
    await c2.waitForFunction(() => [...document.querySelectorAll('#c2-reports-list li')].some((x) => x.textContent.includes('Persona sospechosa') && x.textContent.includes('1 nuevo')));
    await li.locator('[data-action="open-report"]').click();
    await c2.waitForFunction(() => document.querySelector('#modal-rep-chat').textContent.includes('frente al local 12'));
    await c2.screenshot({ path: path.join(ROOT, 'tests/out-chat-c2.png') });
    await pat.screenshot({ path: path.join(ROOT, 'tests/out-chat-movil.png') });
    await pat.waitForFunction(() => document.querySelector('#mob-chat-list').textContent.includes('leído'), null, { timeout: 5000 });
    await c2.keyboard.press('Escape');
    await pat.keyboard.press('Escape');
    await pat.waitForSelector('#mob-chat-modal', { state: 'hidden' });
});

await test('S.O.S. sin conexión queda en cola y se envía al volver la red', async () => {
    await pat.click('#mob-nav-tactica');
    await ctx.setOffline(true);
    await pat.focus('#btn-sos-hold');
    await pat.keyboard.down('Space');
    await pat.waitForTimeout(2100);
    await pat.keyboard.up('Space');
    await pat.waitForFunction(() => document.querySelector('#mob-sos-status').textContent.includes('pendiente'));
    assert(!(await pat.isHidden('#mob-outbox-badge')), 'sin indicador de pendientes');
    await ctx.setOffline(false);
    for (const pg of [pat, c2]) await pg.evaluate(() => window.dispatchEvent(new Event('online')));
    await pat.waitForFunction(() => document.querySelector('#mob-sos-status').textContent.includes('Esperando confirmación'), null, { timeout: 8000 });
});

await test('C2 ve el banner S.O.S. con alarma repetida y lo atiende', async () => {
    const osc0 = await c2.evaluate(() => window.__osc);
    await c2.waitForSelector('#sos-global-banner:not([hidden])', { timeout: 5000 });
    await c2.waitForTimeout(4000);
    const n = (await c2.evaluate(() => window.__osc)) - osc0;
    assert(n >= 2, `la alarma S.O.S. no se repite (${n} tonos)`);
    await c2.click('[data-action="sos-attend"]');
    await c2.waitForSelector('#sos-global-banner[hidden]', { state: 'attached' });
    await c2.keyboard.press('Escape');
    assert((await c2.textContent('#header-cloud-badge')).includes('En vivo'), 'C2 no se reconectó');
    await pat.waitForFunction(() => document.querySelector('#mob-sos-status').textContent.includes('confirmó'), null, { timeout: 5000 });
});

await test('Patrullero no puede ejecutar acciones de C2 (RPC rechazada)', async () => {
    const r = await pat.evaluate(async () => {
        const c = window.supabase.createClient();
        const { error } = await c.rpc('limpiar_operacion', { p_confirmacion: 'LIMPIAR' });
        return error?.code;
    });
    assert(r === '42501', `código ${r}`);
});

await test('Analítica: KPIs, gráficos y filtro por categoría', async () => {
    await c2.click('#c2-nav-analitica');
    await c2.waitForFunction(() => Number(document.querySelector('#an-kpi-total').textContent) >= 2, null, { timeout: 5000 });
    assert((await c2.textContent('#an-kpi-t-asig')).includes('min'), 'tiempo de asignación');
    await c2.selectOption('#an-category-filter', 'SEGURIDAD');
    await c2.waitForFunction(() => document.querySelector('#an-kpi-total').textContent === '1');
    await c2.selectOption('#an-category-filter', 'TODAS');
});

await test('CSV completo, sin truncar en # y con fórmulas neutralizadas', async () => {
    const [dl] = await Promise.all([c2.waitForEvent('download'), c2.click('#btn-export-csv')]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    assert(csv.includes('sospechosa #3'), 'CSV truncado en #');
    assert(csv.includes(`"'=HYPERLINK`), 'fórmula no neutralizada');
    assert(!csv.includes('data:image'), 'CSV incluye fotos');
});

await test('Mapa táctico muestra el ícono del Puesto de Mando', async () => {
    await c2.click('#c2-nav-tactica');
    assert(await c2.locator('#c2-map [title="Puesto de Mando C2"]').count() === 1, 'sin ícono del puesto de mando');
});

await test('C2 cambia la ubicación del Puesto de Mando con latitud y longitud', async () => {
    await c2.click('#c2-nav-config');
    await c2.waitForFunction(() => document.querySelector('#base-lat').value !== '');
    await c2.fill('#base-lat', '-95');
    await c2.click('#base-form button[type="submit"]');
    await c2.waitForFunction(() => document.querySelector('#toast-container').textContent.includes('Latitud inválida'));
    await c2.fill('#base-nombre', 'Central Municipal');
    await c2.fill('#base-lat', '-33,0301');   // coma decimal
    await c2.fill('#base-lng', '-71.5402');
    await c2.click('#base-form button[type="submit"]');
    await c2.waitForFunction(() => document.querySelector('#toast-container').textContent.includes('-33.03010, -71.54020'));
    await c2.screenshot({ path: path.join(ROOT, 'tests/out-base.png') });
    const row = await c2.evaluate(() => window.__mockDb().puesto_mando[0]);
    assert(row.lat === -33.0301 && row.lng === -71.5402 && row.nombre === 'Central Municipal', `guardado: ${JSON.stringify(row)}`);
    await c2.click('#c2-nav-tactica');
    assert(await c2.locator('#c2-map [title="Central Municipal"]').count() === 1, 'el ícono no tomó el nombre nuevo');
    // El patrullero lo recibe en vivo
    await pat.waitForFunction(() => !!document.querySelector('#mobile-mini-map [title="Central Municipal"]'), null, { timeout: 5000 });
    // "lat, lng" pegado en un solo campo
    await c2.click('#c2-nav-config');
    await c2.fill('#base-lat', '-33.0245, -71.5518');
    await c2.fill('#base-lng', '');
    await c2.click('#base-form button[type="submit"]');
    await c2.waitForFunction(() => document.querySelector('#base-lng').value === '-71.551800');
    await c2.click('#c2-nav-tactica');
});

await test('Áreas: dibujar, asignar a una patrulla y que le llegue la orden', async () => {
    await c2.click('[data-action="draw-start"]');
    const box = await c2.locator('#c2-map').boundingBox();
    for (const [dx, dy] of [[200, 200], [320, 220], [260, 330]]) await c2.mouse.click(box.x + dx, box.y + dy);
    await c2.click('[data-action="draw-finish"]');
    const lines = (await c2.inputValue('#area-modal-coords')).trim().split('\n');
    assert(lines.length === 3, `coordenadas dibujadas no aparecen en el formulario (${lines.length})`);
    await c2.fill('#area-modal-name', 'Sector Centro');
    await c2.locator('#area-modal-units label', { hasText: 'MOVIL-01' }).locator('input').check();
    await c2.fill('#area-modal-detail', 'Ronda cada 30 minutos');
    await c2.click('#area-form button[type="submit"]');
    await c2.waitForFunction(() => document.querySelector('#c2-areas-sidebar').textContent.includes('Sector Centro'));
    await pat.waitForFunction(() => !document.querySelector('#mob-assignment-banner').hidden
        && document.querySelector('#mob-banner-title').textContent.includes('Patrullaje de área: Sector Centro'), null, { timeout: 5000 });
    assert((await pat.textContent('#mob-banner-text')).includes('Ronda cada 30 minutos'), 'instrucciones del área');
    await pat.click('[data-action="mob-dismiss-alert"]');
    await pat.click('#mob-nav-ordenes');
    assert((await pat.textContent('#mob-assigned-areas-list')).includes('Sector Centro'), 'área no listada para la patrulla');
    await pat.click('#mob-nav-tactica');
});

await test('Áreas por coordenadas: valida lo escrito y luego se asigna desde la lista', async () => {
    await c2.click('[data-action="area-coords"]');
    await c2.waitForSelector('#c2-area-modal:not([hidden])');
    await c2.fill('#area-modal-coords', '-33.0245, -71.5518\n-33.0260 x');
    await c2.waitForFunction(() => document.querySelector('#area-modal-coords-status').textContent.includes('Línea 2'));
    await c2.fill('#area-modal-coords', '-33.0245, -71.5518\n-33,0260; -71,5490\n-33.0290 -71.5530');
    await c2.waitForFunction(() => document.querySelector('#area-modal-coords-status').textContent.includes('3 vértices válidos'));
    await c2.waitForTimeout(400);
    await c2.screenshot({ path: path.join(ROOT, 'tests/out-area-coords.png') });
    await c2.fill('#area-modal-name', 'Plaza Norte');
    await c2.click('#area-form button[type="submit"]');
    await c2.waitForFunction(() => document.querySelector('#c2-areas-sidebar').textContent.includes('Plaza Norte'));
    const saved = await c2.evaluate(() => window.__mockDb().areas_patrulla.find((a) => a.nombre === 'Plaza Norte').coords);
    assert(JSON.stringify(saved) === JSON.stringify([[-33.0245, -71.5518], [-33.026, -71.549], [-33.029, -71.553]]), `coordenadas guardadas: ${JSON.stringify(saved)}`);

    await c2.locator('#c2-areas-sidebar li', { hasText: 'Plaza Norte' }).locator('[data-action="assign-area"]').click();
    await c2.waitForSelector('#c2-area-assign-modal:not([hidden])');
    await c2.locator('#area-assign-units label', { hasText: 'MOVIL-01' }).locator('input').check();
    await c2.click('#area-assign-form button[type="submit"]');
    await c2.waitForFunction(() => document.querySelector('#toast-container').textContent.includes('orden enviada a MOVIL-01'));
    await pat.waitForFunction(() => document.querySelector('#mob-banner-title').textContent.includes('Plaza Norte'), null, { timeout: 5000 });
    // Al quitarla, la orden pendiente de esa área se cancela
    await c2.locator('#c2-areas-sidebar li', { hasText: 'Plaza Norte' }).locator('[data-action="assign-area"]').click();
    await c2.locator('#area-assign-units label', { hasText: 'MOVIL-01' }).locator('input').uncheck();
    await c2.click('#area-assign-form button[type="submit"]');
    await c2.waitForFunction(() => document.querySelector('#toast-container').textContent.includes('orden cancelada para MOVIL-01'));
    await pat.click('[data-action="mob-dismiss-alert"]');
});

await test('Ejecutivo: solo analítica, sin configuración ni acciones de mando', async () => {
    const ej = await ctx.newPage(); watch(ej, 'ejecutivo');
    await login(ej, 'alcalde');
    await ej.waitForFunction(() => Number(document.querySelector('#an-kpi-total').textContent) >= 1, null, { timeout: 5000 });
    assert(await ej.isHidden('#c2-top-nav'), 'navegación de mando visible');
    assert(await ej.isHidden('#c2-tab-config'), 'configuración visible');
    const visibleC2Only = await ej.$$eval('.c2-only', (els) => els.filter((e) => e.offsetParent !== null).length);
    assert(visibleC2Only === 0, `${visibleC2Only} controles de C2 visibles`);
    await ej.close();
});

await test('Accesibilidad básica: etiquetas y nombres accesibles', async () => {
    const issues = await c2.evaluate(() => {
        const out = [];
        document.querySelectorAll('input:not([type=hidden]), select, textarea').forEach((el) => {
            const ok = el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
            if (!ok) out.push(`sin etiqueta: #${el.id}`);
        });
        document.querySelectorAll('button').forEach((b) => {
            const name = (b.getAttribute('aria-label') || b.textContent || '').trim();
            if (!name) out.push(`botón sin nombre: ${b.outerHTML.slice(0, 80)}`);
        });
        if (!document.documentElement.lang) out.push('html sin lang');
        return out;
    });
    assert(issues.length === 0, issues.join(' | '));
});

await test('Configuración: crear perfil vía función de administración', async () => {
    await c2.click('#c2-nav-config');
    await c2.fill('#usr-new-nombre', 'Inspectora Nueva');
    await c2.fill('#usr-new-username', 'nueva');
    await c2.fill('#usr-new-password', 'otra-clave-123');
    await c2.click('#new-user-form button[type="submit"]');
    await c2.waitForFunction(() => document.querySelector('#cfg-users-list').textContent.includes('@nueva'));
    const creada = await c2.evaluate(() => window.__mockDb().perfiles.find((u) => u.username === 'nueva'));
    assert(creada.cargo === 'patrullero' && creada.rol === 'patrullero', `perfil creado: ${JSON.stringify(creada)}`);
    await c2.click('[data-action="load-audit"]');
});

await test('Administrador cambia el perfil de una cuenta', async () => {
    await c2.selectOption('[data-user-cargo="u-nueva"]', 'director');
    await c2.waitForSelector('#confirm-modal-ok');
    assert((await c2.textContent('#confirm-modal-msg')).includes('«Director de Seguridad»'), 'mensaje de confirmación');
    await c2.click('#confirm-modal-ok');
    await c2.waitForFunction(() => window.__mockDb().perfiles.find((u) => u.username === 'nueva').cargo === 'director');
    const u = await c2.evaluate(() => window.__mockDb().perfiles.find((x) => x.username === 'nueva'));
    assert(u.rol === 'ejecutivo', `rol tras cambio: ${u.rol}`);
    assert(!(await c2.$('[data-user-cargo="u-c2"]')), 'el administrador puede cambiarse su propio perfil');
});

await test('Login: el perfil elegido debe coincidir con la cuenta', async () => {
    const l = await ctx.newPage(); watch(l, 'perfil');
    await l.goto(BASE + '/index.html');
    await l.selectOption('#login-profile', 'alcalde');
    assert(await l.isHidden('#login-dual-wrap'), 'vista dual ofrecida a un perfil ejecutivo');
    await l.fill('#login-username', 'admin');
    await l.fill('#login-password', 'clave-segura-1');
    await l.click('#btn-login-submit');
    await l.waitForSelector('#login-error-msg:not(.hidden)');
    const msg = await l.textContent('#login-error-msg');
    assert(msg.includes('«Alcalde»') && msg.includes('«Administrador»'), `mensaje: ${msg}`);
    assert(await l.isHidden('#app-header'), 'entró con un perfil que no es suyo');
    await l.screenshot({ path: path.join(ROOT, 'tests/out-login-perfil.png') });
    // Un Puesto de Mando no puede entrar como Administrador…
    await login(l, 'operador', { perfil: 'administrador' }).catch(() => {});
    assert(await l.isHidden('#app-header'), 'Puesto de Mando entró como Administrador');
    // …pero sí como Puesto de Mando, sin gestión de usuarios.
    await login(l, 'operador');
    assert((await l.textContent('#header-role-subtitle')).includes('Puesto de Mando'), 'subtítulo del perfil');
    await l.click('#c2-nav-config');
    assert(await l.isHidden('#cfg-users-section'), 'Puesto de Mando ve la gestión de usuarios');
    await l.click('[data-action="logout"]');
    // El Administrador puede entrar como Puesto de Mando (sin gestión de usuarios).
    await login(l, 'admin', { perfil: 'puesto_mando' });
    await l.click('#c2-nav-config');
    assert(await l.isHidden('#cfg-users-section'), 'gestión de usuarios visible al entrar como Puesto de Mando');
    await l.click('[data-action="logout"]');
    await l.close();
});

await test('Vista móvil (390 px): sin desbordes horizontales', async () => {
    const m = await ctx.newPage(); watch(m, 'movil');
    await m.setViewportSize({ width: 390, height: 844 });
    await login(m, 'pat1');
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 1, `desborde ${overflow}px`);
    const small = await m.$$eval('#panel-mobile-view button', (bs) => bs.filter((b) => b.offsetParent && b.getBoundingClientRect().height < 32).map((b) => b.id || b.textContent.trim()));
    assert(small.length === 0, `botones pequeños: ${small}`);
    await m.screenshot({ path: path.join(ROOT, 'tests/out-movil.png') });
    await m.close();
});

await test('Recargar restaura la sesión y retoma el turno con GPS', async () => {
    await pat.reload();
    await pat.waitForSelector('#mob-tab-tactica:not([hidden])', { timeout: 5000 });
    await pat.waitForFunction(() => document.querySelector('#mob-top-unit-label').textContent.includes('MOVIL-01'));
});

await test('Si el envío de posición falla, el patrullero recibe un aviso', async () => {
    await pat.evaluate(() => { window.__failRpc = 'reportar_posicion'; });
    await ctx.setGeolocation({ latitude: -33.0300, longitude: -71.5600, accuracy: 10 });
    await pat.waitForFunction(() => document.querySelector('#toast-container').textContent.includes('No se pudo enviar la posición'), null, { timeout: 8000 });
    await pat.evaluate(() => { window.__failRpc = null; });
    await ctx.setGeolocation({ latitude: -33.0251, longitude: -71.5523, accuracy: 12 });
});

await test('Salir cierra la sesión y vuelve al ingreso', async () => {
    await pat.click('[data-action="logout"]');
    await pat.waitForSelector('#entry-screen:not([hidden])');
    assert(await pat.isHidden('#app-header'), 'header visible tras salir');
    await pat.reload();
    await pat.waitForTimeout(300);
    assert(await pat.isHidden('#app-header'), 'sesión restaurada tras salir');
});

await test('Vista dual a 1280 px: el mapa táctico tiene espacio útil', async () => {
    const d = await ctx.newPage(); watch(d, 'dual');
    await d.setViewportSize({ width: 1280, height: 720 });
    await login(d, 'admin', { dual: true });
    await d.waitForSelector('#c2-map .leaflet-tile-container', { state: 'attached' });
    const w = await d.$eval('#c2-map', (e) => e.getBoundingClientRect().width);
    assert(w >= 400, `mapa de ${Math.round(w)} px`);
    const overflow = await d.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 1, `desborde ${overflow}px`);
    await d.screenshot({ path: path.join(ROOT, 'tests/out-dual.png') });
    await d.click('[data-action="logout"]');
    await d.close();
});

await test('Sin errores de consola ni violaciones de CSP', async () => {
    assert(problems.length === 0, problems.slice(0, 5).join(' | '));
});

await c2.click('#c2-nav-tactica');
await c2.waitForTimeout(300);
await c2.screenshot({ path: path.join(ROOT, 'tests/out-c2.png') });
await c2.click('#c2-nav-analitica');
await c2.waitForTimeout(600);
await c2.screenshot({ path: path.join(ROOT, 'tests/out-analitica.png'), fullPage: true });

await browser.close();
server.close();
console.log(results.join('\n'));
console.log(failed ? `\n${failed} prueba(s) fallaron` : '\nTodas las pruebas E2E pasaron');
process.exit(failed ? 1 : 0);

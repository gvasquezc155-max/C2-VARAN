/* VARAN C2 · service worker
 * - App shell local en caché: la app abre sin red (el patrullero puede
 *   seguir encolando novedades y S.O.S. en IndexedDB).
 * - Supabase y geocodificación: SIEMPRE red (nunca se cachean datos).
 * - Teselas del mapa: caché limitada para zonas ya recorridas.
 */
const VERSION = 'varan-v10.0.3';
const SHELL = `${VERSION}-shell`;
const TILES = 'varan-tiles-osm';
const MAX_TILES = 600;

const SHELL_FILES = [
    './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/config.js', 'js/app.js',
    'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
    'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/leaflet/leaflet-heat.js',
    'vendor/leaflet/leaflet.markercluster.js', 'vendor/leaflet/MarkerCluster.css',
    'vendor/chart/chart.umd.js', 'vendor/supabase/supabase.js',
    'vendor/fontawesome/css/fontawesome.min.css', 'vendor/fontawesome/css/solid.min.css',
    'vendor/fontawesome/webfonts/fa-solid-900.woff2',
    'vendor/fonts/inter-latin.woff2', 'vendor/fonts/inter-latin-ext.woff2',
    'vendor/fonts/jetbrains-mono-latin.woff2', 'vendor/fonts/jetbrains-mono-latin-ext.woff2',
];

self.addEventListener('install', (event) => {
    // cache: 'reload' evita copiar archivos viejos desde la caché HTTP del navegador
    // (GitHub Pages los sirve con max-age de 10 min) al instalar una versión nueva.
    event.waitUntil(caches.open(SHELL)
        .then((c) => c.addAll(SHELL_FILES.map((f) => new Request(f, { cache: 'reload' }))))
        .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k !== SHELL && k !== TILES).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

async function trimTiles() {
    const cache = await caches.open(TILES);
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Teselas: caché primero, luego red
    if (url.hostname === 'tile.openstreetmap.org') {
        event.respondWith((async () => {
            const cache = await caches.open(TILES);
            const hit = await cache.match(req);
            if (hit) return hit;
            try {
                const res = await fetch(req);
                if (res.ok || res.type === 'opaque') { cache.put(req, res.clone()); trimTiles(); }
                return res;
            } catch {
                return new Response('', { status: 504 });
            }
        })());
        return;
    }

    if (url.origin !== self.location.origin) return; // Supabase, Nominatim: red directa

    // Documento: red primero (para recibir versiones nuevas), caché si no hay red
    if (req.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const res = await fetch(req);
                const cache = await caches.open(SHELL);
                cache.put('index.html', res.clone());
                return res;
            } catch {
                return (await caches.match('index.html')) || Response.error();
            }
        })());
        return;
    }

    // Recursos estáticos: caché y actualización en segundo plano
    event.respondWith((async () => {
        const cache = await caches.open(SHELL);
        const hit = await cache.match(req, { ignoreSearch: true });
        const net = fetch(req).then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
        }).catch(() => null);
        return hit || (await net) || Response.error();
    })());
});

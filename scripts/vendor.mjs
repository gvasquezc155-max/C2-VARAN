// Copia las librerías (versiones fijadas en package.json) a vendor/ para
// servirlas desde el mismo origen: sin CDNs de terceros en producción.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const NM = 'node_modules';
const OUT = 'vendor';
const files = {
  'leaflet/leaflet.js': 'leaflet/dist/leaflet.js',
  'leaflet/leaflet.css': 'leaflet/dist/leaflet.css',
  'leaflet/images': 'leaflet/dist/images',
  'leaflet/leaflet-heat.js': 'leaflet.heat/dist/leaflet-heat.js',
  'leaflet/leaflet.markercluster.js': 'leaflet.markercluster/dist/leaflet.markercluster.js',
  'leaflet/MarkerCluster.css': 'leaflet.markercluster/dist/MarkerCluster.css',
  'chart/chart.umd.js': 'chart.js/dist/chart.umd.js',
  'supabase/supabase.js': '@supabase/supabase-js/dist/umd/supabase.js',
  'fontawesome/css/fontawesome.min.css': '@fortawesome/fontawesome-free/css/fontawesome.min.css',
  'fontawesome/css/solid.min.css': '@fortawesome/fontawesome-free/css/solid.min.css',
  'fontawesome/webfonts/fa-solid-900.woff2': '@fortawesome/fontawesome-free/webfonts/fa-solid-900.woff2',
  'fontawesome/webfonts/fa-solid-900.ttf': '@fortawesome/fontawesome-free/webfonts/fa-solid-900.ttf',
  'fonts/inter-latin.woff2': '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'fonts/inter-latin-ext.woff2': '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2',
  'fonts/jetbrains-mono-latin.woff2': '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  'fonts/jetbrains-mono-latin-ext.woff2': '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2',
};

rmSync(OUT, { recursive: true, force: true });
for (const [dest, src] of Object.entries(files)) {
  const to = join(OUT, dest);
  mkdirSync(dirname(to), { recursive: true });
  cpSync(join(NM, src), to, { recursive: true });
}
console.log(`vendor/: ${Object.keys(files).length} recursos copiados`);

// VARAN C2 · Configuración del despliegue.
// Se edita aquí (no desde el navegador ni por parámetros de URL).
// La clave publicable es pública por diseño: la protección real son las
// políticas RLS de la migración v10. Si cambia el proyecto Supabase,
// actualiza también la Content-Security-Policy de index.html.
window.VARAN_CONFIG = Object.freeze({
    SUPABASE_URL: 'https://voxgxniqrurxeislkpyp.supabase.co',
    SUPABASE_KEY: 'sb_publishable_AXFlRA7cQxbHRkfvAq7pmw_xoQTL9MT',
    AUTH_EMAIL_DOMAIN: 'varan.local',
    BRAND: 'VARAN C2',
    // Ubicación del Puesto de Mando: centro inicial de los mapas e ícono en el mapa táctico.
    BASE: Object.freeze({ lat: -33.0245, lng: -71.5518 }),
    BASE_NOMBRE: 'Puesto de Mando C2',
    TIMEZONE: 'America/Santiago',
    // Geocodificación inversa (dirección aproximada) con Nominatim/OSM.
    // Una sola consulta por novedad; poner en false para desactivarla.
    REVERSE_GEOCODING: true,
});

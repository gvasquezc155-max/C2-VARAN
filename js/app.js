/* =====================================================================
 * VARAN C2 · v10
 * Comando, control, patrullaje georreferenciado y dirección ejecutiva.
 *
 * Seguridad: toda autorización ocurre en Supabase (Auth + RLS + RPC).
 * Este archivo no contiene secretos ni decide permisos; solo adapta la UI
 * al rol que el servidor reporta.
 * ===================================================================== */
(() => {
'use strict';

const CFG = window.VARAN_CONFIG;
const $ = (id) => document.getElementById(id);

// =====================================================================
// CATÁLOGOS
// =====================================================================
const CATS = {
    CONVIVENCIA: { label: 'Convivencia', full: 'Convivencia y Ruidos', color: '#F59E0B', badge: 'bg-amber-500/20 text-amber-200 border border-amber-500/50', icon: 'fa-volume-high',
        subtipos: ['Ruidos molestos en zona residencial', 'Tenencia irresponsable de mascotas', 'Consumo de alcohol en la vía pública', 'Conflicto vecinal / Orden público'] },
    TRANSITO: { label: 'Tránsito', full: 'Tránsito y Vialidad', color: '#3B82F6', badge: 'bg-blue-500/20 text-blue-200 border border-blue-500/50', icon: 'fa-car-burst',
        subtipos: ['Estacionamiento indebido / Vereda / Salida', 'Vehículo abandonado en la calzada', 'Obstrucción de vía pública / Escombros', 'Infracción señalética / Espacio discapacidad'] },
    COMERCIO: { label: 'Comercio', full: 'Comercio y Patentes', color: '#A855F7', badge: 'bg-purple-500/20 text-purple-200 border border-purple-500/50', icon: 'fa-store',
        subtipos: ['Comercio ambulante no autorizado', 'Infracción Ley de Alcoholes', 'Funcionamiento sin patente comercial', 'Fiscalización feria libre / permisos'] },
    ASEO: { label: 'Aseo/Ornato', full: 'Aseo, Ornato y Medio Ambiente', color: '#10B981', badge: 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/50', icon: 'fa-recycle',
        subtipos: ['Microbasural / Vertido ilegal', 'Basura fuera de horario', 'Daño al mobiliario urbano / Luminaria', 'Poda / Área verde afectada'] },
    OBRAS: { label: 'Obras/DOM', full: 'Obras y Urbanismo (DOM)', color: '#F97316', badge: 'bg-orange-500/20 text-orange-200 border border-orange-500/50', icon: 'fa-helmet-safety',
        subtipos: ['Construcción / Demolición sin permiso DOM', 'Publicidad o letrero irregular', 'Cierre perimetral / Ocupación BNUP'] },
    SEGURIDAD: { label: 'Seguridad', full: 'Seguridad y Emergencias', color: '#06B6D4', badge: 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/50', icon: 'fa-shield-halved',
        subtipos: ['Personas o vehículos sospechosos', 'Emergencia comunal (árbol, cable, amago)', 'Apoyo accidente / Coordinación Carabineros-PDI', 'Ronda preventiva sin novedad'] },
    OTROS: { label: 'Otros', full: 'Otros / General', color: '#94A3B8', badge: 'bg-slate-600/40 text-slate-100 border border-slate-500/50', icon: 'fa-ellipsis',
        subtipos: ['Otra novedad (detallar en descripción)', 'Solicitud de apoyo municipal', 'Derivación Juzgado de Policía Local (JPL)'] },
    SOS: { label: 'S.O.S.', full: 'Alerta S.O.S. pánico', color: '#EF4444', badge: 'bg-red-600 text-white', icon: 'fa-triangle-exclamation',
        subtipos: ['Activación botón de pánico en terreno'] },
};
const REPORTABLE_CATS = ['CONVIVENCIA', 'TRANSITO', 'COMERCIO', 'ASEO', 'OBRAS', 'SEGURIDAD', 'OTROS'];

// Estados de reporte: paleta propia, sin colores compartidos con categorías.
const ESTADOS_REPORTE = {
    ABIERTA: { label: 'Abierta', color: '#E879F9', text: 'text-fuchsia-300' },
    EN_ATENCION: { label: 'En atención', color: '#818CF8', text: 'text-indigo-300' },
    CERRADA: { label: 'Cerrada', color: '#A3E635', text: 'text-lime-300' },
};

const TIPOS = {
    camioneta: { label: 'Camioneta', icon: 'fa-truck-pickup', color: '#3B82F6', metrosMin: 500 },
    moto: { label: 'Moto', icon: 'fa-motorcycle', color: '#F59E0B', metrosMin: 580 },
    infanteria: { label: 'Infantería', icon: 'fa-person-walking', color: '#10B981', metrosMin: 80 },
};

const ESTADOS_UNIDAD = {
    EN_PATRULLA: { label: 'En patrulla', text: 'text-emerald-300', dot: 'bg-emerald-400', disponible: 0 },
    PUNTO_FIJO: { label: 'Punto fijo', text: 'text-blue-300', dot: 'bg-blue-400', disponible: 0 },
    EN_PROCEDIMIENTO: { label: 'En procedimiento', text: 'text-amber-300', dot: 'bg-amber-400', disponible: 1 },
    SOS: { label: 'S.O.S.', text: 'text-red-300', dot: 'bg-red-500', disponible: 3 },
    FUERA_SERVICIO: { label: 'Fuera de servicio', text: 'text-slate-400', dot: 'bg-slate-500', disponible: 9 },
};

const ROLES = {
    c2: { label: 'Puesto de Mando C2', badge: 'bg-blue-600/25 text-blue-200 border border-blue-500/50' },
    patrullero: { label: 'Patrullero', badge: 'bg-emerald-600/25 text-emerald-200 border border-emerald-500/50' },
    ejecutivo: { label: 'Alcalde / Dir. Seguridad', badge: 'bg-purple-600/25 text-purple-200 border border-purple-500/50' },
};

// Perfil elegido en el login (columna perfiles.cargo) → rol de permisos.
const CARGOS = {
    administrador: { label: 'Administrador', rol: 'c2', badge: 'bg-amber-600/25 text-amber-200 border border-amber-500/50' },
    puesto_mando: { label: 'Puesto de Mando', rol: 'c2', badge: ROLES.c2.badge },
    director: { label: 'Director de Seguridad', rol: 'ejecutivo', badge: ROLES.ejecutivo.badge },
    alcalde: { label: 'Alcalde', rol: 'ejecutivo', badge: ROLES.ejecutivo.badge },
    patrullero: { label: 'Patrullero / Inspector', rol: 'patrullero', badge: ROLES.patrullero.badge },
};
/** Cargo de una cuenta. Sin la migración de cargos, un C2 es administrador (como en la Edge Function). */
function cargoOf(p) {
    if (p?.cargo && CARGOS[p.cargo]?.rol === p.rol) return p.cargo;
    return p?.rol === 'c2' ? 'administrador' : p?.rol === 'ejecutivo' ? 'director' : 'patrullero';
}
/** ¿Puede la cuenta entrar con el perfil elegido? El Administrador también puede entrar como Puesto de Mando. */
function puedeEntrarComo(p, elegido) {
    const c = cargoOf(p);
    return elegido === c || (elegido === 'puesto_mando' && c === 'administrador');
}
const isAdmin = () => state.perfil?.rol === 'c2' && state.entrada === 'administrador';

const SIN_ORDEN = 'Sin orden asignada';
const STALE_MS = 2 * 60 * 1000;      // sin GPS hace 2 min: unidad atenuada
const LOST_MS = 5 * 60 * 1000;       // sin GPS hace 5 min: "sin señal", fuera del ranking
const GPS_SEND_MS = 5000;
const GPS_SEND_M = 20;
const REPORT_COLS = 'id,folio,unidad_id,operador,categoria,subtipo,descripcion,criticidad,lat,lng,creado_at,estado_c2,unidad_asignada,foto_path,foto_sha256,direccion,gps_precision,asignada_at,en_lugar_at,cerrada_at,atendido_at,eliminado_at';
const UNIT_COLS = 'id,operador,tipo,dotacion,estado,lat,lng,velocidad,tarea_tipo,tarea_detalle,last_seen,gps_precision,rumbo,usuario_id';
// '*' incluye area_id cuando existe (migración 20261215030000); sin ella la app sigue funcionando.
const ORDER_COLS = '*';
const MSG_COLS = 'id,novedad_id,autor_id,autor_rol,autor_nombre,texto,created_at,leido_at';

// =====================================================================
// UTILIDADES
// =====================================================================
function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(String(c)) ? c : '#10B981');
const cat = (k) => CATS[k] || CATS.OTROS;
const estadoRep = (k) => ESTADOS_REPORTE[k] || { label: '—', color: '#94A3B8', text: 'text-slate-300' };
const tipo = (k) => TIPOS[k] || TIPOS.camioneta;
const estadoUni = (k) => ESTADOS_UNIDAD[k] || ESTADOS_UNIDAD.EN_PATRULLA;
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = crypto.getRandomValues(new Uint8Array(1))[0] % 16;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
}));

const fmtTime = new Intl.DateTimeFormat('es-CL', { timeZone: CFG.TIMEZONE, hour: '2-digit', minute: '2-digit' });
const fmtClock = new Intl.DateTimeFormat('es-CL', { timeZone: CFG.TIMEZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const fmtDateTime = new Intl.DateTimeFormat('es-CL', { timeZone: CFG.TIMEZONE, dateStyle: 'short', timeStyle: 'short' });
const fmtIsoDate = new Intl.DateTimeFormat('sv-SE', { timeZone: CFG.TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const time = (ts) => (ts ? fmtTime.format(new Date(ts)) : '—');
const dateTime = (ts) => (ts ? fmtDateTime.format(new Date(ts)) : '—');
const chileToday = () => fmtIsoDate.format(new Date());
function addDays(isoDate, n) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + n));
    return dt.toISOString().slice(0, 10);
}
function ago(ts) {
    if (!ts) return 'sin datos';
    const s = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 1000));
    if (s < 60) return `hace ${s} s`;
    if (s < 3600) return `hace ${Math.round(s / 60)} min`;
    return `hace ${Math.round(s / 3600)} h`;
}
const minutesBetween = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) : null);
function fmtMinutes(m) {
    if (m === null || m === undefined) return '—';
    const v = Number(m);
    if (v < 60) return `${Math.round(v)} min`;
    return `${Math.floor(v / 60)} h ${Math.round(v % 60)} min`;
}
function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371e3, rad = Math.PI / 180;
    const dp = (lat2 - lat1) * rad, dl = (lon2 - lon1) * rad;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dl / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
const fmtDist = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
async function sha256Hex(buf) {
    const h = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function debounce(fn, ms) {
    let t = null;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
function lsGet(key, fallback = null) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
}
function lsSet(key, val) {
    try { if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val)); } catch { /* cuota o modo privado */ }
}
function errMsg(e) {
    if (!e) return 'Error desconocido';
    return e.message || e.error_description || e.error || String(e);
}
// Error de red/transitorio (reintentar) frente a rechazo del servidor (no reintentar).
function isTransient(e) {
    if (!navigator.onLine) return true;
    const code = String(e?.code ?? '');
    if (/^(P0001|42501|23\d{3}|22\d{3}|PGRST)/.test(code)) return false;
    const status = Number(e?.status ?? e?.statusCode ?? 0);
    if (status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
    return true;
}

// =====================================================================
// ESTADO
// =====================================================================
const state = {
    session: null,
    perfil: null,
    mode: null,               // 'c2' | 'split' | 'ejecutivo' | 'mobile'
    units: new Map(),
    reports: new Map(),
    areas: new Map(),
    orders: new Map(),
    ocultas: new Set(),
    users: [],
    trails: new Map(),
    myUnitId: null,
    lastSyncAt: null,
    realtime: 'connecting',   // 'live' | 'connecting' | 'offline'
    reportFilter: 'TODAS',
    c2Tab: 'tactica',
    mobTab: 'config',
    selectedReportId: null,
    selectedUnitId: null,
    selectedAreaId: null,
    // Puesto de Mando: tabla puesto_mando si existe; si no, BASE de js/config.js
    base: { lat: CFG.BASE.lat, lng: CFG.BASE.lng, nombre: CFG.BASE_NOMBRE || 'Puesto de Mando C2' },
    openedOrderId: null,
    selectedCat: 'CONVIVENCIA',
    photo: null,              // { blob, url, sha }
    lastFix: null,            // { lat, lng, acc, speed, heading, ts }
    gpsWatchId: null,
    gpsLastSent: null,
    wakeLock: null,
    muted: false,
    knownSos: new Set(),
    knownOrders: new Set(),
    mensajes: new Map(),      // id → mensaje (texto libre C2 ↔ patrulla sobre una novedad)
    knownMsgs: new Set(),
    chatNovedadId: null,      // hilo abierto en el celular
    bannerNovedadId: null,    // el aviso superior del celular muestra un mensaje (no una orden)
    pendingUserReset: null,
    an: { preset: '30d', data: null, loading: false },
    timers: [],
    channel: null,
};

let sb = null;

// =====================================================================
// TOASTS, AVISOS Y AUDIO
// =====================================================================
function toast(msg, type = 'info') {
    const box = $('toast-container');
    const colors = {
        success: 'bg-emerald-950 border-emerald-400 text-emerald-100',
        warning: 'bg-amber-950 border-amber-400 text-amber-100',
        error: 'bg-red-950 border-red-400 text-red-100',
        info: 'bg-slate-900 border-blue-400 text-slate-100',
    };
    const icons = { success: 'fa-circle-check', warning: 'fa-triangle-exclamation', error: 'fa-circle-xmark', info: 'fa-circle-info' };
    const el = document.createElement('div');
    el.className = `pointer-events-auto px-3.5 py-2.5 rounded-xl border shadow-xl text-sm font-medium flex items-center gap-2 transition-opacity ${colors[type] || colors.info}`;
    const i = document.createElement('i');
    i.className = `fa-solid ${icons[type] || icons.info}`;
    i.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.textContent = msg;
    el.append(i, span);
    box.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, type === 'error' ? 7000 : 4200);
}
function announce(msg) {
    const el = $('sr-alert');
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 50);
}

let audioCtx = null;
function ensureAudio() {
    try {
        if (!audioCtx) {
            const C = window.AudioContext || window.webkitAudioContext;
            if (C) audioCtx = new C();
        }
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    } catch { /* sin audio */ }
}
function tone(urgent = false) {
    if (state.muted || !audioCtx) return;
    try {
        const t0 = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.type = urgent ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(urgent ? 880 : 660, t0);
        if (urgent) {
            osc.frequency.setValueAtTime(660, t0 + 0.2);
            osc.frequency.setValueAtTime(880, t0 + 0.4);
            osc.frequency.setValueAtTime(660, t0 + 0.6);
        }
        const dur = urgent ? 0.8 : 0.25;
        gain.gain.setValueAtTime(urgent ? 0.25 : 0.15, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.start(t0); osc.stop(t0 + dur);
    } catch { /* ignorar */ }
}
let sosAlarmTimer = null;
let titleFlashTimer = null;
let titleBase = '';
function setSosAlarm(on, label = '') {
    if (on && !sosAlarmTimer) {
        tone(true);
        sosAlarmTimer = setInterval(() => tone(true), 1800);
        titleBase = document.title;
        let flip = false;
        titleFlashTimer = setInterval(() => {
            flip = !flip;
            document.title = flip ? `🚨 S.O.S. ${label}` : titleBase;
        }, 1000);
    } else if (!on && sosAlarmTimer) {
        clearInterval(sosAlarmTimer); sosAlarmTimer = null;
        clearInterval(titleFlashTimer); titleFlashTimer = null;
        document.title = titleBase;
    }
}
function notify(title, body, tag) {
    try {
        if ('Notification' in window && Notification.permission === 'granted') {
            const n = new Notification(title, { body, tag, requireInteraction: true, icon: 'icons/icon-192.png' });
            n.onclick = () => { window.focus(); n.close(); };
        }
    } catch { /* algunos móviles solo notifican desde el service worker */ }
}

// =====================================================================
// DIÁLOGOS ACCESIBLES (foco atrapado, Esc, retorno de foco)
// =====================================================================
const modalStack = [];
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function openModal(id, onClose) {
    const el = $(id);
    if (!el || !el.hidden) return;
    el.hidden = false;
    modalStack.push({ el, ret: document.activeElement, onClose });
    const dialog = el.querySelector('[role="dialog"],[role="alertdialog"]');
    const first = dialog.querySelector('[autofocus]') || dialog.querySelector(FOCUSABLE);
    setTimeout(() => (first || dialog).focus(), 30);
}
function closeModal(el) {
    const idx = el ? modalStack.findIndex((m) => m.el === el) : modalStack.length - 1;
    if (idx < 0) return;
    const [m] = modalStack.splice(idx, 1);
    m.el.hidden = true;
    if (m.onClose) m.onClose();
    if (m.ret && document.contains(m.ret)) m.ret.focus();
}
document.addEventListener('keydown', (e) => {
    const top = modalStack[modalStack.length - 1];
    if (!top) return;
    if (e.key === 'Escape') { e.preventDefault(); closeModal(top.el); return; }
    if (e.key === 'Tab') {
        const items = [...top.el.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
});
document.addEventListener('mousedown', (e) => {
    const top = modalStack[modalStack.length - 1];
    if (top && e.target === top.el) closeModal(top.el);
});

let confirmResolve = null;
function confirmAction({ title, msg, okLabel = 'Confirmar', typed = null, danger = true }) {
    $('confirm-modal-title').textContent = title;
    $('confirm-modal-msg').textContent = msg;
    $('confirm-modal-ok').textContent = okLabel;
    $('confirm-modal-ok').className = danger ? 'btn bg-red-600 hover:bg-red-500 text-white' : 'btn-primary';
    const box = $('confirm-typed-box');
    box.hidden = !typed;
    $('confirm-typed-input').value = '';
    if (typed) $('confirm-typed-label').textContent = `Escribe ${typed} para confirmar`;
    return new Promise((resolve) => {
        confirmResolve = (ok) => { confirmResolve = null; resolve(ok); };
        openModal('confirm-modal', () => { if (confirmResolve) confirmResolve(false); });
        $('confirm-form').dataset.typed = typed || '';
    });
}
$('confirm-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const typed = e.currentTarget.dataset.typed;
    if (typed && $('confirm-typed-input').value.trim() !== typed) {
        toast(`Debes escribir ${typed}.`, 'warning');
        return;
    }
    const r = confirmResolve;
    confirmResolve = null;
    closeModal($('confirm-modal'));
    if (r) r(true);
});

// =====================================================================
// COLA OFFLINE (IndexedDB): novedades, S.O.S. y acciones de terreno
// =====================================================================
const outbox = (() => {
    let dbp = null;
    const mem = new Map();
    function db() {
        if (!('indexedDB' in window)) return Promise.resolve(null);
        if (!dbp) {
            dbp = new Promise((resolve) => {
                const req = indexedDB.open('varan-c2', 1);
                req.onupgradeneeded = () => req.result.createObjectStore('outbox', { keyPath: 'id' });
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(null);
            });
        }
        return dbp;
    }
    async function tx(mode, fn) {
        const d = await db();
        if (!d) return fn(null);
        return new Promise((resolve, reject) => {
            const t = d.transaction('outbox', mode);
            const store = t.objectStore('outbox');
            const out = fn(store);
            t.oncomplete = () => resolve(out?.result ?? out);
            t.onerror = () => reject(t.error);
        });
    }
    return {
        async put(op) { return tx('readwrite', (s) => (s ? s.put(op) : mem.set(op.id, op))); },
        async del(id) { return tx('readwrite', (s) => (s ? s.delete(id) : mem.delete(id))); },
        async all() {
            const d = await db();
            if (!d) return [...mem.values()];
            return new Promise((resolve) => {
                const req = d.transaction('outbox').objectStore('outbox').getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => resolve([]);
            });
        },
    };
})();

async function enqueue(kind, payload, extra = {}) {
    const op = { id: uuid(), kind, payload, userId: state.session?.user?.id, created: Date.now(), tries: 0, error: null, ...extra };
    await outbox.put(op);
    await updateOutboxBadge();
    flushOutbox();
    return op;
}

async function reverseGeocode(lat, lng) {
    if (!CFG.REVERSE_GEOCODING || lat === null || lng === null) return null;
    try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3500);
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=es&lat=${lat}&lon=${lng}`;
        const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
        clearTimeout(t);
        if (!res.ok) return null;
        const j = await res.json();
        const a = j.address || {};
        const calle = [a.road || a.pedestrian || a.footway, a.house_number].filter(Boolean).join(' ');
        const sector = a.suburb || a.neighbourhood || a.city_district || '';
        const ciudad = a.city || a.town || a.village || '';
        return [calle, sector, ciudad].filter(Boolean).join(', ').slice(0, 300) || null;
    } catch {
        return null;
    }
}

async function sendOp(op) {
    if (op.kind === 'novedad') {
        const p = op.payload;
        if (op.photo && !p.p_foto_path) {
            const path = `${op.userId}/${p.p_id}.jpg`;
            const { error } = await sb.storage.from('evidencias').upload(path, op.photo, { contentType: 'image/jpeg', upsert: false });
            if (error && !/exist|duplicate/i.test(errMsg(error))) throw error;
            p.p_foto_path = path;
            await outbox.put(op);
        }
        if (p.p_direccion === undefined) {
            p.p_direccion = await reverseGeocode(p.p_lat, p.p_lng);
            await outbox.put(op);
        }
        const { error } = await sb.rpc('registrar_novedad', p);
        if (error) throw error;
    } else if (op.kind === 'sos') {
        const { error } = await sb.rpc('activar_sos', op.payload);
        if (error) throw error;
    } else if (op.kind === 'rpc') {
        const { error } = await sb.rpc(op.payload.fn, op.payload.args);
        if (error) throw error;
    }
}

let flushing = false;
async function flushOutbox() {
    if (flushing || !state.session || !navigator.onLine) { updateOutboxBadge(); return; }
    flushing = true;
    try {
        const mine = (await outbox.all())
            .filter((op) => op.userId === state.session.user.id && !op.error)
            .sort((a, b) => (a.kind === 'sos' ? 0 : 1) - (b.kind === 'sos' ? 0 : 1) || a.created - b.created);
        for (const op of mine) {
            try {
                await sendOp(op);
                await outbox.del(op.id);
                onOpSent(op);
            } catch (e) {
                op.tries += 1;
                if (isTransient(e)) {
                    await outbox.put(op);
                    break; // sin red: se reintenta en el próximo ciclo
                }
                op.error = errMsg(e);
                await outbox.put(op);
                const isMsg = op.kind === 'rpc' && op.payload.fn === 'enviar_mensaje_novedad';
                if (isMsg) { state.mensajes.delete(op.payload.args.p_id); scheduleRender(); }
                toast(`No se pudo enviar (${op.kind === 'sos' ? 'S.O.S.' : isMsg ? 'mensaje' : 'novedad'}): ${op.error}`, 'error');
                if (op.kind === 'sos') renderMobileSosStatus();
            }
        }
    } finally {
        flushing = false;
        updateOutboxBadge();
    }
}

function onOpSent(op) {
    if (op.kind === 'novedad') {
        const r = state.reports.get(op.payload.p_id);
        if (r) { r.pending = false; }
        toast('Novedad recibida por el Puesto de Mando.', 'success');
        refetchReport(op.payload.p_id);
    } else if (op.kind === 'sos') {
        renderMobileSosStatus();
        refetchReport(op.payload.p_id);
    } else if (op.kind === 'rpc' && op.payload.fn === 'enviar_mensaje_novedad') {
        const m = state.mensajes.get(op.payload.args.p_id);
        if (m) m.pending = false;
    }
    scheduleRender();
}

async function updateOutboxBadge() {
    const badge = $('mob-outbox-badge');
    if (!badge || !state.session) return;
    const mine = (await outbox.all()).filter((op) => op.userId === state.session.user.id);
    const failed = mine.filter((op) => op.error).length;
    badge.hidden = mine.length === 0;
    badge.textContent = failed ? `⚠ ${failed} con error` : `⏳ ${mine.length} pendiente${mine.length === 1 ? '' : 's'}`;
    badge.className = failed
        ? 'chip font-mono bg-red-600/30 text-red-100 border border-red-400 min-h-[32px]'
        : 'chip font-mono bg-amber-500/20 text-amber-200 border border-amber-500/50 min-h-[32px]';
    badge.setAttribute('aria-label', failed ? `${failed} envíos con error, pulse para revisar` : `${mine.length} envíos pendientes, pulse para reintentar`);
}

async function onOutboxClick() {
    const mine = (await outbox.all()).filter((op) => op.userId === state.session?.user?.id);
    const failed = mine.filter((op) => op.error);
    if (!failed.length) {
        toast(navigator.onLine ? 'Reintentando envíos…' : 'Sin conexión: se enviarán al recuperar señal.', 'info');
        flushOutbox();
        return;
    }
    const detail = failed.map((op) => `• ${op.kind === 'sos' ? 'S.O.S.' : 'Novedad'}: ${op.error}`).join('\n');
    const discard = await confirmAction({
        title: 'Envíos rechazados por el servidor',
        msg: `${detail}\n\n¿Descartar estos envíos? (Si no, se reintentarán una vez más.)`,
        okLabel: 'Descartar',
    });
    for (const op of failed) {
        if (discard) {
            await outbox.del(op.id);
            const r = state.reports.get(op.payload?.p_id);
            if (r?.pending) state.reports.delete(r.id);
        } else {
            op.error = null;
            await outbox.put(op);
        }
    }
    updateOutboxBadge();
    scheduleRender();
    if (!discard) flushOutbox();
}

// =====================================================================
// NORMALIZACIÓN Y CARGA DE DATOS
// =====================================================================
function normUnit(u) {
    return {
        id: u.id, operador: u.operador || 'Inspector', tipo: u.tipo || 'camioneta',
        dotacion: Number(u.dotacion) || 1, estado: u.estado || 'EN_PATRULLA',
        lat: num(u.lat), lng: num(u.lng), velocidad: Number(u.velocidad) || 0,
        tarea_tipo: u.tarea_tipo || SIN_ORDEN, tarea_detalle: u.tarea_detalle || '',
        last_seen: u.last_seen || null, gps_precision: num(u.gps_precision), rumbo: num(u.rumbo),
        usuario_id: u.usuario_id || null,
    };
}
function normReport(r) {
    return {
        id: r.id, folio: r.folio ?? null, unidad_id: r.unidad_id || '—', operador: r.operador || '',
        categoria: CATS[r.categoria] ? r.categoria : 'OTROS', subtipo: r.subtipo || '', descripcion: r.descripcion || '',
        criticidad: r.criticidad || (r.categoria === 'SOS' ? 'CRITICA' : r.categoria === 'SEGURIDAD' ? 'ALTA' : 'MEDIA'),
        lat: num(r.lat), lng: num(r.lng), creado_at: r.creado_at || r.timestamp || null,
        estado_c2: ESTADOS_REPORTE[r.estado_c2] ? r.estado_c2 : 'ABIERTA', unidad_asignada: r.unidad_asignada || '',
        foto_path: r.foto_path || null, foto_sha256: r.foto_sha256 || null, direccion: r.direccion || null,
        gps_precision: num(r.gps_precision), asignada_at: r.asignada_at || null, en_lugar_at: r.en_lugar_at || null,
        cerrada_at: r.cerrada_at || null, atendido_at: r.atendido_at || null, pending: false,
    };
}
function normArea(a) {
    let coords = a.coords || [];
    if (typeof coords === 'string') { try { coords = JSON.parse(coords); } catch { coords = []; } }
    coords = Array.isArray(coords) ? coords.filter((p) => Array.isArray(p) && num(p[0]) !== null && num(p[1]) !== null) : [];
    const unidades = Array.isArray(a.unidades) && a.unidades.length ? a.unidades.filter(Boolean)
        : String(a.unidad_asignada || '').split(',').map((x) => x.trim()).filter(Boolean);
    return { id: a.id, nombre: a.nombre || 'Sector', color: safeColor(a.color), unidad_asignada: a.unidad_asignada || '', unidades, coords };
}
function normMsg(m) {
    return {
        id: m.id, novedad_id: m.novedad_id, autor_id: m.autor_id || null, autor_rol: m.autor_rol === 'c2' ? 'c2' : 'patrullero',
        autor_nombre: m.autor_nombre || '', texto: m.texto || '', created_at: m.created_at, leido_at: m.leido_at || null,
    };
}
function normOrder(o) {
    return {
        id: o.id, unidad_id: o.unidad_id, tipo: o.tipo || 'Orden', detalle: o.detalle || '', novedad_id: o.novedad_id || null, area_id: o.area_id || null,
        estado: o.estado || 'EMITIDA', emitida_at: o.emitida_at, leida_at: o.leida_at || null,
        cumplida_at: o.cumplida_at || null, cancelada_at: o.cancelada_at || null,
    };
}

function pushTrail(u) {
    if (u.lat === null || u.lng === null) return;
    const t = state.trails.get(u.id) || [];
    const last = t[t.length - 1];
    if (!last || last[0] !== u.lat || last[1] !== u.lng) t.push([u.lat, u.lng]);
    if (t.length > 30) t.shift();
    state.trails.set(u.id, t);
}

async function loadAll({ silent = true } = {}) {
    if (!state.session) return;
    const since24 = new Date(Date.now() - 24 * 3600e3).toISOString();
    const since48 = new Date(Date.now() - 48 * 3600e3).toISOString();
    try {
        const [uRes, rRes, aRes, oRes, hRes, mRes, bRes] = await Promise.all([
            sb.from('unidades').select(UNIT_COLS),
            sb.from('novedades').select(REPORT_COLS).is('eliminado_at', null)
                .or(`estado_c2.neq.CERRADA,creado_at.gte."${since24}"`)
                .order('creado_at', { ascending: false }).limit(500),
            sb.from('areas_patrulla').select('*'),
            sb.from('ordenes').select(ORDER_COLS).or(`estado.eq.EMITIDA,emitida_at.gte."${since48}"`)
                .order('emitida_at', { ascending: false }).limit(300),
            sb.from('novedades_ocultas').select('novedad_id'),
            sb.from('mensajes_novedad').select(MSG_COLS).gte('created_at', since48)
                .order('created_at', { ascending: true }).limit(1000),
            sb.from('puesto_mando').select('*').eq('id', 1).maybeSingle(),
        ]);
        for (const res of [uRes, rRes, aRes, oRes]) if (res.error) throw res.error;

        state.units = new Map(uRes.data.map((u) => [u.id, normUnit(u)]));
        state.units.forEach(pushTrail);

        const pending = [...state.reports.values()].filter((r) => r.pending);
        state.reports = new Map(rRes.data.map((r) => [r.id, normReport(r)]));
        pending.forEach((r) => { if (!state.reports.has(r.id)) state.reports.set(r.id, r); });

        state.areas = new Map(aRes.data.map((a) => [a.id, normArea(a)]));
        state.orders = new Map(oRes.data.map((o) => [o.id, normOrder(o)]));
        if (!hRes.error) state.ocultas = new Set(hRes.data.map((h) => h.novedad_id));
        if (!bRes.error && bRes.data) applyBase(bRes.data);
        // Si la migración de mensajes aún no se aplicó, la app sigue funcionando sin ellos.
        if (!mRes.error) {
            const pendMsgs = [...state.mensajes.values()].filter((m) => m.pending);
            state.mensajes = new Map(mRes.data.map((m) => [m.id, normMsg(m)]));
            pendMsgs.forEach((m) => { if (!state.mensajes.has(m.id)) state.mensajes.set(m.id, m); });
        }

        resolveMyUnit();
        state.lastSyncAt = Date.now();
        detectNewOrders(true);
        detectNewMessages(true);
        scheduleRender();
        if (!silent) toast('Datos sincronizados.', 'info');
    } catch (e) {
        if (!silent) toast(`No se pudo sincronizar: ${errMsg(e)}`, 'error');
        if (isAuthError(e)) handleSessionLost();
    }
}
const isAuthError = (e) => /JWT|token|401/i.test(errMsg(e)) || Number(e?.status) === 401;

async function refetchReport(id) {
    const { data } = await sb.from('novedades').select(REPORT_COLS).eq('id', id).maybeSingle();
    if (data) applyChange('novedades', 'UPDATE', data, null);
}
async function refetchUnit(id) {
    const { data } = await sb.from('unidades').select(UNIT_COLS).eq('id', id).maybeSingle();
    if (data) applyChange('unidades', 'UPDATE', data, null);
}

function applyChange(table, type, row, old) {
    if (table === 'unidades') {
        if (type === 'DELETE') { state.units.delete(old?.id); state.trails.delete(old?.id); }
        else { const u = normUnit(row); state.units.set(u.id, u); pushTrail(u); }
        resolveMyUnit();
    } else if (table === 'novedades') {
        if (type === 'DELETE' || row?.eliminado_at) state.reports.delete(old?.id ?? row?.id);
        else {
            const r = normReport(row);
            state.reports.set(r.id, r);
        }
    } else if (table === 'areas_patrulla') {
        if (type === 'DELETE') state.areas.delete(old?.id);
        else { const a = normArea(row); state.areas.set(a.id, a); }
    } else if (table === 'ordenes') {
        if (type === 'DELETE') state.orders.delete(old?.id);
        else { const o = normOrder(row); state.orders.set(o.id, o); }
        detectNewOrders(false);
    } else if (table === 'puesto_mando') {
        if (type !== 'DELETE') applyBase(row);
    } else if (table === 'mensajes_novedad') {
        if (type === 'DELETE') state.mensajes.delete(old?.id);
        else { const m = normMsg(row); state.mensajes.set(m.id, m); }
        detectNewMessages(false);
    }
    state.lastSyncAt = Date.now();
    scheduleRender();
    if (table === 'novedades' && state.c2Tab === 'analitica' && isC2Visible()) refreshAnalyticsSoon();
}

function subscribeRealtime() {
    if (state.channel) sb.removeChannel(state.channel);
    const ch = sb.channel('varan-live');
    for (const table of ['unidades', 'novedades', 'areas_patrulla', 'ordenes', 'mensajes_novedad', 'puesto_mando']) {
        ch.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => applyChange(table, p.eventType, p.new, p.old));
    }
    ch.subscribe((status) => {
        state.realtime = status === 'SUBSCRIBED' ? 'live' : (navigator.onLine ? 'connecting' : 'offline');
        if (status === 'SUBSCRIBED') loadAll();
        renderConnection();
    });
    state.channel = ch;
}

function renderConnection() {
    const online = navigator.onLine;
    const st = !online ? 'offline' : state.realtime;
    const map = {
        live: ['● En vivo', 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/50'],
        connecting: ['● Reconectando', 'bg-amber-500/15 text-amber-200 border border-amber-500/50'],
        offline: ['● Sin conexión', 'bg-red-600/25 text-red-100 border border-red-500/60'],
    };
    const [txt, cls] = map[st] || map.connecting;
    const b = $('header-cloud-badge');
    b.textContent = txt;
    b.className = `chip font-mono uppercase shrink-0 ${cls}`;
    const age = state.lastSyncAt ? `Datos ${ago(state.lastSyncAt)}` : '';
    $('c2-sync-age').textContent = st === 'live' ? '' : age;
    $('cfg-cloud-status').textContent = `${txt.replace('● ', '')}${age ? ' · ' + age : ''}`;
}

// =====================================================================
// SESIÓN (Supabase Auth)
// =====================================================================
async function loadPerfil() {
    const { data, error } = await sb.rpc('mi_perfil');
    if (error) throw error;
    if (!data) throw new Error('Tu cuenta no tiene un perfil asignado. Contacta al Puesto de Mando C2.');
    if (!data.activo) throw new Error('Esta cuenta está suspendida. Contacta al Puesto de Mando C2.');
    lsSet(`varan_perfil_${data.id}`, data);
    return data;
}

async function handleLogin(e) {
    e.preventDefault();
    ensureAudio();
    const username = $('login-username').value.trim().toLowerCase();
    const password = $('login-password').value;
    const elegido = $('login-profile').value;
    const errBox = $('login-error-msg');
    const btn = $('btn-login-submit');
    errBox.classList.add('hidden');
    if (!CARGOS[elegido]) {
        errBox.textContent = 'Elige tu perfil.';
        errBox.classList.remove('hidden');
        $('login-profile').focus();
        return;
    }
    if (!username || !password) {
        errBox.textContent = 'Ingresa tu usuario y contraseña.';
        errBox.classList.remove('hidden');
        return;
    }
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Verificando…';
    try {
        const email = username.includes('@') ? username : `${username}@${CFG.AUTH_EMAIL_DOMAIN}`;
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error(/invalid/i.test(error.message) ? 'Usuario o contraseña incorrectos.' : error.message);
        state.session = data.session;
        const perfil = await loadPerfil();
        if (!puedeEntrarComo(perfil, elegido)) {
            throw new Error(`Tu cuenta no tiene el perfil «${CARGOS[elegido].label}». Ingresa como «${CARGOS[cargoOf(perfil)].label}».`);
        }
        lsSet('varan_login_perfil', elegido);
        $('login-password').value = '';
        if ((perfil.rol === 'c2') && 'Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {});
        }
        await enterWorkspace(perfil, $('login-dual-mode').checked, elegido);
    } catch (err) {
        if (state.session) await sb.auth.signOut().catch(() => {});
        state.session = null;
        errBox.textContent = errMsg(err);
        errBox.classList.remove('hidden');
        $('login-password').focus();
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Ingresar al Sistema';
    }
}

async function restoreSession() {
    const { data } = await sb.auth.getSession();
    if (!data.session) return false;
    state.session = data.session;
    let perfil = null;
    try {
        perfil = await loadPerfil();
    } catch (e) {
        // Sin red: usar el perfil cacheado para que el patrullero siga operando offline.
        perfil = !navigator.onLine ? lsGet(`varan_perfil_${data.session.user.id}`) : null;
        if (!perfil) {
            await sb.auth.signOut().catch(() => {});
            state.session = null;
            if (navigator.onLine) { $('login-error-msg').textContent = errMsg(e); $('login-error-msg').classList.remove('hidden'); }
            return false;
        }
    }
    const elegido = lsGet('varan_login_perfil', '');
    await enterWorkspace(perfil, lsGet('varan_dual', false), puedeEntrarComo(perfil, elegido) ? elegido : cargoOf(perfil));
    return true;
}

function handleSessionLost() {
    if (!state.session) return;
    toast('Tu sesión expiró o fue revocada. Ingresa nuevamente.', 'warning');
    logout(true);
}

async function logout(skipSignOut = false) {
    stopGPS(false);
    setSosAlarm(false);
    state.timers.forEach(clearInterval);
    state.timers = [];
    if (state.channel) { sb.removeChannel(state.channel); state.channel = null; }
    if (!skipSignOut) await sb.auth.signOut().catch(() => {});
    Object.assign(state, {
        session: null, perfil: null, entrada: null, mode: null, myUnitId: null, selectedReportId: null,
        units: new Map(), reports: new Map(), areas: new Map(), orders: new Map(), ocultas: new Set(),
        users: [], trails: new Map(), knownSos: new Set(), knownOrders: new Set(), an: { preset: '30d', data: null, loading: false },
    });
    while (modalStack.length) closeModal();
    document.body.className = 'min-h-screen flex flex-col';
    $('entry-screen').hidden = false;
    $('entry-screen').classList.remove('hidden');
    $('app-header').hidden = true;
    $('workspace-main').hidden = true;
    $('sos-global-banner').hidden = true;
    $('login-username').focus();
}

async function enterWorkspace(perfil, dual, entrada = cargoOf(perfil)) {
    state.perfil = perfil;
    state.entrada = entrada;
    const rol = perfil.rol;
    state.mode = rol === 'patrullero' ? 'mobile' : rol === 'ejecutivo' ? 'ejecutivo' : (dual ? 'split' : 'c2');
    lsSet('varan_dual', rol === 'c2' && !!dual);
    document.body.classList.remove('role-c2', 'role-ejecutivo', 'role-mobile');
    document.body.classList.add(rol === 'c2' ? 'role-c2' : rol === 'ejecutivo' ? 'role-ejecutivo' : 'role-mobile');

    $('entry-screen').hidden = true;
    $('app-header').hidden = false;
    $('workspace-main').hidden = false;
    $('header-brand-title').textContent = CFG.BRAND;
    $('cfg-server').textContent = CFG.SUPABASE_URL;

    const c2Panel = $('panel-c2-view');
    const mob = $('panel-mobile-view');
    const nav = $('c2-top-nav');
    const who = ` • ${perfil.nombre}`;
    $('btn-export-csv').hidden = rol === 'patrullero';
    $('exec-mode-badge').hidden = rol !== 'ejecutivo';
    $('cfg-users-section').hidden = !isAdmin();
    const cargoLabel = CARGOS[entrada]?.label || ROLES[rol]?.label || '';

    if (state.mode === 'c2') {
        c2Panel.hidden = false; nav.hidden = false; mob.hidden = true;
        $('header-role-subtitle').textContent = `${cargoLabel}${who}`;
        switchC2Tab('tactica');
    } else if (state.mode === 'ejecutivo') {
        c2Panel.hidden = false; nav.hidden = true; mob.hidden = true;
        $('header-role-subtitle').textContent = `${cargoLabel}${who}`;
        switchC2Tab('analitica');
    } else if (state.mode === 'mobile') {
        c2Panel.hidden = true; mob.hidden = false;
        mob.classList.remove('2xl:w-[440px]');
        $('header-role-subtitle').textContent = `${cargoLabel}${who}`;
    } else {
        c2Panel.hidden = false; nav.hidden = false; mob.hidden = false;
        mob.classList.add('2xl:w-[440px]');
        $('header-role-subtitle').textContent = `${cargoLabel} · Vista dual${who}`;
        switchC2Tab('tactica');
    }

    if (state.mode === 'mobile' || state.mode === 'split') {
        prefillShiftForm();
        switchMobileTab('config');
    }

    state.timers.push(setInterval(() => { renderConnection(); scheduleRender(); }, 15000));
    state.timers.push(setInterval(() => { if (document.visibilityState === 'visible') loadAll(); }, 60000));
    state.timers.push(setInterval(flushOutbox, 15000));
    state.timers.push(setInterval(() => {
        if (document.visibilityState === 'visible' && state.c2Tab === 'analitica' && isC2Visible()) loadAnalytics();
    }, 60000));

    subscribeRealtime();
    await loadAll();
    if (rol === 'c2') loadUsers();
    resumeShiftIfAny();
    flushOutbox();
    renderConnection();
}

// =====================================================================
// RENDER GENERAL
// =====================================================================
let renderQueued = false;
function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
        renderQueued = false;
        renderAll();
    });
}
const isC2Visible = () => state.mode === 'c2' || state.mode === 'split' || state.mode === 'ejecutivo';
const isMobVisible = () => state.mode === 'mobile' || state.mode === 'split';
const isCommand = () => state.mode === 'c2' || state.mode === 'split';

function renderAll() {
    if (!state.session) return;
    if (isCommand()) {
        renderC2KPIs();
        renderC2Units();
        renderC2AreasSidebar();
        renderC2Reports();
        if (state.c2Tab === 'ordenes') renderC2Ordenes();
        renderSosBanner();
        renderC2Map();
        if (state.selectedReportId && !$('c2-report-modal').hidden) renderReportModal();
    }
    if (state.mode === 'ejecutivo' || (isCommand() && state.c2Tab === 'analitica')) renderUnitsSummary();
    if (isMobVisible()) {
        renderMobileHUD();
        renderMobileOrdenes();
        renderMobileMap();
        renderMobileSosStatus();
        if (state.chatNovedadId && !$('mob-chat-modal').hidden) renderMobileChat();
    }
}

function unitSignal(u) {
    if (!u.last_seen) return { level: 'lost', label: 'Sin señal' };
    const age = Date.now() - new Date(u.last_seen).getTime();
    if (age > LOST_MS) return { level: 'lost', label: `Sin señal (${ago(u.last_seen)})` };
    // Conectada pero sin coordenadas: el teléfono no ha entregado posición (permiso o señal).
    if (u.lat === null || u.lng === null) return { level: 'stale', label: `Sin posición GPS · activa ${ago(u.last_seen)}` };
    if (age > STALE_MS) return { level: 'stale', label: `GPS ${ago(u.last_seen)}` };
    return { level: 'ok', label: `GPS ${ago(u.last_seen)}` };
}
const activeUnits = () => [...state.units.values()].filter((u) => u.estado !== 'FUERA_SERVICIO');
const visibleReports = () => [...state.reports.values()].filter((r) => !state.ocultas.has(r.id));
const unattendedSos = () => [...state.reports.values()].filter((r) => r.categoria === 'SOS' && r.estado_c2 !== 'CERRADA' && !r.atendido_at);

function renderC2KPIs() {
    const act = activeUnits();
    const conSenal = act.filter((u) => unitSignal(u).level !== 'lost');
    $('kpi-unidades').textContent = conSenal.length;
    $('kpi-dotacion').textContent = `${conSenal.reduce((a, u) => a + (u.dotacion || 1), 0)} ef.`;
    $('c2-units-signal').textContent = act.length > conSenal.length ? `${act.length - conSenal.length} sin señal` : 'En vivo';
    const open = visibleReports().filter((r) => r.estado_c2 !== 'CERRADA');
    $('kpi-abiertas').textContent = open.length;
    const sos = open.filter((r) => r.categoria === 'SOS').length;
    const b = $('kpi-sos-badge');
    b.textContent = `${sos} SOS`;
    b.className = sos ? 'chip font-mono bg-red-600 text-white' : 'chip font-mono bg-slate-800 text-slate-300';
}

function renderC2Units() {
    const box = $('c2-units-list');
    const units = [...state.units.values()].sort((a, b) => estadoUni(b.estado).disponible === 3 ? 1 : a.id.localeCompare(b.id));
    if (!units.length) {
        box.innerHTML = '<li class="text-center py-8 text-sm text-slate-300">Sin patrullas conectadas.<br><span class="text-xs">Aparecerán aquí al iniciar turno en terreno.</span></li>';
        return;
    }
    box.innerHTML = units.map((u) => {
        const st = estadoUni(u.estado);
        const tp = tipo(u.tipo);
        const sig = unitSignal(u);
        const hasTask = u.tarea_tipo && u.tarea_tipo !== SIN_ORDEN;
        const sos = u.estado === 'SOS';
        return `
        <li class="p-2.5 rounded-xl border ${sos ? 'bg-red-950/60 border-red-500' : 'bg-tactical-card border-tactical-border'} ${sig.level === 'lost' ? 'opacity-60' : ''} space-y-1.5">
            <div class="flex items-center justify-between gap-1">
                <button type="button" data-action="focus-unit" data-id="${esc(u.id)}" class="flex items-center gap-1.5 text-left min-w-0 hover:underline">
                    <span class="w-2.5 h-2.5 rounded-full ${st.dot} shrink-0" aria-hidden="true"></span>
                    <span class="font-extrabold text-sm text-white truncate">${esc(u.id)}</span>
                    <span class="text-xs text-slate-300 truncate">• ${esc(u.operador)}</span>
                </button>
                <span class="text-xs font-mono font-bold ${st.text} shrink-0">${esc(st.label)}</span>
            </div>
            <div class="flex items-center justify-between text-xs text-slate-200 bg-slate-950/50 px-2 py-1 rounded-lg">
                <span><i class="fa-solid ${tp.icon} mr-1" style="color:${tp.color}" aria-hidden="true"></i>${esc(tp.label)} · ${u.dotacion} ef.</span>
                <span class="${sig.level === 'ok' ? 'text-emerald-300' : sig.level === 'stale' ? 'text-amber-300' : 'text-red-300'} font-mono">${esc(sig.label)}</span>
            </div>
            <div class="text-xs text-slate-300 truncate"><strong class="text-blue-200">Tarea:</strong> ${esc(u.tarea_tipo)}${u.tarea_detalle ? ' — ' + esc(u.tarea_detalle) : ''}</div>
            <div class="flex items-center pt-1 gap-1.5">
                <button type="button" data-action="open-task" data-id="${esc(u.id)}" class="btn flex-1 py-1 text-xs bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/50 text-blue-100">Asignar orden</button>
                ${hasTask ? `<button type="button" data-action="cancel-order" data-id="${esc(u.id)}" class="btn-warn py-1 text-xs">Cancelar</button>` : ''}
                <button type="button" data-action="delete-unit" data-id="${esc(u.id)}" class="btn-danger btn-icon py-1 text-xs" aria-label="Eliminar patrulla ${esc(u.id)}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
            </div>
        </li>`;
    }).join('');
}

function renderC2AreasSidebar() {
    const areas = [...state.areas.values()];
    $('c2-areas-count').textContent = areas.length;
    $('c2-areas-sidebar').innerHTML = areas.length ? areas.map((a) => `
        <li class="flex items-center justify-between gap-2 bg-tactical-card px-2 py-1.5 rounded-lg border border-tactical-border text-sm">
            <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-3 h-3 rounded-sm shrink-0" style="background:${safeColor(a.color)}" aria-hidden="true"></span>
                <span class="font-bold text-slate-100 truncate">${esc(a.nombre)}</span>
                ${a.unidades.length ? `<span class="text-xs font-mono text-blue-200 truncate">(${esc(a.unidades.join(', '))})</span>` : ''}
            </div>
            <div class="flex items-center shrink-0">
                <button type="button" data-action="assign-area" data-id="${esc(a.id)}" class="btn-icon text-emerald-300 hover:text-emerald-200 py-1" aria-label="Asignar patrullas al área ${esc(a.nombre)}">
                    <i class="fa-solid fa-user-plus text-xs" aria-hidden="true"></i>
                </button>
                <button type="button" data-action="delete-area" data-id="${esc(a.id)}" class="btn-icon text-red-300 hover:text-red-200 py-1" aria-label="Eliminar área ${esc(a.nombre)}">
                    <i class="fa-solid fa-trash text-xs" aria-hidden="true"></i>
                </button>
            </div>
        </li>`).join('') : '<li class="text-sm text-slate-300 text-center py-2">Sin áreas dibujadas.</li>';
}

function reportSortKey(r) {
    if (r.categoria === 'SOS' && r.estado_c2 !== 'CERRADA') return r.atendido_at ? 1 : 0;
    return 2;
}
function renderC2Reports() {
    let list = visibleReports();
    const f = state.reportFilter;
    if (f === 'ABIERTAS') list = list.filter((r) => r.estado_c2 !== 'CERRADA');
    else if (f === 'CRITICAS') list = list.filter((r) => r.criticidad === 'CRITICA' || r.criticidad === 'ALTA');
    else if (f === 'CERRADAS') list = list.filter((r) => r.estado_c2 === 'CERRADA');
    list.sort((a, b) => reportSortKey(a) - reportSortKey(b) || new Date(b.creado_at) - new Date(a.creado_at));
    $('c2-total-reports').textContent = list.length;
    const box = $('c2-reports-list');
    if (!list.length) {
        box.innerHTML = '<li class="text-center py-8 text-sm text-slate-300">Sin novedades en este filtro.</li>';
        return;
    }
    box.innerHTML = list.map((r) => {
        const c = cat(r.categoria);
        const st = estadoRep(r.estado_c2);
        const sosOpen = r.categoria === 'SOS' && r.estado_c2 !== 'CERRADA';
        const nMsg = msgsFor(r.id).length;
        const nNew = unreadFrom(r.id, 'patrullero');
        const msgChip = nMsg ? `<span class="chip shrink-0 ${nNew ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-200'}" title="Mensajes con la patrulla"><i class="fa-solid fa-comment" aria-hidden="true"></i>${nNew ? `${nNew} nuevo${nNew > 1 ? 's' : ''}` : nMsg}<span class="sr-only"> mensajes</span></span>` : '';
        return `
        <li class="p-3 rounded-xl border ${sosOpen ? 'bg-red-950/60 border-red-500' : 'bg-tactical-card border-tactical-border'} space-y-1.5">
            <div class="flex items-center justify-between gap-1">
                <span class="chip uppercase ${c.badge}"><i class="fa-solid ${c.icon}" aria-hidden="true"></i>${esc(c.label)}</span>
                <span class="text-xs font-mono tabular text-slate-300">${r.folio ? '#' + esc(r.folio) + ' · ' : ''}${esc(time(r.creado_at))}</span>
            </div>
            ${r.subtipo ? `<div class="text-sm font-bold text-amber-200 truncate">${esc(r.subtipo)}</div>` : ''}
            <p class="text-sm text-slate-100 line-clamp-2">${esc(r.descripcion || 'Sin descripción')}</p>
            ${r.direccion ? `<p class="text-xs text-slate-300 truncate"><i class="fa-solid fa-location-dot mr-1" aria-hidden="true"></i>${esc(r.direccion)}</p>` : ''}
            <div class="flex items-center justify-between text-xs font-mono text-slate-300 pt-1 border-t border-slate-800/80">
                <span>${esc(r.unidad_id)}${r.unidad_asignada ? ' → ' + esc(r.unidad_asignada) : ''}</span>
                <span class="${st.text} font-bold">${esc(st.label)}${sosOpen && r.atendido_at ? ' · atendido' : ''}</span>
            </div>
            <div class="flex items-center gap-1.5 pt-1">
                <button type="button" data-action="open-report" data-id="${esc(r.id)}" class="btn flex-1 py-1 text-xs bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/50 text-blue-100">Abrir / Despachar</button>
                ${msgChip}
                ${r.unidad_asignada ? `<button type="button" data-action="cancel-dispatch" data-id="${esc(r.id)}" class="btn-warn btn-icon py-1 text-xs" aria-label="Cancelar despacho"><i class="fa-solid fa-ban" aria-hidden="true"></i></button>` : ''}
            </div>
        </li>`;
    }).join('');
}

function latestOrderFor(unitId) {
    return [...state.orders.values()].filter((o) => o.unidad_id === unitId)
        .sort((a, b) => new Date(b.emitida_at) - new Date(a.emitida_at))[0] || null;
}
function orderStatusChips(o) {
    if (!o) return '<span class="chip bg-slate-800 text-slate-300">Sin órdenes recientes</span>';
    const chips = [`<span class="chip bg-slate-800 text-slate-200">Emitida ${esc(time(o.emitida_at))}</span>`];
    if (o.estado === 'CANCELADA') chips.push(`<span class="chip bg-slate-700 text-slate-200">Cancelada ${esc(time(o.cancelada_at))}</span>`);
    else if (o.leida_at) chips.push(`<span class="chip bg-emerald-600/30 text-emerald-100">Leída ${esc(time(o.leida_at))}</span>`);
    else chips.push('<span class="chip bg-amber-500/30 text-amber-100">Sin leer</span>');
    if (o.estado === 'CUMPLIDA') chips.push(`<span class="chip bg-lime-600/30 text-lime-100">Cumplida ${esc(time(o.cumplida_at))}</span>`);
    return chips.join(' ');
}
function renderC2Ordenes() {
    const units = [...state.units.values()];
    $('c2-ordenes-units-list').innerHTML = units.length ? units.map((u) => {
        const hasTask = u.tarea_tipo && u.tarea_tipo !== SIN_ORDEN;
        const o = latestOrderFor(u.id);
        return `
        <li class="p-3 rounded-xl bg-tactical-card border border-tactical-border space-y-2 text-sm">
            <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                    <div class="font-extrabold text-white">${esc(u.id)} • ${esc(u.operador)}</div>
                    <div class="text-sm text-blue-200">${esc(u.tarea_tipo)}</div>
                    ${u.tarea_detalle ? `<div class="text-xs text-slate-300">${esc(u.tarea_detalle)}</div>` : ''}
                </div>
                <div class="flex gap-1.5">
                    <button type="button" data-action="open-task" data-id="${esc(u.id)}" class="btn-primary py-1.5">Asignar</button>
                    ${hasTask ? `<button type="button" data-action="cancel-order" data-id="${esc(u.id)}" class="btn-warn py-1.5">Cancelar orden</button>` : ''}
                </div>
            </div>
            <div class="flex flex-wrap gap-1.5 text-xs" aria-label="Estado de la última orden">${orderStatusChips(o)}</div>
        </li>`;
    }).join('') : '<li class="text-sm text-slate-300 py-4 text-center">No hay patrullas activas.</li>';

    const areas = [...state.areas.values()];
    $('c2-ordenes-areas-list').innerHTML = areas.length ? areas.map((a) => `
        <li class="p-3 rounded-xl bg-tactical-card border border-tactical-border flex items-center justify-between gap-2 text-sm">
            <div class="flex items-center gap-2">
                <span class="w-3.5 h-3.5 rounded" style="background:${safeColor(a.color)}" aria-hidden="true"></span>
                <div>
                    <div class="font-extrabold text-white">${esc(a.nombre)}</div>
                    <div class="text-xs text-slate-300">Asignada a: <strong class="text-emerald-200">${esc(areaUnitsLabel(a))}</strong></div>
                </div>
            </div>
            <div class="flex gap-1.5 shrink-0">
                <button type="button" data-action="assign-area" data-id="${esc(a.id)}" class="btn-success py-1.5"><i class="fa-solid fa-user-plus" aria-hidden="true"></i> Asignar</button>
                <button type="button" data-action="delete-area" data-id="${esc(a.id)}" class="btn-danger py-1.5"><i class="fa-solid fa-trash" aria-hidden="true"></i> Eliminar</button>
            </div>
        </li>`).join('') : '<li class="text-sm text-slate-300 py-4 text-center">No hay áreas de patrulla creadas.</li>';
}

// ---------------------------------------------------------------------
// S.O.S. en el Puesto de Mando: banner múltiple, alarma, notificación
// ---------------------------------------------------------------------
function renderSosBanner() {
    const list = unattendedSos().sort((a, b) => new Date(a.creado_at) - new Date(b.creado_at));
    const banner = $('sos-global-banner');
    for (const r of list) {
        if (!state.knownSos.has(r.id)) {
            state.knownSos.add(r.id);
            notify(`S.O.S. ${r.unidad_id}`, `${r.operador} solicita apoyo inmediato`, r.id);
            announce(`Alerta S.O.S. de ${r.unidad_id}`);
        }
    }
    if (!list.length) {
        banner.hidden = true;
        setSosAlarm(false);
        return;
    }
    banner.hidden = false;
    const first = list[0];
    $('sos-banner-title').textContent = list.length === 1
        ? `S.O.S. sin atender: ${first.unidad_id} (${first.operador})`
        : `${list.length} alertas S.O.S. sin atender`;
    $('sos-banner-desc').textContent = list.map((r) => `${r.unidad_id} ${ago(r.creado_at)}${r.lat !== null ? ` · ${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}` : ''}`).join('  |  ');
    $('sos-banner-actions').innerHTML = list.slice(0, 4).map((r) => `
        <button type="button" data-action="sos-attend" data-id="${esc(r.id)}" class="btn bg-white text-red-800 hover:bg-red-50 uppercase">
            <i class="fa-solid fa-crosshairs" aria-hidden="true"></i> Atender ${esc(r.unidad_id)}
        </button>`).join('');
    setSosAlarm(true, first.unidad_id);
}

async function attendSos(id) {
    ensureAudio();
    const { error } = await sb.rpc('atender_sos', { p_id: id });
    if (error) { toast(`No se pudo registrar la atención: ${errMsg(error)}`, 'error'); return; }
    const r = state.reports.get(id);
    if (r) r.atendido_at = new Date().toISOString();
    scheduleRender();
    openReport(id);
}

// =====================================================================
// MAPAS (Leaflet + teselas OpenStreetMap, sin llave de API)
// =====================================================================
// El modo noche oscurece las mismas teselas con un filtro CSS (.tiles-dark).
const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
function makeTiles(dark) {
    return L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19, className: dark ? 'tiles-dark' : '' });
}

const maps = {
    c2: null, c2Tiles: null, c2Dark: true, units: new Map(), unitSig: new Map(), trails: new Map(),
    reportsLayer: null, reports: new Map(), reportSig: new Map(), areas: new Map(), areaSig: new Map(),
    heat: null, showHeat: false, showTrails: true, draw: { on: false, points: [], layer: null }, baseMarkers: [],
    mob: null, mobMarker: null, mobAccuracy: null, mobAreas: null, mobFollow: true,
    an: null, anTiles: null, anDark: true, anHeat: null,
};

function initC2Map() {
    if (maps.c2 || typeof L === 'undefined') return;
    maps.c2 = L.map('c2-map', { center: [state.base.lat, state.base.lng], zoom: 14, preferCanvas: false });
    maps.c2Tiles = makeTiles(true).addTo(maps.c2);
    maps.reportsLayer = L.markerClusterGroup({
        maxClusterRadius: 45, showCoverageOnHover: false,
        iconCreateFunction: (c) => L.divIcon({ html: `<div>${c.getChildCount()}</div>`, className: 'marker-cluster-custom', iconSize: [40, 40] }),
    }).addTo(maps.c2);
    maps.draw.layer = L.layerGroup().addTo(maps.c2);
    addBaseMarker(maps.c2);
    maps.c2.on('mousemove', (e) => { $('c2-cursor-coords').textContent = `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`; });
    maps.c2.on('click', (e) => { if (maps.draw.on) addDrawPoint(e.latlng); });
}

// Ícono del Puesto de Mando (tabla puesto_mando, editable por el C2)
function basePopupHtml() {
    const b = state.base;
    return `<div class="text-sm space-y-1.5"><div class="font-extrabold text-white">${esc(b.nombre)}</div>
        <div class="text-xs font-mono text-slate-300">${b.lat.toFixed(5)}, ${b.lng.toFixed(5)}</div>
        ${isCommand() ? '<button type="button" data-action="base-edit" class="btn-ghost py-1 text-xs">Cambiar ubicación</button>' : ''}</div>`;
}
function addBaseMarker(map) {
    const icon = L.divIcon({
        html: `<div class="flex flex-col items-center">
            <div class="w-10 h-10 rounded-lg bg-amber-400 border-2 border-white shadow-lg flex items-center justify-center"><i class="fa-solid fa-tower-broadcast text-slate-950 text-lg" aria-hidden="true"></i></div>
            <div class="mt-0.5 px-1.5 rounded bg-slate-950/90 border border-amber-400 text-xs font-mono font-bold text-amber-200 whitespace-nowrap">C2</div>
        </div>`,
        className: 'bg-transparent border-0', iconSize: [48, 60], iconAnchor: [24, 22],
    });
    const m = L.marker([state.base.lat, state.base.lng], { icon, title: state.base.nombre, keyboard: true, zIndexOffset: 800 })
        .bindPopup(basePopupHtml).addTo(map);
    maps.baseMarkers.push(m);
    return m;
}
function updateBaseMarkers() {
    for (const m of maps.baseMarkers) {
        m.setLatLng([state.base.lat, state.base.lng]);
        m.options.title = state.base.nombre;
        m.getElement()?.setAttribute('title', state.base.nombre);
        if (m.isPopupOpen()) m.setPopupContent(basePopupHtml());
    }
}
function applyBase(row) {
    const lat = num(row?.lat);
    const lng = num(row?.lng);
    if (lat === null || lng === null) return;
    state.base = { lat, lng, nombre: row.nombre || CFG.BASE_NOMBRE || 'Puesto de Mando C2' };
    updateBaseMarkers();
    if (state.c2Tab === 'config' && !$('base-form').contains(document.activeElement)) fillBaseForm();
}
function fillBaseForm() {
    $('base-nombre').value = state.base.nombre;
    $('base-lat').value = state.base.lat.toFixed(6);
    $('base-lng').value = state.base.lng.toFixed(6);
}
// Acepta "-33.0245", "-33,0245" y "lat, lng" pegado en el campo latitud.
const parseDeg = (v) => { const t = String(v).trim().replace(',', '.'); return t === '' || !/^-?\d+(\.\d+)?$/.test(t) ? null : Number(t); };
function readBaseForm() {
    const rawLat = $('base-lat').value.trim();
    if (!$('base-lng').value.trim()) {
        const pair = parsePair(rawLat); // "latitud, longitud" pegado en un solo campo
        if (pair) { $('base-lat').value = pair[0]; $('base-lng').value = pair[1]; }
    }
    const lat = parseDeg($('base-lat').value);
    const lng = parseDeg($('base-lng').value);
    if (lat === null || lat < -90 || lat > 90) return { error: 'Latitud inválida: use grados decimales entre −90 y 90 (ej. -33.0245).', field: 'base-lat' };
    if (lng === null || lng < -180 || lng > 180) return { error: 'Longitud inválida: use grados decimales entre −180 y 180 (ej. -71.5518).', field: 'base-lng' };
    return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), nombre: $('base-nombre').value.trim().slice(0, 80) };
}
async function saveBase(e) {
    e.preventDefault();
    const v = readBaseForm();
    if (v.error) { toast(v.error, 'warning'); $(v.field).focus(); return; }
    const btn = $('base-form').querySelector('button[type="submit"]');
    btn.disabled = true;
    const res = await rpc('fijar_puesto_mando', { p_lat: v.lat, p_lng: v.lng, p_nombre: v.nombre || null });
    btn.disabled = false;
    if (!res.ok) return;
    applyBase(res.data || v);
    fillBaseForm();
    toast(`Ubicación del Puesto de Mando actualizada: ${state.base.lat.toFixed(5)}, ${state.base.lng.toFixed(5)}.`, 'success');
}
function baseLocate() {
    if (!('geolocation' in navigator)) { toast('Este navegador no entrega ubicación.', 'warning'); return; }
    toast('Obteniendo ubicación actual…', 'info');
    navigator.geolocation.getCurrentPosition((p) => {
        $('base-lat').value = p.coords.latitude.toFixed(6);
        $('base-lng').value = p.coords.longitude.toFixed(6);
        toast(`Ubicación obtenida (±${Math.round(p.coords.accuracy)} m). Revise y pulse «Guardar ubicación».`, 'info');
    }, (err) => toast(`No se pudo obtener la ubicación: ${err.message}`, 'warning'), { enableHighAccuracy: true, timeout: 15000 });
}
function baseShow() {
    const v = readBaseForm();
    if (v.error) { toast(v.error, 'warning'); $(v.field).focus(); return; }
    switchC2Tab('tactica');
    setTimeout(() => {
        maps.c2?.setView([v.lat, v.lng], 16);
        if (maps.draw.layer) {
            maps.draw.layer.clearLayers();
            L.circleMarker([v.lat, v.lng], { radius: 10, color: '#F59E0B', weight: 3, fillOpacity: 0.3 }).addTo(maps.draw.layer)
                .bindTooltip('Ubicación ingresada (sin guardar)', { permanent: true, direction: 'top' });
            setTimeout(() => { if (!maps.draw.on) maps.draw.layer.clearLayers(); }, 8000);
        }
    }, 60);
}
function baseEdit() {
    maps.c2?.closePopup();
    switchC2Tab('config');
    setTimeout(() => $('base-lat').focus(), 60);
}

function unitIconHtml(u) {
    const tp = tipo(u.tipo);
    const sos = u.estado === 'SOS';
    const sig = unitSignal(u);
    const color = sos ? '#EF4444' : sig.level === 'lost' ? '#64748B' : tp.color;
    const moving = u.rumbo !== null && u.velocidad > 3 && sig.level === 'ok';
    return `
    <div class="relative w-10 h-10" style="opacity:${sig.level === 'ok' ? 1 : sig.level === 'stale' ? 0.7 : 0.45}">
        <div class="absolute inset-0 rounded-full border-2 border-white shadow-lg flex items-center justify-center ${sos ? 'sos-pulse' : ''}" style="background:${color}">
            <i class="fa-solid ${tp.icon} text-white text-sm" aria-hidden="true"></i>
        </div>
        ${moving ? `<i class="fa-solid fa-location-arrow absolute text-white text-xs" style="top:-10px;left:50%;transform:translateX(-50%) rotate(${Math.round(u.rumbo - 45)}deg);text-shadow:0 0 3px #000" aria-hidden="true"></i>` : ''}
        <span class="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 rounded bg-slate-950/90 text-white font-mono text-xs font-bold border border-slate-600">${esc(u.id)}</span>
    </div>`;
}
function unitPopupHtml(u) {
    const st = estadoUni(u.estado);
    const tp = tipo(u.tipo);
    return `<div class="text-sm space-y-1 min-w-[180px]">
        <div class="font-extrabold text-white">${esc(u.id)} • ${esc(u.operador)}</div>
        <div class="font-bold ${st.text}">${esc(st.label)}</div>
        <div class="text-xs text-slate-200">${esc(tp.label)} • ${u.dotacion} efectivo(s) • ${Math.round(u.velocidad)} km/h</div>
        <div class="text-xs text-slate-300">${esc(unitSignal(u).label)}${u.gps_precision ? ` • ±${Math.round(u.gps_precision)} m` : ''}</div>
        <div class="text-xs text-blue-200">Orden: ${esc(u.tarea_tipo)}</div>
    </div>`;
}
function reportIcon(r) {
    const c = cat(r.categoria);
    const sos = r.categoria === 'SOS';
    return L.divIcon({
        html: `<div class="relative w-7 h-9 ${sos ? 'sos-pulse rounded-full' : ''}">
            <i class="fa-solid fa-location-pin text-4xl absolute inset-0" style="color:${c.color};text-shadow:0 2px 4px rgba(0,0,0,.7)" aria-hidden="true"></i>
            <i class="fa-solid ${c.icon} absolute text-white text-xs" style="top:8px;left:50%;transform:translateX(-50%)" aria-hidden="true"></i>
        </div>`,
        className: 'bg-transparent border-0', iconSize: [28, 36], iconAnchor: [14, 36],
    });
}

function renderC2Map() {
    if (!maps.c2 || state.c2Tab !== 'tactica') return;
    // Unidades: actualizar en sitio (no se cierran popups ni parpadean)
    const ids = new Set();
    for (const u of state.units.values()) {
        if (u.lat === null || u.lng === null) continue;
        ids.add(u.id);
        const html = unitIconHtml(u);
        const sig = html;
        let m = maps.units.get(u.id);
        if (!m) {
            m = L.marker([u.lat, u.lng], {
                icon: L.divIcon({ html, className: 'bg-transparent border-0', iconSize: [40, 40], iconAnchor: [20, 20] }),
                keyboard: true, title: `${u.id} ${u.operador}`, zIndexOffset: u.estado === 'SOS' ? 1000 : 500,
            }).bindPopup(unitPopupHtml(u)).addTo(maps.c2);
            maps.units.set(u.id, m);
        } else {
            m.setLatLng([u.lat, u.lng]);
            if (maps.unitSig.get(u.id) !== sig) m.setIcon(L.divIcon({ html, className: 'bg-transparent border-0', iconSize: [40, 40], iconAnchor: [20, 20] }));
            m.setPopupContent(unitPopupHtml(u));
        }
        maps.unitSig.set(u.id, sig);
        const trail = state.trails.get(u.id) || [];
        let pl = maps.trails.get(u.id);
        if (maps.showTrails && trail.length > 1) {
            if (!pl) { pl = L.polyline(trail, { color: tipo(u.tipo).color, weight: 3, opacity: 0.6, dashArray: '4,6' }).addTo(maps.c2); maps.trails.set(u.id, pl); }
            else pl.setLatLngs(trail);
        } else if (pl) { maps.c2.removeLayer(pl); maps.trails.delete(u.id); }
    }
    for (const [id, m] of maps.units) if (!ids.has(id)) { maps.c2.removeLayer(m); maps.units.delete(id); maps.unitSig.delete(id); }
    for (const [id, pl] of maps.trails) if (!ids.has(id)) { maps.c2.removeLayer(pl); maps.trails.delete(id); }

    // Novedades abiertas: agrupadas (cluster), diff por firma
    const rIds = new Set();
    for (const r of visibleReports()) {
        if (r.estado_c2 === 'CERRADA' || r.lat === null || r.lng === null) continue;
        rIds.add(r.id);
        const sig = `${r.categoria}|${r.lat}|${r.lng}`;
        if (maps.reportSig.get(r.id) === sig) continue;
        const old = maps.reports.get(r.id);
        if (old) maps.reportsLayer.removeLayer(old);
        const m = L.marker([r.lat, r.lng], { icon: reportIcon(r), title: `${cat(r.categoria).label}: ${r.subtipo || r.descripcion}`, keyboard: true });
        m.on('click', () => openReport(r.id));
        maps.reportsLayer.addLayer(m);
        maps.reports.set(r.id, m);
        maps.reportSig.set(r.id, sig);
    }
    for (const [id, m] of maps.reports) if (!rIds.has(id)) { maps.reportsLayer.removeLayer(m); maps.reports.delete(id); maps.reportSig.delete(id); }

    // Áreas
    const aIds = new Set();
    for (const a of state.areas.values()) {
        if (a.coords.length < 3) continue;
        aIds.add(a.id);
        const sig = JSON.stringify([a.coords, a.color, a.nombre, a.unidades]);
        if (maps.areaSig.get(a.id) === sig) continue;
        const old = maps.areas.get(a.id);
        if (old) maps.c2.removeLayer(old);
        const poly = L.polygon(a.coords, { color: safeColor(a.color), weight: 2, dashArray: '5,5', fillColor: safeColor(a.color), fillOpacity: 0.14 }).addTo(maps.c2);
        poly.bindPopup(`<div class="text-sm space-y-1.5">
            <div class="font-extrabold text-white">${esc(a.nombre)}</div>
            <div class="text-xs text-slate-200">Asignada: <strong>${esc(areaUnitsLabel(a))}</strong></div>
            <div class="flex gap-1.5">
                <button type="button" data-action="assign-area" data-id="${esc(a.id)}" class="btn-success py-1 text-xs">Asignar patrullas</button>
                <button type="button" data-action="delete-area" data-id="${esc(a.id)}" class="btn-danger py-1 text-xs">Eliminar área</button>
            </div>
        </div>`);
        maps.areas.set(a.id, poly);
        maps.areaSig.set(a.id, sig);
    }
    for (const [id, p] of maps.areas) if (!aIds.has(id)) { maps.c2.removeLayer(p); maps.areas.delete(id); maps.areaSig.delete(id); }

    // Capa de calor opcional (densidad de novedades visibles)
    const sz = maps.c2.getSize();
    if (maps.showHeat && typeof L.heatLayer === 'function' && sz.x > 0 && sz.y > 0) {
        const pts = visibleReports().filter((r) => r.lat !== null).map((r) => [r.lat, r.lng, 0.8]);
        if (!maps.heat) maps.heat = L.heatLayer(pts, { radius: 28, blur: 20, maxZoom: 17 }).addTo(maps.c2);
        else maps.heat.setLatLngs(pts);
    } else if (maps.heat) { maps.c2.removeLayer(maps.heat); maps.heat = null; }
}

function fitC2() {
    if (!maps.c2) return;
    const pts = [
        ...[...state.units.values()].filter((u) => u.lat !== null).map((u) => [u.lat, u.lng]),
        ...visibleReports().filter((r) => r.estado_c2 !== 'CERRADA' && r.lat !== null).map((r) => [r.lat, r.lng]),
    ];
    if (pts.length) maps.c2.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 16 });
    else maps.c2.setView([state.base.lat, state.base.lng], 14);
}

function toggleC2Theme(btn) {
    maps.c2Dark = !maps.c2Dark;
    maps.c2.removeLayer(maps.c2Tiles);
    maps.c2Tiles = makeTiles(maps.c2Dark).addTo(maps.c2);
    maps.c2Tiles.bringToBack();
    btn.setAttribute('aria-pressed', String(maps.c2Dark));
    btn.innerHTML = maps.c2Dark
        ? '<i class="fa-solid fa-moon text-blue-300" aria-hidden="true"></i> <span>Noche</span>'
        : '<i class="fa-solid fa-sun text-amber-300" aria-hidden="true"></i> <span>Día</span>';
    if (maps.mob) {
        maps.mob.eachLayer((l) => { if (l instanceof L.TileLayer) maps.mob.removeLayer(l); });
        makeTiles(maps.c2Dark).addTo(maps.mob).bringToBack();
    }
}

// Dibujo de áreas
function drawStart() {
    if (state.c2Tab !== 'tactica') switchC2Tab('tactica');
    maps.draw.on = true;
    maps.draw.points = [];
    maps.draw.layer.clearLayers();
    $('draw-points-count').textContent = '0';
    $('draw-area-controls').hidden = false;
    toast('Toca el mapa para marcar los vértices del área.', 'info');
}
function addDrawPoint(ll) {
    maps.draw.points.push([Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))]);
    redrawDraft();
}
function redrawDraft() {
    const pts = maps.draw.points;
    $('draw-points-count').textContent = pts.length;
    maps.draw.layer.clearLayers();
    pts.forEach((p) => L.circleMarker(p, { radius: 5, color: '#10B981', fillOpacity: 1 }).addTo(maps.draw.layer));
    if (pts.length >= 2) L.polygon(pts, { color: '#10B981', dashArray: '4,4' }).addTo(maps.draw.layer);
}
function drawCancel() {
    maps.draw.on = false;
    maps.draw.points = [];
    if (maps.draw.layer) maps.draw.layer.clearLayers();
    $('draw-area-controls').hidden = true;
}
function drawFinish() {
    if (maps.draw.points.length < 3) { toast('Marca al menos 3 puntos para formar un área.', 'warning'); return; }
    maps.draw.on = false;
    $('draw-area-controls').hidden = true;
    openAreaModal(maps.draw.points);
}
function areaCoordsStart() {
    if (state.c2Tab !== 'tactica') switchC2Tab('tactica');
    drawCancel();
    openAreaModal([]);
}
function openAreaModal(points) {
    $('area-modal-name').value = '';
    $('area-modal-detail').value = '';
    $('area-modal-coords').value = points.map(([la, ln]) => `${la.toFixed(6)}, ${ln.toFixed(6)}`).join('\n');
    $('area-modal-units').innerHTML = unitCheckboxes('area-new', []);
    onAreaCoordsInput();
    openModal('c2-area-modal', () => drawCancel());
    if (!points.length) setTimeout(() => $('area-modal-coords').focus(), 40);
}
const areaUnitsLabel = (a) => (a.unidades.length ? a.unidades.join(', ') : 'Sin asignar (visible para todas)');
function unitCheckboxes(prefix, selected) {
    const units = [...state.units.values()].sort((a, b) => a.id.localeCompare(b.id));
    if (!units.length) return '<p class="text-sm text-slate-300 col-span-full">No hay patrullas registradas.</p>';
    return units.map((u, i) => `
        <label for="${prefix}-${i}" class="flex items-center gap-2 bg-tactical-card border border-tactical-border rounded-lg px-2 py-1.5 text-sm cursor-pointer">
            <input type="checkbox" id="${prefix}-${i}" value="${esc(u.id)}" ${selected.includes(u.id) ? 'checked' : ''} class="w-4 h-4 accent-emerald-500">
            <span class="min-w-0 truncate"><strong class="text-white">${esc(u.id)}</strong> <span class="text-slate-300">${esc(u.operador)}</span>${u.estado === 'FUERA_SERVICIO' ? ' <span class="text-xs text-slate-400">(fuera de servicio)</span>' : ''}</span>
        </label>`).join('');
}
const checkedUnits = (boxId) => [...$(boxId).querySelectorAll('input[type="checkbox"]:checked')].map((c) => c.value);

// Coordenadas escritas a mano: "lat, lng" | "lat lng" | "lat; lng" (con coma decimal)
function parsePair(line) {
    let parts;
    const commas = (line.match(/,/g) || []).length;
    if (line.includes(';')) parts = line.split(';').map((p) => p.trim().replace(',', '.'));
    else if (commas === 1) parts = line.split(',').map((p) => p.trim());
    else if (commas === 3) { // "-33,0245, -71,5518"
        const m = line.match(/^\s*(-?\d+,\d+)\s*,\s*(-?\d+,\d+)\s*$/);
        parts = m ? [m[1].replace(',', '.'), m[2].replace(',', '.')] : [];
    } else parts = line.trim().split(/\s+/);
    parts = parts.filter(Boolean);
    if (parts.length !== 2 || !parts.every((x) => /^-?\d+(\.\d+)?$/.test(x))) return null;
    return [Number(parts[0]), Number(parts[1])];
}
function parseCoords(text) {
    const points = [];
    const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const [i, line] of lines.entries()) {
        const pair = parsePair(line);
        const [lat, lng] = pair || [];
        if (!pair) return { points, error: `Línea ${i + 1}: no se reconoce «${line.slice(0, 40)}». Use «latitud, longitud».` };
        if (lat < -90 || lat > 90) return { points, error: `Línea ${i + 1}: la latitud ${lat} está fuera de rango (−90 a 90).` };
        if (lng < -180 || lng > 180) return { points, error: `Línea ${i + 1}: la longitud ${lng} está fuera de rango (−180 a 180).` };
        points.push([Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
    }
    if (points.length > 200) return { points, error: 'Máximo 200 vértices por área.' };
    if (points.length < 3) return { points, error: `Faltan vértices: hay ${points.length}, se necesitan al menos 3.` };
    const far = points.find(([la, ln]) => haversine(la, ln, state.base.lat, state.base.lng) > 100000);
    return { points, error: null, warning: far ? `Atención: el punto ${far[0]}, ${far[1]} está a más de 100 km del Puesto de Mando. ¿Invirtió latitud y longitud?` : null };
}
let areaCoordsTimer = null;
function onAreaCoordsInput() {
    clearTimeout(areaCoordsTimer);
    areaCoordsTimer = setTimeout(() => {
        const { points, error, warning } = parseCoords($('area-modal-coords').value);
        const st = $('area-modal-coords-status');
        st.textContent = error || warning || `✓ ${points.length} vértices válidos (vista previa en el mapa).`;
        st.className = `text-xs font-semibold mt-1 ${error ? 'text-amber-300' : warning ? 'text-amber-200' : 'text-emerald-300'}`;
        maps.draw.points = points;
        redrawDraft();
        if (!error && points.length >= 3 && maps.c2) maps.c2.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 17 });
    }, 250);
}
async function saveArea(e) {
    e.preventDefault();
    const { points, error } = parseCoords($('area-modal-coords').value);
    if (error) { toast(error, 'warning'); $('area-modal-coords').focus(); return; }
    const unidades = checkedUnits('area-modal-units');
    const detalle = $('area-modal-detail').value.trim();
    const area = {
        id: `AREA-${uuid()}`,
        nombre: $('area-modal-name').value.trim().slice(0, 60) || `Sector ${state.areas.size + 1}`,
        color: safeColor($('area-modal-color').value),
        unidad_asignada: '',
        coords: points,
    };
    const btn = $('area-form').querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
        const { error: insErr } = await sb.from('areas_patrulla').insert(area);
        if (insErr) { toast(`No se pudo guardar el área: ${errMsg(insErr)}`, 'error'); return; }
        state.areas.set(area.id, normArea(area));
        closeModal($('c2-area-modal'));
        scheduleRender();
        if (unidades.length) {
            const res = await rpc('asignar_area', { p_area: area.id, p_unidades: unidades, p_detalle: detalle });
            if (!res.ok) { toast(`Área "${area.nombre}" guardada, pero no se pudo enviar la orden.`, 'warning'); return; }
            applyAreaAssignment(area.id, res.data);
            toast(`Área "${area.nombre}" guardada y orden enviada a ${unidades.join(', ')}.`, 'success');
        } else {
            toast(`Área "${area.nombre}" guardada. Visible para todas las patrullas.`, 'success');
        }
    } finally {
        btn.disabled = false;
    }
}
function applyAreaAssignment(areaId, data) {
    const a = state.areas.get(areaId);
    if (a && Array.isArray(data?.unidades)) { a.unidades = data.unidades; a.unidad_asignada = data.unidades.join(','); }
    (data?.unidades || []).forEach((id) => refetchUnit(id));
    scheduleRender();
}
function openAreaAssign(areaId) {
    const a = state.areas.get(areaId);
    if (!a) return;
    state.selectedAreaId = areaId;
    maps.c2?.closePopup();
    $('area-assign-name').textContent = a.nombre;
    $('area-assign-units').innerHTML = unitCheckboxes('area-asg', a.unidades);
    const last = [...state.orders.values()].filter((o) => o.area_id === areaId && o.estado === 'EMITIDA')[0];
    $('area-assign-detail').value = last?.detalle || '';
    openModal('c2-area-assign-modal', () => { state.selectedAreaId = null; });
}
async function saveAreaAssign(e) {
    e.preventDefault();
    const id = state.selectedAreaId;
    const a = state.areas.get(id);
    if (!a) return;
    const unidades = checkedUnits('area-assign-units');
    const res = await rpc('asignar_area', { p_area: id, p_unidades: unidades, p_detalle: $('area-assign-detail').value.trim() });
    if (!res.ok) return;
    const before = a.unidades;
    applyAreaAssignment(id, res.data);
    closeModal($('c2-area-assign-modal'));
    const sent = res.data?.ordenes_enviadas || [];
    const removed = before.filter((u) => !unidades.includes(u));
    const parts = [];
    if (sent.length) parts.push(`orden enviada a ${sent.join(', ')}`);
    if (removed.length) parts.push(`orden cancelada para ${removed.join(', ')}`);
    toast(`Área "${a.nombre}": ${parts.join('; ') || 'sin cambios'}.`, 'success');
}

// =====================================================================
// ACCIONES DEL PUESTO DE MANDO
// =====================================================================
async function rpc(fn, args, okMsg) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) { toast(errMsg(error), 'error'); return { ok: false }; }
    if (okMsg) toast(okMsg, 'success');
    return { ok: true, data };
}

function openTask(unitId) {
    const u = state.units.get(unitId);
    if (!u) return;
    state.selectedUnitId = unitId;
    $('task-modal-unit').textContent = `${u.id} (${u.operador})`;
    $('task-modal-detail').value = u.tarea_tipo !== SIN_ORDEN ? u.tarea_detalle : '';
    openModal('c2-task-modal');
}
async function saveTask(e) {
    e.preventDefault();
    const id = state.selectedUnitId;
    const res = await rpc('asignar_orden', { p_unidad: id, p_tipo: $('task-modal-type').value, p_detalle: $('task-modal-detail').value.trim() }, `Orden enviada a ${id}.`);
    if (!res.ok) return;
    closeModal($('c2-task-modal'));
    refetchUnit(id);
}
async function cancelOrder(unitId) {
    const res = await rpc('cancelar_orden_unidad', { p_unidad: unitId }, `Orden cancelada para ${unitId}.`);
    if (res.ok) refetchUnit(unitId);
}
async function deleteUnit(unitId) {
    const ok = await confirmAction({ title: 'Eliminar patrulla', msg: `¿Quitar la unidad "${unitId}" del Puesto de Mando? Si sigue en servicio, volverá a aparecer al reportar su posición.`, okLabel: 'Eliminar' });
    if (!ok) return;
    const { error } = await sb.from('unidades').delete().eq('id', unitId);
    if (error) { toast(errMsg(error), 'error'); return; }
    state.units.delete(unitId);
    scheduleRender();
    toast(`Unidad ${unitId} eliminada.`, 'info');
}
async function deleteArea(areaId) {
    const a = state.areas.get(areaId);
    if (!a) return;
    const ok = await confirmAction({ title: 'Eliminar área de patrulla', msg: `¿Eliminar definitivamente el área "${a.nombre}"?`, okLabel: 'Eliminar' });
    if (!ok) return;
    const { error } = await sb.from('areas_patrulla').delete().eq('id', areaId);
    if (error) { toast(errMsg(error), 'error'); return; }
    state.areas.delete(areaId);
    maps.c2?.closePopup();
    scheduleRender();
    toast('Área de patrulla eliminada.', 'info');
}

// ---------------------------------------------------------------------
// Detalle de novedad, ranking de despacho y evidencia
// ---------------------------------------------------------------------
function rankUnits(r) {
    if (r.lat === null) return [];
    return activeUnits()
        .filter((u) => u.lat !== null && unitSignal(u).level !== 'lost' && u.estado !== 'SOS')
        .map((u) => {
            const dist = haversine(r.lat, r.lng, u.lat, u.lng);
            const eta = Math.max(1, Math.round((dist * 1.3) / tipo(u.tipo).metrosMin));
            return { u, dist, eta, disp: estadoUni(u.estado).disponible };
        })
        .sort((a, b) => a.disp - b.disp || a.eta - b.eta)
        .slice(0, 3);
}

function openReport(id) {
    const r = state.reports.get(id);
    if (!r) return;
    state.selectedReportId = id;
    renderReportModal(true);
    openModal('c2-report-modal', () => {
        state.selectedReportId = null;
        const img = $('modal-rep-photo');
        if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
        img.removeAttribute('src');
    });
    if (maps.c2 && r.lat !== null) maps.c2.setView([r.lat, r.lng], Math.max(maps.c2.getZoom(), 16), { animate: true });
}

function renderReportModal(first = false) {
    const r = state.reports.get(state.selectedReportId);
    if (!r) { closeModal($('c2-report-modal')); return; }
    const c = cat(r.categoria);
    const badge = $('modal-rep-cat');
    badge.textContent = c.full;
    badge.className = `chip uppercase ${c.badge}`;
    $('modal-rep-title').textContent = `${r.folio ? 'Folio #' + r.folio : 'Novedad'} · ${r.id.slice(0, 8)}`;
    $('modal-rep-unit').textContent = `${r.unidad_id} • ${r.operador}`;
    $('modal-rep-time').textContent = dateTime(r.creado_at);
    $('modal-rep-subtipo').textContent = r.subtipo;
    $('modal-rep-desc').textContent = r.descripcion || 'Sin descripción adicional.';

    let loc;
    if (r.lat === null) loc = 'Sin ubicación GPS.';
    else if (r.gps_precision === null) loc = `Ubicación aproximada (última posición conocida de la unidad): ${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}`;
    else loc = `${r.lat.toFixed(5)}, ${r.lng.toFixed(5)} (±${Math.round(r.gps_precision)} m)`;
    $('modal-rep-location').textContent = `${r.direccion ? r.direccion + ' · ' : ''}${loc}`;

    const tl = [
        ['Reportado', time(r.creado_at)],
        r.asignada_at && ['Asignado', `+${fmtMinutes(minutesBetween(r.creado_at, r.asignada_at))}`],
        r.en_lugar_at && ['En lugar', `+${fmtMinutes(minutesBetween(r.creado_at, r.en_lugar_at))}`],
        r.cerrada_at && ['Cerrado', `+${fmtMinutes(minutesBetween(r.creado_at, r.cerrada_at))}`],
        r.atendido_at && ['S.O.S. atendido', time(r.atendido_at)],
    ].filter(Boolean);
    $('modal-rep-timeline').innerHTML = tl.map(([k, v]) => `<li class="chip bg-slate-800 text-slate-100">${esc(k)} ${esc(v)}</li>`).join('');

    if (isCommand()) {
        const ranked = rankUnits(r);
        $('modal-nearest-list').innerHTML = ranked.length ? ranked.map((it, i) => `
            <li class="flex items-center justify-between gap-2 bg-slate-950/60 px-2.5 py-1.5 rounded-lg text-sm">
                <span><strong>#${i + 1} ${esc(it.u.id)}</strong> (${esc(it.u.operador)}) • ${esc(fmtDist(it.dist))} • ETA ~${it.eta} min
                ${it.disp > 0 ? '<span class="chip bg-amber-500/25 text-amber-100 ml-1">ocupada</span>' : ''}</span>
                <button type="button" data-action="quick-dispatch" data-id="${esc(it.u.id)}" class="btn-primary py-1 text-xs">Despachar</button>
            </li>`).join('') : '<li class="text-sm text-slate-300">Sin patrullas disponibles con señal GPS.</li>';

        const sel = $('modal-rep-assign-select');
        const current = sel.value;
        sel.innerHTML = '<option value="">-- Sin asignar --</option>' + [...state.units.values()].map((u) =>
            `<option value="${esc(u.id)}" ${r.unidad_asignada === u.id ? 'selected' : ''}>${esc(u.id)} (${esc(u.operador)})</option>`).join('');
        if (!first && current && !r.unidad_asignada) sel.value = current;
        document.querySelectorAll('[data-action="modal-status"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.status === r.estado_c2)));

        if (first) $('modal-rep-chat').dataset.sig = '';
        renderChatList($('modal-rep-chat'), msgsFor(r.id), 'c2');
        if (unreadFrom(r.id, 'patrullero')) markMsgsRead(r.id, 'patrullero');
    }
    if (first) loadEvidence(r);
}

async function loadEvidence(r) {
    const box = $('modal-rep-photo-box');
    const img = $('modal-rep-photo');
    const meta = $('modal-rep-photo-meta');
    box.hidden = true;
    meta.textContent = '';
    try {
        if (r.foto_path) {
            const { data, error } = await sb.storage.from('evidencias').createSignedUrl(r.foto_path, 600);
            if (error) throw error;
            const res = await fetch(data.signedUrl);
            const buf = await res.arrayBuffer();
            if (state.selectedReportId !== r.id) return;
            const blob = new Blob([buf], { type: 'image/jpeg' });
            img.src = URL.createObjectURL(blob);
            box.hidden = false;
            if (r.foto_sha256) {
                const h = await sha256Hex(buf);
                meta.textContent = h === r.foto_sha256
                    ? `✓ Integridad verificada (SHA-256 ${h.slice(0, 16)}…)`
                    : '⚠ La imagen no coincide con la huella registrada al momento del reporte';
            }
        } else {
            const { data } = await sb.from('novedades').select('foto').eq('id', r.id).maybeSingle();
            const foto = data?.foto;
            if (state.selectedReportId !== r.id) return;
            if (typeof foto === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto)) {
                img.src = foto;
                box.hidden = false;
                meta.textContent = 'Fotografía heredada (v9), sin huella de integridad.';
            }
        }
    } catch (e) {
        meta.textContent = `No se pudo cargar la evidencia: ${errMsg(e)}`;
        box.hidden = false;
    }
}

async function modalDispatch(unitId) {
    const id = state.selectedReportId;
    const target = unitId ?? $('modal-rep-assign-select').value;
    if (!target) { await modalCancelDispatch(); return; }
    const res = await rpc('despachar_novedad', { p_id: id, p_unidad: target }, `Despachado a ${target}.`);
    if (res.ok) { refetchReport(id); refetchUnit(target); }
}
async function modalCancelDispatch(id = state.selectedReportId) {
    const r = state.reports.get(id);
    const prev = r?.unidad_asignada;
    const res = await rpc('cancelar_despacho', { p_id: id }, 'Despacho cancelado y patrulla liberada.');
    if (res.ok) { refetchReport(id); if (prev) refetchUnit(prev); }
}
async function modalStatus(st) {
    const id = state.selectedReportId;
    const res = await rpc('cerrar_novedad_c2', { p_id: id, p_estado: st }, `Estado: ${estadoRep(st).label}.`);
    if (res.ok) refetchReport(id);
}
async function modalHide() {
    const id = state.selectedReportId;
    const { error } = await sb.from('novedades_ocultas').upsert({ novedad_id: id }, { onConflict: 'usuario_id,novedad_id', ignoreDuplicates: true });
    if (error) { toast(errMsg(error), 'error'); return; }
    state.ocultas.add(id);
    closeModal($('c2-report-modal'));
    scheduleRender();
    toast('Reporte ocultado de tu bandeja (sigue visible para los demás).', 'info');
}
async function modalDelete() {
    const id = state.selectedReportId;
    const ok = await confirmAction({ title: 'Archivar reporte', msg: 'El reporte saldrá de la operación y de las estadísticas, pero se conserva en la base de datos y en la bitácora para auditoría.', okLabel: 'Archivar' });
    if (!ok) return;
    const res = await rpc('eliminar_novedad', { p_id: id }, 'Reporte archivado.');
    if (!res.ok) return;
    state.reports.delete(id);
    closeModal($('c2-report-modal'));
    scheduleRender();
}

// =====================================================================
// APP PATRULLERO
// =====================================================================
function resolveMyUnit() {
    if (!isMobVisible() || !state.session) return;
    const uid = state.session.user.id;
    const mine = [...state.units.values()].find((u) => u.usuario_id === uid);
    const turno = lsGet('varan_turno');
    state.myUnitId = mine?.id || (turno?.userId === uid ? turno.unitId : null);
}
const myUnit = () => (state.myUnitId ? state.units.get(state.myUnitId) : null);

function prefillShiftForm() {
    const p = state.perfil;
    const turno = lsGet('varan_turno');
    const u = myUnit();
    $('mob-cfg-id').value = u?.id || (turno?.userId === state.session.user.id ? turno.unitId : '') || p.unidad_asignada || '';
    $('mob-cfg-operador').value = u?.operador || p.nombre || '';
    if (u) {
        $('mob-cfg-tipo').value = u.tipo;
        $('mob-cfg-dotacion').value = u.dotacion;
        $('mob-cfg-estado').value = u.estado === 'SOS' ? 'EN_PROCEDIMIENTO' : u.estado;
    }
}

/** Normaliza un ID de unidad: sin tildes, mayúsculas, espacios/guiones bajos → guion. "Móvil 01" → "MOVIL-01". */
function normUnitId(v) {
    return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()
        .replace(/[\s_]+/g, '-').replace(/[^A-Z0-9-]/g, '').replace(/-{2,}/g, '-').replace(/^-|-$/g, '').slice(0, 24);
}

async function startShift(e) {
    e.preventDefault();
    ensureAudio();
    const id = normUnitId($('mob-cfg-id').value);
    $('mob-cfg-id').value = id;
    if (!/^[A-Z0-9-]{2,24}$/.test(id)) { toast('ID de patrulla inválido (letras, números y guiones, ej. MOVIL-01).', 'warning'); $('mob-cfg-id').focus(); return; }
    if (!navigator.onLine) { toast('Necesitas conexión para iniciar el turno.', 'warning'); return; }
    const args = {
        p_unidad: id,
        p_operador: $('mob-cfg-operador').value.trim() || state.perfil.nombre,
        p_tipo: $('mob-cfg-tipo').value,
        p_dotacion: Math.min(12, Math.max(1, parseInt($('mob-cfg-dotacion').value, 10) || 1)),
        p_estado: $('mob-cfg-estado').value,
        p_lat: state.lastFix?.lat ?? null,
        p_lng: state.lastFix?.lng ?? null,
    };
    const { data, error } = await sb.rpc('iniciar_turno', args);
    if (error) { toast(errMsg(error), 'error'); return; }
    const u = normUnit(data);
    state.units.set(u.id, u);
    state.myUnitId = u.id;
    lsSet('varan_turno', { unitId: u.id, userId: state.session.user.id });
    startGPS();
    requestWakeLock();
    switchMobileTab('tactica');
    scheduleRender();
    toast(`Turno iniciado para ${u.id}. GPS activado.`, 'success');
}

async function changeMobileStatus() {
    if (!myUnit()) return;
    const estado = $('mob-cfg-estado').value;
    const u = myUnit();
    u.estado = estado;
    scheduleRender();
    await enqueue('rpc', { fn: 'cambiar_estado_unidad', args: { p_estado: estado } });
}

function resumeShiftIfAny() {
    if (!isMobVisible()) return;
    const turno = lsGet('varan_turno');
    if (turno?.userId === state.session.user.id && myUnit() && myUnit().estado !== 'FUERA_SERVICIO') {
        startGPS();
        requestWakeLock();
        switchMobileTab('tactica');
    }
}

function startGPS() {
    if (!('geolocation' in navigator)) { toast('Este navegador no tiene GPS.', 'warning'); return; }
    if (state.gpsWatchId !== null) navigator.geolocation.clearWatch(state.gpsWatchId);
    updateGpsBadge('waiting');
    state.gpsWatchId = navigator.geolocation.watchPosition(onFix, onGpsError, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
}
function onFix(pos) {
    const c = pos.coords;
    state.lastFix = {
        lat: Number(c.latitude.toFixed(6)), lng: Number(c.longitude.toFixed(6)), acc: c.accuracy,
        speed: c.speed ? Math.round(c.speed * 3.6) : 0, heading: Number.isFinite(c.heading) ? c.heading : null, ts: Date.now(),
    };
    updateGpsBadge('live');
    const u = myUnit();
    if (u) {
        Object.assign(u, { lat: state.lastFix.lat, lng: state.lastFix.lng, velocidad: state.lastFix.speed, gps_precision: c.accuracy, rumbo: state.lastFix.heading, last_seen: new Date().toISOString() });
        pushTrail(u);
    }
    scheduleRender();
    sendPosition();
}
async function sendPosition() {
    const f = state.lastFix;
    if (!f || !myUnit() || !navigator.onLine) return;
    const last = state.gpsLastSent;
    if (last && Date.now() - last.ts < GPS_SEND_MS && haversine(last.lat, last.lng, f.lat, f.lng) < GPS_SEND_M) return;
    state.gpsLastSent = { ts: Date.now(), lat: f.lat, lng: f.lng };
    const { error } = await sb.rpc('reportar_posicion', { p_lat: f.lat, p_lng: f.lng, p_velocidad: f.speed, p_precision: f.acc, p_rumbo: f.heading });
    if (!error) { posErrorShown = false; return; }
    if (isAuthError(error)) { handleSessionLost(); return; }
    // Antes el error se descartaba en silencio y el C2 nunca veía la posición.
    state.gpsLastSent = null;
    updateGpsBadge('error');
    if (!posErrorShown) { posErrorShown = true; toast(`No se pudo enviar la posición al C2: ${errMsg(error)}`, 'error'); }
}
let posErrorShown = false;
let gpsErrorShown = null;
function onGpsError(err) {
    updateGpsBadge('error');
    if (gpsErrorShown === err.code) return;
    gpsErrorShown = err.code;
    const msgs = { 1: 'Permiso de ubicación denegado. Actívalo en el navegador para operar.', 2: 'GPS sin señal. Sal a un lugar despejado.', 3: 'El GPS tarda en responder; reintentando…' };
    toast(msgs[err.code] || `Aviso GPS: ${err.message}`, 'warning');
}
async function stopGPS(endShift = true) {
    if (state.gpsWatchId !== null) navigator.geolocation.clearWatch(state.gpsWatchId);
    state.gpsWatchId = null;
    updateGpsBadge('off');
    releaseWakeLock();
    if (endShift) {
        lsSet('varan_turno', null);
        if (myUnit()) {
            $('mob-cfg-estado').value = 'FUERA_SERVICIO';
            await changeMobileStatus();
        }
        toast('Turno terminado. GPS detenido.', 'info');
    }
}
function updateGpsBadge(st) {
    const b = $('mob-gps-badge');
    const map = {
        live: ['● GPS en vivo', 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/50'],
        waiting: ['● Buscando GPS', 'bg-amber-500/20 text-amber-200 border border-amber-500/50'],
        error: ['● GPS con error', 'bg-red-600/30 text-red-100 border border-red-500/60'],
        off: ['● GPS apagado', 'bg-slate-800 text-slate-300 border border-slate-600'],
    };
    const [t, c] = map[st];
    b.textContent = t;
    b.className = `chip font-mono ${c}`;
}

async function requestWakeLock() {
    try {
        if ('wakeLock' in navigator && !state.wakeLock) {
            state.wakeLock = await navigator.wakeLock.request('screen');
            state.wakeLock.addEventListener('release', () => { state.wakeLock = null; });
        }
    } catch { /* no soportado o pestaña oculta */ }
}
function releaseWakeLock() {
    if (state.wakeLock) { state.wakeLock.release().catch(() => {}); state.wakeLock = null; }
}

function renderMobileHUD() {
    const u = myUnit();
    if (!u) {
        $('mob-top-unit-label').textContent = 'Sin turno iniciado';
        $('mob-top-coords').textContent = 'Configura tu patrulla para iniciar';
    } else {
        $('mob-top-unit-label').textContent = `${u.id} • ${u.operador}`;
        $('mob-top-coords').textContent = u.lat !== null ? `${u.lat.toFixed(5)}, ${u.lng.toFixed(5)} • ${Math.round(u.velocidad)} km/h` : 'Esperando primera posición GPS…';
    }
    const f = state.lastFix;
    const q = $('mob-gps-quality');
    if (!f) q.textContent = 'Sin GPS';
    else if (Date.now() - f.ts > 60000) q.textContent = `GPS ${ago(f.ts)}`;
    else q.textContent = `GPS ±${Math.round(f.acc)} m`;
    q.className = `text-xs font-mono ${!f || f.acc > 100 ? 'text-amber-300' : 'text-emerald-300'}`;
}

function initMobileMap() {
    if (maps.mob || typeof L === 'undefined') return;
    maps.mob = L.map('mobile-mini-map', { center: [state.base.lat, state.base.lng], zoom: 15, zoomControl: false, attributionControl: true });
    makeTiles(maps.c2Dark).addTo(maps.mob);
    maps.mobAreas = L.layerGroup().addTo(maps.mob);
    addBaseMarker(maps.mob);
    maps.mob.on('dragstart', () => { maps.mobFollow = false; });
}
let mobAreaSig = '';
function renderMobileMap() {
    if (!maps.mob || state.mobTab !== 'tactica') return;
    const u = myUnit();
    const pos = state.lastFix || (u && u.lat !== null ? { lat: u.lat, lng: u.lng, acc: u.gps_precision } : null);
    if (pos) {
        const icon = L.divIcon({ html: '<div class="w-7 h-7 rounded-full bg-blue-500 border-2 border-white shadow-lg flex items-center justify-center"><i class="fa-solid fa-location-arrow text-white text-xs" aria-hidden="true"></i></div>', className: 'bg-transparent border-0', iconSize: [28, 28], iconAnchor: [14, 14] });
        if (!maps.mobMarker) maps.mobMarker = L.marker([pos.lat, pos.lng], { icon, title: 'Mi ubicación' }).addTo(maps.mob);
        else maps.mobMarker.setLatLng([pos.lat, pos.lng]);
        if (pos.acc) {
            if (!maps.mobAccuracy) maps.mobAccuracy = L.circle([pos.lat, pos.lng], { radius: pos.acc, color: '#3B82F6', weight: 1, fillOpacity: 0.1 }).addTo(maps.mob);
            else { maps.mobAccuracy.setLatLng([pos.lat, pos.lng]); maps.mobAccuracy.setRadius(pos.acc); }
        }
        if (maps.mobFollow) maps.mob.panTo([pos.lat, pos.lng], { animate: false });
    }
    const mine = [...state.areas.values()].filter((a) => !a.unidades.length || a.unidades.includes(state.myUnitId));
    const sig = JSON.stringify(mine.map((a) => [a.id, a.coords, a.color]));
    if (sig !== mobAreaSig) {
        mobAreaSig = sig;
        maps.mobAreas.clearLayers();
        mine.forEach((a) => { if (a.coords.length >= 3) L.polygon(a.coords, { color: safeColor(a.color), weight: 2, fillOpacity: 0.15 }).addTo(maps.mobAreas); });
    }
}

// Categorías (grupo de radio accesible)
function renderMobileCategories() {
    $('mob-category-grid').innerHTML = REPORTABLE_CATS.map((k) => {
        const c = CATS[k];
        const on = state.selectedCat === k;
        return `<button type="button" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-action="mob-cat" data-cat="${k}"
            class="cursor-pointer min-h-[56px] flex flex-col items-center justify-center p-1.5 rounded-xl border ${on ? 'border-amber-300 bg-amber-500/25 text-amber-100' : 'border-tactical-border bg-tactical-card text-slate-200 hover:text-white'}">
            <i class="fa-solid ${c.icon} text-base mb-0.5" aria-hidden="true"></i>
            <span class="text-xs font-bold leading-tight text-center">${esc(c.label)}</span>
        </button>`;
    }).join('');
    $('mob-subtype-select').innerHTML = cat(state.selectedCat).subtipos.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
}
$('mob-category-grid').addEventListener('keydown', (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const i = REPORTABLE_CATS.indexOf(state.selectedCat);
    const n = REPORTABLE_CATS.length;
    const next = REPORTABLE_CATS[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : n - 1)) % n];
    state.selectedCat = next;
    renderMobileCategories();
    $('mob-category-grid').querySelector(`[data-cat="${next}"]`).focus();
});

function onPhotoSelected(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || file.size > 25 * 1024 * 1024) {
        toast('Formato o tamaño de imagen no admitido.', 'warning');
        e.target.value = '';
        return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
        const maxW = 1280;
        const scale = Math.min(1, maxW / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(async (blob) => {
            if (!blob) { toast('No se pudo procesar la imagen.', 'error'); return; }
            const sha = await sha256Hex(await blob.arrayBuffer());
            clearPhoto(false);
            state.photo = { blob, url: URL.createObjectURL(blob), sha };
            $('mob-photo-preview').src = state.photo.url;
            $('mob-photo-preview-box').hidden = false;
        }, 'image/jpeg', 0.75);
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Formato de imagen no compatible (usa JPG o PNG).', 'warning'); };
    img.src = url;
}
function clearPhoto(resetInput = true) {
    if (state.photo?.url) URL.revokeObjectURL(state.photo.url);
    state.photo = null;
    if (resetInput) $('mob-photo-input').value = '';
    $('mob-photo-preview-box').hidden = true;
    $('mob-photo-preview').removeAttribute('src');
}

async function submitReport(e) {
    e.preventDefault();
    const u = myUnit();
    if (!u) { toast('Primero inicia tu turno.', 'warning'); switchMobileTab('config'); return; }
    const subtipo = $('mob-subtype-select').value || '';
    const desc = $('mob-report-desc').value.trim();
    if (!desc && state.selectedCat === 'OTROS') { toast('Escribe una descripción para la novedad.', 'warning'); $('mob-report-desc').focus(); return; }

    const f = state.lastFix;
    const fresh = f && Date.now() - f.ts < 60000;
    if (!fresh || f.acc > 100) {
        const ok = await confirmAction({
            title: 'Ubicación imprecisa',
            msg: fresh ? `El GPS tiene una precisión de ±${Math.round(f.acc)} m.` : 'No hay una posición GPS reciente. El reporte quedará marcado con la última ubicación conocida de la unidad (aproximada).',
            okLabel: 'Enviar igual', danger: false,
        });
        if (!ok) return;
    }
    const id = uuid();
    const now = new Date().toISOString();
    const payload = {
        p_id: id, p_categoria: state.selectedCat, p_subtipo: subtipo, p_descripcion: desc || subtipo,
        p_lat: fresh ? f.lat : null, p_lng: fresh ? f.lng : null, p_precision: fresh ? f.acc : null,
        p_creado_at: now, p_foto_path: null, p_foto_sha256: state.photo?.sha ?? null,
    };
    const local = normReport({
        id, unidad_id: u.id, operador: u.operador, categoria: state.selectedCat, subtipo, descripcion: payload.p_descripcion,
        lat: payload.p_lat ?? u.lat, lng: payload.p_lng ?? u.lng, creado_at: now, estado_c2: 'ABIERTA', gps_precision: payload.p_precision,
    });
    local.pending = true;
    state.reports.set(id, local);
    await enqueue('novedad', payload, { photo: state.photo?.blob ?? null });
    $('mob-report-desc').value = '';
    clearPhoto();
    scheduleRender();
    toast(navigator.onLine ? 'Enviando novedad…' : 'Sin conexión: la novedad se enviará automáticamente al recuperar señal.', navigator.onLine ? 'info' : 'warning');
}

// Botón S.O.S.: mantener 1,8 s con dedo, mouse o teclado
const SOS_HOLD_MS = 1800;
let sosHold = null;
function sosStart(e) {
    if (sosHold) return;
    if (e) e.preventDefault();
    ensureAudio();
    const start = Date.now();
    $('sos-btn-label').textContent = 'Mantén presionado…';
    sosHold = {
        iv: setInterval(() => { $('sos-progress-bar').style.width = `${Math.min(100, ((Date.now() - start) / SOS_HOLD_MS) * 100)}%`; }, 30),
        to: setTimeout(() => { sosCancel(); triggerSOS(); }, SOS_HOLD_MS),
    };
}
function sosCancel() {
    if (!sosHold) return;
    clearInterval(sosHold.iv);
    clearTimeout(sosHold.to);
    sosHold = null;
    $('sos-progress-bar').style.width = '0%';
    $('sos-btn-label').textContent = 'Botón de pánico S.O.S.';
}
async function triggerSOS() {
    const u = myUnit();
    if (!u) { toast('Inicia tu servicio antes de activar S.O.S.', 'warning'); return; }
    if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 600]);
    tone(true);
    const f = state.lastFix;
    const fresh = f && Date.now() - f.ts < 120000;
    const id = uuid();
    const now = new Date().toISOString();
    u.estado = 'SOS';
    const local = normReport({ id, unidad_id: u.id, operador: u.operador, categoria: 'SOS', subtipo: 'Activación botón de pánico en terreno',
        descripcion: `¡ALERTA S.O.S.! Unidad ${u.id} (${u.operador}) solicita apoyo inmediato.`, lat: fresh ? f.lat : u.lat, lng: fresh ? f.lng : u.lng,
        creado_at: now, estado_c2: 'ABIERTA', gps_precision: fresh ? f.acc : null });
    local.pending = true;
    state.reports.set(id, local);
    lsSet('varan_my_sos', { id, userId: state.session.user.id });
    await enqueue('sos', { p_id: id, p_lat: fresh ? f.lat : null, p_lng: fresh ? f.lng : null, p_precision: fresh ? f.acc : null, p_creado_at: now });
    renderMobileSosStatus();
    scheduleRender();
}

async function renderMobileSosStatus() {
    const box = $('mob-sos-status');
    const mine = lsGet('varan_my_sos');
    if (!mine || mine.userId !== state.session?.user?.id) { box.hidden = true; return; }
    const r = state.reports.get(mine.id);
    const ops = (await outbox.all()).filter((op) => op.kind === 'sos' && op.payload.p_id === mine.id);
    let txt, cls;
    if (ops.some((op) => op.error)) {
        txt = `⚠ S.O.S. rechazado: ${ops[0].error}. Llama por radio a la central.`; cls = 'bg-red-800 text-white border-red-300';
    } else if (ops.length) {
        txt = navigator.onLine ? '⏳ Enviando S.O.S.…' : '⏳ S.O.S. pendiente: sin conexión. Se enviará al recuperar señal. Usa la radio.';
        cls = 'bg-red-800 text-white border-red-300';
    } else if (r && r.estado_c2 === 'CERRADA') {
        lsSet('varan_my_sos', null); box.hidden = true; return;
    } else if (r?.atendido_at) {
        txt = `✓ Central C2 confirmó tu S.O.S. (${time(r.atendido_at)}): apoyo en camino.`; cls = 'bg-emerald-800 text-white border-emerald-300';
    } else {
        txt = '📡 S.O.S. recibido por el servidor. Esperando confirmación de la central…'; cls = 'bg-amber-700 text-white border-amber-300';
    }
    box.textContent = txt;
    box.className = `px-3.5 py-2.5 text-sm font-bold border-b ${cls}`;
    box.hidden = false;
}

// Órdenes del patrullero (persistidas en el servidor, con acuse de recibo)
function myOrders() {
    return [...state.orders.values()].filter((o) => o.unidad_id === state.myUnitId)
        .sort((a, b) => new Date(b.emitida_at) - new Date(a.emitida_at));
}
function detectNewOrders(initial) {
    if (!isMobVisible() || !state.myUnitId) return;
    for (const o of myOrders()) {
        if (state.knownOrders.has(o.id)) continue;
        state.knownOrders.add(o.id);
        if (o.estado === 'EMITIDA' && !o.leida_at) {
            state.bannerNovedadId = null;
            $('mob-banner-open').textContent = 'Ver orden';
            $('mob-banner-title').textContent = `Nueva orden: ${o.tipo}`;
            $('mob-banner-text').textContent = o.detalle || 'Revisar indicaciones de Central C2.';
            $('mob-assignment-banner').hidden = false;
            if (!initial || Date.now() - new Date(o.emitida_at).getTime() < 10 * 60e3) {
                tone(false);
                if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
                announce(`Nueva orden: ${o.tipo}`);
            }
        }
    }
}
function renderMobileOrdenes() {
    const u = myUnit();
    const hasTask = u && u.tarea_tipo && u.tarea_tipo !== SIN_ORDEN;
    const taskBox = $('mob-current-task-content');
    if (hasTask) taskBox.innerHTML = `<strong class="text-white">${esc(u.tarea_tipo)}</strong><div class="text-slate-200 mt-0.5">${esc(u.tarea_detalle || 'Sin instrucciones adicionales.')}</div>`;
    else taskBox.textContent = 'Sin orden asignada por Central C2.';
    $('btn-open-active-order').hidden = !myOrders().length;

    const areas = [...state.areas.values()].filter((a) => a.unidades.includes(state.myUnitId));
    $('mob-assigned-areas-list').innerHTML = areas.length
        ? areas.map((a) => `<li class="flex items-center gap-2"><span class="w-3 h-3 rounded-sm" style="background:${safeColor(a.color)}" aria-hidden="true"></span><strong>${esc(a.nombre)}</strong></li>`).join('')
        : '<li>Sin áreas específicas asignadas.</li>';

    const orders = myOrders();
    const unread = orders.filter((o) => o.estado === 'EMITIDA' && !o.leida_at).length
        + [...state.mensajes.values()].filter((m) => m.autor_rol === 'c2' && !m.leido_at && isMyReport(state.reports.get(m.novedad_id))).length;
    $('mob-orders-badge').hidden = !unread;
    $('mob-orders-badge').textContent = unread;
    $('mob-received-orders-count').textContent = orders.length;
    $('mob-received-orders-list').innerHTML = orders.length ? orders.map((o) => {
        const unreadO = o.estado === 'EMITIDA' && !o.leida_at;
        const estado = o.estado === 'CANCELADA' ? 'Cancelada' : o.estado === 'CUMPLIDA' ? 'Cumplida' : unreadO ? 'Abrir' : 'Leída';
        return `<li><button type="button" data-action="mob-open-order" data-id="${esc(o.id)}" class="w-full text-left min-h-[56px] p-3 rounded-xl bg-tactical-panel border ${unreadO ? 'border-amber-400 bg-amber-950/30' : 'border-tactical-border'} flex items-center justify-between gap-2 ${o.estado === 'CANCELADA' ? 'opacity-60' : ''}">
            <span class="min-w-0">
                <span class="block text-sm font-extrabold text-white truncate">${esc(o.tipo)}</span>
                <span class="block text-sm text-slate-300 truncate">${esc(o.detalle)}</span>
                <span class="block text-xs font-mono text-slate-400 mt-0.5">${esc(time(o.emitida_at))}</span>
            </span>
            <span class="chip ${unreadO ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-200'} shrink-0">${estado}</span>
        </button></li>`;
    }).join('') : '<li class="text-sm text-slate-300 bg-tactical-panel border border-tactical-border rounded-xl p-3 text-center">No hay órdenes registradas.</li>';

    const reps = [...state.reports.values()].filter((r) => r.unidad_id === state.myUnitId || r.unidad_asignada === state.myUnitId)
        .sort((a, b) => new Date(b.creado_at) - new Date(a.creado_at));
    $('mob-reports-list').innerHTML = reps.length ? reps.map((r) => {
        const c = cat(r.categoria);
        const st = estadoRep(r.estado_c2);
        const assignedToMe = r.unidad_asignada === state.myUnitId;
        const thread = msgsFor(r.id);
        const nNew = unreadFrom(r.id, 'c2');
        const lastC2 = [...thread].reverse().find((m) => m.autor_rol === 'c2');
        const chatBtnText = nNew ? `${nNew} mensaje${nNew > 1 ? 's' : ''} nuevo${nNew > 1 ? 's' : ''} de C2` : thread.length ? `Mensajes (${thread.length})` : 'Escribir a C2';
        return `<li class="p-3 rounded-xl bg-tactical-panel border ${nNew ? 'border-amber-400' : 'border-tactical-border'} space-y-1.5 text-sm">
            <div class="flex items-center justify-between">
                <span class="chip uppercase ${c.badge}">${esc(c.label)}</span>
                <span class="text-xs font-mono ${st.text}">${r.pending ? '⏳ Pendiente de envío' : esc(st.label)}</span>
            </div>
            <p class="text-slate-100">${esc(r.descripcion || r.subtipo)}</p>
            ${assignedToMe ? '<p class="text-xs text-blue-200 font-bold">Despachada a tu unidad</p>' : ''}
            ${lastC2 ? `<p class="text-sm border rounded-lg px-2 py-1.5 break-words ${nNew ? 'text-amber-50 bg-amber-950/50 border-amber-500/60' : 'text-blue-50 bg-blue-950/40 border-blue-500/40'}"><i class="fa-solid fa-comment-dots mr-1" aria-hidden="true"></i><strong>C2:</strong> ${esc(lastC2.texto)}</p>` : ''}
            ${!r.pending ? `<button type="button" data-action="mob-open-chat" data-id="${esc(r.id)}" class="btn w-full min-h-[44px] ${nNew ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-100 border border-slate-600'}"><i class="fa-solid fa-comments" aria-hidden="true"></i> ${chatBtnText}</button>` : ''}
            ${r.estado_c2 !== 'CERRADA' && !r.pending && r.categoria !== 'SOS' ? `<div class="flex items-center gap-1.5 pt-1">
                <button type="button" data-action="mob-report-action" data-id="${esc(r.id)}" data-op="EN_LUGAR" class="btn flex-1 min-h-[44px] bg-blue-600/25 text-blue-100 border border-blue-500/50">En lugar</button>
                <button type="button" data-action="mob-report-action" data-id="${esc(r.id)}" data-op="FINALIZAR" class="btn-success flex-1 min-h-[44px]">Finalizar</button>
            </div>` : ''}
        </li>`;
    }).join('') : '<li class="text-sm text-slate-300 bg-tactical-panel border border-tactical-border rounded-xl p-3 text-center">Sin reportes ni despachos activos.</li>';
}
function openMobileOrder(id) {
    const o = state.orders.get(id) || myOrders()[0];
    $('mob-assignment-banner').hidden = true;
    if (!o) { switchMobileTab('ordenes'); return; }
    state.openedOrderId = o.id;
    $('mob-od-title').textContent = o.tipo;
    $('mob-od-time').textContent = `Recibida: ${dateTime(o.emitida_at)}${o.leida_at ? ` · leída ${time(o.leida_at)}` : ''}${o.estado !== 'EMITIDA' ? ` · ${o.estado.toLowerCase()}` : ''}`;
    $('mob-od-detail').textContent = o.detalle || 'Cumplir instrucción operativa en sector asignado.';
    openModal('mob-order-detail-modal', () => { state.openedOrderId = null; });
}
async function ackOrder() {
    const o = state.orders.get(state.openedOrderId);
    closeModal($('mob-order-detail-modal'));
    if (!o || o.leida_at) return;
    o.leida_at = new Date().toISOString();
    scheduleRender();
    await enqueue('rpc', { fn: 'acusar_orden', args: { p_id: o.id } });
    toast('Recibo de orden confirmado a la central.', 'success');
}
async function mobileReportAction(id, op) {
    const r = state.reports.get(id);
    if (!r) return;
    r.estado_c2 = op === 'FINALIZAR' ? 'CERRADA' : 'EN_ATENCION';
    scheduleRender();
    await enqueue('rpc', { fn: 'actualizar_novedad_terreno', args: { p_id: id, p_accion: op } });
    toast(op === 'FINALIZAR' ? 'Procedimiento finalizado.' : 'Llegada al lugar registrada.', 'success');
}

// =====================================================================
// MENSAJES DE TEXTO C2 ↔ PATRULLA SOBRE UNA NOVEDAD
// =====================================================================
const msgsFor = (novId) => [...state.mensajes.values()].filter((m) => m.novedad_id === novId)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
const unreadFrom = (novId, rol) => [...state.mensajes.values()]
    .filter((m) => m.novedad_id === novId && m.autor_rol === rol && !m.leido_at && !m.pending).length;
function isMyReport(r) {
    if (!r) return false;
    if (state.mode === 'mobile') return true; // RLS ya limita al patrullero a sus novedades
    return !!state.myUnitId && (r.unidad_id === state.myUnitId || r.unidad_asignada === state.myUnitId);
}

function renderChatList(el, list, mineRol) {
    const sig = list.map((m) => `${m.id}:${m.leido_at ? 1 : 0}:${m.pending ? 1 : 0}`).join(',');
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig;
    el.innerHTML = list.length ? list.map((m) => {
        const mine = m.autor_rol === mineRol;
        const who = m.autor_rol === 'c2' ? 'Central C2' : 'Patrulla';
        const st = m.pending ? ' · ⏳ enviando' : mine && m.leido_at ? ' · ✓ leído' : '';
        return `<li class="flex ${mine ? 'justify-end' : 'justify-start'}">
            <div class="max-w-[85%] rounded-xl px-3 py-2 text-sm ${mine ? 'bg-blue-700 text-white' : 'bg-slate-800 text-slate-100 border border-slate-600'}">
                <div class="text-xs font-mono ${mine ? 'text-blue-100' : 'text-slate-300'}">${esc(who)}${m.autor_nombre ? ' · ' + esc(m.autor_nombre) : ''} · ${esc(time(m.created_at))}${st}</div>
                <p class="whitespace-pre-wrap break-words">${esc(m.texto)}</p>
            </div>
        </li>`;
    }).join('') : '<li class="text-sm text-slate-300 text-center py-2">Sin mensajes todavía.</li>';
    el.scrollTop = el.scrollHeight;
}

async function markMsgsRead(novId, fromRol) {
    const unread = [...state.mensajes.values()].filter((m) => m.novedad_id === novId && m.autor_rol === fromRol && !m.leido_at && !m.pending);
    if (!unread.length) return;
    const ts = new Date().toISOString();
    unread.forEach((m) => { m.leido_at = ts; });
    scheduleRender();
    if (fromRol === 'c2') await enqueue('rpc', { fn: 'marcar_mensajes_leidos', args: { p_novedad: novId } });
    else await sb.rpc('marcar_mensajes_leidos', { p_novedad: novId });
}

function detectNewMessages(initial) {
    const me = state.session?.user?.id;
    for (const m of state.mensajes.values()) {
        if (state.knownMsgs.has(m.id)) continue;
        state.knownMsgs.add(m.id);
        if (initial || m.leido_at || m.pending || (me && m.autor_id === me)) continue;
        if (Date.now() - new Date(m.created_at).getTime() > 10 * 60e3) continue;
        const r = state.reports.get(m.novedad_id);
        if (m.autor_rol === 'c2' && isMobVisible() && isMyReport(r)) {
            if (state.chatNovedadId === m.novedad_id) { tone(false); continue; } // ya está leyendo el hilo
            state.bannerNovedadId = m.novedad_id;
            $('mob-banner-title').textContent = 'Mensaje de Central C2';
            $('mob-banner-text').textContent = m.texto;
            $('mob-banner-open').textContent = 'Ver mensaje';
            $('mob-assignment-banner').hidden = false;
            tone(false);
            if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
            announce(`Mensaje de Central C2: ${m.texto}`);
        } else if (m.autor_rol === 'patrullero' && isCommand()) {
            if (state.selectedReportId === m.novedad_id && !$('c2-report-modal').hidden) { tone(false); continue; }
            tone(false);
            toast(`Mensaje de ${r?.unidad_id || 'patrulla'}: ${m.texto}`, 'info');
        }
    }
}

async function sendC2Message(e) {
    e.preventDefault();
    const id = state.selectedReportId;
    const inp = $('modal-rep-chat-input');
    const texto = inp.value.trim();
    if (!id || !texto) { inp.focus(); return; }
    const btn = $('modal-rep-chat-form').querySelector('button[type="submit"]');
    btn.disabled = true;
    const res = await rpc('enviar_mensaje_novedad', { p_novedad: id, p_texto: texto, p_id: uuid() });
    btn.disabled = false;
    if (!res.ok) return;
    if (res.data) { const m = normMsg(res.data); state.mensajes.set(m.id, m); state.knownMsgs.add(m.id); }
    inp.value = '';
    scheduleRender();
    toast('Mensaje enviado a la patrulla.', 'success');
}

function openMobileChat(id) {
    const r = state.reports.get(id);
    $('mob-assignment-banner').hidden = true;
    state.bannerNovedadId = null;
    if (!r) { switchMobileTab('ordenes'); return; }
    state.chatNovedadId = id;
    $('mob-chat-title').textContent = `${cat(r.categoria).label} · ${r.subtipo || r.descripcion || ''}`;
    $('mob-chat-list').dataset.sig = '';
    openModal('mob-chat-modal', () => { state.chatNovedadId = null; });
    renderMobileChat();
}
function renderMobileChat() {
    const id = state.chatNovedadId;
    if (!id) return;
    renderChatList($('mob-chat-list'), msgsFor(id), state.perfil?.rol === 'c2' ? 'c2' : 'patrullero');
    if (unreadFrom(id, 'c2')) markMsgsRead(id, 'c2');
}
async function sendMobileMessage(e) {
    e.preventDefault();
    const id = state.chatNovedadId;
    const inp = $('mob-chat-input');
    const texto = inp.value.trim().slice(0, 500);
    if (!id || !texto) { inp.focus(); return; }
    const mid = uuid();
    // Se muestra al instante; el servidor lo confirma por tiempo real. La cola
    // reintenta sin conexión y p_id evita duplicados.
    state.mensajes.set(mid, {
        id: mid, novedad_id: id, autor_id: state.session.user.id, autor_rol: state.perfil?.rol === 'c2' ? 'c2' : 'patrullero',
        autor_nombre: state.perfil?.nombre || '', texto, created_at: new Date().toISOString(), leido_at: null, pending: true,
    });
    state.knownMsgs.add(mid);
    inp.value = '';
    scheduleRender();
    await enqueue('rpc', { fn: 'enviar_mensaje_novedad', args: { p_novedad: id, p_texto: texto, p_id: mid } });
    if (navigator.onLine) toast('Mensaje enviado a Central C2.', 'success');
    else toast('Sin conexión: el mensaje se enviará al volver la red.', 'warning');
}
function submitOnEnter(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); }
}

// =====================================================================
// ESTADÍSTICAS (RPC en el servidor) Y GRÁFICOS SIN RECREAR
// =====================================================================
const charts = { cat: null, status: null, day: null, dayType: null };
function chartDefaults() {
    if (typeof Chart === 'undefined') return;
    Chart.defaults.color = '#CBD5E1';
    Chart.defaults.font.family = '"Inter Variable", Inter, system-ui, sans-serif';
    Chart.defaults.font.size = 12;
}

function presetRange(p) {
    const today = chileToday();
    if (p === 'today') return [today, today];
    if (p === '7d') return [addDays(today, -6), today];
    if (p === '30d') return [addDays(today, -29), today];
    return [null, null];
}
function setPreset(p) {
    state.an.preset = p;
    const [d, h] = presetRange(p);
    $('an-date-from').value = d || '';
    $('an-date-to').value = h || '';
    document.querySelectorAll('[data-action="an-preset"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === p)));
    loadAnalytics();
}
function onCustomRange() {
    state.an.preset = 'custom';
    document.querySelectorAll('[data-action="an-preset"]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    loadAnalytics();
}
function analyticsParams() {
    const d = $('an-date-from').value || null;
    const h = $('an-date-to').value || null;
    const c = $('an-category-filter').value;
    return { p_desde: d, p_hasta: h, p_categoria: c === 'TODAS' ? null : c };
}
const refreshAnalyticsSoon = debounce(() => loadAnalytics(), 4000);

async function loadAnalytics() {
    if (!state.session) return;
    const params = analyticsParams();
    if (params.p_desde && params.p_hasta && params.p_desde > params.p_hasta) {
        $('an-status').textContent = 'La fecha "Desde" es posterior a "Hasta".';
        return;
    }
    $('an-status').textContent = 'Actualizando…';
    const { data, error } = await sb.rpc('estadisticas', params);
    if (error) { $('an-status').textContent = `No se pudieron cargar las estadísticas: ${errMsg(error)}`; return; }
    state.an.data = data;
    $('an-status').textContent = `Periodo ${data.desde} a ${data.hasta} · actualizado ${time(new Date())}`;
    renderAnalytics();
}

function renderAnalytics() {
    const s = state.an.data;
    if (!s) return;
    const total = Number(s.total) || 0;
    const closed = Number(s.cerradas) || 0;
    $('an-kpi-total').textContent = total;
    $('an-kpi-open').textContent = (Number(s.abiertas) || 0) + (Number(s.en_atencion) || 0);
    $('an-kpi-closed').textContent = closed;
    $('an-kpi-rate').textContent = `${total ? Math.round((closed / total) * 100) : 0}% resolución`;
    $('an-kpi-sos').textContent = s.sos || 0;
    const prev = Number(s.previo?.total) || 0;
    const isAll = !analyticsParams().p_desde;
    $('an-kpi-delta').textContent = isAll ? 'Todo el historial' : prev ? `${total >= prev ? '+' : ''}${Math.round(((total - prev) / prev) * 100)}% vs periodo anterior (${prev})` : `Periodo anterior: ${prev}`;
    $('an-kpi-t-asig').textContent = fmtMinutes(s.tiempos_min?.asignacion);
    $('an-kpi-t-lleg').textContent = fmtMinutes(s.tiempos_min?.llegada);
    $('an-kpi-t-cierre').textContent = fmtMinutes(s.tiempos_min?.cierre);

    const catSel = analyticsParams().p_categoria;
    $('heatmap-filter-label').textContent = `Mostrando: ${catSel ? cat(catSel).full : 'todos los incidentes'}`;
    updateAnalyticsHeat(s.puntos || []);
    renderCharts(s, catSel);
    renderCategoryTable(s);
    renderUnitsSummary();
    $('an-top-units').innerHTML = (s.por_operador || []).length
        ? s.por_operador.map((o) => `<li class="flex justify-between gap-2 bg-tactical-card rounded-lg px-2.5 py-1.5"><span class="font-bold">${esc(o.unidad)}</span><span class="font-mono tabular">${esc(o.total)}</span></li>`).join('')
        : '<li class="text-slate-300">Sin datos en el periodo.</li>';
}

function renderCharts(s, catSel) {
    if (typeof Chart === 'undefined') return;
    const keys = Object.keys(CATS);
    const catData = keys.map((k) => Number(s.por_categoria?.[k] || 0));
    const catColors = keys.map((k) => (catSel && k !== catSel ? `${CATS[k].color}40` : CATS[k].color));
    if (!charts.cat) {
        charts.cat = new Chart($('chart-by-category'), {
            type: 'bar',
            data: { labels: keys.map((k) => CATS[k].label), datasets: [{ label: 'Incidentes', data: catData, backgroundColor: catColors, borderRadius: 6 }] },
            options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } },
                scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#1E293B' } } } },
        });
    } else {
        charts.cat.data.datasets[0].data = catData;
        charts.cat.data.datasets[0].backgroundColor = catColors;
        charts.cat.update('none');
    }

    const stData = [Number(s.abiertas) || 0, Number(s.en_atencion) || 0, Number(s.cerradas) || 0];
    if (!charts.status) {
        charts.status = new Chart($('chart-by-status'), {
            type: 'doughnut',
            data: { labels: ['Abiertas', 'En atención', 'Cerradas'], datasets: [{ data: stData, backgroundColor: [ESTADOS_REPORTE.ABIERTA.color, ESTADOS_REPORTE.EN_ATENCION.color, ESTADOS_REPORTE.CERRADA.color], borderColor: '#111827', borderWidth: 2 }] },
            options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { position: 'bottom' } } },
        });
    } else {
        charts.status.data.datasets[0].data = stData;
        charts.status.update('none');
    }

    const days = s.por_dia || [];
    const labels = days.map((d) => { const [, m, dd] = String(d.dia).split('-'); return `${dd}-${m}`; });
    const values = days.map((d) => Number(d.total) || 0);
    const type = days.length > 45 ? 'line' : 'bar';
    if (charts.day && charts.dayType !== type) { charts.day.destroy(); charts.day = null; }
    if (!charts.day) {
        charts.dayType = type;
        charts.day = new Chart($('chart-by-day'), {
            type,
            data: { labels, datasets: [{ label: 'Reportes por día', data: values, borderColor: '#60A5FA', backgroundColor: type === 'bar' ? '#3B82F6' : 'rgba(59,130,246,0.2)', fill: type === 'line', tension: 0.25, pointRadius: 0, borderRadius: 4 }] },
            options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } },
                scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#1E293B' } } } },
        });
    } else {
        charts.day.data.labels = labels;
        charts.day.data.datasets[0].data = values;
        charts.day.update('none');
    }
}

function renderCategoryTable(s) {
    const total = Number(s.total) || 0;
    const rows = s.tabla || [];
    $('an-category-table').innerHTML = rows.length ? rows.map((r) => {
        const c = cat(r.categoria);
        const n = Number(r.total) || 0;
        const closed = Number(r.cerradas) || 0;
        return `<tr>
            <td class="py-2 pr-2 font-semibold text-slate-100"><span class="inline-block w-2.5 h-2.5 rounded-full mr-2" style="background:${c.color}" aria-hidden="true"></span>${esc(c.full)}</td>
            <td class="py-2 px-2 text-right font-mono tabular font-bold text-white">${n}</td>
            <td class="py-2 px-2 text-right font-mono tabular text-slate-300">${total ? ((n / total) * 100).toFixed(1) : '0.0'}%</td>
            <td class="py-2 pl-2 text-right font-mono tabular"><span class="${ESTADOS_REPORTE.ABIERTA.text}">${n - closed}</span> / <span class="${ESTADOS_REPORTE.CERRADA.text}">${closed}</span></td>
        </tr>`;
    }).join('') : '<tr><td colspan="4" class="py-6 text-center text-slate-300">Sin incidentes registrados en este periodo.</td></tr>';
}

function renderUnitsSummary() {
    const units = activeUnits();
    const conSenal = units.filter((u) => unitSignal(u).level !== 'lost');
    $('an-kpi-units').textContent = conSenal.length;
    $('an-kpi-crew').textContent = `${conSenal.reduce((a, u) => a + u.dotacion, 0)} efectivos en calle`;
    $('an-units-summary').innerHTML = units.length ? units.map((u) => {
        const st = estadoUni(u.estado);
        const tp = tipo(u.tipo);
        const sig = unitSignal(u);
        return `<li class="p-3 rounded-xl bg-tactical-card border border-tactical-border flex items-center justify-between gap-2 text-sm ${sig.level === 'lost' ? 'opacity-60' : ''}">
            <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0" style="background:${tp.color}" aria-hidden="true"><i class="fa-solid ${tp.icon}"></i></span>
                <div class="min-w-0">
                    <div class="font-extrabold text-white truncate">${esc(u.id)} • ${esc(u.operador)}</div>
                    <div class="text-xs text-slate-300">${esc(tp.label)} • ${u.dotacion} ef. • ${esc(sig.label)}</div>
                </div>
            </div>
            <span class="text-xs font-mono font-bold ${st.text} shrink-0">${esc(st.label)}</span>
        </li>`;
    }).join('') : '<li class="col-span-full text-sm text-slate-300 text-center py-4">Sin patrullas activas en este momento.</li>';
}

function initAnalyticsMap() {
    if (maps.an || typeof L === 'undefined') return;
    maps.an = L.map('analytics-heatmap', { center: [state.base.lat, state.base.lng], zoom: 13 });
    maps.anTiles = makeTiles(true).addTo(maps.an);
}
function updateAnalyticsHeat(points) {
    $('heatmap-count-badge').textContent = `${points.length} punto${points.length === 1 ? '' : 's'}`;
    if (!maps.an || typeof L.heatLayer !== 'function') return;
    maps.an.invalidateSize();
    const sz = maps.an.getSize();
    if (!sz.x || !sz.y) return;
    const pts = points.map((p) => [Number(p[0]), Number(p[1]), 1]);
    if (!maps.anHeat) {
        maps.anHeat = L.heatLayer(pts, { radius: 28, blur: 22, maxZoom: 16, minOpacity: 0.35,
            gradient: { 0.2: '#1E3A8A', 0.4: '#0EA5E9', 0.6: '#FACC15', 0.8: '#F97316', 1.0: '#DC2626' } }).addTo(maps.an);
    } else maps.anHeat.setLatLngs(pts);
}
function fitHeat() {
    const pts = (state.an.data?.puntos || []).map((p) => [Number(p[0]), Number(p[1])]);
    if (pts.length) maps.an.fitBounds(L.latLngBounds(pts), { padding: [45, 45], maxZoom: 16 });
    else maps.an.setView([state.base.lat, state.base.lng], 13);
}
function toggleHeatTheme(btn) {
    maps.anDark = !maps.anDark;
    maps.an.removeLayer(maps.anTiles);
    maps.anTiles = makeTiles(maps.anDark).addTo(maps.an);
    maps.anTiles.bringToBack();
    btn.setAttribute('aria-pressed', String(maps.anDark));
    btn.innerHTML = maps.anDark ? '<i class="fa-solid fa-moon text-blue-300" aria-hidden="true"></i> Noche' : '<i class="fa-solid fa-sun text-amber-300" aria-hidden="true"></i> Día';
}

function printReport() {
    const p = analyticsParams();
    $('print-meta').textContent = `Periodo: ${state.an.data?.desde ?? '—'} a ${state.an.data?.hasta ?? '—'} · Categoría: ${p.p_categoria ? cat(p.p_categoria).full : 'todas'} · Generado por ${state.perfil.nombre} el ${dateTime(new Date())}`;
    window.print();
}

// =====================================================================
// EXPORTACIÓN CSV (rango completo desde el servidor)
// =====================================================================
function csvCell(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
}
async function exportCSV() {
    const btn = $('btn-export-csv');
    btn.disabled = true;
    try {
        const params = isC2Visible() && $('an-date-from').value ? analyticsParams() : (() => { const [d, h] = presetRange('30d'); return { p_desde: d, p_hasta: h, p_categoria: null }; })();
        const rows = [];
        for (let offset = 0; ; offset += 1000) {
            const { data, error } = await sb.rpc('exportar_novedades', { p_desde: params.p_desde, p_hasta: params.p_hasta, p_categoria: params.p_categoria, p_offset: offset, p_limit: 1000 });
            if (error) throw error;
            rows.push(...data);
            if (data.length < 1000) break;
        }
        const filtered = rows;
        const headers = ['Folio', 'ID', 'Fecha_Hora', 'Unidad', 'Operador', 'Categoria', 'Subtipo', 'Criticidad', 'Estado', 'Unidad_Asignada',
            'Asignada', 'En_Lugar', 'Cerrada', 'Latitud', 'Longitud', 'Precision_m', 'Direccion', 'Descripcion', 'Foto_SHA256'];
        const lines = filtered.map((r) => [r.folio, r.id, dateTime(r.creado_at), r.unidad_id, r.operador, r.categoria, r.subtipo, r.criticidad,
            r.estado_c2, r.unidad_asignada, r.asignada_at ? dateTime(r.asignada_at) : '', r.en_lugar_at ? dateTime(r.en_lugar_at) : '',
            r.cerrada_at ? dateTime(r.cerrada_at) : '', r.lat, r.lng, r.gps_precision ? Math.round(r.gps_precision) : '', r.direccion, r.descripcion, r.foto_sha256].map(csvCell).join(';'));
        const csv = '﻿' + [headers.join(';'), ...lines].join('\r\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `VARAN_C2_${params.p_desde || 'inicio'}_${params.p_hasta || chileToday()}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        toast(`Bitácora CSV descargada (${filtered.length} registros).`, 'success');
    } catch (e) {
        toast(`No se pudo exportar: ${errMsg(e)}`, 'error');
    } finally {
        btn.disabled = false;
    }
}

// =====================================================================
// PERFILES (Edge Function admin-usuarios) Y BITÁCORA
// =====================================================================
async function adminCall(body) {
    const { data, error } = await sb.functions.invoke('admin-usuarios', { body });
    if (error) {
        let msg = errMsg(error);
        try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
        throw new Error(msg);
    }
    return data;
}
async function loadUsers() {
    const { data, error } = await sb.from('perfiles').select('*').order('created_at');
    if (error) { toast(`No se pudieron cargar los perfiles: ${errMsg(error)}`, 'error'); return; }
    state.users = data;
    renderUsers();
}
function renderUsers() {
    const users = state.users;
    $('cfg-users-count').textContent = `${users.length} perfil${users.length === 1 ? '' : 'es'}`;
    const me = state.session?.user?.id;
    $('cfg-users-list').innerHTML = users.length ? users.map((u) => {
        const cargo = cargoOf(u);
        const role = CARGOS[cargo];
        return `<li class="p-3 rounded-xl bg-tactical-card border ${u.activo ? 'border-tactical-border' : 'border-red-500/50 opacity-80'} flex flex-wrap items-center justify-between gap-2 text-sm">
            <div class="space-y-0.5 min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="font-extrabold text-white">${esc(u.nombre)}</span>
                    <span class="font-mono text-sm text-blue-200">@${esc(u.username)}</span>
                    <span class="chip ${role.badge}">${esc(role.label)}</span>
                    ${!u.activo ? '<span class="chip font-mono bg-red-600/30 text-red-100">Suspendido</span>' : ''}
                    ${u.id === me ? '<span class="chip bg-slate-700 text-slate-100">Tú</span>' : ''}
                </div>
                <div class="text-xs text-slate-300 font-mono">${u.unidad_asignada ? 'Unidad habitual: ' + esc(u.unidad_asignada) : 'Sin unidad fija'}</div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
                ${u.id !== me ? `<label class="sr-only" for="usr-cargo-${esc(u.id)}">Perfil de ${esc(u.username)}</label>
                <select id="usr-cargo-${esc(u.id)}" data-user-cargo="${esc(u.id)}" class="field py-1 text-xs w-auto">
                    ${Object.entries(CARGOS).map(([k, c]) => `<option value="${k}"${k === cargo ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}
                </select>` : ''}
                <button type="button" data-action="user-reset" data-id="${esc(u.id)}" class="btn-ghost py-1 text-xs"><i class="fa-solid fa-key text-amber-300" aria-hidden="true"></i> Clave</button>
                ${u.id !== me ? `
                <button type="button" data-action="user-toggle" data-id="${esc(u.id)}" class="${u.activo ? 'btn-warn' : 'btn-success'} py-1 text-xs">${u.activo ? 'Suspender' : 'Activar'}</button>
                <button type="button" data-action="user-delete" data-id="${esc(u.id)}" class="btn-danger btn-icon py-1 text-xs" aria-label="Eliminar perfil ${esc(u.username)}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>` : ''}
            </div>
        </li>`;
    }).join('') : '<li class="text-sm text-slate-300 text-center py-4">No hay perfiles registrados.</li>';
}
async function createUser(e) {
    e.preventDefault();
    const body = {
        accion: 'crear',
        nombre: $('usr-new-nombre').value.trim(),
        username: $('usr-new-username').value.trim().toLowerCase(),
        password: $('usr-new-password').value,
        cargo: $('usr-new-role').value,
        unidad_asignada: normUnitId($('usr-new-unidad').value),
    };
    if (!body.nombre || !/^[a-z0-9._-]{3,32}$/.test(body.username) || body.password.length < 8) {
        toast('Completa nombre, usuario válido y contraseña de al menos 8 caracteres.', 'warning');
        return;
    }
    try {
        await adminCall(body);
        e.target.reset();
        toast(`Perfil @${body.username} (${CARGOS[body.cargo].label}) creado.`, 'success');
        loadUsers();
    } catch (err) { toast(errMsg(err), 'error'); }
}
function openResetPwd(id) {
    const u = state.users.find((x) => x.id === id);
    if (!u) return;
    state.pendingUserReset = id;
    $('reset-pwd-username').textContent = `@${u.username}`;
    $('reset-pwd-input').value = '';
    openModal('c2-reset-pwd-modal', () => { state.pendingUserReset = null; });
}
async function saveResetPwd(e) {
    e.preventDefault();
    const pwd = $('reset-pwd-input').value;
    if (pwd.length < 8) { toast('La contraseña debe tener al menos 8 caracteres.', 'warning'); return; }
    try {
        await adminCall({ accion: 'cambiar_clave', id: state.pendingUserReset, password: pwd });
        closeModal($('c2-reset-pwd-modal'));
        toast('Contraseña actualizada.', 'success');
    } catch (err) { toast(errMsg(err), 'error'); }
}
async function toggleUser(id) {
    const u = state.users.find((x) => x.id === id);
    if (!u) return;
    try {
        await adminCall({ accion: 'activar', id, activo: !u.activo });
        toast(`Usuario @${u.username} ${u.activo ? 'suspendido (sesiones cerradas)' : 'activado'}.`, 'info');
        loadUsers();
    } catch (err) { toast(errMsg(err), 'error'); }
}
async function changeUserCargo(sel) {
    const id = sel.dataset.userCargo;
    const u = state.users.find((x) => x.id === id);
    if (!u || !CARGOS[sel.value]) return;
    const antes = cargoOf(u);
    const ok = await confirmAction({ title: 'Cambiar perfil', msg: `¿Cambiar el perfil de ${u.nombre} (@${u.username}) de «${CARGOS[antes].label}» a «${CARGOS[sel.value].label}»?`, okLabel: 'Cambiar' });
    if (!ok) { sel.value = antes; return; }
    try {
        await adminCall({ accion: 'cambiar_perfil', id, cargo: sel.value });
        toast(`@${u.username} ahora es ${CARGOS[sel.value].label}.`, 'success');
    } catch (err) { toast(errMsg(err), 'error'); }
    loadUsers();
}
async function deleteUser(id) {
    const u = state.users.find((x) => x.id === id);
    if (!u) return;
    const ok = await confirmAction({ title: 'Eliminar perfil', msg: `¿Eliminar el perfil de ${u.nombre} (@${u.username})? Sus registros históricos se conservan en la bitácora.`, okLabel: 'Eliminar' });
    if (!ok) return;
    try {
        await adminCall({ accion: 'eliminar', id });
        toast(`Perfil @${u.username} eliminado.`, 'info');
        loadUsers();
    } catch (err) { toast(errMsg(err), 'error'); }
}

const AUDIT_FIELDS = ['estado_c2', 'unidad_asignada', 'estado', 'tarea_tipo', 'eliminado_at', 'atendido_at', 'leida_at', 'activo', 'rol', 'cargo', 'nombre'];
async function loadAudit() {
    const { data, error } = await sb.from('bitacora').select('*').order('ts', { ascending: false }).limit(100);
    if (error) { toast(errMsg(error), 'error'); return; }
    if (!state.users.length) await loadUsers();
    const names = new Map(state.users.map((u) => [u.id, u.username]));
    const acc = { INSERT: 'creó', UPDATE: 'modificó', DELETE: 'eliminó' };
    $('audit-table').innerHTML = data.length ? data.map((b) => {
        const changes = b.accion === 'UPDATE'
            ? AUDIT_FIELDS.filter((k) => JSON.stringify(b.antes?.[k]) !== JSON.stringify(b.despues?.[k]))
                .map((k) => `${k}: ${b.antes?.[k] ?? '∅'} → ${b.despues?.[k] ?? '∅'}`).join(' · ')
            : '';
        return `<tr>
            <td class="py-1.5 pr-2 font-mono text-xs whitespace-nowrap">${esc(dateTime(b.ts))}</td>
            <td class="py-1.5 px-2">${esc(b.actor ? '@' + (names.get(b.actor) || b.actor.slice(0, 8)) : 'sistema')}${b.actor_rol ? ` <span class="text-xs text-slate-400">(${esc(b.actor_rol)})</span>` : ''}</td>
            <td class="py-1.5 px-2">${esc(acc[b.accion] || b.accion)} ${esc(b.tabla)}</td>
            <td class="py-1.5 pl-2 text-xs"><span class="font-mono">${esc(String(b.registro_id || '').slice(0, 12))}</span>${changes ? `<div class="text-slate-300">${esc(changes)}</div>` : ''}</td>
        </tr>`;
    }).join('') : '<tr><td colspan="4" class="py-4 text-center text-slate-300">Sin registros.</td></tr>';
}
async function clearAll() {
    const ok = await confirmAction({
        title: 'Limpiar operación',
        msg: 'Se archivarán TODAS las novedades, se cancelarán las órdenes y se quitarán patrullas y áreas. Los perfiles, la bitácora y los registros archivados se conservan para auditoría.',
        okLabel: 'Limpiar', typed: 'LIMPIAR',
    });
    if (!ok) return;
    const res = await rpc('limpiar_operacion', { p_confirmacion: 'LIMPIAR' }, 'Operación limpiada. Registros archivados.');
    if (res.ok) loadAll();
}

// =====================================================================
// PESTAÑAS
// =====================================================================
function switchC2Tab(tab) {
    if (state.mode === 'ejecutivo') tab = 'analitica';
    state.c2Tab = tab;
    for (const t of ['tactica', 'ordenes', 'analitica', 'config']) {
        $(`c2-tab-${t}`).hidden = t !== tab;
        $(`c2-nav-${t}`).setAttribute('aria-selected', String(t === tab));
        $(`c2-nav-${t}`).tabIndex = t === tab ? 0 : -1;
    }
    if (tab === 'tactica') {
        initC2Map();
        setTimeout(() => { maps.c2?.invalidateSize(); renderC2Map(); }, 60);
    }
    if (tab === 'ordenes') renderC2Ordenes();
    if (tab === 'config') { loadUsers(); fillBaseForm(); }
    if (tab === 'analitica') {
        initAnalyticsMap();
        chartDefaults();
        if (!$('an-date-from').value && state.an.preset !== 'all' && state.an.preset !== 'custom') {
            const [d, h] = presetRange(state.an.preset);
            $('an-date-from').value = d;
            $('an-date-to').value = h;
        }
        setTimeout(() => { maps.an?.invalidateSize(); loadAnalytics(); }, 60);
        renderUnitsSummary();
    }
    scheduleRender();
}
function switchMobileTab(tab) {
    state.mobTab = tab;
    for (const t of ['tactica', 'ordenes', 'config']) {
        $(`mob-tab-${t}`).hidden = t !== tab;
        $(`mob-nav-${t}`).setAttribute('aria-selected', String(t === tab));
        $(`mob-nav-${t}`).tabIndex = t === tab ? 0 : -1;
    }
    if (tab === 'tactica') {
        initMobileMap();
        setTimeout(() => { maps.mob?.invalidateSize(); maps.mobFollow = true; renderMobileMap(); }, 60);
    }
    if (tab === 'config') prefillShiftForm();
    scheduleRender();
}
// Flechas izquierda/derecha entre pestañas (patrón ARIA tabs)
document.querySelectorAll('[role="tablist"]').forEach((list) => {
    list.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const tabs = [...list.querySelectorAll('[role="tab"]')];
        const i = tabs.indexOf(document.activeElement);
        if (i < 0) return;
        const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        next.focus();
        next.click();
    });
});

// =====================================================================
// DELEGACIÓN DE EVENTOS (sin handlers inline: compatible con CSP estricta)
// =====================================================================
const ACTIONS = {
    'toggle-audio': (el) => {
        state.muted = !state.muted;
        el.setAttribute('aria-pressed', String(state.muted));
        el.setAttribute('aria-label', state.muted ? 'Activar alertas sonoras' : 'Silenciar alertas sonoras');
        $('icon-audio').className = state.muted ? 'fa-solid fa-volume-xmark text-red-300' : 'fa-solid fa-volume-high';
        if (state.muted) setSosAlarm(false); else scheduleRender();
    },
    'export-csv': () => exportCSV(),
    logout: () => logout(),
    refresh: () => loadAll({ silent: false }),
    'c2-tab': (el) => switchC2Tab(el.dataset.tab),
    'mob-tab': (el) => switchMobileTab(el.dataset.tab),
    'report-filter': (el) => {
        state.reportFilter = el.dataset.filter;
        document.querySelectorAll('[data-action="report-filter"]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
        renderC2Reports();
    },
    'toggle-map-theme': (el) => toggleC2Theme(el),
    'toggle-trails': (el) => { maps.showTrails = !maps.showTrails; el.setAttribute('aria-pressed', String(maps.showTrails)); renderC2Map(); },
    'toggle-c2-heat': (el) => { maps.showHeat = !maps.showHeat; el.setAttribute('aria-pressed', String(maps.showHeat)); renderC2Map(); },
    'fit-map': () => fitC2(),
    'draw-start': () => drawStart(),
    'area-coords': () => areaCoordsStart(),
    'base-locate': () => baseLocate(),
    'base-show': () => baseShow(),
    'base-edit': () => baseEdit(),
    'assign-area': (el) => openAreaAssign(el.dataset.id),
    'draw-from-orders': () => { switchC2Tab('tactica'); setTimeout(drawStart, 120); },
    'draw-undo': () => { maps.draw.points.pop(); redrawDraft(); },
    'draw-finish': () => drawFinish(),
    'draw-cancel': () => drawCancel(),
    'focus-unit': (el) => {
        const u = state.units.get(el.dataset.id);
        if (u?.lat !== null && maps.c2) { maps.c2.setView([u.lat, u.lng], 16, { animate: true }); maps.units.get(u.id)?.openPopup(); }
    },
    'open-task': (el) => openTask(el.dataset.id),
    'cancel-order': (el) => cancelOrder(el.dataset.id),
    'delete-unit': (el) => deleteUnit(el.dataset.id),
    'delete-area': (el) => deleteArea(el.dataset.id),
    'open-report': (el) => openReport(el.dataset.id),
    'cancel-dispatch': (el) => modalCancelDispatch(el.dataset.id),
    'quick-dispatch': (el) => modalDispatch(el.dataset.id),
    'modal-dispatch': () => modalDispatch(),
    'modal-cancel-dispatch': () => modalCancelDispatch(),
    'modal-status': (el) => modalStatus(el.dataset.status),
    'modal-hide': () => modalHide(),
    'modal-delete': () => modalDelete(),
    'close-modal': (el) => closeModal(el.closest('.modal-backdrop')),
    'sos-attend': (el) => attendSos(el.dataset.id),
    'an-preset': (el) => setPreset(el.dataset.preset),
    'analytics-refresh': () => loadAnalytics(),
    'toggle-heat-theme': (el) => toggleHeatTheme(el),
    'fit-heat': () => fitHeat(),
    'print-report': () => printReport(),
    'user-reset': (el) => openResetPwd(el.dataset.id),
    'user-toggle': (el) => toggleUser(el.dataset.id),
    'user-delete': (el) => deleteUser(el.dataset.id),
    'load-audit': () => loadAudit(),
    'clear-all': () => clearAll(),
    'mob-cat': (el) => { state.selectedCat = el.dataset.cat; renderMobileCategories(); $('mob-category-grid').querySelector(`[data-cat="${el.dataset.cat}"]`)?.focus(); },
    'mob-clear-photo': () => clearPhoto(),
    'mob-center-map': () => { maps.mobFollow = true; renderMobileMap(); const f = state.lastFix; if (f && maps.mob) maps.mob.setView([f.lat, f.lng], 16); },
    'mob-stop-gps': () => stopGPS(true),
    'mob-open-latest-order': () => (state.bannerNovedadId
        ? openMobileChat(state.bannerNovedadId)
        : openMobileOrder(myOrders().find((o) => o.estado === 'EMITIDA' && !o.leida_at)?.id || myOrders()[0]?.id)),
    'mob-open-chat': (el) => openMobileChat(el.dataset.id),
    'mob-open-order': (el) => openMobileOrder(el.dataset.id),
    'mob-dismiss-alert': () => { $('mob-assignment-banner').hidden = true; state.bannerNovedadId = null; },
    'mob-ack-order': () => ackOrder(),
    'mob-report-action': (el) => mobileReportAction(el.dataset.id, el.dataset.op),
    'outbox-click': () => onOutboxClick(),
};
document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const fn = ACTIONS[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('pointerdown', ensureAudio, { passive: true });

$('login-form').addEventListener('submit', handleLogin);
function syncLoginProfile() {
    const c = CARGOS[$('login-profile').value];
    $('login-dual-wrap').hidden = c?.rol !== 'c2';
    if (c?.rol !== 'c2') $('login-dual-mode').checked = false;
}
$('login-profile').addEventListener('change', syncLoginProfile);
if (CARGOS[lsGet('varan_login_perfil', '')]) $('login-profile').value = lsGet('varan_login_perfil', '');
syncLoginProfile();
$('cfg-users-list').addEventListener('change', (e) => { if (e.target.matches('[data-user-cargo]')) changeUserCargo(e.target); });
$('btn-toggle-password').addEventListener('click', (e) => {
    const input = $('login-password');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    e.currentTarget.setAttribute('aria-pressed', String(show));
    e.currentTarget.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    e.currentTarget.querySelector('i').className = show ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
});
$('task-form').addEventListener('submit', saveTask);
$('area-form').addEventListener('submit', saveArea);
$('area-assign-form').addEventListener('submit', saveAreaAssign);
$('base-form').addEventListener('submit', saveBase);
$('area-modal-coords').addEventListener('input', onAreaCoordsInput);
$('reset-pwd-form').addEventListener('submit', saveResetPwd);
$('new-user-form').addEventListener('submit', createUser);
$('mob-shift-form').addEventListener('submit', startShift);
$('mob-report-form').addEventListener('submit', submitReport);
$('modal-rep-chat-form').addEventListener('submit', sendC2Message);
$('mob-chat-form').addEventListener('submit', sendMobileMessage);
$('modal-rep-chat-input').addEventListener('keydown', submitOnEnter);
$('mob-cfg-estado').addEventListener('change', () => { if (myUnit()) changeMobileStatus(); });
$('mob-photo-input').addEventListener('change', onPhotoSelected);
$('an-date-from').addEventListener('change', onCustomRange);
$('an-date-to').addEventListener('change', onCustomRange);
$('an-category-filter').addEventListener('change', () => loadAnalytics());
$('an-category-filter').innerHTML = '<option value="TODAS">Todos los incidentes</option>' +
    Object.keys(CATS).map((k) => `<option value="${k}">${esc(CATS[k].full)}</option>`).join('');

const sosBtn = $('btn-sos-hold');
sosBtn.addEventListener('pointerdown', sosStart);
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => sosBtn.addEventListener(ev, sosCancel));
sosBtn.addEventListener('contextmenu', (e) => e.preventDefault());
sosBtn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) sosStart(e); });
sosBtn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') sosCancel(); });
sosBtn.addEventListener('blur', sosCancel);

// Botón de cola offline (se crea como botón accesible)
(() => {
    const old = $('mob-outbox-badge');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'mob-outbox-badge';
    btn.hidden = true;
    btn.dataset.action = 'outbox-click';
    old.replaceWith(btn);
})();

window.addEventListener('online', () => {
    if (!state.session) return;
    state.realtime = 'connecting';
    subscribeRealtime();
    renderConnection();
    flushOutbox();
    loadAll();
});
window.addEventListener('offline', () => { state.realtime = 'offline'; renderConnection(); });
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !state.session) return;
    loadAll();
    flushOutbox();
    if (state.gpsWatchId !== null) requestWakeLock();
});

// =====================================================================
// ARRANQUE
// =====================================================================
function startClock() {
    const tick = () => { $('tactical-clock').textContent = fmtClock.format(new Date()); };
    tick();
    setInterval(tick, 1000);
}

async function boot() {
    $('entry-brand-title').textContent = CFG.BRAND;
    document.title = `${CFG.BRAND} • Comando, Patrullaje y Dirección`;
    renderMobileCategories();
    startClock();
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    if (!window.supabase || typeof L === 'undefined') {
        $('login-error-msg').textContent = 'No se pudieron cargar los componentes de la aplicación. Recarga la página.';
        $('login-error-msg').classList.remove('hidden');
        return;
    }
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'varan-c2-auth' },
    });
    sb.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT' && state.session) logout(true);
    });
    try {
        await restoreSession();
    } catch (e) {
        console.error('Error restaurando sesión', e);
    }
}

boot();
})();

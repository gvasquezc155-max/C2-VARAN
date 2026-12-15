/* Cliente Supabase simulado para pruebas E2E (no se publica en producción:
 * las pruebas lo sirven en lugar de vendor/supabase/supabase.js).
 * La "base de datos" vive en localStorage para que varias pestañas del mismo
 * contexto (C2, patrullero, ejecutivo) compartan datos y reciban "realtime"
 * mediante el evento storage. Replica las reglas de autorización principales
 * de las RPC de la migración para validar el comportamiento de la UI. */
(() => {
'use strict';
const DBKEY = '__mockdb';
const USERS = {
    'admin@varan.local': { id: 'u-c2', password: 'clave-segura-1', username: 'admin', nombre: 'Comandante Rojas', rol: 'c2', cargo: 'administrador', unidad_asignada: '' },
    'operador@varan.local': { id: 'u-op', password: 'clave-segura-1', username: 'operador', nombre: 'Operador Mena', rol: 'c2', cargo: 'puesto_mando', unidad_asignada: '' },
    'pat1@varan.local': { id: 'u-p1', password: 'clave-segura-1', username: 'pat1', nombre: 'Inspector Soto', rol: 'patrullero', cargo: 'patrullero', unidad_asignada: 'MOVIL-01' },
    'alcalde@varan.local': { id: 'u-ej', password: 'clave-segura-1', username: 'alcalde', nombre: 'Alcaldesa Díaz', rol: 'ejecutivo', cargo: 'alcalde', unidad_asignada: '' },
    'susp@varan.local': { id: 'u-su', password: 'clave-segura-1', username: 'susp', nombre: 'Suspendido', rol: 'patrullero', cargo: 'patrullero', unidad_asignada: '', activo: false },
};
const TABLES = ['unidades', 'novedades', 'areas_patrulla', 'ordenes', 'novedades_ocultas', 'bitacora', 'perfiles', 'mensajes_novedad', 'puesto_mando'];

function load() {
    try { const v = JSON.parse(localStorage.getItem(DBKEY)); if (v) return v; } catch { /* vacío */ }
    const db = Object.fromEntries(TABLES.map((t) => [t, []]));
    db.perfiles = Object.values(USERS).map((u) => ({ id: u.id, username: u.username, nombre: u.nombre, rol: u.rol, cargo: u.cargo, unidad_asignada: u.unidad_asignada, activo: u.activo !== false, created_at: '2026-12-01T12:00:00Z' }));
    return db;
}
let db = load();
function save() { localStorage.setItem(DBKEY, JSON.stringify(db)); }
window.__mockSeed = (patch) => { db = load(); Object.assign(db, patch); save(); };
window.__mockDb = () => load();

const pk = (t) => (t === 'novedades_ocultas' ? (r) => `${r.usuario_id}|${r.novedad_id}` : (r) => r.id);
const now = () => new Date().toISOString();
const err = (message, code = 'P0001') => ({ message, code });
const offlineErr = () => ({ message: 'Failed to fetch', status: 0 });

// --- Realtime local ---------------------------------------------------
const channels = new Set();
function emit(table, eventType, row, old) {
    for (const ch of channels) {
        if (!ch.subscribed) continue;
        for (const h of ch.handlers) if (h.table === table) setTimeout(() => h.cb({ eventType, new: row || {}, old: old || {} }), 0);
    }
}
function diffEmit(prev, next) {
    for (const t of ['unidades', 'novedades', 'areas_patrulla', 'ordenes', 'mensajes_novedad', 'puesto_mando']) {
        const key = pk(t);
        const a = new Map((prev[t] || []).map((r) => [key(r), r]));
        const b = new Map((next[t] || []).map((r) => [key(r), r]));
        for (const [k, r] of b) if (JSON.stringify(a.get(k)) !== JSON.stringify(r)) emit(t, a.has(k) ? 'UPDATE' : 'INSERT', r, a.get(k));
        for (const [k, r] of a) if (!b.has(k)) emit(t, 'DELETE', null, r);
    }
}
window.addEventListener('storage', (e) => {
    if (e.key !== DBKEY) return;
    const prev = db;
    db = load();
    diffEmit(prev, db);
});
function commit(fn) {
    const prev = JSON.parse(JSON.stringify(db));
    db = load();
    const res = fn();
    save();
    diffEmit(prev, db);
    return res;
}

// --- Sesión por pestaña -------------------------------------------------
const SKEY = '__mocksession';
let authCbs = [];
const getSession = () => { try { return JSON.parse(sessionStorage.getItem(SKEY)); } catch { return null; } };
const uid = () => getSession()?.user?.id || null;
const perfil = () => db.perfiles.find((p) => p.id === uid()) || null;
function exigir(roles) {
    const p = perfil();
    if (!p || !p.activo || !roles.includes(p.rol)) throw err('Acción no autorizada para su perfil', '42501');
    return p;
}
const miUnidad = () => db.unidades.find((u) => u.usuario_id === uid());

// --- RPC ----------------------------------------------------------------
const RPC = {
    mi_perfil: () => perfil(),
    iniciar_turno: (a) => commit(() => {
        const p = exigir(['patrullero', 'c2']);
        let u = db.unidades.find((x) => x.id === a.p_unidad);
        if (u && u.usuario_id && u.usuario_id !== p.id && u.estado !== 'FUERA_SERVICIO' && Date.now() - new Date(u.last_seen || 0) < 600000) {
            throw err(`La unidad ${a.p_unidad} está en uso por otro operador`);
        }
        db.unidades.forEach((x) => { if (x.usuario_id === p.id && x.id !== a.p_unidad) x.usuario_id = null; });
        if (!u) { u = { id: a.p_unidad, tarea_tipo: 'Sin orden asignada', tarea_detalle: '', velocidad: 0 }; db.unidades.push(u); }
        Object.assign(u, { usuario_id: p.id, operador: a.p_operador, tipo: a.p_tipo, dotacion: a.p_dotacion, estado: a.p_estado, lat: a.p_lat, lng: a.p_lng, last_seen: now() });
        return u;
    }),
    reportar_posicion: (a) => commit(() => {
        exigir(['patrullero', 'c2']);
        const u = miUnidad();
        if (u) Object.assign(u, { lat: a.p_lat, lng: a.p_lng, velocidad: a.p_velocidad, gps_precision: a.p_precision, rumbo: a.p_rumbo, last_seen: now() });
    }),
    cambiar_estado_unidad: (a) => commit(() => { exigir(['patrullero', 'c2']); const u = miUnidad(); if (u) u.estado = a.p_estado; }),
    registrar_novedad: (a) => commit(() => {
        exigir(['patrullero', 'c2']);
        const u = miUnidad();
        if (!u) throw err('No tienes un turno activo');
        if (db.novedades.some((n) => n.id === a.p_id)) return null;
        if (a.p_foto_path && !a.p_foto_path.startsWith(`${uid()}/`)) throw err('Ruta de evidencia inválida');
        db.novedades.push({ id: a.p_id, folio: db.novedades.length + 1, unidad_id: u.id, operador: u.operador, categoria: a.p_categoria, subtipo: a.p_subtipo,
            descripcion: a.p_descripcion, lat: a.p_lat ?? u.lat, lng: a.p_lng ?? u.lng, gps_precision: a.p_precision, creado_at: a.p_creado_at,
            estado_c2: 'ABIERTA', unidad_asignada: '', foto_path: a.p_foto_path, foto_sha256: a.p_foto_sha256, direccion: a.p_direccion,
            criticidad: a.p_categoria === 'SEGURIDAD' ? 'ALTA' : 'MEDIA', creado_por: uid() });
        return null;
    }),
    activar_sos: (a) => commit(() => {
        exigir(['patrullero', 'c2']);
        const u = miUnidad();
        if (!u) throw err('No tienes un turno activo');
        if (db.novedades.some((n) => n.id === a.p_id)) return null;
        u.estado = 'SOS';
        db.novedades.push({ id: a.p_id, folio: db.novedades.length + 1, unidad_id: u.id, operador: u.operador, categoria: 'SOS', subtipo: 'Activación botón de pánico en terreno',
            descripcion: `¡ALERTA S.O.S.! Unidad ${u.id}`, lat: a.p_lat ?? u.lat, lng: a.p_lng ?? u.lng, gps_precision: a.p_precision, creado_at: a.p_creado_at,
            estado_c2: 'ABIERTA', unidad_asignada: '', criticidad: 'CRITICA', creado_por: uid() });
        return null;
    }),
    atender_sos: (a) => commit(() => { exigir(['c2']); const n = db.novedades.find((x) => x.id === a.p_id); n.atendido_at = now(); n.atendido_por = uid(); }),
    despachar_novedad: (a) => commit(() => {
        exigir(['c2']);
        const n = db.novedades.find((x) => x.id === a.p_id);
        const u = db.unidades.find((x) => x.id === a.p_unidad);
        if (!n || !u) throw err('Novedad o unidad inexistente');
        n.unidad_asignada = u.id; n.estado_c2 = 'EN_ATENCION'; n.asignada_at = n.asignada_at || now();
        u.estado = 'EN_PROCEDIMIENTO'; u.tarea_tipo = `Despacho: ${n.subtipo}`; u.tarea_detalle = n.descripcion;
        db.ordenes.forEach((o) => { if (o.unidad_id === u.id && o.estado === 'EMITIDA') { o.estado = 'CANCELADA'; o.cancelada_at = now(); } });
        db.ordenes.push({ id: crypto.randomUUID(), unidad_id: u.id, tipo: u.tarea_tipo, detalle: n.descripcion, novedad_id: n.id, estado: 'EMITIDA', emitida_at: now() });
    }),
    cancelar_despacho: (a) => commit(() => {
        exigir(['c2']);
        const n = db.novedades.find((x) => x.id === a.p_id);
        const u = db.unidades.find((x) => x.id === n.unidad_asignada);
        if (u) { u.estado = 'EN_PATRULLA'; u.tarea_tipo = 'Sin orden asignada'; u.tarea_detalle = ''; }
        n.unidad_asignada = ''; n.estado_c2 = 'ABIERTA';
    }),
    asignar_orden: (a) => commit(() => {
        exigir(['c2']);
        const u = db.unidades.find((x) => x.id === a.p_unidad);
        u.tarea_tipo = a.p_tipo; u.tarea_detalle = a.p_detalle;
        db.ordenes.push({ id: crypto.randomUUID(), unidad_id: u.id, tipo: a.p_tipo, detalle: a.p_detalle, estado: 'EMITIDA', emitida_at: now() });
    }),
    cancelar_orden_unidad: (a) => commit(() => {
        exigir(['c2']);
        const u = db.unidades.find((x) => x.id === a.p_unidad);
        u.tarea_tipo = 'Sin orden asignada'; u.tarea_detalle = '';
        db.ordenes.forEach((o) => { if (o.unidad_id === u.id && o.estado === 'EMITIDA') { o.estado = 'CANCELADA'; o.cancelada_at = now(); } });
    }),
    acusar_orden: (a) => commit(() => {
        exigir(['patrullero', 'c2']);
        const o = db.ordenes.find((x) => x.id === a.p_id);
        if (!o || o.unidad_id !== miUnidad()?.id) throw err('Orden no encontrada');
        o.leida_at = o.leida_at || now();
    }),
    actualizar_novedad_terreno: (a) => commit(() => {
        exigir(['patrullero', 'c2']);
        const n = db.novedades.find((x) => x.id === a.p_id);
        if (a.p_accion === 'EN_LUGAR') { n.estado_c2 = 'EN_ATENCION'; n.en_lugar_at = n.en_lugar_at || now(); }
        else { n.estado_c2 = 'CERRADA'; n.cerrada_at = now(); }
    }),
    fijar_puesto_mando: (a) => commit(() => {
        exigir(['c2']);
        if (!(a.p_lat >= -90 && a.p_lat <= 90 && a.p_lng >= -180 && a.p_lng <= 180)) throw err('Coordenadas fuera de rango');
        db.puesto_mando = db.puesto_mando || [];
        const prev = db.puesto_mando[0];
        const row = { id: 1, nombre: (a.p_nombre || '').trim() || prev?.nombre || 'Puesto de Mando C2', lat: a.p_lat, lng: a.p_lng, actualizado_at: now() };
        db.puesto_mando = [row];
        return row;
    }),
    asignar_area: (a) => commit(() => {
        exigir(['c2']);
        const area = db.areas_patrulla.find((x) => x.id === a.p_area);
        if (!area) throw err('Área no encontrada');
        const nuevas = [...new Set(a.p_unidades || [])].sort();
        if (nuevas.some((id) => !db.unidades.some((u) => u.id === id))) throw err('Una o más patrullas no existen');
        const tipoA = `Patrullaje de área: ${area.nombre}`;
        const det = (a.p_detalle || '').trim() || `Patrullar el área "${area.nombre}" marcada en su mapa.`;
        const antes = area.unidades || [];
        antes.filter((id) => !nuevas.includes(id)).forEach((id) => {
            db.ordenes.forEach((o) => { if (o.unidad_id === id && o.area_id === area.id && o.estado === 'EMITIDA') { o.estado = 'CANCELADA'; o.cancelada_at = now(); } });
            const u = db.unidades.find((x) => x.id === id);
            if (u && u.tarea_tipo === tipoA) { u.tarea_tipo = 'Sin orden asignada'; u.tarea_detalle = ''; }
        });
        const enviadas = [];
        nuevas.forEach((id) => {
            if (db.ordenes.some((o) => o.unidad_id === id && o.area_id === area.id && o.estado === 'EMITIDA' && o.detalle === det)) return;
            db.ordenes.forEach((o) => { if (o.unidad_id === id && o.estado === 'EMITIDA') { o.estado = 'CANCELADA'; o.cancelada_at = now(); } });
            db.ordenes.push({ id: crypto.randomUUID(), unidad_id: id, tipo: tipoA, detalle: det, area_id: area.id, estado: 'EMITIDA', emitida_at: now() });
            const u = db.unidades.find((x) => x.id === id);
            u.tarea_tipo = tipoA; u.tarea_detalle = det;
            enviadas.push(id);
        });
        area.unidades = nuevas; area.unidad_asignada = nuevas.join(',');
        return { unidades: nuevas, ordenes_enviadas: enviadas };
    }),
    enviar_mensaje_novedad: (a) => commit(() => {
        const p = exigir(['c2', 'patrullero']);
        db.mensajes_novedad = db.mensajes_novedad || [];
        const texto = String(a.p_texto || '').trim().slice(0, 500);
        if (!texto) throw err('El mensaje está vacío');
        const n = db.novedades.find((x) => x.id === a.p_novedad && !x.eliminado_at);
        const u = miUnidad();
        const visible = n && (p.rol === 'c2' || n.creado_por === uid() || (u && (n.unidad_id === u.id || n.unidad_asignada === u.id)));
        if (!visible) throw err('Novedad no encontrada o sin acceso', '42501');
        const prev = a.p_id && db.mensajes_novedad.find((m) => m.id === a.p_id);
        if (prev) return prev;
        const m = { id: a.p_id || crypto.randomUUID(), novedad_id: n.id, autor_id: uid(), autor_rol: p.rol, autor_nombre: p.nombre, texto, created_at: now(), leido_at: null };
        db.mensajes_novedad.push(m);
        return m;
    }),
    marcar_mensajes_leidos: (a) => commit(() => {
        const p = exigir(['c2', 'patrullero']);
        (db.mensajes_novedad || []).forEach((m) => { if (m.novedad_id === a.p_novedad && !m.leido_at && m.autor_rol !== p.rol) m.leido_at = now(); });
    }),
    cerrar_novedad_c2: (a) => commit(() => { exigir(['c2']); const n = db.novedades.find((x) => x.id === a.p_id); n.estado_c2 = a.p_estado; if (a.p_estado === 'CERRADA') n.cerrada_at = now(); }),
    eliminar_novedad: (a) => commit(() => { exigir(['c2']); const n = db.novedades.find((x) => x.id === a.p_id); n.eliminado_at = now(); }),
    limpiar_operacion: (a) => commit(() => {
        exigir(['c2']);
        if (a.p_confirmacion !== 'LIMPIAR') throw err('Confirmación inválida');
        db.novedades.forEach((n) => { n.eliminado_at = n.eliminado_at || now(); });
        db.unidades = []; db.areas_patrulla = [];
    }),
    estadisticas: (a) => {
        exigir(['c2', 'ejecutivo']);
        const day = (ts) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date(ts));
        const base = db.novedades.filter((n) => !n.eliminado_at && (!a.p_desde || day(n.creado_at) >= a.p_desde) && (!a.p_hasta || day(n.creado_at) <= a.p_hasta));
        const f = base.filter((n) => !a.p_categoria || n.categoria === a.p_categoria);
        const count = (arr, pred) => arr.filter(pred).length;
        const porCat = {};
        base.forEach((n) => { porCat[n.categoria] = (porCat[n.categoria] || 0) + 1; });
        const tabla = {};
        f.forEach((n) => { tabla[n.categoria] = tabla[n.categoria] || { categoria: n.categoria, total: 0, cerradas: 0 }; tabla[n.categoria].total++; if (n.estado_c2 === 'CERRADA') tabla[n.categoria].cerradas++; });
        const dias = {};
        f.forEach((n) => { const d = day(n.creado_at); dias[d] = (dias[d] || 0) + 1; });
        const desde = a.p_desde || Object.keys(dias).sort()[0] || day(now());
        const hasta = a.p_hasta || day(now());
        const por_dia = [];
        for (let d = new Date(`${desde}T12:00:00Z`); day(d) <= hasta; d = new Date(d.getTime() + 86400000)) por_dia.push({ dia: day(d), total: dias[day(d)] || 0 });
        const ops = {};
        f.forEach((n) => { ops[n.unidad_id] = (ops[n.unidad_id] || 0) + 1; });
        return {
            desde, hasta, total: f.length, abiertas: count(f, (n) => n.estado_c2 === 'ABIERTA'), en_atencion: count(f, (n) => n.estado_c2 === 'EN_ATENCION'),
            cerradas: count(f, (n) => n.estado_c2 === 'CERRADA'), sos: count(f, (n) => n.categoria === 'SOS'), previo: { total: 2, cerradas: 1 },
            por_categoria: porCat, tabla: Object.values(tabla).sort((x, y) => y.total - x.total), por_dia,
            tiempos_min: { asignacion: 4.5, llegada: 12, cierre: 75 }, puntos: f.filter((n) => n.lat !== null).map((n) => [n.lat, n.lng]),
            por_operador: Object.entries(ops).map(([unidad, total]) => ({ unidad, total })),
        };
    },
    exportar_novedades: (a) => {
        exigir(['c2', 'ejecutivo']);
        return db.novedades.filter((n) => !n.eliminado_at && (!a.p_categoria || n.categoria === a.p_categoria))
            .slice(a.p_offset, a.p_offset + a.p_limit).map(({ foto, ...r }) => r);
    },
};

// --- Consultas a tablas (lectura con filtros simples) ----------------------
const RLS_READ = {
    perfiles: (p) => p.rol === 'c2',
    bitacora: (p) => p.rol === 'c2',
};
class Query {
    constructor(table) { this.table = table; this.filters = []; this.op = 'select'; this.single = false; this.lim = null; }
    select() { return this; }
    order() { return this; }
    or() { return this; }
    limit(n) { this.lim = n; return this; }
    eq(c, v) { this.filters.push((r) => r[c] === v); return this; }
    gte(c, v) { this.filters.push((r) => (r[c] ?? '') >= v); return this; }
    is(c, v) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
    maybeSingle() { this.single = true; return this; }
    insert(row) { this.op = 'insert'; this.row = row; return this; }
    upsert(row) { this.op = 'upsert'; this.row = row; return this; }
    delete() { this.op = 'delete'; return this; }
    run() {
        if (!navigator.onLine) return { data: null, error: offlineErr() };
        const p = perfil();
        if (!p || !p.activo) return { data: this.single ? null : [], error: null };
        try {
            if (this.op === 'select') {
                if (RLS_READ[this.table] && !RLS_READ[this.table](p)) return { data: [], error: null };
                db = load();
                let rows = (db[this.table] || []).filter((r) => this.filters.every((f) => f(r)));
                if (this.table === 'novedades_ocultas') rows = rows.filter((r) => r.usuario_id === uid());
                if (this.lim) rows = rows.slice(0, this.lim);
                rows = JSON.parse(JSON.stringify(rows));
                return { data: this.single ? rows[0] || null : rows, error: null };
            }
            if (this.table === 'novedades_ocultas') {
                commit(() => { if (!db.novedades_ocultas.some((r) => r.usuario_id === uid() && r.novedad_id === this.row.novedad_id)) db.novedades_ocultas.push({ ...this.row, usuario_id: uid() }); });
                return { data: null, error: null };
            }
            if (p.rol !== 'c2') return { data: null, error: err('permission denied', '42501') };
            if (this.op === 'insert' || this.op === 'upsert') {
                if (this.table === 'areas_patrulla' && !/^#[0-9A-Fa-f]{6}$/.test(this.row.color)) return { data: null, error: err('violates check constraint', '23514') };
                commit(() => { db[this.table].push(this.row); });
            } else if (this.op === 'delete') {
                commit(() => { db[this.table] = db[this.table].filter((r) => !this.filters.every((f) => f(r))); });
            }
            return { data: null, error: null };
        } catch (e) { return { data: null, error: e }; }
    }
    then(res, rej) { return Promise.resolve().then(() => this.run()).then(res, rej); }
}

// --- Cliente -----------------------------------------------------------------
window.supabase = {
    createClient() {
        return {
            auth: {
                async signInWithPassword({ email, password }) {
                    const u = USERS[email];
                    if (!u || u.password !== password) return { data: {}, error: { message: 'Invalid login credentials' } };
                    const session = { access_token: 'mock', user: { id: u.id, email } };
                    sessionStorage.setItem(SKEY, JSON.stringify(session));
                    return { data: { session }, error: null };
                },
                async getSession() { return { data: { session: getSession() } }; },
                async signOut() { sessionStorage.removeItem(SKEY); authCbs.forEach((cb) => cb('SIGNED_OUT', null)); return { error: null }; },
                onAuthStateChange(cb) { authCbs.push(cb); return { data: { subscription: { unsubscribe() { authCbs = authCbs.filter((x) => x !== cb); } } } }; },
            },
            from: (t) => new Query(t),
            async rpc(fn, args = {}) {
                await new Promise((r) => setTimeout(r, 5));
                if (!navigator.onLine) return { data: null, error: offlineErr() };
                window.__rpcLog = window.__rpcLog || [];
                window.__rpcLog.push(fn);
                if (window.__failRpc === fn) return { data: null, error: err('column "velocidad" is of type integer', '42804') };
                if (!RPC[fn]) return { data: null, error: err(`function ${fn} does not exist`, 'PGRST202') };
                if (!uid()) return { data: null, error: err('JWT expired', 'PGRST301') };
                try { return { data: RPC[fn](args) ?? null, error: null }; } catch (e) { return { data: null, error: e }; }
            },
            channel() {
                const ch = { handlers: [], subscribed: false,
                    on(_type, filter, cb) { this.handlers.push({ table: filter.table, cb }); return this; },
                    subscribe(cb) { channels.add(this); setTimeout(() => { this.subscribed = true; cb('SUBSCRIBED'); }, 10); return this; } };
                return ch;
            },
            removeChannel(ch) { channels.delete(ch); },
            storage: {
                from: () => ({
                    async upload(path, blob) {
                        if (!navigator.onLine) return { error: offlineErr() };
                        const res = await fetch(`/__mock_storage/${path}`, { method: 'PUT', body: blob });
                        return { error: res.ok ? null : { message: 'upload failed' } };
                    },
                    async createSignedUrl(path) { return { data: { signedUrl: `/__mock_storage/${path}` }, error: null }; },
                }),
            },
            functions: {
                async invoke(name, { body }) {
                    const p = perfil();
                    const fail = (m) => ({ data: null, error: { message: m, context: { json: async () => ({ error: m }) } } });
                    if (name !== 'admin-usuarios' || p?.rol !== 'c2' || p?.cargo !== 'administrador') return fail('Solo el Administrador gestiona usuarios');
                    const ROL = { administrador: 'c2', puesto_mando: 'c2', director: 'ejecutivo', alcalde: 'ejecutivo', patrullero: 'patrullero' };
                    if ((body.accion === 'crear' || body.accion === 'cambiar_perfil') && !ROL[body.cargo]) return fail('Perfil inválido');
                    if (body.accion === 'cambiar_perfil' && body.id === p.id && body.cargo !== 'administrador') return fail('No puede quitarse a sí mismo el perfil de Administrador');
                    window.__lastAdminCall = body;
                    commit(() => {
                        if (body.accion === 'crear') db.perfiles.push({ id: `u-${body.username}`, username: body.username, nombre: body.nombre, rol: ROL[body.cargo], cargo: body.cargo, unidad_asignada: body.unidad_asignada, activo: true, created_at: now() });
                        if (body.accion === 'cambiar_perfil') Object.assign(db.perfiles.find((x) => x.id === body.id), { cargo: body.cargo, rol: ROL[body.cargo] });
                        if (body.accion === 'activar') db.perfiles.find((x) => x.id === body.id).activo = body.activo;
                        if (body.accion === 'eliminar') db.perfiles = db.perfiles.filter((x) => x.id !== body.id);
                    });
                    return { data: { ok: true }, error: null };
                },
            },
        };
    },
};
})();

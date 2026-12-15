// VARAN C2 · Edge Function `admin-usuarios`
// Alta, cambio de clave, suspensión y baja de perfiles. Solo la ejecuta un
// usuario con rol `c2` activo. Usa la service_role key, que vive únicamente
// en los secretos de Supabase y nunca llega al navegador.
//
// Despliegue:  supabase functions deploy admin-usuarios
// Secretos:    supabase secrets set ALLOWED_ORIGIN=https://<usuario>.github.io AUTH_EMAIL_DOMAIN=varan.local
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
// Llaves: las heredadas (SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY) o, si el
// proyecto solo usa las nuevas, los diccionarios JSON SUPABASE_PUBLISHABLE_KEYS /
// SUPABASE_SECRET_KEYS que Supabase entrega a las funciones.
function envKey(legacy: string, jsonName: string): string {
  const v = Deno.env.get(legacy);
  if (v) return v;
  try {
    const dict = JSON.parse(Deno.env.get(jsonName) ?? '{}') as Record<string, string>;
    return dict.default ?? Object.values(dict)[0] ?? '';
  } catch {
    return '';
  }
}
const ANON_KEY = envKey('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEYS');
const SERVICE_KEY = envKey('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN') ?? '';
const EMAIL_DOMAIN = Deno.env.get('AUTH_EMAIL_DOMAIN') ?? 'varan.local';

const ROLES = ['c2', 'patrullero', 'ejecutivo'] as const;
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const UNIDAD_RE = /^[A-Z0-9-]{0,24}$/;
/** "Móvil 01" → "MOVIL-01": sin tildes, mayúsculas, espacios/guiones bajos → guion. */
function normUnitId(v: unknown): string {
  return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()
    .replace(/[\s_]+/g, '-').replace(/[^A-Z0-9-]/g, '').replace(/-{2,}/g, '-').replace(/^-|-$/g, '').slice(0, 24);
}
const MIN_PASSWORD = 8;

function cors(origin: string | null): Record<string, string> {
  const allowed = ALLOWED_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  const allow = origin && allowed.includes(origin) ? origin : allowed[0] ?? 'null';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get('Origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, headers);

  try {
    // 1. Identificar al llamador con su propio JWT.
    const authHeader = req.headers.get('Authorization') ?? '';
    const caller = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: who, error: whoErr } = await caller.auth.getUser();
    if (whoErr || !who.user) throw new HttpError(401, 'Sesión inválida');

    // El rol se lee con la sesión del propio llamador (misma RPC que usa la app),
    // así la verificación no depende de la llave de servicio.
    const { data: me, error: meErr } = await caller.rpc('mi_perfil');
    if (meErr) throw new HttpError(500, `No se pudo leer el perfil: ${meErr.message}`);
    if (!me || me.rol !== 'c2' || !me.activo) throw new HttpError(403, 'Solo el Puesto de Mando C2 gestiona perfiles');

    if (!SERVICE_KEY) throw new HttpError(500, 'La función no tiene acceso a la llave de servicio del proyecto');
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

    const body = await req.json().catch(() => ({}));
    const accion = String(body.accion ?? '');

    // Evita dejar el sistema sin ningún C2 activo.
    const assertNotLastC2 = async (targetId: string) => {
      const { data: target } = await admin.from('perfiles').select('rol, activo').eq('id', targetId).single();
      if (target?.rol !== 'c2' || !target.activo) return;
      const { count } = await admin.from('perfiles').select('id', { count: 'exact', head: true })
        .eq('rol', 'c2').eq('activo', true);
      if ((count ?? 0) <= 1) throw new HttpError(409, 'No se puede dejar el sistema sin un perfil C2 activo');
    };

    if (accion === 'crear') {
      const username = String(body.username ?? '').trim().toLowerCase();
      const nombre = String(body.nombre ?? '').trim().slice(0, 80);
      const password = String(body.password ?? '');
      const rol = String(body.rol ?? '');
      const unidad = normUnitId(body.unidad_asignada);
      if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Usuario: 3–32 caracteres (a-z, 0-9, punto, guion)');
      if (!nombre) throw new HttpError(400, 'Falta el nombre');
      if (password.length < MIN_PASSWORD) throw new HttpError(400, `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`);
      if (!ROLES.includes(rol as typeof ROLES[number])) throw new HttpError(400, 'Rol inválido');
      if (!UNIDAD_RE.test(unidad)) throw new HttpError(400, 'Unidad habitual inválida');

      const { data: exists, error: exErr } = await admin.from('perfiles').select('id').eq('username', username).maybeSingle();
      if (exErr) throw new HttpError(500, `No se pudo consultar perfiles con la llave de servicio: ${exErr.message}`);
      if (exists) throw new HttpError(409, `El usuario @${username} ya existe`);

      const { data: created, error } = await admin.auth.admin.createUser({
        email: `${username}@${EMAIL_DOMAIN}`,
        password,
        email_confirm: true,
        user_metadata: { username, nombre },
      });
      if (error || !created.user) throw new HttpError(400, error?.message ?? 'No se pudo crear el usuario');

      const { error: pErr } = await admin.from('perfiles').insert({
        id: created.user.id, username, nombre, rol, unidad_asignada: unidad, activo: true,
      });
      if (pErr) {
        await admin.auth.admin.deleteUser(created.user.id);
        throw new HttpError(400, pErr.message);
      }
      return json({ ok: true, id: created.user.id }, 200, headers);
    }

    const id = String(body.id ?? '');
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(400, 'Identificador inválido');

    if (accion === 'cambiar_clave') {
      const password = String(body.password ?? '');
      if (password.length < MIN_PASSWORD) throw new HttpError(400, `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`);
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) throw new HttpError(400, error.message);
      return json({ ok: true }, 200, headers);
    }

    if (accion === 'activar') {
      const activo = Boolean(body.activo);
      if (!activo) {
        if (id === who.user.id) throw new HttpError(409, 'No puede suspender su propia cuenta');
        await assertNotLastC2(id);
      }
      // El baneo corta también las sesiones y refresh tokens vigentes.
      const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: activo ? 'none' : '876000h' });
      if (error) throw new HttpError(400, error.message);
      await admin.from('perfiles').update({ activo }).eq('id', id);
      if (!activo) await admin.from('unidades').update({ usuario_id: null }).eq('usuario_id', id);
      return json({ ok: true }, 200, headers);
    }

    if (accion === 'eliminar') {
      if (id === who.user.id) throw new HttpError(409, 'No puede eliminar su propia cuenta');
      await assertNotLastC2(id);
      const { error } = await admin.auth.admin.deleteUser(id); // perfiles cae por ON DELETE CASCADE
      if (error) throw new HttpError(400, error.message);
      return json({ ok: true }, 200, headers);
    }

    throw new HttpError(400, 'Acción desconocida');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    const message = e instanceof HttpError ? e.message : 'Error interno';
    if (!(e instanceof HttpError)) console.error(e);
    return json({ error: message }, status, headers);
  }
});

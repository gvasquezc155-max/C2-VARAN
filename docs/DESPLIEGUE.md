# VARAN C2 v10 · Guía de despliegue

La versión 10 cambia el modelo de seguridad: **toda autorización ocurre en
Supabase** (Auth + Row Level Security + funciones RPC). El navegador ya no
decide permisos. Por eso el despliegue tiene pasos en Supabase que deben
hacerse **antes** de publicar la nueva página.

> Mientras no se completen los pasos 1 a 5, la página v10 no podrá iniciar
> sesión (los usuarios v9 no existen en Supabase Auth). Hazlos en orden y
> en una ventana de mantenimiento.

---

## 0. Respaldo

En el panel de Supabase: **Database → Backups**, o exporta las tablas
`usuarios`, `unidades`, `novedades` y `areas_patrulla` a CSV.

## 1. Aplicar la migración

**SQL Editor → New query**, pega el contenido de
`supabase/migrations/20261214000000_varan_v10_seguridad.sql` y ejecútalo.
Luego haz lo mismo con
`supabase/migrations/20261215000000_varan_v10_permisos_servicio.sql`, que da
al rol `service_role` (usado solo por la Edge Function) acceso a las tablas.
Después `supabase/migrations/20261215010000_varan_v10_columnas_heredadas.sql`,
que quita los NOT NULL heredados de la v9 (por ejemplo `lat`/`lng` de unidades
que inician turno sin señal GPS).
Luego `supabase/migrations/20261215020000_varan_v10_mensajes_novedad.sql`,
que crea los mensajes de texto entre el C2 y la patrulla sobre cada novedad.
Luego `supabase/migrations/20261215030000_varan_v10_areas_asignacion.sql`,
que permite asignar un área a varias patrullas (cada una recibe la orden) y
valida las coordenadas de las áreas.

Luego `supabase/migrations/20261215040000_varan_v10_puesto_mando.sql`,
que guarda la ubicación del Puesto de Mando. El C2 la cambia en
**Configuración → Ubicación del Puesto de Mando** (latitud y longitud); mientras
no se fije, la app usa `BASE` y `BASE_NOMBRE` de `js/config.js`.

Y por último `supabase/migrations/20261215050000_varan_v10_perfil_cargo.sql`,
que agrega el **perfil** (`perfiles.cargo`) que se elige en el login:

| Perfil en el login      | `cargo`         | Rol de permisos | Qué hace |
|-------------------------|-----------------|-----------------|----------|
| Administrador           | `administrador` | `c2`            | Todo lo del Puesto de Mando y además gestiona usuarios |
| Puesto de Mando         | `puesto_mando`  | `c2`            | Mando y control, sin gestión de usuarios |
| Director de Seguridad   | `director`      | `ejecutivo`     | Analítica |
| Alcalde                 | `alcalde`       | `ejecutivo`     | Analítica |
| Patrullero / Inspector  | `patrullero`    | `patrullero`    | App móvil |

Las cuentas C2 que ya existían quedan como **Administrador** (nadie pierde la
gestión de usuarios) y las ejecutivas como **Director de Seguridad**; el
Administrador las cambia en **Configuración → Perfiles y accesos**. Si se elige
un perfil que no corresponde a la cuenta, el ingreso se rechaza. El
Administrador también puede entrar como Puesto de Mando. Tras esta migración
hay que **volver a desplegar la Edge Function** `admin-usuarios`
(`supabase functions deploy admin-usuarios`), que ahora exige el perfil
Administrador.

Es idempotente (se puede ejecutar de nuevo sin daño) y:

- Crea `perfiles`, `ordenes`, `novedades_ocultas` y `bitacora`.
- Agrega columnas nuevas a `unidades` y `novedades` y convierte las fechas
  antiguas a `creado_at` (con zona horaria).
- Activa RLS en todas las tablas y **retira todos los permisos del rol
  `anon`**. La tabla heredada `usuarios` queda bloqueada.
- Crea las funciones RPC (turno, GPS, novedades, S.O.S., despacho, órdenes,
  estadísticas, exportación) con validación de rol en el servidor.
- Crea el bucket privado `evidencias` para fotografías.
- Agrega las tablas a la publicación Realtime.

Alternativa con CLI: `supabase link --project-ref <ref>` y `supabase db push`.

## 2. Configurar Auth

**Authentication → Sign In / Providers → Email**:

- Desactiva **Allow new users to sign up** (solo C2 crea cuentas).
- Desactiva **Confirm email** (los correos `@varan.local` son sintéticos).
- **Authentication → Policies / Passwords**: largo mínimo 8 o más.

## 3. Crear el primer administrador (C2)

1. **Authentication → Users → Add user → Create new user**
   - Email: `admin@varan.local` (el usuario será `admin`)
   - Contraseña robusta, marca *Auto Confirm User*.
2. En **SQL Editor**:

   ```sql
   insert into public.perfiles (id, username, nombre, rol)
   select id, 'admin', 'Comandante C2', 'c2'
     from auth.users where email = 'admin@varan.local';
   ```

## 4. Desplegar la Edge Function `admin-usuarios`

Permite al C2 crear, suspender, eliminar y cambiar claves sin exponer la
llave `service_role` en el navegador.

```bash
supabase functions deploy admin-usuarios --project-ref <ref>
supabase secrets set --project-ref <ref> \
  ALLOWED_ORIGIN=https://gvasquezc155-max.github.io \
  AUTH_EMAIL_DOMAIN=varan.local
```

(`SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` los
provee Supabase automáticamente.)

## 5. Recrear las cuentas de operadores

Ingresa a la nueva página como `admin`, ve a **Configuración → Crear nuevo
perfil** y crea cada patrullero y la cuenta ejecutiva (Alcalde / Director).
Las contraseñas v9 **no** se migran: estaban en texto plano y deben
considerarse comprometidas.

Cuando todo funcione, puedes borrar la tabla heredada:

```sql
drop table if exists public.usuarios;
```

## 6. Rotar la llave publicable

La llave anterior estuvo asociada a una base sin RLS. En **Project Settings
→ API Keys**, crea una nueva *publishable key*, revoca la anterior y
actualiza:

- `js/config.js` → `SUPABASE_KEY`
- Si cambias de proyecto: `SUPABASE_URL` en `js/config.js` **y** en la
  etiqueta `Content-Security-Policy` de `index.html` (`img-src` y
  `connect-src`).

## 7. Publicar

Fusiona la rama en `main`. GitHub Pages sirve los archivos tal cual: no hay
paso de compilación en el servidor, porque `vendor/` y `css/app.css` se
incluyen en el repositorio.

---

## Desarrollo

```bash
npm install          # dependencias fijadas (solo para compilar y probar)
npm run build        # copia librerías a vendor/ y compila css/app.css
npm test             # pruebas E2E en Chromium con backend simulado
npm run test:sql     # migración + pruebas RLS en PostgreSQL 16 local
```

- Las pruebas E2E sustituyen `vendor/supabase/supabase.js` por
  `tests/mock-supabase.js` y bloquean toda red externa; nunca tocan
  producción.
- Si agregas clases de Tailwind nuevas en `index.html` o `js/`, ejecuta
  `npm run build:css` y sube `css/app.css`.
- Al publicar una versión nueva, sube `VERSION` en `sw.js` para que los
  teléfonos descarguen la app actualizada.

## Roles

| Rol | Ve | Puede |
|---|---|---|
| `c2` | Todo | Despachar, órdenes, áreas, cerrar/archivar, perfiles, bitácora, exportar |
| `patrullero` | Su unidad, sus reportes, lo que se le despacha, áreas | Turno, GPS, reportar, S.O.S., acusar órdenes, marcar en lugar/finalizar |
| `ejecutivo` | Unidades, novedades, áreas, estadísticas | Solo lectura y exportar CSV |

Un perfil suspendido (`activo = false`) no ve ni modifica nada, aunque
conserve un token vigente.

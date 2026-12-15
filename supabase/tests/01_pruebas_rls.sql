-- Pruebas de permisos y RPC tras la migración v10.
-- Cada bloque cambia de identidad con SET ROLE + request.jwt.claim.sub, como hace PostgREST.
\set ON_ERROR_STOP 1
\set c2 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set p1 '''bbbbbbbb-0000-0000-0000-000000000002'''
\set p2 '''cccccccc-0000-0000-0000-000000000003'''
\set ej '''dddddddd-0000-0000-0000-000000000004'''
\set su '''eeeeeeee-0000-0000-0000-000000000005'''

insert into auth.users values (:c2, 'admin@varan.local'), (:p1, 'p1@varan.local'),
  (:p2, 'p2@varan.local'), (:ej, 'alcalde@varan.local'), (:su, 'sus@varan.local');
insert into public.perfiles (id, username, nombre, rol, activo) values
  (:c2, 'admin', 'Comandante', 'c2', true), (:p1, 'patrulla01', 'Insp. Uno', 'patrullero', true),
  (:p2, 'patrulla02', 'Insp. Dos', 'patrullero', true), (:ej, 'alcalde', 'Alcalde', 'ejecutivo', true),
  (:su, 'suspendido', 'Ex Insp.', 'patrullero', false);

\echo '1. Fechas heredadas convertidas a creado_at'
do $$ begin
  assert (select creado_at from novedades where id = 'NOV-000001') = '2026-12-01T22:30:00Z'::timestamptz, 'backfill ISO';
  assert (select creado_at from novedades where id = 'NOV-000002') > now() - interval '1 minute', 'backfill fecha rota';
  assert (select criticidad from novedades where id = 'NOV-000001') is null, 'filas heredadas intactas';
end $$;

\echo '2. anon no accede a nada'
set role anon;
do $$ begin
  begin perform 1 from public.unidades; assert false, 'anon leyó unidades';
  exception when insufficient_privilege then null; end;
  begin perform public.estadisticas(); assert false, 'anon ejecutó RPC';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo '3. Tabla heredada usuarios bloqueada para authenticated'
set role authenticated; select set_config('request.jwt.claim.sub', :c2, false);
do $$ begin
  begin perform 1 from public.usuarios; assert false, 'usuarios legible';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo '4. Patrullero: sin escritura directa; turno, novedad idempotente y S.O.S. por RPC'
set role authenticated; select set_config('request.jwt.claim.sub', :p1, false);
do $$
declare v jsonb; n int;
begin
  begin insert into unidades (id) values ('HACK-1'); assert false, 'insert directo en unidades';
  exception when insufficient_privilege then null; end;
  -- Con RLS un UPDATE no autorizado no falla: simplemente no toca filas.
  update novedades set estado_c2 = 'CERRADA';
  get diagnostics n = row_count;
  assert n = 0, 'update directo en novedades modificó filas';
  update unidades set estado = 'SOS';
  get diagnostics n = row_count;
  assert n = 0, 'update directo en unidades modificó filas';
  assert (select count(*) from novedades) = 0, 'patrullero ve novedades ajenas';

  v := iniciar_turno('movil-02', 'Insp. Uno', 'moto', 2, 'EN_PATRULLA', -33.03, -71.56);
  assert v->>'id' = 'MOVIL-02' and (v->>'usuario_id')::uuid = auth.uid(), 'iniciar_turno';
  perform reportar_posicion(-33.031, -71.561, 22, 8, 90);
  perform registrar_novedad('11111111-1111-4111-8111-111111111111', 'COMERCIO', 'Comercio ambulante',
                            'Calle Valparaíso', -33.031, -71.561, 8, now(), null, null, null);
  perform registrar_novedad('11111111-1111-4111-8111-111111111111', 'COMERCIO', 'dup', 'dup',
                            0, 0, 8, now(), null, null, null);
  assert (select count(*) from novedades where id = '11111111-1111-4111-8111-111111111111') = 1, 'idempotencia';
  assert (select descripcion from novedades where id = '11111111-1111-4111-8111-111111111111') = 'Calle Valparaíso', 'reintento no sobrescribe';
  assert (select criticidad from novedades where id = '11111111-1111-4111-8111-111111111111') = 'MEDIA', 'criticidad';
  -- Reporte nocturno: 02:00 UTC del 2 dic = 23:00 del 1 dic en Chile
  perform registrar_novedad('22222222-2222-4222-8222-222222222222', 'ASEO', 'Basura', 'noche',
                            -33.03, -71.56, 10, '2026-12-02T02:00:00Z', null, null, null);
  begin
    perform registrar_novedad('33333333-3333-4333-8333-333333333333', 'ASEO', 'x', 'x', -33, -71, 5, now(),
                              'otro-usuario/foto.jpg', null, null);
    assert false, 'ruta de foto ajena aceptada';
  exception when raise_exception then null; end;
  perform activar_sos('44444444-4444-4444-8444-444444444444', -33.032, -71.562, 6, now());
  assert (select estado from unidades where id = 'MOVIL-02') = 'SOS', 'unidad en SOS';
  assert (select criticidad from novedades where id = '44444444-4444-4444-8444-444444444444') = 'CRITICA', 'SOS crítico';
end $$;
reset role;

\echo '5. Otro patrullero no puede tomar una unidad en uso'
set role authenticated; select set_config('request.jwt.claim.sub', :p2, false);
do $$ begin
  begin perform iniciar_turno('MOVIL-02', 'Intruso', 'moto', 1, 'EN_PATRULLA'); assert false, 'unidad robada';
  exception when raise_exception then null; end;
  perform iniciar_turno('MOVIL-03', 'Insp. Dos', 'infanteria', 1, 'EN_PATRULLA');
  assert (select count(*) from novedades) = 0, 'p2 ve novedades de p1';
  begin perform actualizar_novedad_terreno('11111111-1111-4111-8111-111111111111', 'FINALIZAR');
        assert false, 'p2 cerró novedad ajena';
  exception when raise_exception then null; end;
end $$;
reset role;

\echo '6. C2: despacho atómico, orden, color validado, atención de S.O.S.'
set role authenticated; select set_config('request.jwt.claim.sub', :c2, false);
do $$ begin
  perform despachar_novedad('11111111-1111-4111-8111-111111111111', 'MOVIL-03');
  assert (select estado_c2 from novedades where id = '11111111-1111-4111-8111-111111111111') = 'EN_ATENCION', 'estado tras despacho';
  assert (select asignada_at from novedades where id = '11111111-1111-4111-8111-111111111111') is not null, 'asignada_at';
  assert (select estado from unidades where id = 'MOVIL-03') = 'EN_PROCEDIMIENTO', 'unidad en procedimiento';
  assert (select count(*) from ordenes where unidad_id = 'MOVIL-03' and estado = 'EMITIDA') = 1, 'orden emitida';
  -- Reasignar a otra unidad libera la anterior
  perform despachar_novedad('11111111-1111-4111-8111-111111111111', 'MOVIL-02');
  assert (select tarea_tipo from unidades where id = 'MOVIL-03') = 'Sin orden asignada', 'unidad anterior liberada';
  assert (select count(*) from ordenes where unidad_id = 'MOVIL-03' and estado = 'CANCELADA') = 1, 'orden anterior cancelada';
  perform despachar_novedad('11111111-1111-4111-8111-111111111111', 'MOVIL-03');
  begin insert into areas_patrulla (id, nombre, color, coords) values ('AREA-2', 'X', 'red" onclick="x', '[]');
        assert false, 'color malicioso aceptado';
  exception when check_violation then null; end;
  insert into areas_patrulla (id, nombre, color, unidad_asignada, coords)
  values ('AREA-3', 'Plan', '#10B981', 'MOVIL-03', '[[-33,-71],[-33.1,-71],[-33,-71.1]]');
  perform atender_sos('44444444-4444-4444-8444-444444444444');
  assert (select atendido_at from novedades where id = '44444444-4444-4444-8444-444444444444') is not null, 'SOS atendido';
end $$;
reset role;

\echo '7. Patrullero 2: ve la orden, acusa recibo, llega y finaliza'
set role authenticated; select set_config('request.jwt.claim.sub', :p2, false);
do $$
declare v_orden uuid;
begin
  select id into v_orden from ordenes where estado = 'EMITIDA';
  assert v_orden is not null, 'patrullero no ve su orden';
  assert (select count(*) from ordenes) = (select count(*) from ordenes where unidad_id = 'MOVIL-03'), 've órdenes ajenas';
  perform acusar_orden(v_orden);
  assert (select leida_at from ordenes where id = v_orden) is not null, 'acuse';
  assert (select count(*) from novedades) = 1, 've la novedad asignada';
  perform actualizar_novedad_terreno('11111111-1111-4111-8111-111111111111', 'EN_LUGAR');
  perform actualizar_novedad_terreno('11111111-1111-4111-8111-111111111111', 'FINALIZAR');
end $$;
reset role;
do $$ begin
  assert (select estado_c2 from novedades where id = '11111111-1111-4111-8111-111111111111') = 'CERRADA', 'cerrada';
  assert (select en_lugar_at is not null and cerrada_at is not null from novedades
           where id = '11111111-1111-4111-8111-111111111111'), 'marcas de tiempo';
  assert (select estado from unidades where id = 'MOVIL-03') = 'EN_PATRULLA', 'unidad liberada';
  assert (select count(*) from ordenes where novedad_id = '11111111-1111-4111-8111-111111111111'
           and unidad_id = 'MOVIL-03' and estado = 'CUMPLIDA') = 1, 'orden cumplida';
  assert (select count(*) from ordenes where novedad_id = '11111111-1111-4111-8111-111111111111'
           and estado = 'EMITIDA') = 0, 'sin órdenes colgando';
end $$;

\echo '7b. Mensajes de texto C2 ↔ patrulla sobre una novedad'
set role authenticated; select set_config('request.jwt.claim.sub', :c2, false);
do $$
declare v jsonb;
begin
  v := enviar_mensaje_novedad('11111111-1111-4111-8111-111111111111', '  Confirme la dirección exacta  ');
  assert v->>'autor_rol' = 'c2' and v->>'texto' = 'Confirme la dirección exacta', 'mensaje C2';
  assert v->>'autor_nombre' = 'Comandante', 'nombre del autor';
  begin perform enviar_mensaje_novedad('11111111-1111-4111-8111-111111111111', '   '); assert false, 'mensaje vacío aceptado';
  exception when raise_exception then null; end;
  begin perform enviar_mensaje_novedad('no-existe', 'hola'); assert false, 'novedad inexistente aceptada';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', :p2, false);
do $$
declare v jsonb;
begin
  -- p2 tiene la novedad despachada a su unidad (MOVIL-03)
  assert (select count(*) from mensajes_novedad) = 1, 'p2 no ve el mensaje de su novedad';
  v := enviar_mensaje_novedad('11111111-1111-4111-8111-111111111111', 'Recibido, voy en camino',
                              '55555555-5555-4555-8555-555555555555');
  assert v->>'autor_rol' = 'patrullero', 'respuesta de patrulla';
  -- Reintento de la cola sin conexión: no duplica
  perform enviar_mensaje_novedad('11111111-1111-4111-8111-111111111111', 'Recibido, voy en camino',
                                 '55555555-5555-4555-8555-555555555555');
  assert (select count(*) from mensajes_novedad where autor_rol = 'patrullero') = 1, 'reintento duplicó el mensaje';
  perform marcar_mensajes_leidos('11111111-1111-4111-8111-111111111111');
  assert (select leido_at from mensajes_novedad where autor_rol = 'c2') is not null, 'leído por patrulla';
  assert (select leido_at from mensajes_novedad where autor_rol = 'patrullero') is null, 'no marca sus propios mensajes';
  begin insert into mensajes_novedad (novedad_id, autor_rol, texto) values ('11111111-1111-4111-8111-111111111111', 'c2', 'falso');
        assert false, 'insert directo en mensajes';
  exception when insufficient_privilege then null; end;
  begin perform enviar_mensaje_novedad('22222222-2222-4222-8222-222222222222', 'ajena'); assert false, 'p2 escribió en novedad ajena';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', :p1, false);
do $$ begin
  -- p1 creó la novedad: ve el hilo completo
  assert (select count(*) from mensajes_novedad) = 2, 'creador no ve el hilo';
end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', :ej, false);
do $$ begin
  assert (select count(*) from mensajes_novedad) = 2, 'ejecutivo no ve mensajes';
  begin perform enviar_mensaje_novedad('11111111-1111-4111-8111-111111111111', 'x'); assert false, 'ejecutivo envió mensaje';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', :c2, false);
do $$ begin
  perform marcar_mensajes_leidos('11111111-1111-4111-8111-111111111111');
  assert (select leido_at from mensajes_novedad where autor_rol = 'patrullero') is not null, 'leído por C2';
  assert (select count(*) from bitacora where tabla = 'mensajes_novedad' and accion = 'INSERT') = 2, 'bitácora de mensajes';
end $$;
reset role;

\echo '8. Ejecutivo: solo lectura y estadísticas'
set role authenticated; select set_config('request.jwt.claim.sub', :ej, false);
do $$
declare s jsonb;
begin
  begin perform despachar_novedad('11111111-1111-4111-8111-111111111111', 'MOVIL-02'); assert false, 'ejecutivo despachó';
  exception when insufficient_privilege then null; end;
  update unidades set estado = 'SOS';
  assert not exists (select 1 from unidades where estado = 'SOS' and id <> 'MOVIL-02'), 'ejecutivo editó';
  assert (select count(*) from unidades) = 1 + 2, 'ejecutivo ve unidades';
  s := estadisticas('2026-11-30', '2026-12-02', null);
  assert jsonb_array_length(s->'por_dia') = 3, 'días rellenados con cero';
  assert (s->'por_dia'->1->>'total')::int = 2, 'reporte de las 23:00 Chile cuenta el 1-dic';
  assert (s->'por_dia'->2->>'total')::int = 0, 'día sin reportes = 0';
  s := estadisticas(null, null, 'SOS');
  assert (s->>'total')::int = 1 and (s->>'sos')::int = 1, 'filtro por categoría';
  assert (s->'tiempos_min'->>'cierre') is null, 'SOS sin cierre';
  s := estadisticas(null, null, null);
  assert (s->'tiempos_min'->>'cierre') is not null, 'mediana de cierre';
  assert (s->'previo') ? 'total', 'periodo previo';
end $$;
reset role;

\echo '8b. Patrullero no puede exportar'
set role authenticated; select set_config('request.jwt.claim.sub', :p1, false);
do $$ begin
  begin perform exportar_novedades(null, null, null, 0, 10); assert false, 'patrullero exportó';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo '9. Usuario suspendido no ve nada'
set role authenticated; select set_config('request.jwt.claim.sub', :su, false);
do $$ begin
  assert (select count(*) from unidades) = 0, 'suspendido ve unidades';
  begin perform iniciar_turno('MOVIL-09', 'x', 'moto', 1, 'EN_PATRULLA'); assert false, 'suspendido inició turno';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo '9b. Áreas: coordenadas validadas y asignación a varias patrullas con orden'
set role authenticated; select set_config('request.jwt.claim.sub', :c2, false);
do $$
declare v jsonb;
begin
  begin insert into areas_patrulla (id, nombre, color, coords) values ('AREA-MALA', 'X', '#10B981', '[[-33,-71],[-33.1,-71]]');
        assert false, 'área con 2 vértices aceptada';
  exception when check_violation then null; end;
  begin insert into areas_patrulla (id, nombre, color, coords) values ('AREA-MALA', 'X', '#10B981', '[[-33,-71],[-33.1,-71],[95,-71]]');
        assert false, 'latitud fuera de rango aceptada';
  exception when check_violation then null; end;
  insert into areas_patrulla (id, nombre, color, coords)
  values ('AREA-4', 'Centro', '#3B82F6', '[[-33.02,-71.55],[-33.03,-71.55],[-33.03,-71.56]]');

  v := asignar_area('AREA-4', array['MOVIL-02', 'MOVIL-03'], 'Ronda cada 30 min');
  assert jsonb_array_length(v->'ordenes_enviadas') = 2, 'órdenes enviadas a ambas';
  assert (select count(*) from ordenes where area_id = 'AREA-4' and estado = 'EMITIDA') = 2, 'órdenes de área';
  assert (select tarea_tipo from unidades where id = 'MOVIL-03') = 'Patrullaje de área: Centro', 'tarea de la unidad';
  assert (select unidades from areas_patrulla where id = 'AREA-4') = array['MOVIL-02', 'MOVIL-03'], 'unidades del área';

  v := asignar_area('AREA-4', array['MOVIL-03', 'MOVIL-02'], 'Ronda cada 30 min');
  assert jsonb_array_length(v->'ordenes_enviadas') = 0, 'reasignar igual no duplica órdenes';

  v := asignar_area('AREA-4', array['MOVIL-03'], 'Ronda cada 30 min');
  assert (select estado from ordenes where area_id = 'AREA-4' and unidad_id = 'MOVIL-02') = 'CANCELADA', 'orden de la unidad quitada cancelada';
  assert (select tarea_tipo from unidades where id = 'MOVIL-02') = 'Sin orden asignada', 'tarea liberada';

  v := asignar_area('AREA-4', array['MOVIL-03'], 'Ahora cubra la plaza');
  assert jsonb_array_length(v->'ordenes_enviadas') = 1, 'nuevas instrucciones se reenvían';
  assert (select count(*) from ordenes where area_id = 'AREA-4' and unidad_id = 'MOVIL-03' and estado = 'EMITIDA') = 1, 'una sola orden vigente';

  begin perform asignar_area('AREA-4', array['NO-EXISTE'], ''); assert false, 'unidad inexistente aceptada';
  exception when raise_exception then null; end;
end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', :p2, false);
do $$ begin
  assert (select detalle from ordenes where area_id = 'AREA-4' and estado = 'EMITIDA') = 'Ahora cubra la plaza', 'patrulla ve su orden de área';
  begin perform asignar_area('AREA-4', array['MOVIL-03'], ''); assert false, 'patrullero asignó área';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo '9c. Ubicación del Puesto de Mando: solo C2 la cambia, todos la ven'
set role authenticated; select set_config('request.jwt.claim.sub', :c2, false);
do $$
declare v jsonb;
begin
  v := fijar_puesto_mando(-33.0101, -71.5502, 'Central Municipal');
  assert (v->>'lat')::float8 = -33.0101 and v->>'nombre' = 'Central Municipal', 'ubicación fijada';
  v := fijar_puesto_mando(-33.0202, -71.5603);
  assert v->>'nombre' = 'Central Municipal' and (v->>'lng')::float8 = -71.5603, 'cambio sin nombre conserva el nombre';
  assert (select count(*) from puesto_mando) = 1, 'una sola fila';
  begin perform fijar_puesto_mando(-95, -71); assert false, 'latitud inválida aceptada';
  exception when raise_exception then null; end;
  begin insert into puesto_mando (id, lat, lng) values (2, 0, 0); assert false, 'insert directo';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from bitacora where tabla = 'puesto_mando') = 2, 'bitácora del puesto de mando';
end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', :p1, false);
do $$ begin
  assert (select nombre from puesto_mando) = 'Central Municipal', 'patrullero ve el puesto de mando';
  begin perform fijar_puesto_mando(-33, -71, 'x'); assert false, 'patrullero movió el puesto de mando';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo '9d. Cargos (perfil del login): respaldo, coherencia con el rol y administrador'
do $$ begin
  -- (el respaldo de cuentas previas a la migración se prueba en la variante parcial de run_local.sh)
  assert (select cargo from perfiles where username = 'admin') = 'puesto_mando', 'cargo por defecto de un C2';
  assert (select cargo from perfiles where username = 'alcalde') = 'director', 'cargo por defecto de un ejecutivo';
  assert (select cargo from perfiles where username = 'patrulla01') = 'patrullero', 'cargo por defecto de un patrullero';
  update perfiles set cargo = 'administrador' where username = 'admin';
  insert into auth.users values ('ffffffff-0000-0000-0000-000000000006', 'op@varan.local');
  insert into perfiles (id, username, nombre, rol, activo) values ('ffffffff-0000-0000-0000-000000000006', 'operador', 'Operador', 'c2', true);
  assert (select cargo from perfiles where username = 'operador') = 'puesto_mando', 'cargo por defecto de un C2 nuevo';
  begin update perfiles set cargo = 'alcalde' where username = 'operador'; assert false, 'cargo incoherente con el rol';
  exception when check_violation then null; end;
  update perfiles set cargo = 'alcalde' where username = 'alcalde';
end $$;
set role authenticated; select set_config('request.jwt.claim.sub', :c2, false);
do $$ begin
  assert es_admin(), 'administrador reconocido';
  assert (mi_perfil()->>'cargo') = 'administrador', 'mi_perfil entrega el cargo';
  begin update perfiles set cargo = 'puesto_mando' where id = auth.uid(); assert false, 'cambió su cargo directo';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', 'ffffffff-0000-0000-0000-000000000006', false);
do $$ begin assert not es_admin(), 'Puesto de Mando no es administrador'; end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', :ej, false);
do $$ begin
  assert not es_admin(), 'ejecutivo no es administrador';
  assert (mi_perfil()->>'cargo') = 'alcalde', 'alcalde';
end $$;
reset role;
delete from perfiles where username = 'operador';

\echo '10. Borrado lógico, bitácora sin telemetría y limpieza'
set role authenticated; select set_config('request.jwt.claim.sub', :c2, false);
do $$
declare v_gps int;
begin
  assert (select count(*) from exportar_novedades(null, null, null, 0, 1000)) >= 1, 'exportación';
  assert not exists (select 1 from exportar_novedades(null, null, null, 0, 1000) e where e ? 'foto'), 'exportación sin foto';
  perform eliminar_novedad('22222222-2222-4222-8222-222222222222');
  assert (select eliminado_at from novedades where id = '22222222-2222-4222-8222-222222222222') is not null, 'borrado lógico';
  assert (estadisticas('2026-12-01', '2026-12-01', null)->>'total')::int = 1, 'estadística excluye eliminadas';
  assert (select count(*) from bitacora where tabla = 'novedades' and accion = 'UPDATE') > 0, 'bitácora';
  select count(*) into v_gps from bitacora where tabla = 'unidades' and accion = 'UPDATE'
     and antes->>'lat' is distinct from despues->>'lat'
     and (antes - array['lat','lng','velocidad','last_seen','gps_precision','rumbo'])
       = (despues - array['lat','lng','velocidad','last_seen','gps_precision','rumbo']);
  assert v_gps = 0, 'telemetría registrada en bitácora';
  begin perform limpiar_operacion('si'); assert false, 'limpieza sin confirmación';
  exception when raise_exception then null; end;
  perform limpiar_operacion('LIMPIAR');
  assert (select count(*) from unidades) = 0, 'unidades limpias';
  assert (select count(*) from novedades where eliminado_at is null) = 0, 'novedades archivadas';
  assert (select count(*) from novedades) > 0, 'novedades conservadas para auditoría';
end $$;
reset role;

\echo 'TODAS LAS PRUEBAS SQL PASARON'

# VARAN C2

Plataforma municipal de **comando y control**, **patrullaje georreferenciado**
y **dirección ejecutiva** de seguridad.

- **Puesto de Mando C2**: mapa táctico en vivo (AVL), novedades con despacho
  por cercanía y disponibilidad, órdenes con acuse de recibo, mensajes de texto
  con la patrulla sobre cada novedad, áreas de
  patrulla (dibujadas o por coordenadas, asignadas a una o varias patrullas
  con orden), ícono del puesto de mando, alertas S.O.S. con alarma sonora persistente, bitácora de auditoría.
- **App patrullero** (instalable, funciona con mala señal): turno, GPS,
  reportes con foto y verificación de integridad, botón S.O.S., órdenes y
  mensajes de la central con respuesta en el mismo hilo.
- **Vista ejecutiva**: indicadores, tiempos de respuesta, mapa de concentración,
  comparación con el periodo anterior e informe imprimible.

Stack: HTML + JavaScript sin framework, Tailwind compilado, Leaflet, Chart.js
y Supabase (Auth, Postgres con RLS, Realtime, Storage, Edge Functions). Todas
las librerías se sirven localmente con una Content-Security-Policy estricta.

Despliegue, configuración y desarrollo: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

# sijakCRM

Prototipo independiente de SIJAK. No sustituye ni modifica el repositorio sijak.
Navegación: Inicio, Deportistas (alumnos e interesados), Entrenamientos (calendario y rendimiento), Finanzas, Mensajes (bandeja y simulador), Configuración (integraciones y automatizaciones).

## Ejecutar
`python3 -m http.server 8000 --directory dist` y abrir http://localhost:8000.
`node --check dist/app.js && node --check dist/cloud.js`

## Cloudflare Pages
Crear proyecto Pages independiente `sijakcrm`, conectar exclusivamente el repositorio privado sijakCRM, rama main. No requiere framework: comando de build `node scripts/configure.mjs`; output `dist`. Variables públicas: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY. Sin ellas funciona localmente.
No configurar una clave service_role, contraseña, credencial Meta ni token de Mercado Pago en el frontend.

## Supabase
Crear un proyecto independiente, ejecutar supabase/bootstrap.sql en SQL Editor y verificar políticas RLS. Crear una cuenta de prueba autorizada con confirmación de correo mediante el panel Auth. La app permite login y respaldar/restaurar explícitamente datos ficticios. No es una base de producción ni un sistema multiusuario: una copia por cuenta, revisión optimista, autenticación en memoria.
No utilizar nombres reales, información médica, menores ni pagos reales durante las pruebas.
La UI y el bot son simulaciones, pagos y envíos no salen del navegador.

## Roadmap
- v1: modelos normalizados por academia, invitaciones y roles, sesiones, reserva transaccional, membresías, pagos con webhook verificado, WhatsApp con derivación y plantillas, QR check-in/check-out y registro deportivo con permisos separados.
- v2: integración opcional FECHITAT Digital, solo clubes vinculados: calendario, información de afiliación, notificación de nuevos eventos, selección de deportistas y modalidades, validación y envío idempotente de inscripción; estados y correcciones. Digital es fuente de verdad y canal único para Score/ITF. Sin acceso directo a sus bases ni dependencia operativa de Digital.

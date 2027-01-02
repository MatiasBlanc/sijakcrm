# SIJAK CRM SaaS — instalación y criterio de salida a producción

Esta implementación es una base SaaS funcional en código, no una integración de pagos validada en producción. No aplicar SQL a FECHITAT ni a SIJAK original. Un proyecto Supabase independiente aloja múltiples academias mediante academy_id, RLS, roles, claves foráneas compuestas y comprobación de membresía en servidor. El alta crea academia y propietario junto en una transacción; no crea proyectos facturables por cliente.

## Supabase
1. Crear proyecto SIJAK independiente, activar confirmación de correo y desactivar signup anónimo. Aplicar `schema.sql` y, luego de las migraciones de academia existentes, `onboarding-auth.sql` en SQL Editor. Configurar Site URL y redirect permitido `https://sijakcrm.pages.dev/api/auth/callback`. Configurar las plantillas **Confirm signup** y **Reset password** y Custom SMTP como se describe en `AUTH.md`, antes de invitar clientes.
2. Verificar dos cuentas de prueba, alta, lectura cruzada denegada, escritura directa a tablas denegada, reserva concurrente y pago duplicado. Ejecutar asesores de seguridad/performance. No usar datos reales hasta pasar pruebas.
3. Guardar SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY y SUPABASE_SERVICE_ROLE_KEY (clave JWT service_role solo en servidor). Nunca suministrar claves privadas al build.

## Cloudflare Pages
Conectar repositorio privado sijakcrm, main. Build command: node saas/build.mjs. Build output: build. Framework: none. Advanced Worker _worker.js y _routes.json se generan automáticamente. La UI principal es SaaS; /demo/ conserva el prototipo.
Configurar secretos/variables de producción:
- APP_ORIGIN=https://sijakcrm.pages.dev
- SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY
- SAAS_PRICE_CLP: monto mensual fijado por el dueño de SIJAK, entero CLP (no hay valor inventado).
- MP_PLATFORM_ACCESS_TOKEN, MP_PLATFORM_SELLER_ID: credenciales de la cuenta que cobra el SaaS.
- MP_CLIENT_ID, MP_CLIENT_SECRET: credenciales OAuth de la aplicación Mercado Pago para academias.
- MP_WEBHOOK_SECRET: firma secreta de webhooks. Usar una aplicación de prueba antes de configurar producción.
- TOKEN_ENCRYPTION_KEY: 32 bytes aleatorios codificados en base64, por ejemplo openssl rand -base64 32; solo en secrets.
- MP_LIVE_MODE=false inicialmente; usar true únicamente tras confirmar toda la integración real.
Dashboard login con cookie HttpOnly Secure y expiración corta. Implementar refresh seguro/recuperación, rate limiting, captcha y gestión completa de invitaciones antes de producción.

## Mercado Pago
Configurar URL OAuth exacta https://sijakcrm.pages.dev/api/mp/callback, habilitar autorización para cuentas de terceros, revisar compatibilidad de las suscripciones con OAuth y probar vendedor de prueba. Registrar webhook https://sijakcrm.pages.dev/api/mp/webhook con Planes y suscripciones y Pagos. El usuario debe autorizar cada mandato en el checkout de Mercado Pago; no manejamos tarjetas.
La suscripción autorizada no implica pago. Cada cobro se verifica consultando authorized_payments y payments, cotejando vendedor, importe, moneda, referencia, estado y modo; el RPC único por payment ID reconcilia la vigencia y procesa reversos. El período se calcula desde aprobación + un mes; validar fecha de corte y casos de retraso/prorrateo con Mercado Pago. Probar pago aprobado, rechazo/reintento, duplicado, cancelación, reembolso y orden distinto de eventos. Si la creación del mandato queda en creating por una respuesta incierta, bloquear duplicados y reconciliar manualmente buscando external_reference antes de reintentar. Incorporar reconciliación periódica y alertas antes de operar a escala. 
No se inicia ningún cobro por instalar la app. Precios y cupos salen de la BD, el valor SaaS del secreto/variable de servidor.
## Administración de plataforma
Aplicar `platform-admin.sql` después de las migraciones de academia. Entrar en `/admin` con una cuenta confirmada. El primer acceso se habilita una sola vez en el SQL Editor:

```sql
insert into crm_private.platform_allowlist(email, role) values ('correo@dominio', 'owner');
```

Desde ahí se administran cuentas, membresías, descuentos, asignación o retiro de acceso manual y páginas públicas. No genera cobros de Mercado Pago. Si se define `PLATFORM_ADMIN_EMAILS`, el correo también debe estar en esa lista.

## Pendientes y alcance
- UI piloto: registro con OTP/login, alta de academia, unión por código, solicitudes de acceso pendientes, recuperación de contraseña, dashboard, alumnos, planes, clases, reservas, membresías, finanzas, conexión OAuth y cancelación. Las invitaciones y solicitudes usan RPC server-side; los roles de academia se asignan en la base de datos, nunca desde metadata del perfil. Pagos manuales, gestión administrativa de solicitudes, facturación, portal alumno, auditoría, tareas programadas y WhatsApp real aún pendientes. FECHITAT Digital v2.
- No almacenar datos de menores o de salud hasta revisión de seguridad y privacidad específica. No producción hasta validar aislamiento, reglas de negocio, sandbox de pagos y operaciones.
- Verificaciones locales: node saas/test.mjs; node --check saas/worker.mjs; node saas/build.mjs. Las pruebas de proveedores y RLS necesitan el proyecto real.

## Identidad de academia y arranque rápido
Aplicar `academy-logo-bootstrap.sql` después de `referrals.sql`. Antes de publicar el frontend, desplegar la versión actualizada de `db-proxy.ts` conservando el digest del secreto existente. El logo es opcional y optimizado en el navegador (hasta 320 px, máximo 24 KiB de data URL). La consulta inicial `crm_dashboard_bootstrap` solo es ejecutable por service_role; el Worker proporciona el usuario autenticado y la consulta comprueba sus membresías. `/api/health` sigue disponible para diagnóstico, no bloquea la carga inicial.


## Cuotas y checkout
Aplicar `manual-dues.sql` antes de desplegar. Las cuotas manuales no generan transacciones de Mercado Pago ni activan recompensas de referidos. El RPC verifica el usuario, rol, academia y vigencia de membresía, y registra quién crea o confirma cada pago.
En modo de prueba, un propietario puede abrir el checkout embebido desde Más > Membresía. El servidor valida la cuenta vendedora de prueba de Chile, monto CLP y el correo de comprador de prueba. La suscripción ficticia se cancela al finalizar y no concede acceso real. No activar MP_LIVE_MODE hasta verificar credenciales, firma de webhook y recorrido con un comprador de prueba.

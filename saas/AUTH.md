# SIJAK CRM — autenticación y alta
La app usa Cloudflare Pages Functions y Supabase Auth REST. No se guardan tokens ni contraseñas en el almacenamiento del navegador; la sesión y el permiso de recuperación usan cookies HttpOnly, Secure y SameSite=Lax.

## Base de datos (proyecto SIJAK exclusivamente)
Aplicar `saas/onboarding.sql` después de schema, disciplines, referrals y academy-logo-bootstrap. Es una migración aditiva: agrega teléfono de academia, tablas privadas de invitaciones y solicitudes, RPC autenticada con permisos de instructor/owner/admin y RLS. Los códigos son aleatorios, de un solo uso, caducan en 7 días y solo se almacena el hash. Las solicitudes por nombre se asignan únicamente si hay una coincidencia exacta y única; si no, permanecen pendientes hasta que el instructor consiga código. Dueños/administradores administran invitaciones en Más → Mi academia → Instructores. Los datos de disciplinas se completan después en Mi academia. Chile es el valor inicial por el mercado CLP.

## Configuración obligatoria antes de desplegar
1. Supabase Dashboard → Authentication → Sign In / Providers → Email: confirmar email activado; mínimo 8 caracteres, Password Requirements sin clases de caracteres obligatorias (mayúscula, minúscula, número, símbolo). Dejar activada protección de contraseña filtrada si está disponible. OTP length: **6**; OTP expiry recomendado 600 s; frecuencia de envío de email según límites de SMTP (el cliente tiene 45 s de cooldown y respeta límites del proveedor).
2. Authentication → URL Configuration: Site URL `https://sijakcrm.pages.dev`; añadir Redirect URLs `https://sijakcrm.pages.dev/api/auth/callback` y `https://sijakcrm.pages.dev/`. No usar localhost en producción.
3. Authentication → Email Templates → Confirm signup. Asunto: «Tu código de acceso a SIJAK». HTML:
```html
<h2>Confirma tu correo en SIJAK</h2>
<p>Ingresa este código de seis dígitos en la aplicación:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:5px">{{ .Token }}</p>
<p>También puedes confirmar desde el navegador donde te registraste:</p>
<p><a href="{{ .ConfirmationURL }}" style="background:#c6ff00;color:#111827;padding:12px 20px;text-decoration:none">Confirmar correo</a></p>
<p>Si no solicitaste una cuenta, ignora este mensaje.</p>
```
4. Authentication → Email Templates → Reset password. Asunto: «Restablece tu contraseña de SIJAK». HTML (token hash permite recuperación desde otro navegador sin depender de PKCE):
```html
<h2>Cambia tu contraseña</h2>
<p>Si solicitaste recuperar el acceso a SIJAK, utiliza este enlace:</p>
<p><a href="{{ .SiteURL }}/api/auth/recovery?token_hash={{ .TokenHash }}&amp;type=recovery" style="background:#c6ff00;color:#111827;padding:12px 20px;text-decoration:none">Crear nueva contraseña</a></p>
<p>Si no solicitaste el cambio, ignora este mensaje.</p>
```
5. Authentication → SMTP Settings: configurar Custom SMTP con dominio/remitente verificados, host, puerto, usuario y contraseña del proveedor. Guardar, verificar entregabilidad, SPF/DKIM/DMARC y límites; no subir las credenciales al repositorio.
6. Google: conservar la configuración existente de OAuth de Google, redirect permitido hacia Supabase y `GOOGLE_AUTH_ENABLED=true` en Pages solo si realmente configurado.

## Validación
`node saas/test.mjs && node saas/ui-test.mjs && node saas/build.mjs`
Probar una cuenta de correo accesible, código correcto/incorrecto/vencido, reenvío, cambio de correo, reingreso antes de alta, rol dueño e instructor, invitación inválida/usada, solicitud y aprobación, recuperación desde otro navegador, Google, logout. No utilizar tarjetas ni cobros reales.

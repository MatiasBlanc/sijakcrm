# SIJAK — autenticación
- Proyecto Supabase dedicado a SIJAK (no FECHITAT). Aplicar schema.sql en una base nueva y, después de las migraciones de academia existentes, aplicar `onboarding-auth.sql` para teléfonos de contacto, invitaciones y solicitudes de acceso pendientes. La migración es aditiva.
- Configurar APP_ORIGIN=https://sijakcrm.pages.dev; SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY y SUPABASE_SERVICE_ROLE_KEY exclusivamente en Pages Functions. La última es un secreto.
- Auth: mantener confirmación de correo; Site URL `https://sijakcrm.pages.dev` y Redirect URL `https://sijakcrm.pages.dev/api/auth/callback`. El alta usa un código OTP de 6 dígitos (`verifyOtp` tipo `signup`) y no depende del enlace PKCE. La recuperación de contraseña usa el endpoint Auth `recover` equivalente a `resetPasswordForEmail`, con PKCE y nueva contraseña al volver al callback.
- En **Authentication → Email Templates → Confirm signup**, mostrar el token OTP y conservar el enlace:
  ```html
  <h2>Confirma tu correo de SIJAK</h2>
  <p>Ingresa este código de 6 dígitos en SIJAK:</p>
  <p style="font-size:28px;font-weight:bold;letter-spacing:8px">{{ .Token }}</p>
  <p>También puedes confirmar tu correo con este botón:</p>
  <p><a href="{{ .ConfirmationURL }}">Confirmar mi correo</a></p>
  ```
- En **Authentication → Email Templates → Reset password**, configurar el enlace de restablecimiento:
  ```html
  <h2>Cambia tu contraseña de SIJAK</h2>
  <p>Usa este botón para crear una contraseña nueva:</p>
  <p><a href="{{ .ConfirmationURL }}">Cambiar contraseña</a></p>
  <p>Si no solicitaste este cambio, ignora este correo.</p>
  ```
- Configurar **Custom SMTP** en Authentication → SMTP Settings antes de abrir el registro público; sin ello Supabase limita los envíos y puede usar remitentes compartidos.
- Google: crear cliente OAuth Web exclusivo de SIJAK en Google Cloud, configurar pantalla de consentimiento y su callback autorizado https://<project-ref>.supabase.co/auth/v1/callback. Activar Google en Supabase Auth con ID y secreto del cliente. Solo cuando funcione, configurar GOOGLE_AUTH_ENABLED=true en Pages.
- La sesión y el verificador PKCE nunca se guardan en localStorage. Los secretos no van en GitHub. Los roles de academia se determinan en la base, nunca por metadatos del perfil.
- Verificar registro/confirmación, Google, acceso a academia, usuario de otra academia, cancelación, logout, expiración y límites de envío. Los tests de test.mjs simulan el proveedor; no sustituyen validación real.


## Revisión operativa
El alta usa `public.crm_onboarding(text,jsonb)` con el JWT del usuario y RLS/validaciones del RPC, no los antiguos RPC del proxy. El SQL canónico se encuentra en `onboarding-auth.sql`; ya existe en producción. No volver a aplicar esa migración a una base existente.
La sesión usa cookies HttpOnly Secure SameSite=Lax y el refresh token se rota mediante el endpoint de backend. Las solicitudes de instructor persisten y el propietario puede gestionar invitaciones en Mi academia > Equipo.
La política de Supabase debe permitir contraseñas de ocho caracteres sin condiciones adicionales. Confirm signup debe incluir {{ .Token }} y {{ .ConfirmationURL }}. Para recuperación y confirmación, usar las plantillas en español y un SMTP propio antes del lanzamiento.

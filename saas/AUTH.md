# SIJAK CRM — autenticación
- Proyecto Supabase dedicado a SIJAK (no FECHITAT). Aplicar schema.sql en una base nueva.
- Configurar APP_ORIGIN=https://sijakcrm.pages.dev; SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY y SUPABASE_SERVICE_ROLE_KEY exclusivamente en Pages Functions. La última es un secreto.
- Auth: mantener confirmación de correo; Site URL https://sijakcrm.pages.dev y Redirect URL https://sijakcrm.pages.dev/api/auth/callback. Usar plantilla de confirmación estándar con ConfirmationURL, no cambiar a implicit. Configurar SMTP propio antes de abrir registro público.
- Registro con PKCE: el enlace se abre en el mismo navegador para canjear el código y crear cookie HttpOnly. Si se abre en otro navegador, iniciar sesión después de verificar el correo.
- Google: crear cliente OAuth Web exclusivo de SIJAK en Google Cloud, configurar pantalla de consentimiento y su callback autorizado https://<project-ref>.supabase.co/auth/v1/callback. Activar Google en Supabase Auth con ID y secreto del cliente. Solo cuando funcione, configurar GOOGLE_AUTH_ENABLED=true en Pages.
- La sesión y el verificador PKCE nunca se guardan en localStorage. Los secretos no van en GitHub. Los roles de academia se determinan en la base, nunca por metadatos del perfil.
- Verificar registro/confirmación, Google, acceso a academia, usuario de otra academia, cancelación, logout, expiración y límites de envío. Los tests de test.mjs simulan el proveedor; no sustituyen validación real.

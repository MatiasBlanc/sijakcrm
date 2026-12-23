# Backend de sijakCRM

Producción: https://sijakcrm.pages.dev. Supabase: SijakTech / sijakcrm.
El Worker ejecuta autenticación, autorización por academia y validación de cobros.
La función Edge `sijak-db` restringe las rutas y métodos al CRM; no expone la clave service role a Cloudflare.
Su fuente reproducible es db-proxy.ts. Para desplegarla, generar un token aleatorio de 32 bytes en hexadecimal, guardar su SHA-256 en lugar de __PROXY_SECRET_SHA256__ en la fuente de despliegue, desplegar sijak-db con verify_jwt=false (autenticación propia) y guardar el token como secreto SUPABASE_PROXY_SECRET en Pages (solo producción). Configurar SUPABASE_PROXY_URL con la URL de la función. No subir el token al repositorio.
Se admite también el método anterior de service role exclusivamente en variables secretas del Worker.
Verificar GET /api/health: configured y database deben ser true. Sin sesión GET /api/me debe retornar 401.
Google, correo y Mercado Pago requieren su configuración externa documentada en AUTH.md y DEPLOY.md; no habilitar flags hasta validar los proveedores.

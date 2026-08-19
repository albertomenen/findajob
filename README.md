# Landeo

Aplicación Expo/React Native para descubrir empleos mediante gestos, solicitar con el CV y seguir candidaturas. Un único proyecto genera las versiones para iPhone y Android.

## Desarrollo

Requisitos: Node 20.19.4 o superior, Xcode para iOS y Android Studio para Android.

```bash
npm install
npm start
```

Desde la terminal de Expo:

- `i`: abre el simulador de iPhone.
- `a`: abre el emulador de Android.
- Escanea el QR con Expo Go para probarlo en un teléfono compatible.

También se puede iniciar directamente con `npm run ios` o `npm run android`.

## Verificación

```bash
npm run typecheck
npm run doctor
npx expo export --platform ios
npx expo export --platform android
```

## Incluido

- Onboarding nativo y selector de CV del dispositivo.
- Matching de perfil y ofertas.
- Tarjetas arrastrables con feedback háptico.
- Navegación inferior con Expo Router.
- Easy Apply en segundo plano para Greenhouse, envío por email y flujos externos.
- Candidaturas, bandeja de emails y perfil.
- Persistencia local con AsyncStorage.
- Configuración EAS para builds de desarrollo, preview y producción.

## Backend del MVP

El proyecto incluye el cliente de Supabase, importadores oficiales de InfoJobs/Adzuna y una migración con perfiles, ofertas, swipes, candidaturas, integraciones OAuth, mensajes y CV privados.

1. Crea un proyecto en Supabase.
2. Copia `.env.example` a `.env`.
3. Añade `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. En Supabase, activa los usuarios anónimos en Authentication. Esto permite probar el MVP sin obligar a crear contraseña; después se puede enlazar la cuenta con email/Apple/Google.
5. Enlaza la CLI y aplica la base de datos:

```bash
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
npx supabase db push
```

### Secretos de las funciones

Crea un archivo local `supabase/functions/.env` a partir de `supabase/functions/.env.example` y completa:

- `INFOJOBS_CLIENT_ID` y `INFOJOBS_CLIENT_SECRET`.
- `ADZUNA_APP_ID` y `ADZUNA_APP_KEY`.
- `RESEND_API_KEY` y `RESEND_FROM_EMAIL`.
- `IMPORT_JOBS_SECRET`, con un valor aleatorio largo.

Sube los secretos y despliega:

```bash
npx supabase secrets set --env-file supabase/functions/.env
npx supabase functions deploy import-jobs
npx supabase functions deploy submit-application
npx supabase functions deploy infojobs-oauth
```

En el registro de la aplicación de InfoJobs, configura como callback:

```text
https://TU_PROJECT_REF.supabase.co/functions/v1/infojobs-oauth
```

Para realizar la primera importación:

```bash
curl -X POST \
  -H "x-import-secret: TU_IMPORT_JOBS_SECRET" \
  https://TU_PROJECT_REF.supabase.co/functions/v1/import-jobs
```

La función `import-jobs` obtiene ofertas recientes de España desde Adzuna y desde job boards públicos oficiales de Greenhouse, normaliza campos, detecta formularios compatibles y evita duplicados mediante `(source, external_id)`. Se puede programar diariamente desde Supabase Cron.

La función `submit-application` dirige cada swipe a uno de estos canales:

- InfoJobs: OAuth del candidato, preguntas oficiales y candidatura mediante API.
- Email autorizado: CV privado enviado mediante Resend.
- Web externa: devuelve la URL oficial para completar el formulario.

El canal de email es deliberadamente secundario. Solo acepta destinos revisados
manualmente con `email_authorized = true`, fecha de autorización y URL HTTPS de
la fuente oficial. Exige email verificado del candidato, un swipe derecho
registrado, CV privado perteneciente al usuario y aplica límites diarios por
usuario y dominio. El remitente visible es `Nombre del candidato vía Landeo`,
mientras que `Reply-To` apunta al email verificado del candidato.

Para habilitar una oferta revisada, completa en `job_application_targets`:
`mode = email`, `apply_email`, `apply_url`, `email_authorized = true`,
`email_authorized_at` y `email_source_url`. El importador nunca activa este modo
por sí solo. Los límites iniciales son 10 envíos diarios por candidato y 50 al
mismo dominio receptor; se pueden ajustar con `EMAIL_USER_DAILY_LIMIT` y
`EMAIL_DOMAIN_DAILY_LIMIT`.

Para recibir confirmaciones de entrega, rebotes y quejas, despliega
`resend-webhook` y registra en Resend esta URL:

```text
https://TU_PROJECT_REF.supabase.co/functions/v1/resend-webhook
```

Suscríbela a `email.sent`, `email.delivered`, `email.delivery_delayed`,
`email.bounced`, `email.complained`, `email.failed` y `email.suppressed`, y
guarda su signing secret como `RESEND_WEBHOOK_SECRET` en los secretos de Edge
Functions. Los rebotes, quejas y supresiones bloquean nuevos envíos al mismo
destinatario.

## Worker de Easy Apply

Los formularios Greenhouse/Lever no se procesan dentro de una Edge Function: se usa el servicio independiente de `worker/`, basado en Playwright. Cada swipe crea una candidatura `queued`; el worker reclama una sola candidatura de forma transaccional, abre el ATS, rellena nombre, email, teléfono, LinkedIn, portfolio y CV, y registra uno de estos resultados:

- `sent`: la página confirmó el envío.
- `action_required`: falta una respuesta, hay CAPTCHA o la confirmación es ambigua.
- `failed`: se agotaron tres intentos técnicos.

El worker nunca responde automáticamente preguntas sensibles ni intenta evitar CAPTCHA. Guarda una captura privada como comprobante y la app sincroniza los estados cada 15 segundos.

Cuando aparece un CAPTCHA, faltan respuestas obligatorias o el portal no confirma
el envío, la candidatura cambia a `action_required`. La app muestra
"Necesita tu acción" y un botón que abre la URL oficial para que el candidato
termine el proceso directamente. Estos casos no se reintentan indefinidamente.

Para verificarlo localmente sin enviar nada:

```bash
cd worker
npm install
cp .env.example .env
npm run typecheck
npm run dev
```

`EASY_APPLY_DRY_RUN=true` prepara el formulario sin pulsar enviar. Solo debe cambiarse a `false` en un entorno controlado, después de probar el flujo completo.

El directorio incluye `Dockerfile` y `fly.toml`. Para desplegar en Fly.io:

```bash
cd worker
fly launch --no-deploy
fly secrets set SUPABASE_URL=https://TU_PROYECTO.supabase.co SUPABASE_SERVICE_ROLE_KEY=TU_SERVICE_ROLE EASY_APPLY_DRY_RUN=true
fly deploy
```

La `SUPABASE_SERVICE_ROLE_KEY` solo se configura como secreto del servidor del worker; nunca debe copiarse en la app Expo.

## Notificaciones de candidaturas

La campana abre un centro de notificaciones persistido en `application_events`.
Los eventos de envío, entrega, error o acción requerida se sincronizan incluso
sin notificaciones push. Para activar push en dispositivos reales, vincula el
proyecto con EAS para obtener `extra.eas.projectId`, configura APNs para iOS y
FCM v1 para Android, y recompila la aplicación nativa. Los tokens se guardan por
usuario en `push_tokens`. Un simulador iOS moderno puede probar push cuando la
aplicación y las credenciales APNs están correctamente configuradas.

Las claves `service_role`/secret de Supabase y `RESEND_API_KEY` son secretos de servidor. Deben configurarse en Supabase Edge Functions, nunca en `.env` de Expo ni dentro de la aplicación.

## Integraciones reales

Sin credenciales, la aplicación utiliza automáticamente las ofertas de demostración. Con Supabase configurado, carga el catálogo real y mantiene el fallback local si el backend todavía está vacío o temporalmente no responde.

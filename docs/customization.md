# Personalización Y Forks

El proyecto está pensado para que cualquier persona lo despliegue con sus propias cuentas y
lo adapte desde el panel, sin tocar código. Esta guía cubre qué se cambia en el panel, qué
se configura en el entorno y lo poco que sigue en archivos.

## 1. Desde El Panel

| Dónde | Qué cambias |
| --- | --- |
| **Perfil** | Nombre, correo público, título, biografía y mensaje de contacto (ES/EN), **foto de perfil** y **redes y enlaces** (orden y visibilidad). |
| **Apariencia** | Identidad (nombre de marca e iniciales), logo (con opción de invertirlo en tema oscuro), imagen de portada y si se muestra tu foto, textos de la portada, título y descripción para buscadores y redes, e idiomas del CV. Incluye vista previa de la portada. |
| **Experiencia, Educación, Habilidades, Proyectos** | El contenido del portafolio y del CV, en ambos idiomas, con visibilidad separada para portafolio y CV. |
| **Documentos** | CV público generado, CV ATS, cartas, mensajes y documentos libres. |
| **Empleo** | Búsqueda de ofertas y postulaciones ([job-search.md](job-search.md)). |
| **Configuración** | Estado de cada función (qué variable falta, nunca su valor), el proveedor y modelo de IA por tarea y los tokens de Claude Code. |

El **Inicio** del panel muestra una lista de configuración inicial con lo que falta.

Las imágenes se guardan en PostgreSQL (normalizadas con Sharp a WebP; el logo admite SVG
saneado), así que un fork no necesita configurar almacenamiento. Se sirven desde
`/api/site-media/[id]` con caché inmutable: cada subida cambia el identificador.

Si la base no responde (por ejemplo durante el build), el sitio usa valores neutros de los
diccionarios y `SITE_URL` en lugar de fallar.

## 2. Motor De IA

Cada tarea (documentos, fichas de proyectos, análisis de ofertas y asistente de empleo)
puede usar un proveedor distinto. En **Configuración → IA** solo aparecen los proveedores
con credenciales:

| Proveedor | Variables |
| --- | --- |
| Google Gemini | `GEMINI_API_KEYS` (varias claves en rotación), `GEMINI_MODEL` |
| Anthropic Claude | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (por defecto `claude-opus-5-5`) |
| OpenAI | `OPENAI_API_KEY`, `OPENAI_MODEL` |
| Compatible con OpenAI | `OPENAI_COMPATIBLE_BASE_URL`, `OPENAI_COMPATIBLE_API_KEY`, `OPENAI_COMPATIBLE_MODEL` (Ollama, LM Studio, OpenRouter…) |

Si se retira una credencial, la tarea vuelve al primer proveedor disponible. El chat
público y la búsqueda semántica de proyectos usan Gemini: sus embeddings
(`gemini-embedding-001`, 768 dimensiones) obligarían a reindexar todo si cambiaran.

La API de Claude se factura aparte de los planes de claude.ai. Para aprovechar una
suscripción Pro o Max, conecta Claude Code al panel por MCP ([job-search.md](job-search.md#claude-code-tu-suscripción)).

## 3. Hacer Un Fork

1. **Fork y entorno local**

   ```bash
   npm install
   cp .env.example .env
   docker compose -f compose.dev.yml up -d
   # en .env: DATABASE_URL y DIRECT_URL = postgresql://portfolio:portfolio@localhost:54329/portfolio
   npx prisma migrate deploy
   npm run db:seed
   npm run dev
   ```

   El seed crea contenido de ejemplo neutro ("Tu nombre"…) solo si la base está vacía; nunca
   sobrescribe datos existentes.

2. **Acceso al panel** — Crea una OAuth App de GitHub con callback
   `<origen>/api/auth/callback/github` y define `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`,
   `AUTH_SECRET` y `ADMIN_GITHUB_ID` (tu ID numérico de GitHub:
   `https://api.github.com/users/<usuario>`). Activa `CMS_WRITES_ENABLED=true`.

3. **Base de datos alojada** — Un proyecto de Supabase (o cualquier PostgreSQL 17 con
   pgvector). Habilita `vector` en el esquema `extensions` antes de migrar.

4. **Despliegue** — Vercel u otro proveedor compatible con OCI (hay `Dockerfile`). Variables
   mínimas:

   | Variable | Valor |
   | --- | --- |
   | `SITE_URL`, `NEXTAUTH_URL` | Tu dominio de producción |
   | `PREVIEW_SITE_URL` | Opcional: dominio estable de Preview |
   | `DATABASE_URL`, `DIRECT_URL` | Conexión agrupada y de sesión |
   | `AUTH_*`, `ADMIN_GITHUB_ID` | Paso 2 (con una OAuth App por origen) |
   | `CMS_WRITES_ENABLED` | `true` en Production, `false` en Preview |
   | Un proveedor de IA | Sección 2 |
   | `CRON_SECRET` | Cadena aleatoria para las tareas programadas |

   Las migraciones se aplican con el workflow manual **Database Migrations** desde `main`
   (environment `production` con `DIRECT_URL`); Vercel nunca migra durante el build.
   Detalles en [deployment.md](deployment.md).

5. **Funciones opcionales** — Cada una tiene su flag y se ve en Configuración:

   | Flag | Activa |
   | --- | --- |
   | `DOCUMENT_GENERATION_ENABLED` | CV público, CV ATS y cartas con IA |
   | `PROJECT_INTEGRATION_ENABLED`, `PROJECT_RAG_ENABLED` | Proyectos desde GitHub y preguntas sobre ellos ([project-integration.md](project-integration.md)) |
   | `CHAT_ENABLED` | Chat público para visitantes ([chat.md](chat.md)) |
   | `CONTACT_DELIVERY_ENABLED` | Formulario de contacto con Resend y Turnstile |
   | `JOB_SEARCH_ENABLED`, `GMAIL_SYNC_ENABLED`, `MCP_ENABLED` | Búsqueda de empleo, Gmail y Claude Code ([job-search.md](job-search.md)) |

   Todos los flags quedan bloqueados en Preview (`VERCEL_ENV=preview`) aunque se configuren.

6. **Tareas programadas desde GitHub Actions** (opcional) — Los workflows de recuperación de
   proyectos y retención del chat solo corren si defines las variables de repositorio
   `SCHEDULED_SYNC_ENABLED=true` y `SITE_URL`, así un fork no llama a un dominio ajeno.

## 4. Lo Que Sigue En Archivos

- **Favicons** (`src/app/icon.svg`, `src/app/apple-icon.png`) y los recursos de marca de
  `public/brand/`: reemplázalos o regenéralos desde tu propio maestro vectorial con
  `scripts/generate-brand.mjs` ([brand.md](brand.md)).
- **Textos de interfaz** neutros en `src/i18n/dictionaries/*.json` (sitio público) y
  `src/i18n/admin/*.ts` (panel). El contenido editable vive en la base de datos.
- **Dominios de los workflows y de la documentación**: los ejemplos con el dominio del
  proyecto original son solo referencias.

# Portafolio

Plataforma de portafolio profesional bilingüe (ES/EN) con panel de administración: sitio público, CV imprimible, documentos con IA, proyectos sincronizados desde GitHub, chat para visitantes y un módulo de búsqueda de empleo con seguimiento de postulaciones. Todo se personaliza desde el panel y el proyecto está pensado para que cualquiera lo use con un fork.

## Qué Incluye

| Parte | Qué hace |
| --- | --- |
| **Sitio público** | Portada, experiencia, educación, habilidades y proyectos en español e inglés, con CV imprimible y formulario de contacto protegido. |
| **Proyectos desde GitHub** | Vinculas un repositorio (público, privado o de una organización con la GitHub App) y la IA genera la ficha, los hitos y la descripción de las capturas. Se actualiza sola con cada push. |
| **Chat para visitantes** | Responde sobre tu perfil y tus proyectos citando las fuentes publicadas. Las conversaciones se guardan tres días, salvo las que fijes. |
| **Documentos** | CV público, CV ATS y cartas generados a partir de tu contenido; tú revisas y publicas cada uno. |
| **Búsqueda de empleo** | Ofertas de bolsas públicas, alertas de Gmail o enlaces pegados, puntuadas según tu perfil. Cada postulación tiene CV y carta adaptados, enlaces privados que caducan y una línea de tiempo con envíos, visitas y respuestas. |
| **Asistentes con tu suscripción** | Claude, Claude Code o Codex se conectan por MCP; desde el panel les encargas evaluar una oferta o preparar una postulación y lo resuelven en tu computadora. |
| **Avisos por correo** | Te escribe cuando abren tu CV, termina una tarea o rebota un correo, y te manda un resumen diario. Eliges qué llega al momento, qué va al resumen y qué no. |
| **Panel de administración** | Todo lo anterior, la apariencia, los módulos y las claves de servicios se configuran desde `/admin`, sin tocar código. Las explicaciones largas quedan detrás de un botón «?» junto a cada sección. |

![Portada pública del portafolio](docs/portfolio/images/interface/cover.webp)

Más capturas en [docs/portfolio](docs/portfolio/README.md).

## Tecnologías Principales

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript.
- **Estilos:** Tailwind CSS 4, shadcn/ui sobre Base UI, `next-themes`.
- **Base de Datos y ORM:** PostgreSQL, Supabase (`pgvector`), Prisma 7.
- **Autenticación:** NextAuth.js (GitHub OAuth con whitelist por ID estable).
- **Servicios:** Resend (contacto, avisos por correo y postulaciones), Cloudflare Turnstile (protección de formulario), IA intercambiable por tarea (Google Gemini, Anthropic Claude, OpenAI o un endpoint compatible), Gmail de solo lectura y un servidor MCP para Claude, Claude Code o Codex, que además resuelven en tu computadora las tareas que encargas desde el panel.

## Usa Este Proyecto

1. Haz un fork, levanta la base local y entra al panel con tu cuenta de GitHub (pasos abajo).
2. Completa la lista de **Inicio** en `/admin`: perfil, foto, redes, experiencia, proyectos,
   apariencia y CV. No hace falta editar código para cambiar textos, imágenes ni marca.
3. En **Configuración** activa los módulos que quieras, guarda las claves de tus servicios
   (IA, Resend, Turnstile, Google, GitHub, almacenamiento) y conecta tus asistentes
   (Claude, Claude Code o Codex) con un token. Las claves se cifran en la base de datos y
   se aplican en segundos, sin volver a desplegar.
4. Despliega en Vercel (o cualquier proveedor OCI) solo con las variables de arranque.

La guía completa está en [Personalización y forks](docs/customization.md); la búsqueda de
empleo, en [Búsqueda de empleo](docs/job-search.md).

Variables de arranque (todo lo demás vive en el panel):

| Variable | Para qué |
| --- | --- |
| `DATABASE_URL` | Conexión a PostgreSQL |
| `AUTH_SECRET` | Firma de sesiones y cifrado de las claves guardadas en el panel (distinto por entorno) |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `ADMIN_GITHUB_ID` | Entrar al panel con tu cuenta de GitHub |
| `CRON_SECRET` | Tareas programadas |

En Vercel la dirección pública sale del dominio de producción del proyecto y producción
guarda cambios por defecto (Preview nunca). Fuera de Vercel añade `SITE_URL` y
`NEXTAUTH_URL`; en desarrollo local, `CMS_WRITES_ENABLED=true`. `DIRECT_URL` solo la usa
el workflow de migraciones.

## Requisitos

- Node.js 24
- npm
- Docker (opcional, para ejecución local de producción)

## Configuración Local

1. Instalar dependencias:
   ```bash
   npm install
   ```

2. Configurar variables de entorno copiando `.env.example` a `.env` y completando los valores necesarios.

3. Iniciar el servidor de desarrollo:
   ```bash
   npm run dev
   ```

4. Abrir `http://localhost:3000`. La raíz redirige automáticamente a `/es` o `/en` según el idioma del navegador.

Para ejecución local con Docker:
```bash
docker compose --env-file .env.docker up --build
```

Para desarrollar con una base de datos local (Postgres + pgvector, sin tocar la base
alojada):
```bash
docker compose -f compose.dev.yml up -d
# DATABASE_URL y DIRECT_URL: postgresql://portfolio:portfolio@localhost:54329/portfolio
npx prisma migrate deploy
npm run db:seed
```

## Scripts Disponibles

```bash
npm run dev           # Servidor de desarrollo
npm run build         # Build de producción y validación de tipos
npm run start         # Servidor de producción
npm run lint          # ESLint
npm run test          # Pruebas unitarias (Vitest)
npm run db:check      # Conectividad PostgreSQL
npm run db:generate   # Generación del cliente Prisma
npm run db:migrate    # Aplicación de migraciones pendientes
npm run db:status     # Estado de las migraciones
npm run db:seed       # Perfil inicial de ejemplo (no modifica una base con contenido)
npm run db:smoke      # Comprobación de solo lectura: pgvector, perfil ES/EN y recuento de contenido
npm run db:validate   # Validación del esquema Prisma
npm run email:dev     # Vista previa de las plantillas de correo
```

## Proyectos Automáticos

Basta con escribir `propietario/nombre` en **Proyectos**. Un repositorio público se lee
directamente; uno privado o de una organización necesita la GitHub App instalada en esa
cuenta con acceso a ese repositorio (si no, el panel lo indica y ofrece el enlace de
instalación). El servicio descubre sus fuentes habituales, genera la ficha ES/EN y los
hitos con IA, y guarda estado, identidad y evidencia en PostgreSQL. No requiere JSON de
hitos ni fichas especiales en el repositorio. README, roadmap, Issues/releases y capturas
son fuentes opcionales; las limitaciones y requisitos se explican en
[Integración Automática de Proyectos](docs/project-integration.md).

## Documentación Técnica

Toda la especificación e información operativa detallada se encuentra en el directorio `docs/`:

- [Personalización y forks](docs/customization.md)
- [Búsqueda de empleo](docs/job-search.md)
- [Arquitectura](docs/architecture.md)
- [Especificación de Requisitos (SRS)](docs/srs.md)
- [Despliegue y Operación](docs/deployment.md)
- [Especificación de API](docs/api_spec.md)
- [Integración Automática de Proyectos](docs/project-integration.md)
- [Chat Contextual y Conversaciones](docs/chat.md)
- [Plan de Propiedad, Participación y Privacidad](docs/project-ownership-privacy-plan.md)
- [Entrega de Divulgación y Acciones del Chat](docs/project-disclosure-rollout.md)
- [Transición del Esquema de Documentos](docs/document-schema-transition.md)
- [Identidad visual](docs/brand.md) e [Identidad de correo](docs/email-brand.md)
- [Material visual del proyecto](docs/portfolio/README.md)

### Identidad visual y correo

La marca (nombre, iniciales, logo, foto y portada) se configura en **Apariencia**. Los
favicons y los recursos de correo se regeneran desde un maestro vectorial con
`scripts/generate-brand.mjs`. Consulta [Identidad visual](docs/brand.md) e
[Identidad de correo](docs/email-brand.md).

# Portafolio

Plataforma de portafolio profesional bilingüe (ES/EN) con panel de administración: sitio público, CV imprimible, documentos con IA, proyectos sincronizados desde GitHub, chat para visitantes y un módulo de búsqueda de empleo con seguimiento de postulaciones. Todo se personaliza desde el panel y el proyecto está pensado para que cualquiera lo use con un fork.

## Tecnologías Principales

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript.
- **Estilos:** Tailwind CSS 4, shadcn/ui sobre Base UI, `next-themes`.
- **Base de Datos y ORM:** PostgreSQL, Supabase (`pgvector`), Prisma 7.
- **Autenticación:** NextAuth.js (GitHub OAuth con whitelist por ID estable).
- **Servicios:** Resend (contacto y postulaciones), Cloudflare Turnstile (protección de formulario), IA intercambiable por tarea (Google Gemini, Anthropic Claude, OpenAI o un endpoint compatible), Gmail de solo lectura y un servidor MCP para Claude Code.

## Usa Este Proyecto

1. Haz un fork, levanta la base local y entra al panel con tu cuenta de GitHub (pasos abajo).
2. Completa la lista de **Inicio** en `/admin`: perfil, foto, redes, experiencia, proyectos,
   apariencia y CV. No hace falta editar código para cambiar textos, imágenes ni marca.
3. En **Configuración** activa los módulos que quieras y guarda las claves de tus servicios
   (IA, Resend, Turnstile, Google, GitHub, almacenamiento). Se cifran en la base de datos;
   no hace falta volver a desplegar.
4. Despliega en Vercel (o cualquier proveedor OCI) solo con las variables base.

La guía completa está en [Personalización y forks](docs/customization.md); la búsqueda de
empleo, en [Búsqueda de empleo](docs/job-search.md).

Variables que siguen en el hosting (todo lo demás se configura en el panel):

| Variable | Para qué |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | Conexión a PostgreSQL |
| `AUTH_SECRET` | Firma de sesiones y cifrado de las claves guardadas en el panel (distinto por entorno) |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `ADMIN_GITHUB_ID` | Entrar al panel con tu cuenta de GitHub |
| `SITE_URL`, `NEXTAUTH_URL` (y `PREVIEW_SITE_URL` opcional) | Dirección pública y de inicio de sesión |
| `CMS_WRITES_ENABLED` | Guardar cambios desde el panel (siempre bloqueado en Preview) |
| `CRON_SECRET` | Tareas programadas |

Las variables antiguas de cada servicio (`GEMINI_API_KEYS`, `RESEND_API_KEY`, `JOB_SEARCH_ENABLED`…)
siguen funcionando como respaldo: un valor guardado en el panel tiene prioridad.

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
npm run db:seed       # Perfil inicial de ejemplo (no modifica una base con contenido)
npm run db:validate   # Validación del esquema Prisma
```

## Proyectos Automáticos

Solo se vincula un repositorio público mediante `propietario/nombre`. El servicio
descubre sus fuentes habituales, genera la ficha ES/EN y los hitos con IA, y guarda
estado, identidad y evidencia en PostgreSQL. No requiere JSON de hitos ni fichas
especiales en el repositorio. README, roadmap, Issues/releases y capturas son
fuentes opcionales; las limitaciones y requisitos se explican en
[Integración Automática de Proyectos](docs/project-integration.md).

## Documentación Técnica

### Identidad visual y correo

La marca (nombre, iniciales, logo, foto y portada) se configura en **Apariencia**. Los
favicons y los recursos de correo se regeneran desde un maestro vectorial con
`scripts/generate-brand.mjs`. Consulta [Identidad visual](docs/brand.md) e
[Identidad de correo](docs/email-brand.md).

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

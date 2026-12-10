# Portafolio

Plataforma de portafolio profesional bilingüe (ES/EN) con panel de administración: sitio público, CV imprimible, documentos con IA, proyectos sincronizados desde GitHub, chat para visitantes y un módulo de búsqueda de empleo con seguimiento de postulaciones. Todo se personaliza desde el panel y el proyecto está pensado para que cualquiera lo use con un fork.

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

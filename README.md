# Portafolio

Portafolio bilingüe desarrollado con Next.js (App Router), React, TypeScript y Tailwind CSS, conectado a PostgreSQL y Supabase para presentar perfil, habilidades, proyectos, experiencia, educación y datos de contacto de forma administrable.

## Tecnologías Principales

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript.
- **Estilos:** Tailwind CSS 4, shadcn/ui sobre Base UI, `next-themes`.
- **Base de Datos y ORM:** PostgreSQL, Supabase (`pgvector`), Prisma 7.
- **Autenticación:** NextAuth.js (GitHub OAuth con whitelist por ID estable).
- **Servicios:** Resend (correo de contacto), Cloudflare Turnstile (protección de formulario), Google Gemini (documentos, RAG y chat contextual).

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

La interfaz incorpora un imagotipo «David Aranda.» y un isotipo DA entrelazado,
monocromático, con cortes alineados, alturas comunes y esquinas suaves. Se aplica
en cabecera, menú móvil, pie y administración; el isotipo también genera los
favicons y el icono de acceso directo móvil. Los recursos SVG y PNG se regeneran
desde un maestro vectorial mediante `scripts/generate-brand.mjs`.

La notificación de contacto ES/EN usa esa misma identidad con PNG y texto legible
en clientes de correo. Los iconos de LinkedIn y GitHub del portafolio tienen
exportaciones PNG para firmas de Gmail. El chat envía con Enter, conserva el salto
de línea con Shift+Enter y muestra citas documentales sin enlaces de contexto
interno redundantes. La ficha del proyecto indica su fecha de sincronización.

Consulta [Identidad visual](docs/brand.md) e [Identidad de correo](docs/email-brand.md).

Toda la especificación e información operativa detallada se encuentra en el directorio `docs/`:

- [Arquitectura](docs/architecture.md)
- [Especificación de Requisitos (SRS)](docs/srs.md)
- [Despliegue y Operación](docs/deployment.md)
- [Especificación de API](docs/api_spec.md)
- [Integración Automática de Proyectos](docs/project-integration.md)
- [Chat Contextual y Conversaciones](docs/chat.md)
- [Plan de Propiedad, Participación y Privacidad](docs/project-ownership-privacy-plan.md)
- [Entrega de Divulgación y Acciones del Chat](docs/project-disclosure-rollout.md)

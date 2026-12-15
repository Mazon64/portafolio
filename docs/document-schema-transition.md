# Documentos Sin Versiones: Expand Y Contract

**Estado: completado en Production** (las tres fases siguientes). Se conserva como
registro y como guía para una base que todavía tenga el esquema anterior.

## Entrega

1. Compatibilidad: PR #40, Production `d169827`, aplicada con el workflow protegido
   [34361635706](https://github.com/Mazon64/portafolio/actions/runs/34361635706)
   (`20260908120000_expand_unversioned_documents`). El antiguo contador obligatorio
   recibió un valor por defecto y se retiró su índice único.
2. Cambio de aplicación: PR #41, commit de Production `9d254a3`. La aplicación ya no
   lee ni escribe contadores. Guardar el contexto actualiza la fila actual, con
   reintentos serializables para guardados iniciales simultáneos. Cambiar los filtros
   conserva los borradores; se incluyen el refresco de publicación y contexto y la
   comprobación de borrados obsoletos.
3. Contract: `20260909150000_contract_unversioned_documents` elimina la columna sin uso
   y conserva solo el contexto actual. Se aplica exclusivamente desde `main` mediante el
   workflow protegido de migraciones de Production, después de las comprobaciones de
   abajo. Fusionar la migración no la aplica; lo que cuenta es que el workflow termine.
   Completado en Production con el PR #43 (`31be868`) y el workflow protegido
   [34408680867](https://github.com/Mazon64/portafolio/actions/runs/34408680867).
   Una verificación de solo lectura confirmó que la columna ya no existe, el índice de
   fila única, la restricción de publicación y cero artefactos huérfanos.

## Requisitos Del Contract

- Production y el Preview estable deben ejecutar la aplicación posterior al cambio. Se
  retiran los deployments antiguos que leen contadores o añaden revisiones de contexto.
- Conserva una copia protegida de las tres tablas afectadas y comprueba que se puede
  restaurar en un PostgreSQL aislado. Nunca se versionan textos de origen ni documentos
  generados. El resto del esquema del portafolio no cambia.
- Verifica el contexto actual, el contenido de los artefactos, los hashes de origen y
  las relaciones con las solicitudes. La migración toma bloqueos exclusivos antes de su
  copia, espera a que terminen las transacciones en conflicto y bloquea nuevas
  escrituras hasta el commit. Un `lock_timeout` de cinco segundos aborta en lugar de
  esperar indefinidamente.

## Garantías Del Contract

La migración conserva el contexto más reciente por `createdAt DESC, id DESC` e impone
una sola fila actual con un índice único de expresión. El nombre físico heredado de la
tabla, `AiContextVersion`, se mantiene mediante el mapping `AiContext` de Prisma; el
nombre ya no representa almacenamiento versionado. El índice de expresión se administra
en SQL.

Antes del commit, la migración compara todos los campos de los artefactos salvo el
contador eliminado, todos los campos de las solicitudes y el contexto actual completo
con su copia bloqueada. Cualquier diferencia aborta la transacción. Se conservan el JSON
de los documentos, las fuentes, las restricciones de publicación, los IDs y las demás
protecciones de concurrencia del CMS.

## Verificación Y Recuperación

Después de la ejecución protegida, comprueba el estado de las migraciones, la ausencia de
`version`, el índice de fila única, la disponibilidad de ambos entornos y las rutas
públicas del CV. Verifica la actualización y creación del contexto, el guardado y la
publicación de documentos y el borrado obsoleto con pruebas y con operación autenticada
cuando sea posible; las pruebas HTTP por sí solas no demuestran las interacciones
administrativas.

No vuelvas a desplegar un binario anterior al cambio después del contract. Para un
rollback, restaura juntos el esquema afectado y su copia protegida de datos. El binario
posterior al cambio es compatible con el esquema final porque su cliente Prisma ya
ignora la columna eliminada.

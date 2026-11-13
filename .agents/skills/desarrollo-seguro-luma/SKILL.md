---
name: desarrollo-seguro-luma
description: Convenciones de trabajo, arquitectura, calidad y colaboración con GitHub para evolucionar Luma sin romper funcionalidades aprobadas.
---

# Desarrollo y calidad de Luma

## Stack y estructura conocida
- Frontend Angular standalone con TypeScript estricto, SCSS y RxJS.
- Angular 21.2.x y TypeScript 5.9.x según el estado conocido del proyecto; comprobar package.json antes de asumir versiones actuales.
- SSR/SSG desactivado en el estado conocido.
- Mantener separación por core, features y modelos compartidos según la estructura existente.
- No introducir una nueva arquitectura ni dependencias sin necesidad demostrable.

## Reglas de implementación
- Inspeccionar el código actual antes de editar; no asumir que el estado de memoria coincide con GitHub.
- Mantener lógica de negocio fuera de templates y estilos.
- Reutilizar componentes y tokens existentes cuando sea apropiado.
- Mantener TypeScript y templates estrictos.
- No duplicar modelos, estados o lógica de persistencia.
- No sustituir una funcionalidad existente por un mock visual.
- No cambiar contratos de datos, nombres de preguntas o formatos almacenados sin plan de compatibilidad.
- Los cambios de UI deben preservar el comportamiento de borradores, revisión, navegación y respuestas condicionales.
- Añadir pruebas para lógica nueva cuando exista infraestructura adecuada.
- No afirmar que una compilación o prueba pasó si no se ejecutó.

## Accesibilidad y responsive
- HTML semántico, labels asociados, controles operables con teclado y lectores de pantalla.
- Estado seleccionado anunciado, no solo visual.
- Targets táctiles de referencia 44×44 CSS px.
- Inputs de texto de al menos 16px en iOS.
- Safe areas y viewport dinámico.
- Comprobar overflow horizontal, scroll interno, teclado virtual y alturas reducidas.
- Respetar `prefers-reduced-motion`.

## Git y ramas
- Repositorio: `IvanMB07/Luma`.
- Flujo conocido: `main` para releases, `develop` para integración y ramas feature para trabajo.
- Rama de trabajo conocida: `feature/cuestionario-diario`. Verificar la rama actual antes de cualquier escritura.
- No trabajar directamente en `main`.
- Cambios sustanciales: feature branch y PR hacia `develop`.
- No fusionar PR ni modificar ramas protegidas sin petición explícita.
- Evitar commits excesivamente fragmentados; agrupar cambios coherentes.
- Antes de actualizar un archivo remoto, obtener su SHA actual y usarlo en la operación.
- No sobrescribir cambios remotos sin inspeccionar el contenido vigente.

## Validación y entrega
1. Inspeccionar estado, rama y archivos afectados.
2. Identificar las decisiones de producto y diseño relevantes.
3. Hacer el cambio mínimo coherente.
4. Revisar diff y posibles efectos colaterales.
5. Ejecutar build y pruebas si el entorno está disponible.
6. Si no hay entorno local, dejar claro que el build queda pendiente de ejecutar por el usuario.
7. Resumir archivos tocados, comportamiento cambiado, validaciones realizadas y pendientes.
8. Si se abre PR, indicar rama origen/destino y no afirmar que está integrado hasta verificarlo.

## Restricciones operativas
- No modificar la rama `main` sin autorización explícita.
- No desplegar, fusionar ni borrar ramas por iniciativa propia.
- No guardar secretos en el repositorio, ni siquiera en documentación o ejemplos realistas.
- Usar variables de entorno y documentar nombres/formatos sin incluir valores secretos.
- No exponer datos reales de revisiones en fixtures, logs o capturas compartidas.

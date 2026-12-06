# Backlog de mejoras técnicas y de producto — Luma

> **Estado:** aprobado como base de planificación  
> **Rama de planificación:** `chore/technical-improvements-backlog`  
> **Rama base:** `develop`  
> **Alcance de esta rama:** documentación y planificación exclusivamente. Esta aprobación no autoriza la implementación de las tareas.

## 1. Propósito y reglas de trabajo

Este backlog consolida los hallazgos de la auditoría estática y las mejoras de producto aprobadas por el responsable de Luma. Sirve como referencia para planificar y ejecutar cambios posteriores.

- Los estados de prioridad reflejan las decisiones del usuario. Las recomendaciones técnicas se identifican por separado.
- Un defecto confirmado por inspección estática no implica que se haya reproducido en ejecución ni que afecte a todos los usuarios.
- Las tareas que requieren evaluación empírica no se convertirán en cambios de prompt o interfaz sin casos de evaluación.
- Cada tarea de implementación deberá trabajarse en una rama específica desde `develop`, con cambios acotados, pruebas pertinentes y revisión del diff.
- La integración se realizará mediante PR hacia `develop`. La aprobación del backlog no aprueba implementación, fusión ni despliegue.

## 2. Resumen de tareas

| ID | Tarea | Naturaleza | Prioridad acordada | Estado |
|---|---|---|---|---|
| MNT-001 | Desacoplar la carga del resumen semanal del Home | Defecto confirmado en código | Alta recomendada técnicamente; no priorizada expresamente por el usuario | Planificada |
| MNT-002 | Unificar la referencia temporal de estadísticas | Defecto confirmado en código | Alta recomendada técnicamente; no priorizada expresamente por el usuario | Planificada |
| MNT-003 | Enriquecer el contexto del resumen semanal | Defecto de cobertura de datos confirmado | Prioritaria | Planificada |
| MNT-004 | Ocultar apartados vacíos del análisis | Defecto de presentación confirmado | No prioritaria | Planificada |
| MNT-005 | Evaluar y refinar la naturalidad de las respuestas de IA | Mejora aprobada; requiere evaluación | Prioritaria | Planificada |
| MNT-006 | Evaluar y mejorar la transparencia de las interpretaciones | Mejora aprobada; requiere evaluación | Prioritaria | Planificada |
| MNT-007 | Revisar la contextualización del análisis diario | Mejora aprobada | Pendiente de prioridad | Planificada |
| MNT-008 | Revisar coherencia, persistencia y recuperación de datos | Revisión técnica aprobada; no es un defecto confirmado | Pendiente de prioridad | Planificada |
| MNT-009 | Revisar la duplicación de la regla horaria de corte | Deuda de mantenibilidad; no es defecto funcional demostrado | Pendiente de ordenar | Observación |
| MNT-010 | Mejorar la exploración del historial | Mejora aprobada | No prioritaria | Planificada |
| MNT-011 | Refinar Home y presentación visual del análisis | Mejora aprobada | No prioritaria | Planificada |
| MNT-012 | Corregir la distribución de emociones personalizadas | Mejora funcional aprobada | Must — prioritaria | Planificada |

**Nota sobre MNT-001 y MNT-002:** «Alta recomendada técnicamente» es una valoración de la auditoría, no una prioridad confirmada por el usuario. No debe interpretarse como una decisión MoSCoW aprobada.

## 3. Historias y criterios de aceptación

### MNT-001 — Desacoplar la carga del resumen semanal del Home

**Hallazgo:** `src/app/features/home/home.component.ts` realiza la carga de la revisión diaria, el resumen y el resumen semanal en paralelo. Cuando el resumen semanal está pendiente o generándose, `waitForWeeklySummary()` puede realizar hasta doce consultas adicionales separadas por un segundo. La carga del contenido principal del Home queda condicionada por un contenido secundario.

**Objetivo:** permitir que el contenido principal del Home se presente sin esperar a que finalice la generación del resumen semanal.

**Criterios de aceptación**
- [ ] La revisión diaria y el contenido principal del Home se presentan sin esperar a la generación del resumen semanal.
- [ ] El resumen semanal conserva su estado de carga y se actualiza cuando está disponible.
- [ ] Un error al recuperar o generar el resumen semanal no bloquea la revisión diaria.
- [ ] Se conserva la presentación y funcionalidad existente del resumen semanal.
- [ ] Se prueban los estados disponible, pendiente, generando y error.

### MNT-002 — Unificar la referencia temporal de estadísticas

**Hallazgo:** `src/app/features/statistics/statistics.component.ts` calcula fechas con la hora local del dispositivo, mientras Home y cuestionario utilizan `Europe/Madrid` y un corte de día a las 06:00.

**Objetivo:** aplicar una referencia temporal coherente en estadísticas, Home y cuestionario.

**Criterios de aceptación**
- [ ] Las estadísticas utilizan la misma zona horaria y regla de día funcional que Home y cuestionario.
- [ ] Se respeta el corte de día a las 06:00.
- [ ] Los periodos diarios y semanales mantienen coherencia entre pantallas.
- [ ] Se comprueban casos alrededor de medianoche y del corte de las 06:00.
- [ ] Se comprueba el comportamiento durante cambios de horario estacional (DST).

### MNT-003 — Enriquecer el contexto del resumen semanal

**Hallazgo:** `backend/src/modules/analysis/analysis.service.ts`, en `requestWeeklySummary()`, recopila respuestas estructuradas, pero no incorpora varias respuestas narrativas existentes en la configuración del cuestionario, como recuerdos, mejoras, intenciones, notas adicionales, preocupaciones y repetición del día.

**Objetivo:** hacer que el resumen semanal aproveche las respuestas narrativas existentes y aprobadas, sin crear un producto de memoria independiente.

**Criterios de aceptación**
- [ ] El contexto semanal incorpora las respuestas narrativas existentes que sean pertinentes y estén disponibles.
- [ ] Cada respuesta conserva su asociación con el día al que pertenece.
- [ ] El resumen puede reflejar recuerdos positivos cuando existan datos suficientes.
- [ ] Las dificultades, preocupaciones e intenciones se incluyen solo cuando aporten contexto relevante.
- [ ] No se mezclan respuestas de días distintos ni se atribuyen al usuario hechos que no haya registrado.
- [ ] Se conservan las instrucciones actuales de prudencia: no inventar información, no inferir tendencias con pocos datos y omitir áreas sin evidencia.
- [ ] Se mantiene la función actual del resumen semanal, sin convertirlo en una nueva revisión mensual o sistema de memoria a largo plazo.

### MNT-004 — Ocultar apartados vacíos del análisis

**Hallazgo:** `src/app/features/questionnaire/questionnaire.component.html` muestra el texto «No hay contenido disponible para este apartado.» en apartados cuyo contenido puede quedar vacío cuando la IA no dispone de información suficiente.

**Objetivo:** evitar bloques visuales sin contenido útil.

**Criterios de aceptación**
- [ ] Los apartados sin contenido no se muestran al usuario.
- [ ] Los apartados con contenido siguen mostrándose normalmente.
- [ ] No se obliga a la IA a generar texto cuando no hay información suficiente.
- [ ] La ausencia de un apartado no rompe la estructura ni la lectura del análisis.

### MNT-005 — Evaluar y refinar la naturalidad de las respuestas de IA

**Objetivo:** mejorar la naturalidad y personalidad de las reflexiones sin convertir la IA en una autoridad ni introducir estilos configurables no aprobados.

**Criterios de aceptación**
- [ ] Se define un conjunto representativo de ejemplos de entrada y respuestas actuales antes de modificar prompts.
- [ ] La evaluación distingue naturalidad, claridad, repetición y tono excesivamente genérico.
- [ ] Los cambios propuestos se comparan con los ejemplos de referencia.
- [ ] Se conserva un tono respetuoso, cercano y prudente, sin afirmaciones no respaldadas por las respuestas.
- [ ] No se introduce personalización de estilos o perfiles de personalidad.
- [ ] Los resultados y limitaciones de la evaluación quedan documentados.

### MNT-006 — Evaluar y mejorar la transparencia de las interpretaciones

**Objetivo:** hacer más comprensible qué elementos registrados sustentan una reflexión o interpretación de la IA.

**Criterios de aceptación**
- [ ] Se identifican ejemplos donde una interpretación pueda parecer una afirmación sin fundamento visible.
- [ ] Las respuestas distinguen observaciones basadas en datos de interpretaciones tentativas cuando corresponda.
- [ ] No se presentan inferencias como hechos ni se atribuyen causas o emociones no expresadas.
- [ ] La transparencia no convierte la reflexión en un informe técnico ni añade explicaciones innecesarias.
- [ ] Se evalúan respuestas antes y después con los mismos casos de referencia.

### MNT-007 — Revisar la contextualización del análisis diario

**Objetivo:** revisar si el análisis diario aprovecha adecuadamente las respuestas del día y el contexto reciente ya disponible.

**Contexto conocido:** el análisis diario utiliza el prompt `daily-reflection-v5-warm`, contexto `target_day` y `previous_days`, con hasta seis días previos y claves narrativas. Ya existe una base de contextualización.

**Criterios iniciales — por concretar**
- [ ] Se preparan casos representativos con distinto nivel de información y contexto previo.
- [ ] Se identifican omisiones, asociaciones incorrectas o contexto redundante.
- [ ] Cualquier cambio se justifica con ejemplos observables.
- [ ] Se mantiene la prudencia y no se amplía el contexto más allá de lo aprobado.

**Pendiente:** prioridad y decisión sobre cambios concretos tras la evaluación.

### MNT-008 — Revisar coherencia, persistencia y recuperación de datos

**Objetivo:** revisar de forma acotada la coherencia, persistencia y recuperación de los datos del usuario.

**Criterios iniciales — por concretar**
- [ ] Se identifican los flujos de escritura y lectura relevantes para las respuestas y revisiones.
- [ ] Se comprueba la coherencia entre datos guardados y datos recuperados en los flujos revisados.
- [ ] Se revisan los escenarios de fallo y recuperación pertinentes.
- [ ] Los problemas encontrados se documentan con evidencia y alcance.
- [ ] No se amplía esta tarea a exportación, eliminación de cuenta ni funcionalidades de gestión de datos no aprobadas.

**Pendiente:** prioridad y alcance técnico final tras inspección.

### MNT-009 — Revisar la duplicación de la regla horaria de corte

**Observación:** la regla de corte de las 06:00 aparece duplicada entre Home y cuestionario. La auditoría identificó deuda de mantenibilidad, pero no un defecto funcional demostrado.

**Criterios iniciales — por concretar**
- [ ] Se localizan las implementaciones y sus dependencias.
- [ ] Se evalúa si existe una fuente común adecuada sin alterar el comportamiento.
- [ ] Cualquier refactorización conserva la semántica temporal actual.
- [ ] Se añaden o actualizan pruebas de los límites horarios si se realiza el cambio.

**Estado:** observación pendiente de ordenar; no implica autorización automática para refactorizar.

### MNT-010 — Mejorar la exploración del historial

**Objetivo:** mejorar la consulta y navegación del historial existente.

**Contexto conocido:** el backend limita actualmente `getReviewHistory(...)` a 90 elementos por defecto. Esta limitación fue observada, pero no se clasificó por sí sola como defecto.

**Criterios iniciales — por concretar**
- [ ] Se identifican las dificultades concretas de exploración del historial.
- [ ] La propuesta conserva el historial y los datos existentes.
- [ ] Cualquier cambio de paginación o límite se justifica con una necesidad observada.
- [ ] No se amplía el alcance a un sistema de memoria personal o tendencias de evolución.

**Prioridad:** no prioritaria.

### MNT-011 — Refinar Home y presentación visual del análisis

**Objetivo:** aplicar mejoras visuales y de presentación a Home y al análisis, manteniendo la identidad visual y los flujos existentes.

**Criterios iniciales — por concretar**
- [ ] Se identifican oportunidades visuales concretas antes de modificar componentes.
- [ ] Los cambios conservan la jerarquía y el propósito de la información.
- [ ] Se comprueba la adaptación a los tamaños de pantalla ya soportados.
- [ ] No se introducen funcionalidades nuevas ni cambios de comportamiento no aprobados.

**Prioridad:** no prioritaria.

### MNT-012 — Corregir la distribución de emociones personalizadas

**Historia de usuario:** Como usuario que personaliza las emociones del cuestionario, quiero que las emociones añadidas mantengan la misma distribución que las opciones originales y que «Otra» se coloque en la siguiente celda disponible, para conservar una cuadrícula equilibrada y un orden de lectura coherente.

**Comportamiento aprobado**
- La cuadrícula mantiene dos columnas en el diseño al que se refiere esta mejora.
- Cada emoción personalizada ocupa la mitad del ancho disponible, incluso cuando solo existe una.
- «Otra» aparece después de todas las emociones disponibles.
- Si la última emoción está en la columna izquierda, «Otra» ocupa la celda derecha de esa misma fila.
- Si la última emoción está en la columna derecha, «Otra» ocupa la celda izquierda de la fila siguiente.
- La distribución se recalcula cuando se añaden o eliminan emociones.

**Criterios de aceptación**
- [ ] Una sola emoción personalizada ocupa el mismo ancho que una emoción original, no el ancho completo.
- [ ] Varias emociones personalizadas mantienen el mismo ancho y alineación que las originales.
- [ ] «Otra» aparece después de todas las emociones personalizadas.
- [ ] Cuando la última emoción está en la columna izquierda, «Otra» aparece a su derecha en la misma fila.
- [ ] Cuando la última emoción está en la columna derecha, «Otra» aparece en la primera columna de la fila siguiente.
- [ ] Al añadir o eliminar emociones, la posición de «Otra» se actualiza correctamente.
- [ ] La cuadrícula conserva el comportamiento responsive existente.
- [ ] No cambia la lógica de creación, persistencia o selección de emociones, salvo lo estrictamente necesario para representar el orden acordado.

**Prioridad:** Must — confirmada por el usuario el 5 de diciembre de 2026.

## 4. Decisiones de producto y exclusiones

### Decisiones aprobadas que orientan el backlog

- Enriquecer el resumen semanal: prioritario.
- Dar más protagonismo a recuerdos positivos: prioritario.
- Mantener la IA como acompañante, no como autoridad.
- Mejorar naturalidad y transparencia de las respuestas de IA: prioritario.
- Mejorar contextualización diaria: aprobada, prioridad pendiente.
- Permitir que el análisis utilice contexto de días anteriores: aprobado, no prioritario.
- Mejorar gestión de datos dentro del alcance de coherencia, persistencia y recuperación: aprobado, prioridad pendiente.
- Mejorar exploración del historial y destacar recuerdos/reflexiones: aprobado, no prioritario.
- Mejorar Home y presentación visual del análisis: aprobado, no prioritario.
- MNT-012: prioridad Must.

### Fuera del alcance aprobado actualmente

- Reducir el número o la fricción de preguntas del cuestionario.
- Crear un sistema amplio de memoria personal a largo plazo.
- Incorporar tendencias o estadísticas de evolución personal como iniciativa independiente.
- Personalizar estilos o perfiles de respuesta de la IA.
- Crear una revisión mensual.
- Abrir una iniciativa independiente de notificaciones, accesibilidad o adaptación a dispositivos.
- Ampliar la gestión de datos a exportación o eliminación de cuenta.
- Incorporar nuevas funcionalidades no descritas en este backlog sin analizar y aprobar el cambio.

Estas exclusiones reflejan las decisiones actuales; pueden revisarse mediante control explícito de cambios.

## 5. Trabajo de notificaciones ya integrado — no duplicar

La auditoría identificó que el trabajo de fiabilidad de notificaciones de la PR #19 ya está integrado en `develop`. No debe reabrirse como tarea pendiente de este backlog.

Entre los cambios existentes se encuentran:
- Registro de intentos de entrega y control de reclamaciones atómicas.
- Reintentos y recuperación de reclamaciones abandonadas.
- Limpieza de suscripciones que responden con 404/410.
- Ajustes de TTL y lógica de recordatorios.
- Migración `0004_notification_delivery_attempts.sql` presente en el repositorio.

**Verificaciones no realizadas en la auditoría:** no se confirmó que la migración esté aplicada en D1 remoto ni se verificó la entrega push real en producción.

Referencia: [PR #19 — test: expand backend coverage and harden push delivery](https://github.com/IvanMB07/Luma/pull/19).

## 6. Límites y evidencias de la auditoría de partida

La línea base de esta planificación es la auditoría estática realizada sobre `develop`, commit `469338cfc5510517c13faec572747aeb25b91e83` (1 de diciembre de 2026).

La auditoría:
- Inspeccionó código y documentación del repositorio.
- No ejecutó la aplicación ni los tests.
- No verificó el estado remoto de D1.
- No verificó entrega push real en producción.
- No midió rendimiento en ejecución.
- No realizó una auditoría de seguridad profunda.
- No verificó despliegues ni disponibilidad de producción.

Por tanto, los hallazgos descritos como confirmados son confirmaciones de código estático, no resultados de pruebas de ejecución.

Referencia de la línea base: [commit 469338c](https://github.com/IvanMB07/Luma/commit/469338cfc5510517c13faec572747aeb25b91e83).

## 7. Secuenciación propuesta

La siguiente secuencia es una propuesta técnica para organizar dependencias y reducir riesgos. No sustituye las prioridades aprobadas:

1. MNT-001 y MNT-002: carga del Home y coherencia temporal.
2. MNT-003: contexto del resumen semanal.
3. MNT-005 y MNT-006: evaluación de naturalidad y transparencia de IA.
4. MNT-004: presentación de apartados vacíos.
5. MNT-007 y MNT-008: contextualización diaria y revisión de persistencia/recuperación.
6. MNT-012: distribución de emociones personalizadas (Must).
7. MNT-009, MNT-010 y MNT-011: mantenibilidad, historial y refinamientos visuales.

La secuencia puede ajustarse cuando se inspeccionen dependencias concretas o se obtengan resultados de evaluación. MNT-012 es una tarea frontend relativamente independiente y puede adelantarse si la planificación del trabajo lo aconseja.

## 8. Control de cambios

Cualquier nueva mejora, modificación de comportamiento o cambio de prioridad deberá:
1. Identificarse con un ID nuevo o el ID existente afectado.
2. Analizar su impacto sobre requisitos, criterios, dependencias y exclusiones.
3. Presentarse como propuesta.
4. Esperar aprobación explícita cuando altere el alcance o una decisión de producto.
5. Actualizar este documento conservando la trazabilidad.

**Estado final de esta línea base:** backlog aprobado para planificación. Implementación, pruebas, PR, fusión y despliegue permanecen como actividades futuras y requieren su autorización y ejecución correspondientes.

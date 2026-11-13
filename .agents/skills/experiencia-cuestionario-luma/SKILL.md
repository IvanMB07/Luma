---
name: experiencia-cuestionario-luma
description: Especificación funcional y UX aprobada del ritual de revisión diaria de Luma: preguntas, navegación, respuestas, estados, persistencia y comportamiento móvil.
---

# Experiencia del cuestionario diario de Luma

## Propósito
El cuestionario debe sentirse como un momento breve e íntimo de reflexión, no como un formulario, examen, consulta clínica ni gestor de tareas. Duración objetivo aproximada: 5–7 minutos. Se puede omitir cualquier respuesta; no culpabilizar ni presionar.

## Flujo
1. Bienvenida: esfera animada, invitación breve «¿Listo para recordar tu día?» y acceso para comenzar.
2. Cuestionario: una pregunta por pantalla, navegación atrás/siguiente, omitir y progreso discreto.
3. Revisión: presentación de todas las respuestas con posibilidad de volver a editar cada una.
4. Cierre: pantalla serena similar a bienvenida, con mensaje de cierre y acción «Finalizar mi día».
5. Completado: guardar revisión y, cuando esté implementado, mostrar el análisis diario.

No saltarse la revisión ni guardar como completada hasta la confirmación explícita del cierre. El borrador se guarda mientras se responde.

## Preguntas base aprobadas
Mantener texto, orden, tipo de respuesta y condiciones salvo petición explícita del usuario.

1. ¿Cómo valorarías el día de hoy? Escala 1–10; explicación breve opcional.
2. ¿Qué emoción ha predominado hoy? Felicidad, Tranquilidad, Motivación, Entusiasmo, Tristeza, Estrés, Frustración, Cansancio, Otra. «Otra» permite escribir una emoción y conservarla para futuras listas.
3. ¿Qué nivel de energía has tenido hoy? Escala 1–10; explicación breve opcional.
4. ¿Cómo has descansado? Escala 1–10; explicación breve opcional.
5. ¿Has realizado actividad física? Sí / Algo / No. Si Sí o Algo, permitir describir la actividad.
6. ¿Cómo valorarías el tiempo compartido con otras personas? Escala 1–10; explicación breve opcional.
7. ¿Has aprendido algo nuevo? Sí / No. Si Sí, permitir describirlo.
8. ¿Has cumplido algún objetivo? Sí / No. Si Sí, permitir describirlo.
9. ¿Cuánto has progresado en tus responsabilidades u objetivos? Escala 1–5.
10. ¿Hay algo que podrías haber hecho mejor? Texto libre.
11. ¿Qué momento del día te gustaría recordar? Texto libre.
12. ¿Qué te gustaría hacer mañana? Texto libre opcional.

Campo adicional al final: «¿Algo que te gustaría añadir?» Texto libre opcional.

## Preguntas complementarias configurables
El usuario puede habilitarlas o deshabilitarlas para futuras revisiones:
- Autocuidado, escala 1–10.
- ¿Ha ocurrido algo especialmente importante hoy? Texto libre.
- ¿Hay algo que te preocupe y quieras dejar anotado? Texto libre.
- ¿Qué cambiarías si pudieras repetir el día? Texto libre.

Autocuidado es complementaria, no una pregunta base. Las preguntas personalizadas no deben alterar automáticamente las estadísticas base.

## Etiquetas de escalas
- Valoración del día: «Muy mal» / «Excelente».
- Energía: «Sin energía» / «Muchísima energía».
- Descanso: «Muy mal descanso» / «Descanso excelente».
- Relaciones: «Muy insatisfactorio» / «Muy satisfactorio».
- Progreso 1–5: «Ningún progreso» / «Muchísimo progreso».
- Autocuidado: «Muy poco» / «Excelente».
Mostrar extremos y valor seleccionado.

## Controles de escala
- Escala 1–5: botones circulares, con tamaño y separación cómodos; el diseño actual aprobado para cinco opciones funciona bien.
- Escala 1–10: se ha identificado que diez círculos en una sola fila resultan pequeños en iPhone. Dirección preferida para probar: dos filas de cinco botones circulares, conservando los diez valores. Es una propuesta pendiente de implementación y validación, no una decisión ya probada.
- Alternativa si la cuadrícula no funciona: control deslizante con valor numérico visible, tras comparar ergonomía y precisión.
- No reducir una escala de diez a cinco valores sin aprobación.
- Mantener el halo/reborde luminoso exterior aprobado en botones circulares seleccionados, sin comprometer legibilidad.
- Targets táctiles objetivo de al menos 44×44 CSS px cuando sea viable. Medir el área interactiva real, no solo el círculo visible.
- Etiquetas accesibles y estado seleccionado anunciado; no depender solo del brillo o color.

## Opciones y campos
- Respuestas rectangulares: borde naranja estático sutil al seleccionar; no halo animado.
- Campos de texto opcionales deben estar disponibles cuando la pregunta lo permita.
- En escalas debe poder añadirse una explicación breve cuando esté contemplada.
- Mostrar follow-ups solo cuando la respuesta lo requiera.
- Al cambiar una respuesta, limpiar solo el dato dependiente que ya no tenga sentido; evitar perder texto válido innecesariamente.
- Inputs y textareas con font-size mínimo 16px en iOS.
- El teclado no debe ocultar el campo activo ni el botón de continuar. Comprobar comportamiento real en Safari antes de añadir soluciones complejas.

## Progreso y navegación
- Una pregunta por pantalla.
- Mostrar fecha discretamente arriba durante las preguntas; no mostrarla en bienvenida ni en el cierre previo al análisis.
- La fecha se funde junto con la pregunta.
- Si las preguntas condicionales alteran el total, preferir progreso visual sin un denominador que cambie inesperadamente. No mostrar un «paso X de Y» engañoso.
- Mantener atrás, siguiente y omitir claramente diferenciados.
- La transición entre preguntas está aprobada: salida 380ms y entrada 420ms, solo opacidad. Sin blur ni desplazamiento.
- Respetar reduced motion.

## Revisión
La revisión debe ser editable antes de confirmar. Dirección de mejora aprobada para explorar: agrupar respuestas en bloques narrativos como:
- Cómo me he sentido (valoración, emoción, energía).
- Cómo he cuidado de mí (descanso, actividad física y autocuidado si está activo).
- Mi día con los demás y mis objetivos (relaciones, aprendizaje, objetivos y progreso).
- Lo que me llevo de hoy (reflexión, momento para recordar, mañana y campo adicional).

Presentar respuestas como contenido legible, no como una lista de campos de formulario. Mantener acceso directo para editar cada respuesta. No reordenar automáticamente «respuestas positivas primero» si eso distorsiona el orden o la experiencia del usuario; la agrupación debe ser comprensible y neutral.

## Persistencia y estados
- Borrador autosalvado durante el cuestionario.
- Una revisión solo queda completada al confirmar «Finalizar mi día».
- Conservar borradores al recargar y recuperar el del día correspondiente.
- La revisión completada es de solo lectura en el MVP.
- Las preguntas y sus versiones deben conservarse para que cambios futuros no reescriban revisiones históricas.
- Si falla el análisis IA, la revisión permanece guardada; mostrar un estado básico y permitir reintentar.
- No afirmar que el análisis IA existe mientras no esté implementado.

## Comprobaciones móviles
- iPhone real, incluidos teclado, safe areas, orientación y alturas reducidas.
- Sin scrollbar de página visible ni overflow horizontal en el flujo de preguntas.
- Scroll interno solo cuando sea necesario.
- Acciones inferiores por encima del indicador de inicio.
- Targets táctiles medidos.
- Verificar contraste, VoiceOver y foco visible.

## Regla de cambio
Antes de modificar preguntas, escalas, orden, condiciones, transiciones o persistencia, comprobar esta especificación y pedir aprobación si el cambio altera una decisión aprobada.

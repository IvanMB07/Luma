---
name: identidad-visual-luma
description: Dirección de arte e identidad visual vigente de Luma. Define la estética cálida, serena, luminosa y propia de la aplicación; prevalece sobre referencias visuales antiguas.
---

# Identidad visual de Luma

## Fuente de verdad
Esta skill recoge las decisiones visuales aprobadas por el usuario. Tiene prioridad sobre referencias antiguas, mockups exploratorios y propuestas no aprobadas. La carpeta conserva por compatibilidad su nombre histórico `estilo-revolut-plus`, pero ese nombre no representa la identidad actual: no usar Revolut ni una estética fintech como referencia.

## Esencia
Luma es un diario personal íntimo, cálido, sereno y contemporáneo. Debe sentirse como un espacio propio al que se entra para recordar y reflexionar, no como una app de productividad, una app clínica, una app de meditación genérica ni un chatbot.

Principios:
- Minimalismo cálido, con personalidad y sin frialdad.
- Luz, atmósfera y profundidad antes que decoración abundante.
- Jerarquía tipográfica clara; la interfaz acompaña al contenido.
- No introducir elementos visuales porque sí.
- Móvil primero; escritorio es adaptación secundaria.
- No copiar identidades de otras marcas.

## Paleta y materiales
La dirección actual es oscura y cálida, con fondos profundos y luz ámbar/naranja como acento. Mantener los tokens existentes del proyecto como punto de partida, pero no asumir que cada elemento debe ser naranja.

- Fondo oscuro cálido/grafito.
- Superficies discretas, con separación suficiente y bordes sutiles.
- Texto principal claro y texto secundario cálido, siempre legible.
- Naranja/ámbar reservado principalmente para la esfera, selección activa y acciones primarias cuando corresponda.
- Evitar que el naranja se convierta en un color de relleno omnipresente para progreso, metadatos, iconos y todos los controles.
- No introducir violeta, azul eléctrico, gradientes fintech ni superficies blancas como identidad principal.
- El contraste y los estados no pueden depender solo del color.

## Tipografía
- Serif cálida inspirada en Cormorant Garamond para titulares emocionales, fechas y momentos editoriales.
- Sans-serif legible para controles, etiquetas, ayudas y texto funcional.
- No utilizar serif en controles pequeños ni sacrificar legibilidad.
- Evitar titulares gigantes, tracking excesivo y composición de landing comercial.
- Mantener tamaños de entrada de texto compatibles con Safari iOS: mínimo 16px para evitar zoom automático al enfocar.

## La esfera: símbolo central de Luma
La esfera luminosa es el elemento más distintivo de la identidad. No tratarla como un adorno intercambiable ni sustituirla por blobs, partículas o ilustraciones genéricas.

Decisiones aprobadas:
- La bienvenida actual con la esfera y su atmósfera ha gustado al usuario.
- La entrada utiliza una sensación de zoom hacia el centro de la esfera, como si se entrara en Luma.
- El texto de invitación es discreto y pulsa lentamente mediante opacidad.
- No rediseñar ni reemplazar esta experiencia sin una razón concreta y una alternativa que preserve su carácter.

Dirección futura propuesta, aún pendiente de implementación y validación:
- La esfera podría reflejar sutilmente la valoración del día en la pantalla de cierre.
- Variar luminosidad, intensidad o matiz con moderación; no convertir un día difícil en una representación triste, punitiva o desagradable.
- La esfera debe reflejar, nunca juzgar.
- No cambiar su comportamiento durante el cuestionario por cada respuesta.
- Mantener una versión neutral si falta la valoración.

## Componentes y superficies
- Composición sencilla, con espacio intencionado y sin exceso de tarjetas.
- Evitar cajas decorativas alrededor de cada texto.
- Bordes discretos y radios coherentes.
- Las opciones rectangulares seleccionadas usan un borde naranja estático sutil. No añadirles halos animados: ese efecto produjo artefactos y fue descartado.
- Las escalas circulares seleccionadas pueden conservar el reborde luminoso exterior aprobado.
- Los controles deben tener estados seleccionados visibles también mediante borde, forma, icono o peso tipográfico.
- No usar emojis como sustitutos de iconografía funcional.

## Movimiento
Decisiones aprobadas:
- Entre preguntas: fundido de salida de 380ms y entrada de 420ms, solo mediante opacidad.
- La fecha acompaña el fundido de las preguntas.
- No añadir blur ni desplazamiento a esa transición.
- La bienvenida mantiene su animación de inmersión aprobada.
- Respetar `prefers-reduced-motion`.

Principios para animaciones nuevas:
- Movimiento lento, atmosférico y con propósito.
- Priorizar opacidad y transformaciones eficientes.
- Evitar filtros blur animados, sombras enormes, parallax, partículas y animaciones decorativas constantes.
- No alterar animaciones aprobadas sin presentar motivo y alternativa concreta.

## Adaptación móvil
- Diseñar primero para móvil y probar en iPhone real.
- Considerar safe areas con `env(safe-area-inset-*)`, viewport dinámico y teclado virtual.
- Evitar scroll de página en el flujo de preguntas; permitir scroll interno solo donde el contenido lo requiera.
- Los botones fijos deben permanecer por encima del indicador de inicio.
- Los campos de texto deben usar al menos 16px.
- Revisar visualmente 360, 390 y 430 CSS px, además de alturas reducidas.
- No asumir que el tamaño visual de un botón equivale a su área táctil.

## No hacer
- No convertir Luma en una app fintech ni usar Revolut como referencia.
- No rediseñar la esfera de bienvenida aprobada por preferencia estética.
- No añadir blur/desplazamiento a las transiciones entre preguntas.
- No reintroducir halos animados en respuestas rectangulares.
- No saturar toda la interfaz con naranja.
- No hacer que un día negativo se vea castigado.
- No crear un dashboard denso ni una landing page.
- No confundir propuestas futuras con funcionalidades ya implementadas.

## Checklist de revisión
- ¿Se reconoce como Luma y no como una plantilla genérica?
- ¿La esfera sigue siendo el símbolo central?
- ¿La interfaz transmite calma sin perder claridad?
- ¿El naranja tiene jerarquía y significado?
- ¿Se conservan los elementos expresamente aprobados?
- ¿Los textos y controles se leen y usan bien en iPhone?
- ¿Se respetan safe areas, teclado y reduced motion?

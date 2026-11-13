---
name: estilo-revolut-plus
description: Sistema de diseño frontend para Luma, inspirado en la precisión visual de Revolut y enriquecido con calidez, movimiento sutil y una experiencia cuidada. Aplicar al crear o rediseñar páginas, componentes y flujos de interfaz.
---

# Skill: estilo-revolut-plus

## Objetivo

Diseñar interfaces frontend de aspecto profesional, distintivo y deliberado. Tomar como referencia la claridad, jerarquía tipográfica y precisión de Revolut, sin copiar su identidad ni producir una interfaz fría, genérica o reconocible como una plantilla generada.

La interfaz debe sentirse diseñada para el producto concreto. En Luma, el contexto es un diario personal: transmitir calma, cercanía y confianza sin caer en una estética infantil, terapéutica o excesivamente decorativa.

## 1. Identidad visual

### Tipografía

- **Display:** Aeonik Pro si está disponible y licenciada; en su defecto, usar una sans geométrica de calidad como Manrope, Plus Jakarta Sans o una alternativa local equivalente.
- Peso display habitual: 500.
- Tracking display: `-0.02em`.
- Titulares hero: entre 80 y 136 px en pantallas grandes, con escala fluida y reducción sustancial en móvil. No forzar titulares enormes en formularios o interfaces densas.
- **Texto de interfaz:** Inter, peso 400/600, tamaño base 16 px y line-height 1.5.
- Mantener una jerarquía tipográfica consistente. No usar más de tres niveles de heading visibles en un mismo viewport.
- No simular Aeonik Pro ni declarar que se usa si la fuente no está instalada o cargada.

### Paleta base

Definir tokens CSS y reutilizarlos. No dispersar valores hexadecimales por los componentes.

```css
:root {
  --color-canvas: #ffffff;
  --color-ink: #191c1f;
  --color-accent: #494fdf;
  --color-teal: #00a87e;
  --color-pink: #e61e49;
  --color-surface: #f7f7f7;
  --color-hairline: #c9c9cd;
  --color-muted: #62666d;

  --font-display: "Aeonik Pro", "Manrope", "Inter", sans-serif;
  --font-body: "Inter", sans-serif;

  --radius-card: 20px;
  --radius-control: 14px;
  --radius-pill: 9999px;

  --space-section-desktop: 96px;
  --space-section-mobile: 64px;

  --motion-fast: 100ms;
  --motion-standard: 200ms;
  --motion-page: 300ms;
  --motion-reveal: 400ms;
  --ease-out: cubic-bezier(.2, .7, .2, 1);
}
```

- Canvas principal blanco y tinta #191c1f.
- Cobalt-violet #494fdf es el acento principal.
- Teal y pink son acentos secundarios. Usarlos con moderación y no mostrar más de dos colores de acento a la vez.
- El texto de lectura debe usar tinta o un color con contraste AA. No usar teal o pink para texto pequeño sobre blanco si no alcanza contraste suficiente.
- Para dar calidez, priorizar copy, fotografía contextual, ilustración editorial propia y superficies neutras. No añadir colores nuevos sin una razón funcional.
- Gradientes permitidos únicamente como acento sutil de dos stops, con opacidad visual aproximada del 8–12 %. No usarlos como decoración por defecto.

### Superficies y composición

- Alternar bandas oscuras (#191c1f) y claras (#ffffff) cuando la estructura de la página lo justifique. Cada banda debe tener un propósito y contraste claro; no introducir secciones oscuras solo por cumplir una regla.
- No aplicar transiciones difuminadas entre bandas.
- Cards con radio de 20 px, separadas por hairline de 1 px (#c9c9cd) o por contraste de superficie (#f7f7f7).
- Sin sombras por defecto. Si una elevación es necesaria para jerarquía o interacción, usar una sombra discreta con blur máximo de 8 px.
- Los contenedores no deben superar 24 px de border-radius, excepto controles pill.
- Evitar convertir cada bloque en una card. Alternar composición abierta, divisores, bandas, listas y superficies.

## 2. Componentes y controles

### Botones

- Todos los botones deben ser pill: `border-radius: 9999px`.
- Padding base: 14 px 32 px; ajustar si el tamaño del control o el contexto lo requiere sin reducir el área táctil.
- Primario: texto blanco sobre una banda o superficie oscura. Si el botón está sobre canvas blanco, usar una variante de alto contraste con fondo cobalt-violet y texto blanco; no usar texto blanco sobre fondo blanco.
- Secundario: outline de 2 px, fondo transparente y texto con contraste suficiente.
- Estados hover, active, disabled y focus deben estar diseñados.
- Evitar botones sin acción real o enlaces que parezcan botones sin destino.

### Cards y elementos interactivos

- Hover de cards: `transform: translateY(-2px) scale(1.02)`, duración 200 ms, easing ease-out. Aplicar solo a elementos que realmente sean interactivos o se beneficien de la respuesta.
- No animar grandes superficies de contenido sin motivo.
- Usar cursor pointer únicamente en elementos accionables.
- Añadir un ring sutil de acento en hover/focus de controles interactivos. No reemplazar el cursor nativo por un cursor personalizado que pueda perjudicar accesibilidad o precisión.
- Touch targets mínimos de 44 × 44 px.

## 3. Movimiento y animaciones

El movimiento debe reforzar orientación, respuesta y continuidad. Nunca debe competir con el contenido.

### Microinteracciones

- Hover: escala 1.02 y desplazamiento vertical de -2 px, 200 ms ease-out.
- Respuesta de botones: transición breve de color, borde y escala; sin rebotes.
- Focus: ring de 3 px en el color de acento.
- Transiciones de página: crossfade de 300 ms, sin parallax agresivo.
- No superar 500 ms en ninguna animación.

### Entrada de contenido

- Scroll-reveal: opacity 0 → 1 y translateY(12px → 0), 400 ms.
- Stagger: 80 ms entre elementos relacionados.
- Usar IntersectionObserver cuando sea apropiado. Desconectar observers al destruir el componente.
- El contenido debe permanecer visible si JavaScript no se ejecuta o si el observer falla; no dejar bloques ocultos de forma permanente.
- Evitar reveal en cada párrafo o control. Aplicarlo a grupos significativos.

### Accesibilidad del movimiento

- Respetar `prefers-reduced-motion: reduce`: eliminar desplazamientos, stagger y transiciones no esenciales.
- No usar loops infinitos, partículas, confetti, parallax agresivo ni animaciones superiores a 500 ms.
- No animar de forma continua elementos decorativos.

## 4. Usabilidad y accesibilidad

- Contraste WCAG AA como mínimo para texto y controles.
- Focus visible: ring de 3 px con color de acento y separación suficiente del control.
- Touch targets mínimos de 44 × 44 px.
- HTML semántico: landmarks, headings en orden, labels asociados, botones para acciones y enlaces para navegación.
- Formularios con instrucciones y errores asociados al campo. No depender solo del color para comunicar estados.
- Toda imagen informativa debe tener alt descriptivo; imágenes decorativas deben usar alt vacío.
- Jerarquía clara y máximo tres niveles de heading por viewport.
- Espaciado vertical entre secciones: mínimo 96 px desktop y 64 px mobile, salvo flujos compactos como formularios o cuestionarios donde debe primar la continuidad y reducir la fatiga.
- Diseñar mobile-first y verificar teclado, foco, zoom, orientación y tamaños de pantalla.
- No sacrificar legibilidad para conseguir un diseño minimalista.

## 5. Dirección de arte anti-genérica

### Prohibido

- Gradientes arcoíris.
- Glassmorphism.
- Blobs orgánicos y formas abstractas usadas como relleno.
- Iconos genéricos de stock o emojis como sustitutos de iconografía de producto.
- Copy placeholder como "Lorem ipsum", "Your heading here" o texto de relleno.
- Más de dos colores de acento visibles simultáneamente.
- Sombras con blur superior a 8 px.
- Radios superiores a 24 px en contenedores (excepto pills).
- Animaciones superiores a 500 ms, loops infinitos, partículas y confetti.
- Cards repetidas sin jerarquía ni razón funcional.
- Gradientes, brillos o adornos que no comuniquen nada.

### Obligatorio

- Copy real, específico al contexto y escrito con la voz del producto.
- Una idea visual principal por sección.
- Composición con ritmo, alineaciones y espacios intencionados.
- Estados vacíos, errores, carga y éxito diseñados con el mismo cuidado que el estado ideal.
- Iconografía consistente. Preferir SVG propio o una librería coherente si el proyecto ya la utiliza.
- Revisar el resultado en tamaños reales de escritorio y móvil, no solo en una captura amplia.

## 6. Aplicación específica a Luma

Luma es un diario personal, no un panel de productividad ni una aplicación clínica.

- Mantener una estética clara, editorial, cálida y serena.
- Priorizar el contenido personal: preguntas, recuerdos, reflexiones y evolución.
- Evitar dashboards densos, exceso de métricas, gamificación, rachas culpabilizadoras y mensajes que presionen al usuario.
- En el cuestionario, presentar una pregunta por pantalla, con navegación obvia, progreso discreto, respuestas fáciles de seleccionar y opción de saltar.
- Usar animaciones para acompañar el paso entre preguntas, confirmar selecciones y mostrar transiciones; no retrasar la respuesta del usuario.
- Mantener visible la respuesta seleccionada y permitir corregirla en la revisión.
- Diseñar el inicio y los resúmenes con una jerarquía más editorial y rica que la pantalla de preguntas.
- Mantener la consistencia entre tema claro y oscuro si ambos están disponibles; la paleta anterior es la referencia del tema claro.

## 7. Reglas de implementación

### Si el proyecto usa Angular

- Respetar Angular, TypeScript, standalone components, routing y la arquitectura ya existente.
- Entregar template HTML semántico, SCSS/CSS con tokens y lógica en TypeScript. No introducir JavaScript vanilla separado si la lógica pertenece al componente Angular.
- Encapsular interacciones y animaciones en componentes o directivas reutilizables cuando se repitan.
- Limpiar listeners, subscriptions y observers al destruir componentes.
- Evitar dependencias visuales nuevas si CSS y Angular cubren el caso.
- Mantener el código responsive, accesible y compatible con el modo estricto de TypeScript.

### Si se solicita HTML/CSS/JavaScript sin framework

Entregar:
1. HTML semántico.
2. CSS con variables para los tokens.
3. JavaScript vanilla para interacciones y animaciones.
4. Comentarios breves en el código que indiquen qué token o regla se aplica.
5. Una nota final de dos líneas sobre decisiones de diseño no obvias.

### Calidad de entrega

Antes de dar por terminado un componente:
- Comprobar que no hay controles decorativos sin función.
- Comprobar focus, hover, active, disabled y reduced motion.
- Verificar contraste y targets táctiles.
- Revisar responsive y evitar overflow horizontal.
- Comprobar que las animaciones no ocultan contenido ni bloquean la interacción.
- Ejecutar build y pruebas disponibles cuando se tenga acceso al entorno.
- No afirmar que algo está probado si no se ha ejecutado.

## 8. Criterio de decisión

No aplicar todas las reglas de forma mecánica. La coherencia, la legibilidad y el propósito funcional tienen prioridad sobre la decoración. Si una regla entra en conflicto con accesibilidad, rendimiento, contenido o arquitectura del proyecto, prevalece la solución más usable y explica brevemente la decisión.

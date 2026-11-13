---
name: estilo-revolut-plus
description: Sistema visual mobile-first de Luma. Interfaz de diario personal oscura, cálida y táctil, basada en la referencia visual aprobada por el usuario: grafito, naranja cálido, superficies carbón y navegación propia de una app móvil.
---

# Skill: estilo-revolut-plus

## 0. Prioridad de la referencia

La referencia visual proporcionada por el usuario en noviembre de 2026 es la fuente principal de dirección de arte. Las capturas muestran una aplicación móvil realista, no una web editorial que se adapta a móvil.

**La aplicación se diseña primero para iPhone y Android.** Desktop es una adaptación secundaria para usar la app cómodamente, pero no puede dictar la composición ni convertir las pantallas móviles en un dashboard ancho.

No reinterpretar esta referencia como Revolut literal ni aplicar el anterior sistema claro violeta. El nombre de la skill alude a precisión, pulido y jerarquía de producto; no define una paleta violeta ni una landing page financiera.

## 1. Identidad visual de Luma

### Carácter

- Diario personal, íntimo, tranquilo, moderno y cuidado.
- Sensación de aplicación nativa: contenido compacto, controles táctiles, navegación clara y jerarquía directa.
- Cálido y humano, sin estética infantil, clínica, de productividad o de chatbot.
- La interfaz debe ser visualmente atractiva, pero no competir con las reflexiones del usuario.
- No usar titulares publicitarios gigantes ni mensajes de marketing en el flujo diario.

### Paleta principal

Usar tema oscuro como identidad base, inspirado directamente en la referencia:

```css
:root {
  color-scheme: dark;
  --luma-bg: #100f0e;
  --luma-bg-raised: #171513;
  --luma-surface: #211e1b;
  --luma-surface-raised: #292521;
  --luma-surface-pressed: #332b25;
  --luma-text: #f2eee9;
  --luma-text-secondary: #b8afa7;
  --luma-text-muted: #817971;
  --luma-border: #39322d;
  --luma-accent: #ff963f;
  --luma-accent-strong: #ff8728;
  --luma-accent-soft: #3a2416;
  --luma-success: #6bd6a0;

  --luma-font: "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;\n  --luma-display-font: "Cormorant Garamond", Georgia, serif;
  --luma-radius-card: 16px;
  --luma-radius-control: 14px;
  --luma-radius-pill: 999px;
  --luma-touch: 44px;
  --luma-ease: cubic-bezier(.2, .7, .2, 1);
}
```

- Fondo casi negro/grafito, no negro absoluto dominante.
- Superficies de tarjetas y controles en carbón/marrón muy oscuro.
- Naranja cálido como único acento principal: CTA, selección, progreso, iconos activos y detalles puntuales.
- Texto principal marfil claro; texto secundario gris cálido.
- Verde suave solo para confirmaciones o evolución positiva cuando el dato lo justifique.
- No utilizar violeta/cobalto como acento principal. No usar el tema claro blanco-violeta del rediseño anterior.
- No añadir colores nuevos sin necesidad funcional.
- Los degradados naranja pueden usarse de forma muy sutil en el botón principal o en un elemento de marca, no como fondo general.

### Tipografía

- Usar DM Sans para cuerpo y Cormorant Garamond para titulares emocionales y encabezados de pregunta. Fallbacks: system sans-serif y Georgia. Cormorant debe aportar una cualidad literaria, delicada y serena; cuidar tamaños y pesos para mantener legibilidad.
- Cargar fuentes con fallback local; si no hay conexión, la interfaz debe seguir siendo usable.
- Titulares de pregunta: 24–30 px en móvil, peso 600/650, line-height aproximado 1.15.
- Texto de cuerpo: 14–16 px, line-height 1.45–1.6.
- Labels y metadatos: 11–13 px.
- Evitar display fonts enormes, tracking exagerado y jerarquías de landing page.
- No cargar fuentes externas si no aportan una mejora real; la app debe seguir viéndose bien sin conexión a proveedores de fuentes.

## 2. Principios mobile-first obligatorios

### Viewport y composición

- Diseñar y validar primero a 360×800, 390×844 y 430×932 CSS px.
- Usar unidades dinámicas seguras: `100svh` y safe areas (`env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`).
- Evitar scroll de página innecesario durante el cuestionario. El contenido de respuesta puede desplazarse si es largo, pero los controles de navegación deben permanecer accesibles.
- En móvil, usar una sola columna y márgenes laterales compactos de 20–24 px.
- En escritorio, no expandir el cuestionario a una composición editorial de pantalla completa. Mantener una columna de anchura móvil razonable, centrada o dentro de un marco de app, sobre un fondo oscuro discreto.
- No crear sidebars de progreso en desktop que desaparezcan en móvil: el progreso del cuestionario es una barra horizontal compacta arriba.
- No diseñar primero una web de escritorio y luego intentar encogerla.

### Navegación

- La navegación principal de la app, cuando se implemente, será una barra inferior persistente con iconos coherentes y etiquetas o ayudas accesibles.
- Referencia de destinos: Inicio, Revisión/Diario, Evolución, Historial y Ajustes. No implementar destinos que aún no existan; no mostrar tabs inertes.
- El flujo de cuestionario usa una navegación propia y simple: volver, progreso horizontal, omitir y siguiente.
- Considerar notch, Dynamic Island, indicador de inicio y safe areas.
- Los botones importantes deben quedar por encima de la zona del gesto inferior.

## 3. Cuestionario diario

El cuestionario es el centro del MVP. Tiene que sentirse como la secuencia móvil de la referencia:

1. Header compacto con botón atrás, barra horizontal de progreso y contador "n de total".
2. Una sola pregunta por pantalla.
3. Pregunta alineada a la izquierda, con tamaño cómodo y espacio suficiente respecto a las respuestas.
4. Controles de respuesta compactos, grandes y fáciles de tocar.
5. Acciones inferiores: "Omitir" y CTA naranja "Siguiente →".
6. Transición breve y fluida entre preguntas.
7. La pantalla final de confirmación es simple y no debe convertirse en un resumen o dashboard.

### Escalas

- Mostrar los valores como botones circulares compactos o una escala táctil coherente con la referencia.
- El valor seleccionado se rellena en naranja; el resto se mantiene sobre superficies carbón.
- Mostrar las etiquetas de extremos aprobadas para cada pregunta y el valor seleccionado.
- No usar slider HTML como único mecanismo principal si una fila de botones numéricos resulta más precisa y fácil de tocar.
- Mantener targets de al menos 44×44 px cuando el número de valores y el ancho lo permitan. En escalas 1–10, distribuir de forma equilibrada sin overflow horizontal.

### Opciones

- Opciones tipo Sí / Algo / No en filas apiladas, sobre superficie oscura.
- Estado seleccionado con borde naranja, texto claro y marca de selección a la derecha.
- No usar cards blancas, rejillas grandes ni controles violetas.
- Mostrar campos de detalle solo cuando correspondan a la respuesta seleccionada.
- Textareas oscuras, discretas, con placeholder legible y contador cuando exista límite de caracteres.

### Controles y botones

- Botón principal naranja, texto oscuro de alto contraste, altura aproximada 48–52 px, radio 12–16 px (no es obligatorio que todos los botones sean pill).
- Botón secundario "Omitir" sin relleno, texto gris cálido.
- Área táctil mínima 44×44 px.
- Estado activo/seleccionado claramente visible sin depender solo del color.
- Focus visible de 2–3 px en naranja.
- No usar flechas o símbolos decorativos como sustituto de etiquetas poco claras.

### Preguntas y contenido funcional

- Mantener exactamente el texto, orden, tipo de respuesta y condiciones de las preguntas aprobadas por el usuario.
- No sustituir las 9 preguntas base y reflexiones aprobadas por el ejemplo de 6 preguntas de la imagen de referencia. La imagen es guía visual, no una nueva especificación funcional.
- Mantener preguntas opcionales configurables, emociones personalizadas, respuestas omitibles, revisión editable antes de confirmar y guardado de borrador.
- No introducir nuevos campos, límites de caracteres ni cambiar escalas sin aprobación.
- Las preguntas deben seguir siendo el centro; no añadir frases de marketing bajo cada pregunta.

## 4. Otras pantallas de la aplicación

La referencia muestra futuras áreas de producto. Aplicar sus patrones cuando se implementen, respetando el alcance real:

### Inicio
- Saludo contextual y acceso principal a "Hacer revisión".
- Mostrar último resumen y una pequeña vista de evolución solo si hay datos reales.
- Cards compactas oscuras, no dashboard denso.
- Si no hay datos, diseñar un estado vacío humano y útil; no inventar estadísticas.

### Finalización
- Confirmación clara con icono de check en naranja.
- Mensaje breve de agradecimiento.
- Accesos a resumen y evolución solo cuando esas pantallas existan y los datos estén disponibles.
- No afirmar que existe análisis IA si todavía no se ha implementado.

### Historial
- Calendario y detalle diario con jerarquía compacta.
- Selección de día naranja, superficies carbón y navegación clara.
- No fabricar días o respuestas de ejemplo en producción.

### Evolución
- Gráficas oscuras y limpias con línea naranja.
- Rangos temporales simples (7 días, 30 días, Todo) si están implementados.
- Mostrar únicamente tendencias derivadas de revisiones reales; indicar cuando no hay suficientes datos.

## 5. Superficies, componentes y composición

- Cards con fondo carbón, borde sutil y radio 14–18 px.
- Usar elevación mínima; evitar sombras difusas grandes.
- No meter cada bloque dentro de una tarjeta. Reservar superficies para agrupar controles o información relacionada.
- Separadores finos y de bajo contraste.
- Iconografía lineal, coherente y consistente en toda la aplicación. Preferir SVG inline o librería ya instalada; no añadir dependencia sin necesidad.
- No usar emojis como iconos de navegación o controles.
- El logo puede usar un motivo sencillo y propio; no crear ilustraciones decorativas aleatorias.

## 6. Movimiento

- Transición entre preguntas: 180–260 ms, fade y pequeño desplazamiento horizontal/vertical.
- Bienvenida/cierre: fondo ambiental con capas de luz cálida en movimiento lento, halos difusos y esfera con respiración; el texto "Toca para comenzar" pulsa suavemente entre opacidad 0 y 1. Al tocar, zoom de inmersión al centro (1,2–1,6 s), texto se desvanece y se revela la siguiente pantalla.
- La animación de inmersión debe poder cancelarse o terminar sin bloquear la app; respetar reduced-motion.
- Selección: respuesta visual inmediata, transición de color/borde 120–180 ms.
- CTA: cambio sutil de tono y escala al pulsar.
- Elementos decorativos estáticos o con animación muy discreta; no usar animaciones perpetuas llamativas.
- No bloquear la interacción mientras ocurre una transición.
- Respetar `prefers-reduced-motion: reduce`.
- Evitar scroll reveal de landing pages, parallax, blobs, partículas, confetti y animaciones mayores de 400 ms.

## 7. Accesibilidad y usabilidad

- Contraste WCAG AA.
- Touch targets mínimos 44×44 px.
- Focus visible.
- Labels asociados a controles, HTML semántico y navegación por teclado.
- No depender exclusivamente del naranja para indicar selección; añadir check, borde o forma.
- Probar zoom, orientación, teclado virtual, pantallas pequeñas y safe areas.
- El contenido no debe quedar oculto detrás de botones fijos ni del indicador de inicio.
- No usar texto secundario demasiado tenue para información necesaria.
- Respetar reduced motion.

## 8. Reglas técnicas para Angular

- Mantener Angular standalone, TypeScript estricto, rutas y arquitectura actual.
- Template Angular semántico; estilos SCSS con tokens; lógica en TypeScript.
- No añadir librerías de UI, iconos o animación sin justificarlo.
- No reemplazar lógica existente al rediseñar estilos.
- Mantener persistencia, recuperación de borrador, custom emotions, navegación y flujo de revisión.
- No inventar pantallas funcionales ni acciones que no estén conectadas.
- Verificar que no haya overflow horizontal.
- Ejecutar `npm run build` y pruebas si el entorno está disponible. Si no se puede ejecutar, indicarlo explícitamente.

## 9. Errores del diseño anterior que no deben repetirse

- No usar canvas blanco ni acento violeta.
- No usar un hero de landing page con titulares enormes.
- No usar layout de dos columnas para el cuestionario.
- No usar sidebar vertical de progreso.
- No dejar grandes áreas vacías en una pantalla de teléfono.
- No presentar un desktop responsive como si fuera una app móvil.
- No convertir el nombre "Revolut Plus" en una excusa para copiar una estética fintech clara.
- No cambiar las preguntas funcionales para que coincidan con el texto de una imagen conceptual.

## 10. Checklist antes de entregar

- [ ] La primera composición se ha diseñado para móvil, no para escritorio.
- [ ] La paleta es oscura y naranja, acorde con la referencia.
- [ ] El cuestionario tiene una sola columna, progreso horizontal y acciones inferiores.
- [ ] La escala y las opciones se pueden usar cómodamente con el pulgar.
- [ ] No hay grandes espacios vacíos ni scroll horizontal.
- [ ] La navegación respeta safe areas.
- [ ] Se conservan exactamente las preguntas y su lógica aprobadas.
- [ ] Las transiciones son rápidas y respetan reduced motion.
- [ ] La adaptación desktop sigue pareciendo la misma aplicación móvil.
- [ ] No se afirma que el build está validado si no se ha ejecutado.

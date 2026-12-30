# Luma v2 — Checklist de mejoras

> Documento vivo para Ivan y para agentes (Claude, OpenCode u otros).
> Origen: auditoría de producto realizada el 2026-12-27 usando la app pública
> con la cuenta de prueba `prueba`, más el feedback de Ivan sobre esa auditoría.
> Esto es una auditoría de **producto** (idea, propósito, estética y experiencia),
> no una reescritura de la arquitectura. Angular + Cloudflare se quedan.

## Cómo usar este documento (agentes)

- Trabaja **una fase por rama y por PR**. No mezcles fases en un mismo cambio.
- Flujo de ramas (confirmado por Ivan el 2026-12-27): cada fase va en su
  rama `feature/luma-v2-fNN-<slug>` con PR contra **`develop`**. Cuando todas
  las fases estén en `develop` y el conjunto esté bien y estable, se pasa
  `develop` a `main` y ese es el momento del despliegue (ver F10).
- `feature/luma-v2` es solo la rama inicial de esta checklist, creada desde
  `main` porque era la rama con los cambios reales más recientes (contiene
  todo `develop` más el workflow de despliegue y el README). Su PR contra
  `develop` alinea `develop` con `main` y deja la checklist donde se trabaja.
- Antes de tocar código: lee esta fase entera, el código afectado y los tests
  existentes. Si el código contradice este documento, dilo antes de cambiar nada.
- Cada fase debe poder fusionarse y desplegarse **sin depender de las siguientes**.
  Si una fase necesita algo de otra, está mal cortada: avisa y propón el corte.
- No cambies la semántica de datos ya guardados sin migración explícita y
  reversible. Las entradas existentes de Ivan deben seguir leyéndose igual.
- Marca casillas solo cuando el criterio esté **verificado** (test, captura o
  prueba manual descrita), no cuando el código esté escrito.
- Al cerrar una fase: actualiza su estado en la tabla, deja evidencia en la PR
  (qué se probó y cómo) y no marques la fase siguiente como empezada.
- Nada de secretos en el repo ni en este documento. Las credenciales de
  despliegue viven en los secretos de GitHub/Cloudflare.
- Decisiones de producto marcadas como **[Ivan]** no las resuelve el agente:
  se le preguntan antes de implementar esa parte.

## Principios de producto (no negociables sin hablarlo con Ivan)

1. Luma es un **ritual nocturno** para ordenar el día antes de dormir.
   Todo se juzga con esa luz: cansado, en la cama, con el móvil.
2. La **esfera/orbe es el núcleo visual** de Luma. Se mejora, no se retira.
   A Ivan no le molesta su presencia; el problema es solo de acabado
   (texto tapado, fogonazo de transición).
3. El tono escrito actual es un activo: cálido, adulto, sin culpa ni
   gamificación agresiva. No reescribir textos que ya funcionan.
4. **Día lógico**: una revisión hecha antes de las 06:00 cuenta para el día
   anterior. Es intencionado (a la 01:00 sigues cerrando el día vivido).
   No "arreglarlo" como si fuera un bug de zona horaria.
5. Reducir fricción no puede significar perder información: la revisión baja
   de 13 a 10 pantallas **conservando todos los datos** que hoy se guardan.
6. La IA no amplifica emociones ni inventa intensidad. Si el día fue normal,
   dice que fue normal.

## Estado general

| Fase | Mejora | Tamaño | Estado |
|---|---|---|---|
| F0 | Rama, checklist y verificación del despliegue actual | Pequeña | Hecha |
| F1 | Día lógico, saludo y calendario alineados | Pequeña | Hecha |
| F2 | Esfera y modo noche visual | Mediana | Hecha |
| F3 | Revisión en 10 preguntas | Grande | Hecha y verificada en local |
| F4 | Estado "revisión hecha", salir y editar | Mediana | Pendiente | Hecha, pendiente de prueba visual conjunta | F5 | Textos, ortografía y privacidad en la puerta | Mediana | Hecha y verificada en local |
| F6 | Cambiar contraseña en Perfil | Pequeña | Hecha |
| F7 | IA diaria: una mirada, no un espejo | Grande | Hecha y verificada en local |
| F8 | IA semanal y recomendaciones | Grande | Pendiente | Hecha, pendiente de prueba visual conjunta | F9 | Estadísticas que responden a algo | Grande | En curso (F9.1 y F9.2 hechas) | Hecha, pendiente de prueba visual conjunta | F10 | Despliegue continuo al fusionar en `main` | Mediana | En curso (falta la prueba real) |
| F11 | QA final nocturna y de accesibilidad | Pequeña | Pendiente |

Estados posibles: Pendiente · En curso · En revisión · Hecha · Descartada (con motivo).

---

## F0 · Rama, checklist y verificación del despliegue actual

Objetivo: dejar el terreno preparado sin tocar la app.

- [x] Crear `feature/luma-v2` desde `main` (base confirmada por Ivan el 2026-12-27:
      la última rama con cambios reales).
- [x] Añadir este documento como `docs/roadmap/luma-v2-checklist.md`.
- [x] Verificar qué hace hoy `.github/workflows/deploy.yml` en `main`
      (revisado el 2026-12-27): se dispara en push a `main` y a mano solo
      desde `main`; instala raíz, compila el frontend, instala `backend/`
      y despliega con Wrangler. No ejecuta tests, no aplica migraciones D1,
      no hay CI en PRs ni en `develop`, la caché npm solo cubre el lockfile
      raíz y un cambio solo de documentación también despliega.
- [x] PR de `feature/luma-v2` contra `develop` para alinear `develop` con
      `main` (checklist, workflows y README) antes de abrir ramas de fase.
- [x] Ivan no recuerda si el despliegue automático le ha funcionado alguna vez
      (2026-12-27); aprobó mejorar CI y despliegue según la propuesta de F10.

Aceptación: rama creada, documento en el repo y estado real del despliegue
descrito con evidencia, sin suposiciones.

## F1 · Día lógico, saludo y calendario alineados

Objetivo: que la regla del día lógico se entienda sin explicarla.

Contexto: a las 04:13 del domingo 27, Inicio decía "Buenos días / Sábado,
26 de diciembre" y la entrada se guardó como 26 (correcto por la regla),
pero el calendario de Historial marcaba el 27 como hoy.

- [x] Saludo según hora real: "buenas noches" hasta las 08:00.
      Franjas confirmadas por Ivan el 2026-12-29 en hora de Madrid:
      noches 21:00–08:00, días 08:00–14:00, tardes 14:00–21:00.
- [x] El calendario marca como "hoy" el **día lógico** de la revisión,
      no el día del reloj.
- [x] Inicio, entrada guardada e Historial coinciden siempre en la fecha.
- [x] Tests de la regla: 23:59, 00:30, 05:59 y 06:00 caen en el día esperado.

Fuera de alcance: cambiar la hora de corte de las 06:00.

Aceptación: de madrugada, saludo, fecha mostrada, fecha guardada y calendario
cuentan la misma historia.

Hecha el 2026-12-29 (PR #29, fusionada en `develop`): verificada en local
de madrugada («Buenas noches», día lógico anterior y calendario alineado).

## F2 · Esfera y modo noche visual

Objetivo: que abrir Luma en la cama no despierte, manteniendo la esfera como núcleo.

- [x] La esfera nunca se superpone a texto: máscara/degradado o reordenar capas
      donde haya titulares (Inicio, Historial, Estadísticas).
- [x] Bajar un punto la saturación del naranja sin perder identidad.
- [x] Eliminar el fogonazo naranja a pantalla completa al empezar la revisión;
      transición corta y suave, respetando "reducir movimiento" del sistema.
- [x] Contraste mínimo garantizado en textos secundarios sobre marrón/naranja.
- [x] La barra inferior fija no tapa contenido al hacer scroll
      (Inicio, Estadísticas y resumen previo a guardar).

Aceptación: capturas antes/después de Inicio, Historial, Estadísticas y
arranque de la revisión, revisadas por Ivan. Sin texto ilegible en ninguna.

Hecha el 2026-12-29 (PR #30, fusionada en `develop`): verificada en local
sin texto tapado, sin fogonazo y con la barra inferior sin tapar contenido.
Deuda para F3: la transición visual dura 640 ms pero el temporizador del
cuestionario sigue en 1450 ms (espera quieta de unos 800 ms).

## F3 · Revisión en 10 preguntas

Objetivo: bajar de 13 a 10 pantallas conservando todos los datos actuales,
con progreso visible y salida clara. Es la fase que más afecta al hábito.

Diseño acordado (10 pantallas):

1. ¿Qué tal hoy? 1-10 + "¿y eso?" opcional
2. Emociones, varias a la vez (máximo 3)
3. ¿Cómo te has visto?: energía 1-10, descanso de anoche 1-10, actividad física
4. Tiempo con otras personas 1-10
5. ¿Has aprendido algo hoy?
6. Objetivo del día: sí/no, cuál, y sensación de avance 1-10
7. ¿Crees que podrías haber hecho algo mejor?
8. ¿Qué momento te gustaría recordar?
9. ¿Qué planes tienes para mañana?
10. ¿Algo más antes de cerrar el día?

### F3.1 · Marco de la revisión (sin tocar preguntas)

- [x] Barra de progreso fina con "N de 10".
- [x] "Omitir" visible abajo junto a "Siguiente" en cada paso.
- [x] Botón de salir abajo (hoy está arriba), alcanzable con el pulgar.
- [x] Resumen previo a guardar sin filas ocultas tras el pie fijo.

### F3.2 · Agrupado de preguntas y escalas

- [x] Reordenar/agrupar a las 10 pantallas del diseño, sin perder campos.
- [x] Todas las escalas 1-10 (progreso deja de ser 1-5), extremos etiquetados.
- [x] "¿Cómo has descansado hoy?" pasa a "¿Cómo dormiste anoche?".
- [x] Las entradas antiguas se siguen mostrando igual en Historial.

### F3.3 · Emociones múltiples

- [x] Permitir seleccionar varias emociones (máximo 3, decidido por Ivan el 2026-12-29), orden = orden de toque.
- [x] Compatibilidad con entradas antiguas de emoción única.
- [x] Estadísticas e IA consumen el nuevo formato sin romperse
      (si F7/F9 aún no están, al menos no deben fallar).

### F3.4 · Escribir cómodo

- [x] Cajas de texto que crecen según se escribe; nunca se recorta lo escrito.
- [x] Botones fijos abajo por encima del teclado en móvil.
- [x] Objetivos táctiles de las escalas ≥ 44 px.

Aceptación de F3: recorrido completo en móvil real, cronometrado, con una
entrada ficticia; todos los campos actuales presentes en lo guardado;
se puede omitir, salir y volver sin perder lo respondido en la sesión.

Hecha el 2026-12-29 (PR #35, fusionada en `develop`): 10 pantallas con los
13 campos, escalas 1-10, hasta 3 emociones en orden de toque guardadas como
string separado por comas sin migración, temporizador alineado a 640 ms.
Tests y build en verde; falta la prueba manual en navegador/móvil real.
Deuda: presupuesto SCSS del cuestionario en 33,43 kB sobre 30 kB (aviso).

## F4 · Estado "revisión hecha", salir y editar

Objetivo: que la app nunca te deje empezar algo para avisarte después de que ya estaba hecho.

- [ ] Si la revisión del día lógico ya existe, la esfera cambia de estado
      (más calmada, con check) y al tocarla abre la reflexión guardada.
- [ ] Nunca aparece "La revisión de hoy ya está guardada" tras intentar empezar.
- [x] Editar respuestas tras guardar: **descartado por Ivan el 2026-12-29**
      (ya se pueden editar antes de enviar; no tiene sentido editar días
      anteriores). No implementar.
- [ ] Borrador automático si se sale a mitad, con "seguir luego" sin culpa.
      **Decidido por Ivan el 2026-12-29: sí, si no es mucho lío.**

Aceptación: con revisión hecha, ningún camino lleva a un callejón;
con revisión a medias, salir y volver no pierde respuestas.

## F5 · Textos, ortografía y privacidad en la puerta

Objetivo: acabado y confianza, sin reescribir lo que ya funciona.

- [ ] Barrido ortográfico: "sí" con tilde en el resumen, "26 de diciembre"
      en minúscula, y que la mirada semanal no hable de hoy en pasado.
- [x] Línea de privacidad en login/registro con el texto aprobado por Ivan
      el 2026-12-29 (PR #33, fusionada en `develop`).
- [x] Login/registro comunican qué es Luma a quien llega sin contexto:
      revisión nocturna breve con una mirada de la IA al final (PR #33).

Aceptación: lista de textos cambiados en la PR, antes/después, aprobada por Ivan.
Puerta hecha el 2026-12-29 (PR #33); queda el barrido ortográfico del resto.

## F6 · Cambiar contraseña en Perfil

Objetivo: control mínimo de cuenta para un uso hoy personal.

- [x] Cambiar contraseña desde Perfil pidiendo la actual.
- [x] Mensajes de error claros (actual incorrecta, nueva demasiado corta).
- [x] Anotar como deuda futura: recuperación de contraseña, exportar y borrar
      datos, para cuando Luma se abra a más usuarios. No implementar ahora
      sin decisión de Ivan.

Aceptación: cambio de contraseña probado con la cuenta `prueba`,
incluyendo el error con contraseña actual incorrecta.

Hecha el 2026-12-29 (PR #32, fusionada en `develop`): endpoint autenticado
`POST /api/auth/password`, misma regla de 12-128 caracteres que el registro,
revoca las demás sesiones manteniendo la actual. Verificada en local con
cuenta desechable: error con la actual incorrecta, cambio correcto, la
contraseña anterior dejó de servir y la nueva permitió entrar.

## F7 · IA diaria: una mirada, no un espejo

Objetivo: sustituir las cinco secciones que se repiten por una sola tarjeta
que aporte algo que Ivan no escribió ya.

Formato acordado:

- **Título** breve del día.
- **Lo que noto:** 2-3 frases que conectan cosas, con las palabras de Ivan
  y sin amplificar. Día normal = se dice que fue normal.
- **Para mañana:** la intención devuelta como pregunta breve o gesto pequeño,
  solo si encaja. Sin recomendación forzada diaria.

### F7.1 · Contrato y reglas de generación

- [x] Definir la salida estructurada (título, mirada, para mañana) y sus límites
      de longitud.
- [x] Reglas en el prompt: no amplificar, no diagnosticar, no repetir las
      respuestas en orden, distinguir hecho de interpretación.
- [ ] Casos de prueba con entradas ficticias: día normal cansado, día bueno,
      día malo, entrada casi vacía. Salidas revisadas por Ivan antes de seguir.

### F7.2 · Presentación y regeneración

- [ ] UI de una sola tarjeta con el nuevo formato.
- [ ] "Regenerar análisis" con estado de carga y resultado visible.
- [ ] Las entradas antiguas con el formato de cinco secciones se siguen leyendo.

Aceptación: con la entrada de prueba, la IA ya no convierte un mensaje
pequeño en "inquietud"; Ivan aprueba las salidas de los casos de prueba.

F7.1 hecha el 2026-12-29 (PR #34, fusionada en `develop`): contrato
headline/notice/tomorrow con límites y fallback, prompt V6 anti-amplificación
y compatibilidad con entradas antiguas. Salidas de ejemplo pendientes de
aprobación de Ivan antes de la F7.2.

## F8 · IA semanal y recomendaciones

Objetivo: patrones solo cuando hay datos, y recomendaciones con criterio.

- [ ] Mirada semanal solo con ≥ 3 días registrados; con menos, estado honesto
      de "aún es pronto" en vez de texto genérico.
- [ ] Cada patrón cita su evidencia (días y cifras) y no afirma causas.
- [ ] Recomendaciones de actividades: como máximo una, concreta y de bajo
      esfuerzo, ligada a energía/intención, descartable.
      **Decidido por Ivan el 2026-12-29: solo semanales, hacia mitad/final
      de semana; en la tarjeta diaria no.**
- [ ] La mirada semanal no duplica lo que ya dice Estadísticas (F9):
      la IA interpreta, Estadísticas muestra.

Aceptación: con 1 día no hay mirada semanal inventada; con una semana
ficticia de datos, el patrón mostrado se puede comprobar en Historial.

## F9 · Estadísticas que responden a algo

Objetivo: pasar de medias sueltas a tres preguntas: cómo vengo, qué me
sienta bien y qué he vivido.

### F9.1 · Datos y estados vacíos

- [x] Eliminar "Autocuidado" (no se pregunta en la revisión) o medirlo de verdad.
- [x] Con pocos datos: "aún es pronto", sin medias de un solo día.
- [x] Cada cifra muestra sobre cuántos días se calcula.

### F9.2 · Tendencias

- [x] Evolución 7/28 días de día, energía, descanso y social,
      comparada con el periodo anterior.
- [x] Visualización serena, sin rachas punitivas ni semáforos agresivos.

### F9.3 · Relaciones y emociones

- [ ] Relaciones descanso→energía, actividad y social, solo con muestra
      suficiente y sin lenguaje causal.
- [ ] Emociones más frecuentes (formato múltiple de F3.3) y momentos guardados.

Aceptación: con datos ficticios de varias semanas, cada afirmación de la
pantalla se puede rastrear hasta las entradas que la sostienen.

F9.1 y F9.2 hechas el 2026-12-29 (PR #31, fusionada en `develop`): sin
Autocuidado, umbral de 3 días con estado «Aún es pronto», cada cifra con
sus días y tendencias 7/28 frente al periodo anterior. Verificado en local
con 0 y 1 días registrados. F9.3 espera al formato de emociones de F3.3.
Deuda menor: `statistics.component.ts` duplica la lógica del día lógico
en vez de reutilizar la utilidad de F1.

## F10 · Despliegue continuo al fusionar en `main`

Objetivo: que Ivan deje de desplegar a mano.

Contexto (revisado el 2026-12-27): ya existe `.github/workflows/deploy.yml`
en `main`. Despliega en push a `main`, pero sin tests previos, sin aplicar
migraciones D1, sin CI en PRs/`develop`, con caché npm solo para el lockfile
raíz y desplegando también con cambios solo de documentación. No duplicar
workflows: mejorar este y añadir CI ligera, como se hizo en Stemal.

Diseño propuesto:

- **CI ligera** en PRs contra `develop` y push a `develop`: jobs en paralelo
  de frontend (test + build) y backend (test), caché npm con los dos
  lockfiles, cancelación de ejecuciones superadas y sin ejecutar nada
  pesado que no aporte a la PR.
- **Despliegue** solo al pasar `develop` a `main`: reutiliza la CI como
  puerta, compila una vez, aplica migraciones D1 pendientes antes de
  desplegar el Worker y comprueba `/api/health` después.
- Cambios solo de documentación no despliegan.
- Concurrencia de despliegue sin cancelar uno en curso.

- [x] CI en PRs contra `develop`/`main` y push a `develop`
      (`.github/workflows/ci.yml`: frontend test+build y backend test en
      paralelo; verificada en local el 2026-12-27: 82 tests frontend,
      125 backend y build en verde, con aviso de presupuesto SCSS).
- [x] Caché npm con `package-lock.json` y `backend/package-lock.json`.
- [x] El despliegue exige la CI en verde y aplica migraciones D1 antes del Worker.
- [x] Comprobación de `/api/health` tras desplegar; si falla, el job falla.
- [x] Ivan comprueba que el token de Cloudflare de GitHub tiene permiso
      D1 Edit (añadido el 2026-12-29 al token «GitHub Actions Luma Deploy»,
      junto a Workers Scripts Edit y Account Settings Read).
- [x] Secretos solo en GitHub/Cloudflare, nunca en el repo (verificado el
      2026-12-29: existen `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`
      en los secretos de Actions).
- [x] Procedimiento de rollback escrito aquí (2026-12-29), ver «Rollback» abajo.
- [ ] Prueba real: pasar `develop` a `main` despliega sin intervención.

Rollback si un despliegue sale mal:

1. **Worker**: en Cloudflare → Workers & Pages → `backend` → Deployments,
   elegir la versión anterior y «Rollback». Equivalente por CLI desde
   `backend/`: `npx wrangler versions list` y
   `npx wrangler rollback <version-id>`. Después comprobar
   `https://backend.ivanmoreno6700.workers.dev/api/health`.
2. **Código**: revertir en `main` el merge que desplegó
   (`git revert -m 1 <merge-commit>` y push) para que el repo y producción
   vuelvan a coincidir; ese push redespliega la versión revertida.
3. **Base de datos D1**: las migraciones **no** se revierten solas. Antes de
   fusionar a `main`, revisar que la migración nueva sea compatible con la
   versión anterior del Worker (aditiva: columnas/tablas nuevas sí; borrar o
   renombrar, en dos pasos). Si una migración rompe datos, restaurar con
   D1 Time Travel al momento anterior al despliegue y volver a desplegar el
   Worker anterior.


Aceptación: despliegue verificado de principio a fin con una PR real,
y rollback descrito y, si es posible, probado.

## F11 · QA final nocturna y de accesibilidad

Objetivo: cerrar la versión usándola como se usa de verdad.

- [ ] Recorrido completo en móvil real, de noche, con la cuenta `prueba`:
      registro, revisión, análisis, historial, estadísticas, perfil, reingreso.
- [ ] Teclado, tamaños táctiles, contraste y "reducir movimiento" comprobados.
- [ ] Error de login con contraseña incorrecta comprobado sin bloquear la cuenta.
- [ ] Notificaciones push: funcionan o la app ofrece alternativa honesta.
- [ ] Checklist actualizada y versión etiquetada **1.5.0** (confirmada por Ivan el 2026-12-29).

Aceptación: Ivan usa la nueva versión una noche real antes de darla por cerrada.

---

## Decisiones abiertas para Ivan

- [x] Franjas exactas del saludo (mañana/tarde/noche): decididas por Ivan
      el 2026-12-29 en hora de Madrid — «Buenas noches» 21:00–08:00,
      «Buenos días» 08:00–14:00, «Buenas tardes» 14:00–21:00.
- [x] Máximo de emociones seleccionables: 3 (decidido por Ivan el 2026-12-29).
- [x] Edición de respuestas tras guardar: descartada por Ivan el 2026-12-29.
      Borrador automático: sí, si no es mucho lío (Ivan, 2026-12-29).
- [x] Texto de privacidad en login/registro: aprobado por Ivan el 2026-12-29
      y ya en la puerta (PR #33).
- [x] Recomendaciones de actividades: solo semanales, hacia mitad/final de
      semana, máximo una y descartable (Ivan, 2026-12-29).
- [x] Número de versión al cerrar: **1.5.0** (confirmada por Ivan el 2026-12-29).

## Fuera de alcance de esta versión

- Cambiar de framework, backend o proveedor de IA.
- Abrir Luma a más usuarios (hoy capado a 5) y todo lo que eso exigiría:
  recuperación de contraseña, exportar/borrar datos, términos.
- Gamificación, rachas o notificaciones insistentes.


Actualización 2026-12-29 (tarde): prueba manual completa en local con cuenta
desechable. Escalas finales: 10 círculos de la v1 en una fila (slider
descartado por Ivan al verlo), Anterior/Inicio, Omitir discreto, salir como
icono × arriba a la derecha, separadores en pantallas agrupadas y
placeholders cercanos sin «(opcional)» (PR #38, merge 7a24291). Análisis
diario con prompt V8 y control de calidad con reintentos puntuados (PR #39,
merge a51e1e4): salida verificada «Cansancio tranquilo» con 4 frases, sin
cifras de escalas, sin muletillas y sin amplificar el mensaje pendiente.
F7.2 sigue pendiente.

F5 y F7 cerradas el 2026-12-29 con la PR #40 (merge 7c55666): «LO QUE NOTO», regeneración con estado de carga y barrido de textos verificado en local. Quedan F4, F8, F9.3, F10 (prueba real) y F11.

F4 (PR #42, merge e94ea00), F8 (PR #43, merge ff5da12) y F9.3 (PR #41, merge 159d017) fusionadas en develop el 2026-12-30 tras revisión y CI en verde; queda la prueba visual conjunta en local y la salida real de la IA semanal. Solo quedan F11 y la prueba real de despliegue de F10.

---
name: principios-producto-luma
description: Visión de producto, principios de experiencia, alcance MVP, análisis personal y límites de privacidad de Luma.
---

# Principios de producto de Luma

## Qué es Luma
Luma es un diario personal de reflexión que ayuda a recordar momentos, reconocer pequeños logros, comprender cómo han transcurrido los días y detectar oportunidades de mejora. Su valor principal está en la continuidad de las revisiones y en la calidad de la reflexión, no en acumular métricas.

## Qué no es
- No es un gestor de productividad ni un sistema de cumplimiento de objetivos.
- No es una aplicación clínica, herramienta diagnóstica ni sustituto de atención profesional.
- No es un chatbot como experiencia principal.
- No debe presionar al usuario para contestar todas las preguntas, mantener rachas o mejorar puntuaciones.
- No debe convertir emociones o días difíciles en juicios de valor.

## Principios de experiencia
- Calidez, serenidad, respeto y ausencia de presión.
- El usuario controla qué comparte y puede omitir preguntas.
- Preguntas base estables y preguntas opcionales configurables.
- El cuestionario estructurado es el núcleo; la IA es complementaria.
- La reflexión debe basarse exclusivamente en respuestas y contexto realmente disponibles.
- Separar hechos expresados por el usuario de interpretaciones o hipótesis.
- Evitar diagnósticos, etiquetas clínicas, certezas causales y consejos categóricos.
- Reconocer avances pequeños sin exagerarlos.
- No inventar tendencias con pocos registros.

## Alcance del MVP
- Aplicación instalable como PWA, utilizable en iPhone Safari y escritorio.
- Requiere conexión a internet inicialmente; no asumir modo offline.
- Acceso remoto sin depender de que el portátil del usuario esté encendido.
- Inicio de sesión persistente por dispositivo.
- Notificaciones configurables y horario flexible, cuando se implemente.
- Inicialmente un usuario, pero el modelo debe poder separar datos de varios usuarios.
- Objetivo de coste inicial 0 €/mes, sin prometer gratuidad indefinida ni ignorar límites/cuotas de proveedores.
- No incluir resúmenes mensuales, chat histórico avanzado ni funciones fuera del MVP sin decisión explícita.

## Análisis personal diario
La futura función de análisis debe:
- Utilizar las respuestas de la revisión recién completada y solo el contexto histórico necesario.
- Resaltar hechos concretos, momentos positivos y pequeños logros que estén realmente presentes.
- Ofrecer una reflexión útil y cálida, sin repetir mecánicamente todas las respuestas.
- Identificar posibles patrones con lenguaje prudente y solo con suficientes datos.
- Proponer una oportunidad de mejora o una pequeña intención para mañana sin imponerla.
- No inferir estados clínicos ni presentar hipótesis como hechos.
- Diferenciar claramente «lo que has contado» de «una posible lectura».
- Evitar elogios genéricos, frases vacías y tono excesivamente motivacional.
- Mantener una longitud proporcionada: lectura breve y valiosa, no un informe extenso.

Si la generación falla, guardar la revisión igualmente y ofrecer un estado alternativo/reintento. No perder las respuestas por un fallo del proveedor de IA.

## Resumen semanal y evolución
- El resumen semanal utiliza los últimos siete días disponibles.
- Utilizar exclusivamente revisiones realmente guardadas.
- Si hay pocos registros, indicar que todavía no hay datos suficientes.
- Distinguir cambios observados de posibles explicaciones.
- Las estadísticas principales se calculan sobre preguntas base estables.
- Preguntas personalizadas no alteran métricas estándar automáticamente.
- No mostrar porcentajes, medias o tendencias sin explicar qué datos los sustentan.

## Privacidad y tratamiento de datos
- Los datos del diario son personales y potencialmente sensibles.
- Diseñar separación de datos por usuario y control de acceso desde el backend.
- La IA no debe tener acceso directo a la base de datos.
- El backend prepara y envía únicamente el contexto mínimo necesario para cada análisis.
- No confundir «no se usa para entrenamiento» con «no se almacena» o «no se retiene».
- Antes de elegir proveedor, revisar retención, uso de datos, ubicación, subencargados, costes y condiciones vigentes.
- No registrar en logs respuestas personales completas salvo necesidad justificada y controlada.
- No presentar garantías legales o de privacidad sin haberlas verificado.

## Arquitectura y costes
- Preferir un monolito modular antes que microservicios para el MVP.
- Backend, almacenamiento y proveedor de IA siguen sujetos a decisión y validación.
- Cloudflare Workers + D1 + Pages fue candidato, no decisión definitiva.
- Evaluar límites gratuitos, cuotas, almacenamiento, backups, seguridad y costes variables antes de cerrar arquitectura.
- No añadir dependencias o servicios externos sin justificar beneficio, riesgo y coste.

## Criterios para nuevas funcionalidades
Antes de implementar, responder:
1. ¿Aporta valor directo a recordar o reflexionar?
2. ¿Reduce fricción o añade carga?
3. ¿Respeta el tono sereno y no clínico?
4. ¿Se puede sustentar con datos reales?
5. ¿Qué datos personales necesita?
6. ¿Qué coste y dependencia introduce?
7. ¿Pertenece al MVP o debe esperar?

## Regla de comunicación
No afirmar que una función está implementada, probada, desplegada o es gratuita si no se ha verificado. Explicitar incertidumbres y separar decisiones aprobadas, propuestas y trabajo pendiente.

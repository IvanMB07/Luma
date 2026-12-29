import { QuestionDefinition, ReviewScreenDefinition } from '../../../core/models/question.model';

export const DAILY_QUESTIONS: QuestionDefinition[] = [
  {
    id: 'day-rating',
    version: 2,
    text: '¿Qué tal hoy?',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Muy mal', maxLabel: 'Excelente' },
    section: 'daily'
  },
  {
    id: 'main-emotion',
    version: 2,
    text: 'Emociones',
    type: 'choice',
    required: false,
    options: [
      { value: 'felicidad', label: 'Felicidad' },
      { value: 'tranquilidad', label: 'Tranquilidad' },
      { value: 'motivacion', label: 'Motivación' },
      { value: 'entusiasmo', label: 'Entusiasmo' },
      { value: 'tristeza', label: 'Tristeza' },
      { value: 'estres', label: 'Estrés' },
      { value: 'frustracion', label: 'Frustración' },
      { value: 'cansancio', label: 'Cansancio' },
      { value: 'otra', label: 'Otra' }
    ],
    followUp: { when: 'otra', label: '¿Qué emoción ha sido?', placeholder: 'Escribe la emoción...' },
    section: 'daily'
  },
  {
    id: 'energy',
    version: 2,
    text: 'Energía',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Sin energía', maxLabel: 'Muchísima energía' },
    section: 'daily'
  },
  {
    id: 'rest',
    version: 2,
    text: '¿Cómo dormiste anoche?',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Muy mal descanso', maxLabel: 'Descanso excelente' },
    section: 'daily'
  },
  {
    id: 'physical-activity',
    version: 2,
    text: 'Actividad física',
    type: 'choice',
    required: false,
    options: [
      { value: 'si', label: 'Sí' },
      { value: 'algo', label: 'Algo' },
      { value: 'no', label: 'No' }
    ],
    followUp: { when: 'si', label: '¿Qué actividad has realizado?', placeholder: 'Describe brevemente la actividad...' },
    section: 'daily'
  },
  {
    id: 'social-time',
    version: 2,
    text: 'Tiempo con otras personas',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Muy insatisfactorio', maxLabel: 'Muy satisfactorio' },
    section: 'daily'
  },
  {
    id: 'learning',
    version: 2,
    text: '¿Has aprendido algo hoy?',
    type: 'yes-no',
    required: false,
    followUp: { when: 'si', label: '¿Qué has aprendido?', placeholder: 'Anota lo que has aprendido...' },
    section: 'daily'
  },
  {
    id: 'goals',
    version: 2,
    text: 'Objetivo del día',
    type: 'yes-no',
    required: false,
    followUp: { when: 'si', label: '¿Cuál?', placeholder: 'Describe el objetivo...' },
    section: 'daily'
  },
  {
    id: 'progress',
    version: 2,
    text: 'Sensación de avance',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Ningún progreso', maxLabel: 'Muchísimo progreso' },
    section: 'daily'
  },
  {
    id: 'improvement',
    version: 2,
    text: '¿Crees que podrías haber hecho algo mejor?',
    type: 'text',
    required: false,
    section: 'reflection'
  },
  {
    id: 'memory',
    version: 2,
    text: '¿Qué momento te gustaría recordar?',
    type: 'text',
    required: false,
    section: 'reflection'
  },
  {
    id: 'tomorrow',
    version: 2,
    text: '¿Qué planes tienes para mañana?',
    type: 'text',
    required: false,
    section: 'reflection'
  },
  {
    id: 'additional-notes',
    version: 2,
    text: '¿Algo más antes de cerrar el día?',
    type: 'text',
    required: false,
    section: 'reflection'
  }
];

export const DAILY_SCREENS: ReviewScreenDefinition[] = [
  { id: 'today', title: '¿Qué tal hoy?', questionIds: ['day-rating'] },
  { id: 'emotions', title: 'Emociones', questionIds: ['main-emotion'], helper: 'Elige hasta 3, en orden de toque.' },
  { id: 'self-view', title: '¿Cómo te has visto?', questionIds: ['energy', 'rest', 'physical-activity'] },
  { id: 'social', title: 'Tiempo con otras personas', questionIds: ['social-time'] },
  { id: 'learning', title: '¿Has aprendido algo hoy?', questionIds: ['learning'] },
  { id: 'goal', title: 'Objetivo del día', questionIds: ['goals', 'progress'] },
  { id: 'improvement', title: '¿Crees que podrías haber hecho algo mejor?', questionIds: ['improvement'] },
  { id: 'memory', title: '¿Qué momento te gustaría recordar?', questionIds: ['memory'] },
  { id: 'tomorrow', title: '¿Qué planes tienes para mañana?', questionIds: ['tomorrow'] },
  { id: 'closing', title: '¿Algo más antes de cerrar el día?', questionIds: ['additional-notes'] }
];

export const COMPLEMENTARY_QUESTIONS: QuestionDefinition[] = [
  {
    id: 'self-care',
    version: 1,
    text: '¿Cómo valorarías el cuidado que has tenido de ti mismo hoy?',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Muy poco', maxLabel: 'Excelente' },
    section: 'complementary'
  },
  {
    id: 'important-event',
    version: 1,
    text: '¿Ha ocurrido algo especialmente importante hoy?',
    type: 'text',
    required: false,
    section: 'complementary'
  },
  {
    id: 'worries',
    version: 1,
    text: '¿Hay algo que te preocupe y quieras dejar anotado?',
    type: 'text',
    required: false,
    section: 'complementary'
  },
  {
    id: 'repeat-day',
    version: 1,
    text: '¿Qué cambiarías si pudieras repetir el día?',
    type: 'text',
    required: false,
    section: 'complementary'
  }
];

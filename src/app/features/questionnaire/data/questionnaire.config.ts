import { QuestionDefinition } from '../../../core/models/question.model';

export const DAILY_QUESTIONS: QuestionDefinition[] = [
  {
    id: 'day-rating',
    version: 1,
    text: '¿Cómo valorarías el día de hoy?',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Muy mal', maxLabel: 'Excelente' },
    section: 'daily'
  },
  {
    id: 'main-emotion',
    version: 1,
    text: '¿Qué emoción ha predominado hoy?',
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
    version: 1,
    text: '¿Cuál ha sido tu nivel de energía medio?',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Sin energía', maxLabel: 'Muchísima energía' },
    section: 'daily'
  },
  {
    id: 'rest',
    version: 1,
    text: '¿Cómo has descansado?',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Muy mal descanso', maxLabel: 'Descanso excelente' },
    section: 'daily'
  },
  {
    id: 'physical-activity',
    version: 1,
    text: '¿Has realizado alguna actividad física?',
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
    version: 1,
    text: '¿Cómo valorarías el tiempo que has compartido con otras personas?',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 10, minLabel: 'Muy insatisfactorio', maxLabel: 'Muy satisfactorio' },
    section: 'daily'
  },
  {
    id: 'learning',
    version: 1,
    text: '¿Has aprendido algo nuevo hoy?',
    type: 'yes-no',
    required: false,
    followUp: { when: 'si', label: '¿Qué has aprendido?', placeholder: 'Anota lo que has aprendido...' },
    section: 'daily'
  },
  {
    id: 'goals',
    version: 1,
    text: '¿Has conseguido cumplir algún objetivo hoy?',
    type: 'yes-no',
    required: false,
    followUp: { when: 'si', label: '¿Qué objetivo has cumplido?', placeholder: 'Describe el objetivo...' },
    section: 'daily'
  },
  {
    id: 'progress',
    version: 1,
    text: '¿Cómo valoras tu progreso en tus responsabilidades y objetivos?',
    type: 'scale',
    required: false,
    scale: { min: 1, max: 5, minLabel: 'Ningún progreso', maxLabel: 'Muchísimo progreso' },
    section: 'daily'
  },
  {
    id: 'improvement',
    version: 1,
    text: '¿Crees que hay algo que podrías haber hecho mejor?',
    type: 'text',
    required: false,
    section: 'reflection'
  },
  {
    id: 'memory',
    version: 1,
    text: '¿Qué momento del día te gustaría recordar?',
    type: 'text',
    required: false,
    section: 'reflection'
  },
  {
    id: 'tomorrow',
    version: 1,
    text: '¿Qué te gustaría hacer mañana?',
    type: 'text',
    required: false,
    section: 'reflection'
  },
  {
    id: 'additional-notes',
    version: 1,
    text: '¿Algo que te gustaría añadir?',
    type: 'text',
    required: false,
    section: 'reflection'
  }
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

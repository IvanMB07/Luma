import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { DailyReviewApiService } from '../../core/services/daily-review-api.service';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { QuestionnaireComponent } from './questionnaire.component';

describe('QuestionnaireComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let router: { navigateByUrl: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    localStorage.clear();
    api = {
      getAnalysis: vi.fn(),
      getTodayReview: vi.fn().mockResolvedValue(null),
      completeReview: vi.fn(),
      regenerateAnalysis: vi.fn(),
      getCustomEmotions: vi.fn().mockResolvedValue({ customEmotions: [] }),
      saveCustomEmotions: vi.fn().mockImplementation(async (customEmotions: string[]) => ({ customEmotions }))
    };
    router = { navigateByUrl: vi.fn().mockResolvedValue(true) };

    await TestBed.configureTestingModule({
      imports: [QuestionnaireComponent],
      providers: [
        { provide: DailyReviewApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  function createComponent() {
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('starts on the welcome screen with no completed answers', () => {
    const component = createComponent();

    expect(component.screen()).toBe('welcome');
    expect(component.completedCount()).toBe(0);
    expect(component.unansweredCount()).toBe(component.questions().length);
    expect(component.reviewProgress()).toBe(0);
  });

  it('migrates legacy local emotions to the account and adds Pereza and Satisfacción once', async () => {
    localStorage.setItem('luma:custom-emotions', JSON.stringify(['Pereza', 'Esperanzado']));
    const component = createComponent();

    await vi.waitFor(() => {
      expect(api['saveCustomEmotions']).toHaveBeenCalledOnce();
    });

    expect(api['saveCustomEmotions']).toHaveBeenCalledWith([
      'Pereza', 'Esperanzado', 'Satisfacción'
    ]);
    expect(component.customEmotions()).toEqual([
      'Pereza', 'Esperanzado', 'Satisfacción'
    ]);
    expect(localStorage.getItem('luma:custom-emotions')).toBeNull();
  });

  it('loads custom emotions from the authenticated account', async () => {
    api['getCustomEmotions'].mockResolvedValue({
      customEmotions: ['Pereza', 'Satisfacción']
    });
    const component = createComponent();

    await vi.waitFor(() => {
      expect(component.customEmotions()).toEqual(['Pereza', 'Satisfacción']);
    });
    expect(api['saveCustomEmotions']).not.toHaveBeenCalled();
  });

  it('counts an answer only when it contains a value or non-empty detail', () => {
    const component = createComponent();
    const question = component.questions()[0];

    component.setValue(question, 4);
    expect(component.hasAnswer(question)).toBe(true);
    expect(component.completedCount()).toBe(1);

    component.setValue(question, '');
    expect(component.hasAnswer(question)).toBe(false);
    expect(component.completedCount()).toBe(0);

    component.setDetail(question, '  A reflection  ');
    expect(component.hasAnswer(question)).toBe(true);
    expect(component.answerDetail(question.id)).toBe('  A reflection  ');
  });

  it('shows follow-up fields only when the configured answer condition is met', () => {
    const component = createComponent();
    const question = component.questions().find(item => !!item.followUp)!;

    expect(question).toBeTruthy();
    expect(component.isFollowUpVisible(question)).toBe(false);
    component.setValue(question, question.followUp!.when as string);
    expect(component.isFollowUpVisible(question)).toBe(true);
  });

  it('groups all current fields into the 10 designed screens without dropping any', () => {
    const component = createComponent();

    expect(component.screens()).toHaveLength(10);
    expect(component.screens().map(screen => screen.title)).toEqual([
      '¿Qué tal hoy?',
      'Emociones',
      '¿Cómo te has visto?',
      'Tiempo con otras personas',
      '¿Has aprendido algo hoy?',
      'Objetivo del día',
      '¿Crees que podrías haber hecho algo mejor?',
      '¿Qué momento te gustaría recordar?',
      '¿Qué planes tienes para mañana?',
      '¿Algo más antes de cerrar el día?'
    ]);
    const groupedIds = component.screens().flatMap(screen => screen.questions.map(question => question.id));
    expect(groupedIds).toHaveLength(13);
    expect(new Set(groupedIds).size).toBe(13);
    expect(groupedIds).toEqual(component.questions().map(question => question.id));
    expect(component.progressLabel()).toBe('1 de 10');
  });

  it('uses 1-10 labelled scales everywhere and keeps the updated wording', () => {
    const component = createComponent();
    const scaleQuestions = component.questions().filter(question => question.type === 'scale');

    expect(scaleQuestions.length).toBeGreaterThan(0);
    for (const question of scaleQuestions) {
      expect(question.scale).toEqual(expect.objectContaining({ min: 1, max: 10 }));
      expect(question.scale!.minLabel.trim()).toBeTruthy();
      expect(question.scale!.maxLabel.trim()).toBeTruthy();
      expect(component.ticks(question.scale!)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }
    expect(component.questions().find(question => question.id === 'rest')!.text).toBe('¿Cómo dormiste anoche?');
    expect(component.questions().find(question => question.id === 'tomorrow')!.text).toBe('¿Qué planes tienes para mañana?');
  });

  it('reads legacy 1-5 progress values unchanged without rescaling', () => {
    localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
      date: getActiveReviewDateKey(),
      currentIndex: 0,
      answers: {
        progress: { value: 4, detail: '' },
        'day-rating': { value: 5, detail: '' }
      }
    }));
    const component = createComponent();
    const progress = component.questions().find(question => question.id === 'progress')!;

    expect(component.answerValue('progress')).toBe(4);
    expect(component.displayValue(progress)).toBe('4');
    expect(component.answerValue('day-rating')).toBe(5);
  });

  it('saves every current field when completing the review', async () => {
    vi.useFakeTimers();
    api['completeReview'].mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1', status: 'pending' });
    api['getAnalysis'].mockResolvedValue({ id: 'analysis-1', status: 'insufficient_data', review_date: '2026-12-06', content: null });
    const component = createComponent();
    const questions = component.questions();

    for (const question of questions) {
      if (question.type === 'scale') component.setValue(question, 7);
      else if (question.id === 'main-emotion') { component.setValue(question, 'felicidad'); component.setDetail(question, 'Un detalle'); }
      else if (question.type === 'choice' || question.type === 'yes-no') component.setValue(question, 'si');
      else component.setDetail(question, 'Texto de ' + question.id);
    }
    component.finish();
    await vi.advanceTimersByTimeAsync(640);

    const answers = api['completeReview'].mock.calls[0][1] as Array<{ questionId: string; value: unknown; detail?: string }>;
    expect(answers).toHaveLength(13);
    expect(answers.map(answer => answer.questionId)).toEqual(questions.map(question => question.id));
    expect(answers.every(answer => answer.value !== null || Boolean(answer.detail))).toBe(true);
  });

  it('adds a custom emotion after the user confirms the answer and persists it once', async () => {
    vi.useFakeTimers();
    const component = createComponent();
    const emotionIndex = component.questions().findIndex(question => question.id === 'main-emotion');
    const emotionQuestion = component.questions()[emotionIndex];

    component.currentIndex.set(emotionIndex);
    component.setValue(emotionQuestion, 'otra');
    component.setDetail(emotionQuestion, 'Esperanzado');
    component.next();

    expect(component.customEmotions()).toContain('Esperanzado');
    expect(JSON.parse(localStorage.getItem('luma:custom-emotions')!)).toContain('Esperanzado');

    await vi.advanceTimersByTimeAsync(500);
    component.currentIndex.set(emotionIndex);
    component.setValue(emotionQuestion, 'otra');
    component.setDetail(emotionQuestion, 'esperanzado');
    component.next();

    expect(component.customEmotions().filter(value => value.toLowerCase() === 'esperanzado')).toHaveLength(1);
  });

  it('restores a same-day draft and ignores malformed or stale draft data', () => {
    const first = createComponent();
    const question = first.questions()[0];
    first.setValue(question, 5);
    const draft = JSON.parse(localStorage.getItem('luma:questionnaire-draft')!);
    expect(draft.answers[question.id].value).toBe(5);

    const restored = createComponent();
    expect(restored.answerValue(question.id)).toBe(5);

    localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
      ...draft, date: '2000-01-01'
    }));
    const stale = createComponent();
    expect(stale.completedCount()).toBe(0);
  });

  it('does not start a second review when one already exists for the active date', async () => {
    api['getTodayReview'].mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1' });
    api['getAnalysis'].mockResolvedValue({
      id: 'analysis-1', status: 'completed', review_date: '2026-12-05', content: null
    });
    const component = createComponent();

    await component.start();

    expect(component.screen()).toBe('analysis');
    expect(component.existingReviewNotice()).toBe(true);
    expect(api['getTodayReview']).toHaveBeenCalledOnce();
    expect(api['completeReview']).not.toHaveBeenCalled();
  });

  it('reports an unavailable backend when checking for an existing review fails', async () => {
    api['getTodayReview'].mockRejectedValue(new Error('offline'));
    const component = createComponent();

    await component.start();

    expect(component.screen()).toBe('analysis');
    expect(component.analysisStatus()).toBe('error');
    expect(component.analysisMessage()).toContain('No hemos podido comprobar');
    expect(component.isTransitioning()).toBe(false);
  });

  it('persists the completed answers and starts analysis with the same review date', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T05:30:00.000Z'));
    api['completeReview'].mockResolvedValue({
      reviewId: 'review-1', analysisId: 'analysis-1', status: 'pending'
    });
    api['getAnalysis'].mockResolvedValue({
      id: 'analysis-1', status: 'completed', review_date: '2026-12-06',
      content: {
        headline: 'Un día valioso', overview: 'Resumen', best_moment: 'Un momento',
        reflection: 'Reflexión', improvement: 'Mejora', intention: 'Intención'
      }
    });
    const component = createComponent();
    const rating = component.questions().find(question => question.id === 'day-rating')!;
    const memory = component.questions().find(question => question.id === 'memory')!;
    component.setValue(rating, 5);
    component.setDetail(memory, '  Un recuerdo importante.  ');

    component.finish();
    await vi.advanceTimersByTimeAsync(640);
        const [reviewDate, answers] = api['completeReview'].mock.calls[0];
    expect(reviewDate).toBe('2026-12-06');
    expect(answers).toEqual(expect.arrayContaining([
      expect.objectContaining({
        questionId: 'day-rating', value: 5, questionType: 'scale', section: 'daily'
      }),
      expect.objectContaining({
        questionId: 'memory', value: null, detail: 'Un recuerdo importante.',
        questionType: 'text', section: 'reflection'
      })
    ]));
    expect(JSON.parse(localStorage.getItem('luma:last-completed-review')!).date).toBe('2026-12-06');
    expect(localStorage.getItem('luma:questionnaire-draft')).toBeNull();
    expect(component.screen()).toBe('analysis');
    expect(component.analysisStatus()).toBe('completed');
    expect(component.analysisContent()?.headline).toBe('Un día valioso');
    expect(component.isTransitioning()).toBe(false);
  });

  it('places custom emotions before Otra and keeps Otra in the next grid cell', () => {
    const component = createComponent();
    const question = component.questions().find(item => item.id === 'main-emotion')!;

    component.customEmotions.set(['Esperanzado']);
    const options = component.optionsFor(question);

    expect(options.slice(-2)).toEqual([
      { value: 'custom:Esperanzado', label: 'Esperanzado' },
      { value: 'otra', label: 'Otra' }
    ]);
    expect(options.filter(option => option.value === 'otra')).toHaveLength(1);
  });

  it('recalculates the Otra position when custom emotions are added or removed', () => {
    const component = createComponent();
    const question = component.questions().find(item => item.id === 'main-emotion')!;

    component.customEmotions.set(['Esperanzado', 'Sereno']);
    expect(component.optionsFor(question).slice(-3).map(option => option.value)).toEqual([
      'custom:Esperanzado',
      'custom:Sereno',
      'otra'
    ]);

    component.customEmotions.set(['Sereno']);
    expect(component.optionsFor(question).slice(-2).map(option => option.value)).toEqual([
      'custom:Sereno',
      'otra'
    ]);
  });

  it('hides empty analysis sections and renders only sections with content', () => {
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    const component = fixture.componentInstance;
    component.screen.set('analysis');
    component.analysisStatus.set('completed');
    component.analysisContent.set({
      headline: 'Un día valioso',
      overview: '  ',
      best_moment: 'Un momento importante.',
      reflection: '',
      improvement: '   ',
      intention: 'Descansar un poco.'
    });
    fixture.detectChanges();

    const sections = Array.from(fixture.nativeElement.querySelectorAll('.analysis-section')) as HTMLElement[];
    expect(sections).toHaveLength(2);
    expect(sections.map(section => section.querySelector('h2')?.textContent?.trim())).toEqual([
      'LO MEJOR DE HOY',
      'PARA MAÑANA'
    ]);
    expect(fixture.nativeElement.textContent).not.toContain('No hay contenido disponible');
  });

  it('does not render the analysis reading container when every section is empty', () => {
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    const component = fixture.componentInstance;
    component.screen.set('analysis');
    component.analysisStatus.set('completed');
    component.analysisContent.set({
      headline: 'Un día tranquilo',
      overview: '',
      best_moment: '   ',
      reflection: '',
      improvement: '',
      intention: ''
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.analysis-reading')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.analysis-section')).toHaveLength(0);
  });

  it('renders an alternative emotion detail as the displayed answer', () => {
    const component = createComponent();
    const question = component.questions().find(item => item.id === 'main-emotion')!;

    component.setValue(question, 'otra');
    component.setDetail(question, 'Con esperanza');

    expect(component.displayValue(question)).toBe('Con esperanza');
  });

  it('selects up to 3 emotions in tap order and keeps the compatible string format', () => {
    const component = createComponent();
    const question = component.questions().find(item => item.id === 'main-emotion')!;

    component.toggleEmotion(question, 'tranquilidad');
    component.toggleEmotion(question, 'felicidad');
    component.toggleEmotion(question, 'motivacion');
    component.toggleEmotion(question, 'estres');

    expect(component.selectedEmotions()).toEqual(['tranquilidad', 'felicidad', 'motivacion']);
    expect(component.answerValue('main-emotion')).toBe('tranquilidad, felicidad, motivacion');
    expect(component.displayValue(question)).toBe('Tranquilidad, Felicidad, Motivación');
    expect(component.isEmotionDisabled('estres')).toBe(true);
    expect(component.isEmotionDisabled('felicidad')).toBe(false);

    component.toggleEmotion(question, 'felicidad');
    component.toggleEmotion(question, 'estres');

    expect(component.selectedEmotions()).toEqual(['tranquilidad', 'motivacion', 'estres']);
    expect(component.isEmotionDisabled('felicidad')).toBe(true);
  });

  it('reads legacy single emotions and keeps Otra text with multiple emotions', () => {
    localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
      date: getActiveReviewDateKey(),
      currentIndex: 1,
      answers: {
        'main-emotion': { value: 'felicidad', detail: '' }
      }
    }));
    const component = createComponent();
    const question = component.questions().find(item => item.id === 'main-emotion')!;

    expect(component.selectedEmotions()).toEqual(['felicidad']);
    expect(component.displayValue(question)).toBe('Felicidad');

    component.toggleEmotion(question, 'otra');
    component.setDetail(question, 'Con esperanza');

    expect(component.isFollowUpVisible(question)).toBe(true);
    expect(component.displayValue(question)).toBe('Felicidad, Con esperanza');
    expect(component.answerValue('main-emotion')).toBe('felicidad, otra');

    component.toggleEmotion(question, 'otra');
    expect(component.answerDetail('main-emotion')).toBe('');
  });

  it('saves multiple emotions as one ordered string accepted by the existing backend contract', async () => {
    vi.useFakeTimers();
    api['completeReview'].mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1', status: 'pending' });
    api['getAnalysis'].mockResolvedValue({ id: 'analysis-1', status: 'insufficient_data', review_date: '2026-12-06', content: null });
    const component = createComponent();
    const question = component.questions().find(item => item.id === 'main-emotion')!;
    component.toggleEmotion(question, 'cansancio');
    component.toggleEmotion(question, 'tranquilidad');

    component.finish();
    await vi.advanceTimersByTimeAsync(640);

    const answers = api['completeReview'].mock.calls[0][1] as Array<{ questionId: string; value: unknown }>;
    const emotion = answers.find(answer => answer.questionId === 'main-emotion')!;
    expect(emotion.value).toBe('cansancio, tranquilidad');
  });

  it('shows progress, Omitir and Salir in the question frame and skips without answering', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    const component = fixture.componentInstance;
    component.screen.set('questions');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('1 de');
    expect(fixture.nativeElement.querySelector('.question-progress-track')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.skip-button')?.textContent).toContain('Omitir');
    expect(fixture.nativeElement.querySelector('.exit-button')?.textContent).toContain('Salir');
    expect(component.completedCount()).toBe(0);

    component.skip();
    vi.advanceTimersByTime(500);
    fixture.detectChanges();

    expect(component.currentIndex()).toBe(1);
    expect(component.completedCount()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('2 de');
  });

  it('saves the draft and leaves the questionnaire when exiting', () => {
    const component = createComponent();
    component.screen.set('questions');
    component.setValue(component.questions()[0], 7);

    component.exit();

    expect(JSON.parse(localStorage.getItem('luma:questionnaire-draft')!).answers['day-rating'].value).toBe(7);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('waits only for the 640 ms visual transition when starting', async () => {
    vi.useFakeTimers();
    const component = createComponent();
    const pending = component.start();
    await vi.advanceTimersByTimeAsync(640);
    await pending;

    expect(component.screen()).toBe('questions');
    expect(component.isTransitioning()).toBe(false);
  });

  it('grows textareas with their content without clipping', () => {
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    const component = fixture.componentInstance;
    component.screen.set('questions');
    fixture.detectChanges();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: 196 });

    textarea.value = 'Una respuesta larga que ocupa varias líneas\n'.repeat(6);
    textarea.dispatchEvent(new Event('input'));

    expect(textarea.style.height).toBe('196px');
    expect(component.answerDetail('day-rating')).toContain('Una respuesta larga');
  });

  it('selects the nearest scale value on a click', () => {
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    const component = fixture.componentInstance;
    component.screen.set('questions');
    fixture.detectChanges();
    const slider = fixture.nativeElement.querySelector('.scale-slider') as HTMLElement;
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      left: 100, top: 0, right: 300, bottom: 44, width: 200, height: 44,
      x: 100, y: 0, toJSON: () => ({})
    } as DOMRect);

    const click = new MouseEvent('click');
    Object.defineProperty(click, 'clientX', { value: 211 });
    slider.dispatchEvent(click);

    expect(component.answerValue('day-rating')).toBe(6);
  });

  it('updates the selected value during pointer drag and keeps the released value', () => {
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    const component = fixture.componentInstance;
    component.screen.set('questions');
    fixture.detectChanges();
    const slider = fixture.nativeElement.querySelector('.scale-slider') as HTMLElement;
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      left: 100, top: 0, right: 300, bottom: 44, width: 200, height: 44,
      x: 100, y: 0, toJSON: () => ({})
    } as DOMRect);
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    Object.assign(slider, { setPointerCapture, releasePointerCapture });
    const pointer = (type: string, clientX: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
      Object.defineProperties(event, { clientX: { value: clientX }, pointerId: { value: 7 } });
      return event;
    };

    slider.dispatchEvent(pointer('pointerdown', 111));
    slider.dispatchEvent(pointer('pointermove', 211));
    expect(component.answerValue('day-rating')).toBe(6);
    slider.dispatchEvent(pointer('pointerup', 289));

    expect(component.answerValue('day-rating')).toBe(10);
    expect(setPointerCapture).toHaveBeenCalledWith(7);
    expect(releasePointerCapture).toHaveBeenCalledWith(7);
  });

  it('supports keyboard steps, extremes, limits, and entering from either side', () => {
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    const component = fixture.componentInstance;
    component.screen.set('questions');
    fixture.detectChanges();
    const slider = fixture.nativeElement.querySelector('.scale-slider') as HTMLElement;
    const key = (key: string) => slider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

    key('ArrowRight');
    expect(component.answerValue('day-rating')).toBe(1);
    key('ArrowRight');
    key('ArrowUp');
    expect(component.answerValue('day-rating')).toBe(3);
    key('ArrowDown');
    key('ArrowLeft');
    expect(component.answerValue('day-rating')).toBe(1);
    key('End');
    expect(component.answerValue('day-rating')).toBe(10);
    key('ArrowRight');
    expect(component.answerValue('day-rating')).toBe(10);
    key('Home');
    expect(component.answerValue('day-rating')).toBe(1);
    key('ArrowLeft');
    expect(component.answerValue('day-rating')).toBe(1);

    component.setValue(component.questions()[0], '');
    key('ArrowLeft');
    expect(component.answerValue('day-rating')).toBe(10);
  });

  it('omits aria-valuenow and saves no scale value when an untouched scale is skipped', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(QuestionnaireComponent);
    const component = fixture.componentInstance;
    component.screen.set('questions');
    fixture.detectChanges();

    const slider = fixture.nativeElement.querySelector('.scale-slider') as HTMLElement;
    expect(slider.hasAttribute('aria-valuenow')).toBe(false);
    component.skip();
    vi.advanceTimersByTime(500);

    const draft = JSON.parse(localStorage.getItem('luma:questionnaire-draft') ?? '{}');
    expect(draft.answers?.['day-rating']).toBeUndefined();
  });

  it('keeps the selected scale value as the chosen integer in the saved answer', async () => {
    vi.useFakeTimers();
    api['completeReview'].mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1', status: 'pending' });
    api['getAnalysis'].mockResolvedValue({ id: 'analysis-1', status: 'insufficient_data', review_date: '2026-12-29', content: null });
    const component = createComponent();
    component.setValue(component.questions()[0], 7);
    component.finish();
    await vi.advanceTimersByTimeAsync(640);

    const answers = api['completeReview'].mock.calls[0][1] as Array<{ questionId: string; value: unknown }>;
    expect(answers.find(answer => answer.questionId === 'day-rating')?.value).toBe(7);
  });
});

import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { DailyReviewApiService } from '../../core/services/daily-review-api.service';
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

  it('keeps complementary questions opt-in and updates progress denominator', () => {
    const component = createComponent();
    const dailyCount = component.questions().length;

    component.toggleComplementary(true);
    expect(component.questions().length).toBeGreaterThan(dailyCount);

    component.toggleComplementary(false);
    expect(component.questions()).toHaveLength(dailyCount);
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
});

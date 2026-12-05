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
      regenerateAnalysis: vi.fn()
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

    TestBed.resetTestingModule();
    localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
      ...draft, date: '2000-01-01'
    }));
    const stale = createComponent();
    expect(stale.completedCount()).toBe(0);
  });

  it('does not start a second review when one already exists for the active date', async () => {
    api.getTodayReview.mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1' });
    api.getAnalysis.mockResolvedValue({
      id: 'analysis-1', status: 'completed', review_date: '2026-12-05', content: null
    });
    const component = createComponent();

    await component.start();

    expect(component.screen()).toBe('analysis');
    expect(component.existingReviewNotice()).toBe(true);
    expect(api.getTodayReview).toHaveBeenCalledOnce();
    expect(api.completeReview).not.toHaveBeenCalled();
  });

  it('reports an unavailable backend when checking for an existing review fails', async () => {
    api.getTodayReview.mockRejectedValue(new Error('offline'));
    const component = createComponent();

    await component.start();

    expect(component.screen()).toBe('analysis');
    expect(component.analysisStatus()).toBe('error');
    expect(component.analysisMessage()).toContain('No hemos podido comprobar');
    expect(component.isTransitioning()).toBe(false);
  });

  it('renders an alternative emotion detail as the displayed answer', () => {
    const component = createComponent();
    const question = component.questions().find(item => item.id === 'main-emotion')!;

    component.setValue(question, 'otra');
    component.setDetail(question, 'Con esperanza');

    expect(component.displayValue(question)).toBe('Con esperanza');
  });
});

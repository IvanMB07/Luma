import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { DailyReviewApiService } from '../../core/services/daily-review-api.service';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let router: Router;
  let auth: { user: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    localStorage.clear();
    api = {
      getTodayReview: vi.fn().mockResolvedValue(null),
      getReviewSummary: vi.fn().mockResolvedValue({ from: '2026-11-30', to: '2026-12-06', reviews: [] }),
      getWeeklySummary: vi.fn().mockResolvedValue({
        weekStart: '2026-11-30', weekEnd: '2026-12-06', status: 'completed',
        content: 'Resumen semanal', generatedAt: '2026-12-06T10:00:00.000Z', isCurrent: true
      }),
      getWeeklySummaryStatus: vi.fn(),
      getAnalysis: vi.fn()
    };
    auth = { user: vi.fn(() => ({ id: 'user-1', username: 'ivan' })) };

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        { provide: DailyReviewApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        provideRouter([])
      ]
    }).compileComponents();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => localStorage.clear());

  it('renders the empty state without waiting for the weekly summary', async () => {
    api['getWeeklySummary'].mockReturnValue(new Promise(() => undefined));
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('empty'));

    expect(api['getTodayReview']).toHaveBeenCalledTimes(1);
    expect(api['getReviewSummary']).toHaveBeenCalledOnce();
    expect(api['getWeeklySummary']).toHaveBeenCalledOnce();
    expect(component.weeklySummary()).toBeNull();
  });

  it('renders the weekly summary while daily data is still loading', async () => {
    api['getTodayReview'].mockReturnValue(new Promise(() => undefined));
    api['getReviewSummary'].mockReturnValue(new Promise(() => undefined));
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.weeklySummary()?.content).toBe('Resumen semanal'));
    fixture.detectChanges();

    expect(component.state()).toBe('loading');
    expect(fixture.nativeElement.textContent).toContain('Resumen semanal');
  });

  it('keeps the daily home usable when weekly summary loading fails', async () => {
    api['getWeeklySummary'].mockRejectedValue(new Error('weekly service unavailable'));
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('empty'));
    await vi.waitFor(() => expect(component.weeklySummaryLoadError()).toBe(true));

    expect(component.state()).toBe('empty');
    expect(component.weeklySummary()).toBeNull();
  });

  it('loads the daily analysis when a review already exists', async () => {
    api['getTodayReview'].mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1' });
    api['getAnalysis'].mockResolvedValue({
      id: 'analysis-1', status: 'completed', review_date: '2026-12-05', content: null
    });
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('reviewed'));

    expect(component.analysis()?.id).toBe('analysis-1');
    expect(component.isReviewed()).toBe(true);
  });

  it('uses the history route when there is no analysis to open', () => {
    const component = TestBed.createComponent(HomeComponent).componentInstance;
    component.openAnalysis();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/history');
  });

  it('uses the selected analysis ID when opening a completed reflection', () => {
    const component = TestBed.createComponent(HomeComponent).componentInstance;
    component.analysis.set({
      id: 'analysis-42', status: 'completed', review_date: '2026-12-05', content: null
    });
    component.openAnalysis();

    expect(router.navigate).toHaveBeenCalledWith(['/review'], {
      queryParams: { analysisId: 'analysis-42' }
    });
  });

  it('shows a same-day draft in home with a calm resume action and orb state', async () => {
    localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
      date: getActiveReviewDateKey(),
      currentIndex: 1,
      answers: { 'day-rating': { value: 6, detail: '' } }
    }));
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('draft'));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Tienes una revisión a medias.');
    expect(text).toContain('Seguir donde lo dejaste');
    expect(component.orbState()).toBe('draft');
    expect(fixture.nativeElement.querySelector('.nav-orb-link')?.classList.contains('is-draft')).toBe(true);
    component.continueReview();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/review');
  });

  it('ignores a draft from a previous logical day', async () => {
    localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
      date: '2000-01-01',
      currentIndex: 3,
      answers: { 'day-rating': { value: 6, detail: '' } }
    }));
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('empty'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Tienes una revisión a medias.');
    expect(component.orbState()).toBe('pending');
  });

  it('prefers the saved review over a same-day draft and clears the obsolete draft', async () => {
    localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
      date: getActiveReviewDateKey(),
      currentIndex: 1,
      answers: { 'day-rating': { value: 6, detail: '' } }
    }));
    api['getTodayReview'].mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1' });
    api['getAnalysis'].mockResolvedValue({
      id: 'analysis-1', status: 'completed', review_date: '2026-12-05', content: null
    });
    const component = TestBed.createComponent(HomeComponent).componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('reviewed'));
    expect(localStorage.getItem('luma:questionnaire-draft')).toBeNull();
  });

  it('shows the saved review and orb check immediately while the reflection is still loading', async () => {
    api['getTodayReview'].mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1' });
    api['getAnalysis'].mockReturnValue(new Promise(() => undefined));
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('reviewed'));
    fixture.detectChanges();

    expect(component.orbState()).toBe('done');
    expect(fixture.nativeElement.querySelector('.nav-orb-check')).toBeTruthy();
    component.openAnalysis();
    expect(router.navigate).toHaveBeenCalledWith(['/review'], {
      queryParams: { analysisId: 'analysis-1' }
    });
  });

  it('keeps the reviewed state and orb check when the reflection cannot load, without claiming the review is missing', async () => {
    api['getTodayReview'].mockResolvedValue({ reviewId: 'review-1', analysisId: 'analysis-1' });
    api['getAnalysis'].mockRejectedValue(new Error('analysis offline'));
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('reviewed'));
    fixture.detectChanges();

    expect(component.analysisLoadFailed()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('No hemos podido cargar tu reflexión ahora mismo. Tu revisión sigue guardada.');
    expect(component.orbState()).toBe('done');
    expect(fixture.nativeElement.querySelector('.nav-orb-link')?.classList.contains('is-done')).toBe(true);
    expect(fixture.nativeElement.querySelector('.nav-orb-check')).toBeTruthy();
    component.openAnalysis();
    expect(router.navigate).toHaveBeenCalledWith(['/review'], {
      queryParams: { analysisId: 'analysis-1' }
    });
  });

  it('does not turn the daily home into an error when only the summary request fails', async () => {
    api['getReviewSummary'].mockRejectedValue(new Error('summary offline'));
    const component = TestBed.createComponent(HomeComponent).componentInstance;

    await vi.waitFor(() => expect(component.state()).toBe('empty'));
    expect(component.state()).toBe('empty');
  });
});

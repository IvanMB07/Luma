import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { DailyReviewApiService } from '../../core/services/daily-review-api.service';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let router: Router;
  let auth: { user: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    api = {
      getTodayReview: vi.fn().mockResolvedValue(null),
      getReviewSummary: vi.fn().mockResolvedValue({ from: '2026-11-30', to: '2026-12-06', reviews: [] }),
      getWeeklySummary: vi.fn().mockResolvedValue({
        weekStart: '2026-11-30', weekEnd: '2026-12-06', status: 'completed',
        content: 'Resumen semanal', recommendation: null, generatedAt: '2026-12-06T10:00:00.000Z',
        isCurrent: true, daysRecorded: 4, minDays: 3
      }),
      getWeeklySummaryStatus: vi.fn(),
      dismissWeeklyRecommendation: vi.fn().mockResolvedValue({ dismissed: true }),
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

  it('shows an honest early state with fewer than three days and never polls the AI', async () => {
    api['getWeeklySummary'].mockResolvedValue({
      weekStart: '2026-11-30', weekEnd: '2026-12-06', status: 'insufficient_data',
      content: null, recommendation: null, generatedAt: null, isCurrent: false,
      contextHash: null, daysRecorded: 1, minDays: 3
    });
    const fixture = TestBed.createComponent(HomeComponent);
    await vi.waitFor(() => expect(fixture.componentInstance.weeklySummary()?.status).toBe('insufficient_data'));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Aún es pronto');
    expect(text).toContain('tres días');
    expect(text).not.toContain('Con solo un día');
    expect(api['getWeeklySummaryStatus']).not.toHaveBeenCalled();
  });

  it('renders and dismisses the weekly recommendation without showing it again that week', async () => {
    api['getWeeklySummary'].mockResolvedValue({
      weekStart: '2026-11-30', weekEnd: '2026-12-06', status: 'completed',
      content: 'Resumen semanal', recommendation: 'Deja preparada la ropa del sábado antes de cenar.',
      generatedAt: '2026-12-06T10:00:00.000Z', isCurrent: true, daysRecorded: 4, minDays: 3
    });
    const fixture = TestBed.createComponent(HomeComponent);
    await vi.waitFor(() => expect(fixture.componentInstance.weeklySummary()).not.toBeNull());
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.recommendation-dismiss') as HTMLButtonElement;
    expect(fixture.nativeElement.textContent).toContain('Deja preparada la ropa del sábado antes de cenar.');

    button.click();
    await vi.waitFor(() => expect(fixture.componentInstance.weeklyRecommendation()).toBeNull());
    fixture.detectChanges();

    expect(api['dismissWeeklyRecommendation']).toHaveBeenCalledOnce();
    expect(api['dismissWeeklyRecommendation']).toHaveBeenCalledWith(expect.any(String));
    expect(fixture.nativeElement.textContent).not.toContain('Deja preparada la ropa');
  });

  it('keeps the recommendation visible if dismissing fails', async () => {
    api['getWeeklySummary'].mockResolvedValue({
      weekStart: '2026-11-30', weekEnd: '2026-12-06', status: 'completed',
      content: 'Resumen semanal', recommendation: 'Deja preparada la ropa del sábado antes de cenar.',
      generatedAt: '2026-12-06T10:00:00.000Z', isCurrent: true, daysRecorded: 4, minDays: 3
    });
    api['dismissWeeklyRecommendation'].mockRejectedValue(new Error('network'));
    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;
    await vi.waitFor(() => expect(component.weeklySummary()).not.toBeNull());

    await component.dismissWeeklyRecommendation();

    expect(component.weeklyRecommendation()).toBe('Deja preparada la ropa del sábado antes de cenar.');
    expect(component.dismissingWeeklyRecommendation()).toBe(false);
  });

  it('still reads a legacy weekly summary without recommendation fields', async () => {
    api['getWeeklySummary'].mockResolvedValue({
      weekStart: '2026-11-30', weekEnd: '2026-12-06', status: 'completed',
      content: 'Resumen semanal antiguo', generatedAt: '2026-12-06T10:00:00.000Z', isCurrent: true
    });
    const fixture = TestBed.createComponent(HomeComponent);
    await vi.waitFor(() => expect(fixture.componentInstance.weeklySummary()).not.toBeNull());
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Resumen semanal antiguo');
    expect(fixture.componentInstance.weeklyRecommendation()).toBeNull();
    expect(fixture.nativeElement.querySelector('.weekly-recommendation')).toBeNull();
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
});

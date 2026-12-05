import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { DailyReviewApiService } from '../../core/services/daily-review-api.service';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let router: { navigateByUrl: ReturnType<typeof vi.fn>; navigate: ReturnType<typeof vi.fn> };
  let auth: { user: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    api = {
      getTodayReview: vi.fn().mockResolvedValue(null),
      getReviewSummary: vi.fn().mockResolvedValue({ from: '2026-11-30', to: '2026-12-06', reviews: [] }),
      getWeeklySummary: vi.fn().mockResolvedValue({
        weekStart: '2026-11-30', weekEnd: '2026-12-06', status: 'completed',
        content: 'Resumen semanal', generatedAt: '2026-12-06T10:00:00.000Z', isCurrent: true
      }),
      getAnalysis: vi.fn()
    };
    router = { navigateByUrl: vi.fn(), navigate: vi.fn() };
    auth = { user: vi.fn(() => ({ id: 'user-1', username: 'ivan' })) };

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { params: {}, queryParams: {}, queryParamMap: { get: () => null }, fragment: null } } },
        { provide: DailyReviewApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router }
      ]
    }).compileComponents();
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
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DailyReviewApiService } from './daily-review-api.service';

describe('DailyReviewApiService', () => {
  let service: DailyReviewApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(DailyReviewApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads custom emotions for the authenticated account', async () => {
    const result = service.getCustomEmotions();
    const request = http.expectOne('/api/settings/custom-emotions');

    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ customEmotions: ['Pereza', 'Satisfacción'] });

    await expect(result).resolves.toEqual({ customEmotions: ['Pereza', 'Satisfacción'] });
  });

  it('saves custom emotions for the authenticated account', async () => {
    const emotions = ['Pereza', 'Satisfacción'];
    const result = service.saveCustomEmotions(emotions);
    const request = http.expectOne('/api/settings/custom-emotions');

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ customEmotions: emotions });
    expect(request.request.withCredentials).toBe(true);
    request.flush({ customEmotions: emotions });

    await expect(result).resolves.toEqual({ customEmotions: emotions });
  });

  it('submits the selected review date and answers with credentials', async () => {
    const answers = [{ questionId: 'rating', questionVersion: 1, questionText: 'Valoración', value: 4, questionType: 'scale', section: 'daily' }];
    const result = service.completeReview('2026-12-05', answers);

    const request = http.expectOne('/api/reviews');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ date: '2026-12-05', answers });
    expect(request.request.withCredentials).toBe(true);
    request.flush({ reviewId: 'review-1', analysisId: 'analysis-1', status: 'pending' });

    await expect(result).resolves.toEqual({
      reviewId: 'review-1', analysisId: 'analysis-1', status: 'pending'
    });
  });

  it('encodes the date when checking whether today already has a review', async () => {
    const result = service.getTodayReview('2026-12-05 & next');

    const request = http.expectOne('/api/reviews/today?date=2026-12-05%20%26%20next');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush(null);

    await expect(result).resolves.toBeNull();
  });

  it('requests the weekly summary for the requested reference date', async () => {
    const result = service.getWeeklySummary('2026-12-06');

    const request = http.expectOne('/api/reviews/weekly-summary?date=2026-12-06');
    expect(request.request.method).toBe('GET');
    request.flush({
      weekStart: '2026-11-30', weekEnd: '2026-12-06', status: 'completed',
      content: 'Resumen semanal', generatedAt: '2026-12-06T10:00:00.000Z', isCurrent: true
    });

    await expect(result).resolves.toMatchObject({ status: 'completed', content: 'Resumen semanal' });
  });

  it('dismisses the weekly recommendation with credentials', async () => {
    const result = service.dismissWeeklyRecommendation('2026-12-06');

    const request = http.expectOne('/api/reviews/weekly-summary/dismiss?date=2026-12-06');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ dismissed: true });

    await expect(result).resolves.toEqual({ dismissed: true });
  });

  it('loads the summary, history and today review using their read endpoints', async () => {
    const summary = service.getReviewSummary('2026-12-06');
    const history = service.getReviewHistory();
    const today = service.getTodayReview('2026-12-06');

    const summaryRequest = http.expectOne('/api/reviews/summary?date=2026-12-06');
    const historyRequest = http.expectOne('/api/reviews/history');
    const todayRequest = http.expectOne('/api/reviews/today?date=2026-12-06');

    expect([summaryRequest, historyRequest, todayRequest].every(request => request.request.withCredentials)).toBe(true);
    summaryRequest.flush({ from: '2026-11-30', to: '2026-12-06', reviews: [] });
    historyRequest.flush([]);
    todayRequest.flush({ reviewId: 'review-1', analysisId: 'analysis-1' });

    await expect(summary).resolves.toMatchObject({ reviews: [] });
    await expect(history).resolves.toEqual([]);
    await expect(today).resolves.toEqual({ reviewId: 'review-1', analysisId: 'analysis-1' });
  });

  it('loads an analysis and requests regeneration with credentials', async () => {
    const analysis = service.getAnalysis('analysis-123');
    const analysisRequest = http.expectOne('/api/analyses/analysis-123');
    expect(analysisRequest.request.method).toBe('GET');
    analysisRequest.flush({
      id: 'analysis-123', status: 'completed', review_date: '2026-12-05', content: null
    });

    const regeneration = service.regenerateAnalysis('analysis-123');
    const regenerationRequest = http.expectOne('/api/analyses/analysis-123/regenerate');
    expect(regenerationRequest.request.method).toBe('POST');
    expect(regenerationRequest.request.body).toEqual({});
    expect(regenerationRequest.request.withCredentials).toBe(true);
    regenerationRequest.flush({ analysisId: 'analysis-123', status: 'pending' });

    await expect(analysis).resolves.toMatchObject({ status: 'completed' });
    await expect(regeneration).resolves.toEqual({ analysisId: 'analysis-123', status: 'pending' });
  });

  it('propagates API errors instead of converting them into successful empty results', async () => {
    const result = service.getReviewHistory();
    http.expectOne('/api/reviews/history').flush(
      { error: 'No hay una sesión activa.' }, { status: 401, statusText: 'Unauthorized' }
    );

    await expect(result).rejects.toMatchObject({ status: 401 });
  });
});

import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Router } from '@angular/router';
import { DailyReviewApiService, ReviewHistoryEntry } from '../../core/services/daily-review-api.service';
import { HistoryComponent } from './history.component';

describe('HistoryComponent', () => {
  let api: { getReviewHistory: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };

  const entries: ReviewHistoryEntry[] = [
    {
      reviewDate: '2026-12-05', analysisId: 'analysis-1', status: 'completed',
      headline: 'Un día tranquilo', content: null
    },
    {
      reviewDate: '2026-12-04', analysisId: 'analysis-2', status: 'pending',
      headline: null, content: null
    }
  ];

  beforeEach(async () => {
    api = { getReviewHistory: vi.fn().mockResolvedValue(entries) };
    router = { navigate: vi.fn().mockResolvedValue(true) };

    await TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { params: {}, queryParams: {}, queryParamMap: { get: () => null }, fragment: null } } },
        { provide: DailyReviewApiService, useValue: api },
        { provide: Router, useValue: router }
      ]
    }).compileComponents();
  });

  it('loads the saved history and exits the loading state', async () => {
    const fixture = TestBed.createComponent(HistoryComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.loading()).toBe(false));

    expect(component.entries()).toEqual(entries);
    expect(component.error()).toBe(false);
    expect(api.getReviewHistory).toHaveBeenCalledTimes(1);
  });

  it('shows an error state when history cannot be loaded', async () => {
    api.getReviewHistory.mockRejectedValue(new Error('offline'));
    const component = TestBed.createComponent(HistoryComponent).componentInstance;

    await vi.waitFor(() => expect(component.loading()).toBe(false));

    expect(component.error()).toBe(true);
    expect(component.entries()).toEqual([]);
  });

  it('allows retrying after a failed history request', async () => {
    api.getReviewHistory.mockRejectedValueOnce(new Error('offline'));
    const component = TestBed.createComponent(HistoryComponent).componentInstance;
    await vi.waitFor(() => expect(component.error()).toBe(true));

    api.getReviewHistory.mockResolvedValue(entries);
    await component.load();

    expect(component.error()).toBe(false);
    expect(component.entries()).toEqual(entries);
    expect(api.getReviewHistory).toHaveBeenCalledTimes(2);
  });

  it('opens the selected analysis without changing its identifier', () => {
    const component = TestBed.createComponent(HistoryComponent).componentInstance;
    component.openAnalysis('analysis-2');

    expect(router.navigate).toHaveBeenCalledWith(['/review'], {
      queryParams: { analysisId: 'analysis-2' }
    });
  });

  it('formats a review date as a Spanish calendar date', () => {
    const component = TestBed.createComponent(HistoryComponent).componentInstance;

    expect(component.formatDate('2026-12-05')).toContain('5 de diciembre de 2026');
  });
});

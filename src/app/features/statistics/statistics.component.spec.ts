import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { DailyReviewApiService, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';
import { StatisticsComponent } from './statistics.component';

describe('StatisticsComponent', () => {
  let api: { getReviewSummary: ReturnType<typeof vi.fn> };

  const summary: ReviewSummaryResponse = {
    from: '2026-11-30',
    to: '2026-12-06',
    reviews: [
      {
        date: '2026-12-01', dayRating: 4, energy: 3, rest: null, socialTime: 2,
        progress: 4, selfCare: 3, emotion: 'tranquilo', physicalActivity: 'si',
        learning: 'si', goals: 'no'
      },
      {
        date: '2026-12-02', dayRating: 2, energy: 1, rest: 2, socialTime: null,
        progress: 2, selfCare: 1, emotion: 'tranquilo', physicalActivity: 'no',
        learning: 'no', goals: 'si'
      },
      {
        date: '2026-12-03', dayRating: null, energy: null, rest: null, socialTime: null,
        progress: null, selfCare: null, emotion: null, physicalActivity: null,
        learning: null, goals: null
      }
    ]
  };

  beforeEach(async () => {
    api = { getReviewSummary: vi.fn().mockResolvedValue(summary) };
    await TestBed.configureTestingModule({
      imports: [StatisticsComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { params: {}, queryParams: {}, queryParamMap: { get: () => null }, fragment: null } } },
        { provide: DailyReviewApiService, useValue: api }
      ]
    }).compileComponents();
  });

  afterEach(() => vi.useRealTimers());

  it('calculates averages using only recorded numeric values', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set(summary);

    expect(component.average('dayRating')).toBe('3,0');
    expect(component.average('energy')).toBe('2,0');
    expect(component.average('rest')).toBe('2,0');
    expect(component.average('socialTime')).toBe('2,0');
    expect(component.average('selfCare')).toBe('2,0');
  });

  it('returns an em dash when no numeric values have been recorded', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set({ ...summary, reviews: [] });

    expect(component.average('dayRating')).toBe('—');
  });

  it('counts accepted categorical answers case-insensitively and ignores empty values', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set({
      ...summary,
      reviews: [
        { ...summary.reviews[0], physicalActivity: 'SI' },
        { ...summary.reviews[1], physicalActivity: 'si' },
        { ...summary.reviews[2], physicalActivity: null }
      ]
    });

    expect(component.countWhere('physicalActivity', ['si'])).toBe(2);
  });

  it('summarizes the most frequent emotion and handles an empty history', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set(summary);
    expect(component.emotionSummary()).toBe('Tranquilo · 2 días');

    component.summary.set({ ...summary, reviews: [] });
    expect(component.emotionSummary()).toBe('Aún no hay emociones registradas');
  });

  it('uses the Luma review date in Europe/Madrid before the 06:00 cutoff', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T04:59:00.000Z'));
    const fixture = TestBed.createComponent(StatisticsComponent);
    expect(api.getReviewSummary).toHaveBeenCalledWith('2026-12-05');
    fixture.destroy();
  });

  it('switches to the new review date exactly at 06:00 in Madrid', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T05:00:00.000Z'));
    TestBed.createComponent(StatisticsComponent);

    expect(api.getReviewSummary).toHaveBeenCalledWith('2026-12-06');
  });

  it('exposes loading and error states when the summary request fails', async () => {
    api.getReviewSummary.mockRejectedValue(new Error('offline'));
    const fixture = TestBed.createComponent(StatisticsComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.loading()).toBe(false));
    expect(component.error()).toBe(true);
    expect(component.summary()).toBeNull();
  });
});

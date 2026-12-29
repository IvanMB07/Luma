import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { DailyReviewApiService, ReviewSummaryEntry, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';
import { StatisticsComponent } from './statistics.component';

const TREND_FETCH_DAYS = 56;

describe('StatisticsComponent', () => {
  let api: { getReviewSummary: ReturnType<typeof vi.fn> };

  const summary: ReviewSummaryResponse = {
    from: '2026-10-12',
    to: '2026-12-06',
    reviews: [
      {
        date: '2026-12-01', dayRating: 4, energy: 3, rest: 2, socialTime: 2,
        progress: 4, selfCare: null, emotion: 'tranquilo', physicalActivity: 'si',
        learning: 'si', goals: 'no'
      },
      {
        date: '2026-12-02', dayRating: 2, energy: 1, rest: 4, socialTime: 4,
        progress: 2, selfCare: null, emotion: 'tranquilo', physicalActivity: 'no',
        learning: 'no', goals: 'si'
      },
      {
        date: '2026-12-03', dayRating: 3, energy: 2, rest: 6, socialTime: 5,
        progress: 3, selfCare: null, emotion: 'cansado', physicalActivity: null,
        learning: null, goals: null
      }
    ]
  };

  const previousWeek: ReviewSummaryEntry[] = ['2026-11-25', '2026-11-26', '2026-11-27'].map(date => ({
    date, dayRating: 2, energy: 2, rest: 2, socialTime: 2,
    progress: 2, selfCare: null, emotion: 'tranquilo', physicalActivity: 'si',
    learning: 'si', goals: 'si'
  }));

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

  async function createLoaded(reviews: ReviewSummaryEntry[] = summary.reviews) {
    api.getReviewSummary.mockResolvedValue({ ...summary, reviews });
    const fixture = TestBed.createComponent(StatisticsComponent);
    await vi.waitFor(() => expect(fixture.componentInstance.loading()).toBe(false));
    fixture.detectChanges();
    return fixture;
  }

  it('shows the honest empty state when no reviews exist and never mentions Autocuidado', async () => {
    const fixture = await createLoaded([]);
    const text = fixture.nativeElement.textContent as string;

    expect(fixture.componentInstance.count()).toBe(0);
    expect(text).toContain('Tu evolución empieza con una revisión.');
    expect(text).not.toContain('Autocuidado');
  });

  it('shows "Aún es pronto" with a single registered day instead of averages', async () => {
    const fixture = await createLoaded([summary.reviews[0]]);
    const component = fixture.componentInstance;
    const text = fixture.nativeElement.textContent as string;

    expect(component.count()).toBe(1);
    expect(component.hasEnoughData()).toBe(false);
    expect(component.average('dayRating')).toBe('—');
    expect(text).toContain('Aún es pronto');
    expect(text).toContain('1 día registrado');
    expect(text).not.toContain('/10');
  });

  it('calculates averages using only recorded numeric values and shows how many days they cover', async () => {
    const fixture = await createLoaded();
    const component = fixture.componentInstance;
    const text = fixture.nativeElement.textContent as string;

    expect(component.average('dayRating')).toBe('3,0');
    expect(component.average('energy')).toBe('2,0');
    expect(component.average('rest')).toBe('4,0');
    expect(component.average('socialTime')).toBe('3,7');
    expect(component.average('progress')).toBe('3,0');
    expect(component.averageDays('dayRating')).toBe(3);
    expect(text).toContain('/10 · 3 días');
    expect(text).not.toContain('Autocuidado');
  });

  it('does not average a metric recorded on fewer than three days', async () => {
    const fixture = await createLoaded([
      { ...summary.reviews[0], rest: 5 },
      { ...summary.reviews[1], rest: null },
      { ...summary.reviews[2], rest: null }
    ]);
    const component = fixture.componentInstance;

    expect(component.averageDays('rest')).toBe(1);
    expect(component.average('rest')).toBe('—');
    expect(fixture.nativeElement.textContent).toContain('Aún es pronto · 1 día');
  });

  it('shows 7 and 28 day trends with current day counts and no comparison when the previous period is empty', async () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set(summary);

    const sections = component.trendSections();
    expect(sections.map(section => section.days)).toEqual([7, 28]);
    for (const section of sections) {
      for (const row of section.rows) {
        expect(row.current.average, `${section.days}d ${row.key}`).not.toBeNull();
        expect(row.current.days).toBe(3);
        expect(row.previous.days).toBe(0);
        expect(row.previous.average).toBeNull();
        expect(row.comparison).toBe('Sin datos del periodo anterior');
      }
    }
  });

  it('compares trends with the previous equivalent period using descriptive language only', async () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set({ ...summary, reviews: [...previousWeek, ...summary.reviews] });

    const week = component.trendSections().find(section => section.days === 7)!;
    const dayRating = week.rows.find(row => row.key === 'dayRating')!;
    expect(dayRating.current.average).toBe('3,0');
    expect(dayRating.current.days).toBe(3);
    expect(dayRating.previous.average).toBe('2,0');
    expect(dayRating.previous.days).toBe(3);
    expect(dayRating.comparison).toBe('Antes 2,0 (3 días) · algo más alta');
    expect(dayRating.comparison).not.toMatch(/porque|gracias a|debido a|causa/i);
  });

  it('counts accepted categorical answers case-insensitively and shows the recorded day count', () => {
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
    expect(component.recordedDays('physicalActivity')).toBe(2);
    expect(component.categoricalSummary('physicalActivity', ['si'])).toBe('2 de 2 días');
  });

  it('summarizes the most frequent emotion with its day count and handles an empty history', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set(summary);
    expect(component.emotionSummary()).toBe('Tranquilo · 2 de 3 días');

    component.summary.set({ ...summary, reviews: [] });
    expect(component.emotionSummary()).toBe('Aún no hay emociones registradas');
  });

  it('uses the Luma review date in Europe/Madrid before the 06:00 cutoff and requests trend data', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T04:59:00.000Z'));
    const fixture = TestBed.createComponent(StatisticsComponent);
    expect(api.getReviewSummary).toHaveBeenCalledWith('2026-12-05', TREND_FETCH_DAYS);
    fixture.destroy();
  });

  it('switches to the new review date exactly at 06:00 in Madrid', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T05:00:00.000Z'));
    TestBed.createComponent(StatisticsComponent);

    expect(api.getReviewSummary).toHaveBeenCalledWith('2026-12-06', TREND_FETCH_DAYS);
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

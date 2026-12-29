import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  AnalysisResponse,
  DailyReviewApiService,
  ReviewCalendarEntry
} from '../../core/services/daily-review-api.service';
import { HistoryComponent } from './history.component';

describe('HistoryComponent', () => {
  let api: {
    getReviewCalendar: ReturnType<typeof vi.fn>;
    getAnalysis: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  const now = new Date();
  const dateKey = (day: number): string =>
    now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0')
      + '-' + String(day).padStart(2, '0');
  const monthKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');

  const entries: ReviewCalendarEntry[] = [
    { reviewDate: dateKey(5), analysisId: 'analysis-1', status: 'completed', headline: 'Un día tranquilo' },
    { reviewDate: dateKey(4), analysisId: 'analysis-2', status: 'pending', headline: null }
  ];

  const analysis: AnalysisResponse = {
    id: 'analysis-1',
    status: 'completed',
    review_date: dateKey(5),
    content: {
      headline: 'Un día tranquilo',
      overview: 'Hoy has encontrado un momento de calma.',
      best_moment: 'Un paseo al aire libre.',
      reflection: 'Has podido bajar el ritmo.',
      improvement: '',
      intention: ''
    }
  };

  beforeEach(async () => {
    api = {
      getReviewCalendar: vi.fn().mockResolvedValue(entries),
      getAnalysis: vi.fn().mockResolvedValue(analysis)
    };

    await TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [
        { provide: DailyReviewApiService, useValue: api },
        provideRouter([])
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('loads the current month calendar', async () => {
    const fixture = TestBed.createComponent(HistoryComponent);
    const component = fixture.componentInstance;

    await vi.waitFor(() => expect(component.loading()).toBe(false));

    expect(api.getReviewCalendar).toHaveBeenCalledWith(monthKey);
    expect(component.entries()).toEqual(entries);
    expect(component.error()).toBe(false);
  });

  it('shows an error state when the calendar cannot be loaded', async () => {
    api.getReviewCalendar.mockRejectedValue(new Error('offline'));
    const component = TestBed.createComponent(HistoryComponent).componentInstance;

    await vi.waitFor(() => expect(component.loading()).toBe(false));

    expect(component.error()).toBe(true);
    expect(component.entries()).toEqual([]);
  });

  it('allows retrying after a failed calendar request', async () => {
    api.getReviewCalendar.mockRejectedValueOnce(new Error('offline'));
    const component = TestBed.createComponent(HistoryComponent).componentInstance;
    await vi.waitFor(() => expect(component.error()).toBe(true));

    await component.loadMonth();

    expect(component.error()).toBe(false);
    expect(component.entries()).toEqual(entries);
    expect(api.getReviewCalendar).toHaveBeenCalledTimes(2);
  });

  it('loads the selected day detail without changing the analysis identifier', async () => {
    const component = TestBed.createComponent(HistoryComponent).componentInstance;
    await vi.waitFor(() => expect(component.loading()).toBe(false));

    await component.selectDay(entries[0]);

    expect(api.getAnalysis).toHaveBeenCalledWith('analysis-1');
    expect(component.selectedEntry()).toEqual(entries[0]);
    expect(component.selectedAnalysis()).toEqual(analysis);
    expect(component.selectedLoading()).toBe(false);
  });

  it('moves to the previous month and requests only that month', async () => {
    const component = TestBed.createComponent(HistoryComponent).componentInstance;
    await vi.waitFor(() => expect(component.loading()).toBe(false));

    const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const expectedMonth = previous.getFullYear() + '-'
      + String(previous.getMonth() + 1).padStart(2, '0');

    component.changeMonth(-1);
    await vi.waitFor(() => expect(component.loading()).toBe(false));

    expect(api.getReviewCalendar).toHaveBeenLastCalledWith(expectedMonth);
    expect(component.entries()).toEqual(entries);
  });

  it('opens the selected analysis using its existing identifier', () => {
    const component = TestBed.createComponent(HistoryComponent).componentInstance;
    component.openAnalysis('analysis-2');

    expect(router.navigate).toHaveBeenCalledWith(['/review'], {
      queryParams: { analysisId: 'analysis-2' }
    });
  });

  it('builds a Monday-first calendar and marks dates with saved reviews', async () => {
    const component = TestBed.createComponent(HistoryComponent).componentInstance;
    await vi.waitFor(() => expect(component.loading()).toBe(false));

    const dayCells = component.calendarCells.filter(cell => cell !== null);
    expect(dayCells).toHaveLength(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
    expect(dayCells.find(cell => cell?.date === dateKey(5))?.entry).toEqual(entries[0]);
    expect(component.savedDaysCount).toBe(entries.length);
  });

  it('formats a review date as a Spanish calendar date', () => {
    const component = TestBed.createComponent(HistoryComponent).componentInstance;

    expect(component.formatDate('2026-12-05')).toContain('5 de diciembre de 2026');
  });

  it('marks the logical day as today in the early morning and opens its month', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T04:30:00.000Z')); // 05:30 in Madrid

    try {
      const component = TestBed.createComponent(HistoryComponent).componentInstance;
      const dayCells = component.calendarCells.filter(cell => cell !== null);

      expect(component.currentMonth().getFullYear()).toBe(2026);
      expect(component.currentMonth().getMonth()).toBe(11);
      expect(dayCells.find(cell => cell?.isToday)?.date).toBe('2026-12-31');
      expect(dayCells.find(cell => cell?.date === '2027-01-01')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

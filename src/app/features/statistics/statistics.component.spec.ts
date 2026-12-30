import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { DailyReviewApiService, ReviewSummaryEntry, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';
import { StatisticsComponent } from './statistics.component';

const TREND_FETCH_DAYS = 3650;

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
    expect(text).toContain('Emociones más frecuentes');
    expect(text).toContain('Momentos que quisiste recordar');
    expect(text).not.toContain('Lo que parece ir junto');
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

  it('strips the custom: prefix from custom emotions when counting', async () => {
    const fixture = await createLoaded([
      { ...summary.reviews[0], emotion: 'custom:Concentración, tranquilo' },
      { ...summary.reviews[1], emotion: 'custom:concentración' },
      { ...summary.reviews[2], emotion: 'tranquilo' }
    ]);
    const stats = fixture.componentInstance.emotionStats();
    expect(stats.find(e => e.label === 'Concentración')?.days).toBe(2);
    expect(fixture.nativeElement.textContent).not.toContain('ustom:');
  });

  it('shows 7 and 30 day trends with current day counts and no comparison when the previous period is empty', async () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set(summary);

    const sections = component.trendSections();
    expect(sections.map(section => section.days)).toEqual([7, 30]);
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

  it('counts multiple emotions per day, legacy single emotions and custom emotions without double-counting a day', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set({
      ...summary,
      reviews: [
        { ...summary.reviews[0], date: '2026-12-01', emotion: 'tranquilo' },
        { ...summary.reviews[1], date: '2026-12-02', emotion: 'Tranquilo, cansado,  ' },
        { ...summary.reviews[2], date: '2026-12-03', emotion: 'cansado, Mi emoción rara, cansado' },
        { ...summary.reviews[0], date: '2026-12-04', emotion: ' , ' }
      ]
    });

    expect(component.emotionStats().map(item => [item.label, item.days, item.recordedDays])).toEqual([
      ['Cansado', 2, 3],
      ['Tranquilo', 2, 3],
      ['Mi emoción rara', 1, 3]
    ]);
    expect(component.emotionRecordedDays()).toBe(3);
    expect(component.topEmotions()).toHaveLength(3);

    component.summary.set({ ...summary, reviews: [] });
    expect(component.emotionStats()).toEqual([]);
    expect(component.emotionRecordedDays()).toBe(0);
  });

  it('withholds rest relations with fewer than 7 paired days or fewer than 3 days per rest group', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    const sixDays = Array.from({ length: 6 }, (_, index) => ({
      ...summary.reviews[0],
      date: `2026-12-0${index + 1}`,
      rest: index < 3 ? 8 : 2,
      energy: index < 3 ? 8 : 3
    }));
    component.summary.set({ ...summary, reviews: sixDays });

    for (const relation of component.relations()) {
      expect(relation.verdict).toBe('Aún es pronto');
      expect(relation.detail).toContain('6 de 7 días');
    }

    const sevenDaysSkewed = Array.from({ length: 7 }, (_, index) => ({
      ...summary.reviews[0],
      date: `2026-12-0${index + 1}`,
      rest: index < 2 ? 8 : 2,
      energy: index < 2 ? 8 : 3
    }));
    component.summary.set({ ...summary, reviews: sevenDaysSkewed });
    for (const relation of component.relations()) {
      expect(relation.verdict).toBe('Aún es pronto');
      expect(relation.detail).toContain('faltan días de descanso alto o bajo');
    }
  });

  it('states descriptive rest relations only when there is enough sample and a clear difference', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    const reviews = [
      // High rest: energy 8,7,8; social 6,7,6; active 3 of 3
      { rest: 8, energy: 8, socialTime: 6, physicalActivity: 'si' },
      { rest: 9, energy: 7, socialTime: 7, physicalActivity: 'algo' },
      { rest: 7, energy: 8, socialTime: 6, physicalActivity: 'SI' },
      // Low rest: energy 3,4,3; social 3,4,3; active 1 of 3
      { rest: 2, energy: 3, socialTime: 3, physicalActivity: 'no' },
      { rest: 4, energy: 4, socialTime: 4, physicalActivity: 'si' },
      { rest: 1, energy: 3, socialTime: 3, physicalActivity: 'no' },
      // Seventh paired day, low rest
      { rest: 3, energy: 4, socialTime: 4, physicalActivity: 'no' }
    ].map((values, index) => ({
      ...summary.reviews[0],
      date: `2026-12-${String(index + 1).padStart(2, '0')}`,
      ...values
    }));
    component.summary.set({ ...summary, reviews });

    const [energy, social, activity] = component.relations();
    expect(energy.label).toBe('Descanso y energía');
    expect(energy.verdict).toBe('En días de descanso alto, la energía media fue 7,7 (3 días); en días de descanso bajo, 3,5 (4 días).');
    expect(energy.detail).toBe('7 días con ambos datos (descanso alto: 3, bajo: 4)');
    expect(social.verdict).toBe('En días de descanso alto, el tiempo compartido medio fue 6,3 (3 días); en días de descanso bajo, 3,5 (4 días).');
    expect(activity.verdict).toBe('En días de descanso alto, hubo actividad en 3 de 3 días (100 %); en días de descanso bajo, en 1 de 4 días (25 %).');
    for (const relation of [energy, social, activity]) {
      expect(relation.verdict).not.toMatch(/porque|gracias a|debido a|causa|provoca/i);
    }
  });

  it('does not claim a relation when the difference between rest groups is noise', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    const reviews = [
      { rest: 8, energy: 6, socialTime: 5, physicalActivity: 'si' },
      { rest: 9, energy: 6, socialTime: 5, physicalActivity: 'si' },
      { rest: 7, energy: 6, socialTime: 5, physicalActivity: 'no' },
      { rest: 2, energy: 5.5, socialTime: 5, physicalActivity: 'si' },
      { rest: 4, energy: 5.5, socialTime: 5, physicalActivity: 'si' },
      { rest: 1, energy: 5.5, socialTime: 5, physicalActivity: 'no' },
      { rest: 3, energy: 5.5, socialTime: 5, physicalActivity: 'no' }
    ].map((values, index) => ({
      ...summary.reviews[0],
      date: `2026-12-${String(index + 1).padStart(2, '0')}`,
      ...values
    }));
    component.summary.set({ ...summary, reviews });

    for (const relation of component.relations()) {
      expect(relation.verdict).toBe('Sin diferencias claras');
      expect(relation.detail).toBe('7 días con ambos datos (descanso alto: 3, bajo: 4)');
    }
  });

  it('lists recent saved moments with their date, ignoring empty values and missing fields', () => {
    const component = TestBed.createComponent(StatisticsComponent).componentInstance;
    component.summary.set({
      ...summary,
      reviews: [
        { ...summary.reviews[0], date: '2026-12-01', memory: '  Una tarde en el parque  ' },
        { ...summary.reviews[1], date: '2026-12-03', memory: 'La cena con mis amigos' },
        { ...summary.reviews[2], date: '2026-12-02', memory: '   ' },
        { ...summary.reviews[0], date: '2026-12-04' }
      ]
    });

    expect(component.savedMoments()).toEqual([
      { date: '2026-12-03', dateLabel: '3 de diciembre de 2026', text: 'La cena con mis amigos' },
      { date: '2026-12-01', dateLabel: '1 de diciembre de 2026', text: 'Una tarde en el parque' }
    ]);

    component.summary.set({ ...summary, reviews: [{ ...summary.reviews[0], memory: null }] });
    expect(component.savedMoments()).toEqual([]);
  });

  it('renders relations, emotions and moments with their sample sizes and empty states', async () => {
    const reviews = [
      { rest: 8, energy: 8, socialTime: 6, physicalActivity: 'si', emotion: 'tranquilo, cansado', memory: 'Un paseo al sol' },
      { rest: 9, energy: 7, socialTime: 7, physicalActivity: 'si', emotion: 'tranquilo', memory: null },
      { rest: 7, energy: 8, socialTime: 6, physicalActivity: 'no', emotion: 'cansado, calma', memory: 'Leer por la noche' },
      { rest: 2, energy: 3, socialTime: 3, physicalActivity: 'no', emotion: 'nervioso', memory: null },
      { rest: 4, energy: 4, socialTime: 4, physicalActivity: 'si', emotion: 'tranquilo', memory: null },
      { rest: 1, energy: 3, socialTime: 3, physicalActivity: 'no', emotion: null, memory: null },
      { rest: 3, energy: 4, socialTime: 3, physicalActivity: 'no', emotion: '', memory: null }
    ].map((values, index) => ({
      ...summary.reviews[0],
      date: `2026-12-${String(index + 1).padStart(2, '0')}`,
      ...values
    }));
    const fixture = await createLoaded(reviews);
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Emociones más frecuentes');
    expect(text).toContain('Sobre 5 días con emociones registradas.');
    expect(text).toContain('Tranquilo');
    expect(text).toContain('Cansado');
    expect(text).toContain('Lo que parece ir junto');
    expect(text).toContain('7 días con ambos datos (descanso alto: 3, bajo: 4)');
    expect(text).toContain('Momentos que quisiste recordar');
    expect(text).toContain('3 de diciembre de 2026');
    expect(text).toContain('Leer por la noche');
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

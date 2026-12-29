import { Component, computed, signal } from '@angular/core';
import { DailyReviewApiService, ReviewSummaryEntry, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';
import { NavigationComponent } from '../../shared/navigation/navigation.component';

const MIN_REGISTERED_DAYS = 3;
const TREND_FETCH_DAYS = 56;

type NumericMetricKey = 'dayRating' | 'energy' | 'rest' | 'socialTime' | 'progress';
type TrendMetricKey = 'dayRating' | 'energy' | 'rest' | 'socialTime';
type CategoricalMetricKey = 'physicalActivity' | 'learning' | 'goals';

interface MetricDefinition<K extends string> {
  key: K;
  label: string;
  max: number;
}

interface PeriodStats {
  average: string | null;
  averageValue: number | null;
  days: number;
}

export interface TrendRow {
  key: TrendMetricKey;
  label: string;
  max: number;
  current: PeriodStats;
  previous: PeriodStats;
  comparison: string;
}

export interface TrendSection {
  days: number;
  rows: TrendRow[];
}

@Component({
  selector: 'app-statistics',
  standalone: true,
  imports: [NavigationComponent],
  templateUrl: './statistics.component.html',
  styleUrl: './statistics.component.scss'
})
export class StatisticsComponent {
  readonly summary = signal<ReviewSummaryResponse | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly count = computed(() => this.summary()?.reviews.length ?? 0);
  readonly hasEnoughData = computed(() => this.count() >= MIN_REGISTERED_DAYS);
  readonly minDays = MIN_REGISTERED_DAYS;
  readonly metrics: MetricDefinition<NumericMetricKey>[] = [
    { key: 'dayRating', label: 'Valoración del día', max: 10 },
    { key: 'energy', label: 'Nivel de energía', max: 10 },
    { key: 'rest', label: 'Calidad del descanso', max: 10 },
    { key: 'socialTime', label: 'Tiempo compartido', max: 10 },
    { key: 'progress', label: 'Progreso personal', max: 5 }
  ];
  readonly trendMetrics: MetricDefinition<TrendMetricKey>[] = [
    { key: 'dayRating', label: 'Valoración del día', max: 10 },
    { key: 'energy', label: 'Nivel de energía', max: 10 },
    { key: 'rest', label: 'Calidad del descanso', max: 10 },
    { key: 'socialTime', label: 'Tiempo compartido', max: 10 }
  ];
  readonly trendSections = computed<TrendSection[]>(() => {
    const summary = this.summary();
    if (!summary) return [];
    return [7, 28].map(days => ({
      days,
      rows: this.trendMetrics.map(metric => this.buildTrendRow(summary.reviews, summary.to, days, metric))
    }));
  });

  constructor(private readonly api: DailyReviewApiService) { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true); this.error.set(false);
    try {
      this.summary.set(await this.api.getReviewSummary(this.getTodayKey(), TREND_FETCH_DAYS));
    } catch { this.error.set(true); }
    finally { this.loading.set(false); }
  }

  private getTodayKey(): string {
    // Match the questionnaire's active review date: previous calendar day until 06:00 in Madrid.
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(now);
    const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
    const year = Number(part('year'));
    const month = Number(part('month'));
    const day = Number(part('day'));
    const hour = Number(part('hour'));
    return new Date(Date.UTC(year, month - 1, day - (hour < 6 ? 1 : 0))).toISOString().slice(0, 10);
  }

  average(key: NumericMetricKey): string {
    const values = this.numericValues(key);
    if (values.length < MIN_REGISTERED_DAYS) return '—';
    return this.formatAverage(values);
  }

  averageDays(key: NumericMetricKey): number {
    return this.numericValues(key).length;
  }

  countWhere(key: CategoricalMetricKey, accepted: string[]): number {
    return (this.summary()?.reviews ?? []).filter(item => accepted.includes(String(item[key] ?? '').toLowerCase())).length;
  }

  recordedDays(key: CategoricalMetricKey): number {
    return (this.summary()?.reviews ?? []).filter(item => !!item[key]).length;
  }

  categoricalSummary(key: CategoricalMetricKey, accepted: string[]): string {
    const days = this.recordedDays(key);
    if (!days) return 'Aún es pronto';
    return `${this.countWhere(key, accepted)} de ${days} ${days === 1 ? 'día' : 'días'}`;
  }

  emotionSummary(): string {
    const emotions = (this.summary()?.reviews ?? []).map(item => item.emotion).filter((value): value is string => !!value);
    if (!emotions.length) return 'Aún no hay emociones registradas';
    const counts = new Map<string, number>();
    emotions.forEach(value => counts.set(value, (counts.get(value) ?? 0) + 1));
    const [emotion, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return `${emotion.charAt(0).toUpperCase() + emotion.slice(1)} · ${count} de ${emotions.length} ${emotions.length === 1 ? 'día' : 'días'}`;
  }

  private numericValues(key: NumericMetricKey): number[] {
    return (this.summary()?.reviews ?? [])
      .map(item => item[key])
      .filter((value): value is number => value !== null && Number.isFinite(value));
  }

  private formatAverage(values: number[]): string {
    return (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1).replace('.', ',');
  }

  private buildTrendRow(
    reviews: ReviewSummaryEntry[],
    anchorDate: string,
    days: number,
    metric: MetricDefinition<TrendMetricKey>
  ): TrendRow {
    const current = this.periodStats(reviews, metric.key, this.shiftDate(anchorDate, -(days - 1)), anchorDate);
    const previous = this.periodStats(
      reviews,
      metric.key,
      this.shiftDate(anchorDate, -(2 * days - 1)),
      this.shiftDate(anchorDate, -days)
    );
    return { ...metric, current, previous, comparison: this.comparePeriods(current, previous) };
  }

  private periodStats(
    reviews: ReviewSummaryEntry[],
    key: TrendMetricKey,
    from: string,
    to: string
  ): PeriodStats {
    const values = reviews
      .filter(item => item.date >= from && item.date <= to)
      .map(item => item[key])
      .filter((value): value is number => value !== null && Number.isFinite(value));
    const averageValue = values.length >= MIN_REGISTERED_DAYS
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : null;
    return {
      average: averageValue === null ? null : this.formatAverage([averageValue]),
      averageValue,
      days: values.length
    };
  }

  private comparePeriods(current: PeriodStats, previous: PeriodStats): string {
    if (current.averageValue === null) return '';
    if (previous.days === 0) return 'Sin datos del periodo anterior';
    if (previous.averageValue === null) {
      return `Aún es pronto: ${previous.days} ${previous.days === 1 ? 'día' : 'días'} en el periodo anterior`;
    }
    const difference = current.averageValue - previous.averageValue;
    const direction = Math.abs(difference) < 0.05
      ? 'parecida'
      : difference > 0 ? 'algo más alta' : 'algo más baja';
    return `Antes ${previous.average} (${previous.days} ${previous.days === 1 ? 'día' : 'días'}) · ${direction}`;
  }

  private shiftDate(date: string, offsetDays: number): string {
    const shifted = new Date(date + 'T12:00:00.000Z');
    shifted.setUTCDate(shifted.getUTCDate() + offsetDays);
    return shifted.toISOString().slice(0, 10);
  }
}

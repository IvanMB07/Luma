import { Component, computed, signal } from '@angular/core';
import { DailyReviewApiService, ReviewSummaryEntry, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { NavigationComponent } from '../../shared/navigation/navigation.component';

const MIN_REGISTERED_DAYS = 3;
const TREND_FETCH_DAYS = 3650;
// Relations need at least 7 days with both values, with at least 3 high-rest and 3 low-rest days.
const MIN_RELATION_DAYS = 7;
const MIN_RELATION_GROUP_DAYS = 3;
const REST_HIGH_MIN = 6;
const MIN_NUMERIC_RELATION_GAP = 1;
const MIN_RATE_RELATION_GAP = 0.2;
const TOP_EMOTIONS_LIMIT = 4;
const SAVED_MOMENTS_LIMIT = 5;

type NumericMetricKey = 'dayRating' | 'energy' | 'rest' | 'socialTime' | 'progress';
type TrendMetricKey = NumericMetricKey;
type CategoricalMetricKey = 'physicalActivity' | 'learning' | 'goals';
type NumericRelationKey = 'energy' | 'socialTime';
type RelationKey = NumericRelationKey | 'physicalActivity';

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

export interface RelationInsight {
  key: RelationKey;
  label: string;
  verdict: string;
  detail: string;
}

export interface EmotionCount {
  key: string;
  label: string;
  days: number;
  recordedDays: number;
}

export interface SavedMoment {
  date: string;
  dateLabel: string;
  text: string;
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
    { key: 'progress', label: 'Progreso personal', max: 10 },
    { key: 'energy', label: 'Nivel de energía', max: 10 },
    { key: 'rest', label: 'Calidad del descanso', max: 10 },
    { key: 'socialTime', label: 'Tiempo compartido', max: 10 }
  ];
  readonly trendMetrics: MetricDefinition<TrendMetricKey>[] = [
    { key: 'dayRating', label: 'Valoración del día', max: 10 },
    { key: 'progress', label: 'Progreso personal', max: 10 },
    { key: 'energy', label: 'Nivel de energía', max: 10 },
    { key: 'rest', label: 'Calidad del descanso', max: 10 },
    { key: 'socialTime', label: 'Tiempo compartido', max: 10 }
  ];
  readonly trendSections = computed<TrendSection[]>(() => {
    const summary = this.summary();
    if (!summary) return [];
    return [7, 30].map(days => ({
      days,
      rows: this.trendMetrics.map(metric => this.buildTrendRow(summary.reviews, summary.to, days, metric))
    }));
  });
  readonly emotionStats = computed<EmotionCount[]>(() => {
    const counts = new Map<string, { label: string; days: number }>();
    let recordedDays = 0;
    for (const item of this.summary()?.reviews ?? []) {
      // shortcut: comma-separated storage splits custom emotions that contain commas; revisit if F3 changes the format.
      const parts = (item.emotion ?? '').split(',').map(part => part.trim().replace(/^custom:/i, '').trim()).filter(Boolean);
      if (!parts.length) continue;
      recordedDays++;
      const seen = new Set<string>();
      for (const part of parts) {
        const key = part.toLocaleLowerCase('es-ES');
        if (seen.has(key)) continue;
        seen.add(key);
        const current = counts.get(key);
        if (current) current.days++;
        else counts.set(key, { label: part, days: 1 });
      }
    }
    return [...counts.entries()]
      .map(([key, value]) => ({
        key,
        label: value.label.charAt(0).toUpperCase() + value.label.slice(1),
        days: value.days,
        recordedDays
      }))
      .sort((a, b) => b.days - a.days || a.label.localeCompare(b.label, 'es'));
  });
  readonly topEmotions = computed(() => this.emotionStats().slice(0, TOP_EMOTIONS_LIMIT));
  readonly emotionRecordedDays = computed(() => this.emotionStats()[0]?.recordedDays ?? 0);
  readonly relations = computed<RelationInsight[]>(() => {
    const reviews = this.summary()?.reviews ?? [];
    return [
      this.numericRelation(reviews, 'energy', 'Descanso y energía', 'la energía media', 'energía'),
      this.numericRelation(reviews, 'socialTime', 'Descanso y tiempo compartido', 'el tiempo compartido medio', 'tiempo compartido'),
      this.activityRelation(reviews)
    ];
  });
  readonly savedMoments = computed<SavedMoment[]>(() =>
    (this.summary()?.reviews ?? [])
      .filter((item): item is ReviewSummaryEntry & { memory: string } =>
        typeof item.memory === 'string' && item.memory.trim().length > 0)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, SAVED_MOMENTS_LIMIT)
      .map(item => ({
        date: item.date,
        dateLabel: this.formatDate(item.date),
        text: item.memory.trim()
      }))
  );

  constructor(private readonly api: DailyReviewApiService) { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true); this.error.set(false);
    try {
      this.summary.set(await this.api.getReviewSummary(getActiveReviewDateKey(), TREND_FETCH_DAYS));
    } catch { this.error.set(true); }
    finally { this.loading.set(false); }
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

  private numericValues(key: NumericMetricKey): number[] {
    return (this.summary()?.reviews ?? [])
      .map(item => item[key])
      .filter((value): value is number => value !== null && Number.isFinite(value));
  }

  private formatAverage(values: number[]): string {
    return (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1).replace('.', ',');
  }

  private numericRelation(
    reviews: ReviewSummaryEntry[],
    key: NumericRelationKey,
    label: string,
    metricPhrase: string,
    targetName: string
  ): RelationInsight {
    const paired = reviews.filter(item =>
      this.isFiniteNumber(item.rest) && this.isFiniteNumber(item[key]));
    const high = paired.filter(item => item.rest! >= REST_HIGH_MIN);
    const low = paired.filter(item => item.rest! < REST_HIGH_MIN);
    const detail = this.relationSample(paired.length, high.length, low.length, targetName);
    if (!this.hasRelationSample(paired.length, high.length, low.length)) {
      return { key, label, verdict: 'Aún es pronto', detail };
    }
    const highAverage = this.mean(high.map(item => item[key]!));
    const lowAverage = this.mean(low.map(item => item[key]!));
    if (Math.abs(highAverage - lowAverage) < MIN_NUMERIC_RELATION_GAP) {
      return { key, label, verdict: 'Sin diferencias claras', detail };
    }
    return {
      key,
      label,
      verdict: `En días de descanso alto, ${metricPhrase} fue ${this.formatNumber(highAverage)} (${this.dayCount(high.length)}); en días de descanso bajo, ${this.formatNumber(lowAverage)} (${this.dayCount(low.length)}).`,
      detail
    };
  }

  private activityRelation(reviews: ReviewSummaryEntry[]): RelationInsight {
    const accepted = ['si', 'algo'];
    const paired = reviews.filter(item =>
      this.isFiniteNumber(item.rest) && typeof item.physicalActivity === 'string' && !!item.physicalActivity.trim());
    const high = paired.filter(item => item.rest! >= REST_HIGH_MIN);
    const low = paired.filter(item => item.rest! < REST_HIGH_MIN);
    const detail = this.relationSample(paired.length, high.length, low.length, 'actividad física');
    if (!this.hasRelationSample(paired.length, high.length, low.length)) {
      return { key: 'physicalActivity', label: 'Descanso y actividad física', verdict: 'Aún es pronto', detail };
    }
    const active = (items: ReviewSummaryEntry[]) =>
      items.filter(item => accepted.includes(String(item.physicalActivity ?? '').trim().toLowerCase())).length;
    const highActive = active(high);
    const lowActive = active(low);
    const highRate = highActive / high.length;
    const lowRate = lowActive / low.length;
    if (Math.abs(highRate - lowRate) < MIN_RATE_RELATION_GAP) {
      return { key: 'physicalActivity', label: 'Descanso y actividad física', verdict: 'Sin diferencias claras', detail };
    }
    return {
      key: 'physicalActivity',
      label: 'Descanso y actividad física',
      verdict: `En días de descanso alto, hubo actividad en ${highActive} de ${this.dayCount(high.length)} (${Math.round(highRate * 100)} %); en días de descanso bajo, en ${lowActive} de ${this.dayCount(low.length)} (${Math.round(lowRate * 100)} %).`,
      detail
    };
  }

  private relationSample(pairedDays: number, highDays: number, lowDays: number, targetName: string): string {
    if (pairedDays < MIN_RELATION_DAYS) {
      return `${pairedDays} de ${MIN_RELATION_DAYS} días con descanso y ${targetName}`;
    }
    if (highDays < MIN_RELATION_GROUP_DAYS || lowDays < MIN_RELATION_GROUP_DAYS) {
      return `${pairedDays} días con ambos datos; faltan días de descanso alto o bajo`;
    }
    return `${pairedDays} días con ambos datos (descanso alto: ${highDays}, bajo: ${lowDays})`;
  }

  private hasRelationSample(pairedDays: number, highDays: number, lowDays: number): boolean {
    return pairedDays >= MIN_RELATION_DAYS
      && highDays >= MIN_RELATION_GROUP_DAYS
      && lowDays >= MIN_RELATION_GROUP_DAYS;
  }

  private isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
  }

  private mean(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  private formatNumber(value: number): string {
    return value.toFixed(1).replace('.', ',');
  }

  private dayCount(days: number): string {
    return `${days} ${days === 1 ? 'día' : 'días'}`;
  }

  private formatDate(date: string): string {
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
    }).format(new Date(`${date}T12:00:00.000Z`));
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

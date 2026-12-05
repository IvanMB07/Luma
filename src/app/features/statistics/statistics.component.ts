import { Component, computed, signal } from '@angular/core';
import { DailyReviewApiService, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';
import { NavigationComponent } from '../../shared/navigation/navigation.component';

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

  constructor(private readonly api: DailyReviewApiService) { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true); this.error.set(false);
    try {
      this.summary.set(await this.api.getReviewSummary(this.getTodayKey()));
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

  average(key: 'dayRating' | 'energy' | 'rest' | 'socialTime' | 'progress' | 'selfCare'): string {
    const values = (this.summary()?.reviews ?? []).map(item => item[key]).filter((value): value is number => value !== null);
    if (!values.length) return '—';
    return (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1).replace('.', ',');
  }

  countWhere(key: 'physicalActivity' | 'learning' | 'goals', accepted: string[]): number {
    return (this.summary()?.reviews ?? []).filter(item => accepted.includes(String(item[key] ?? '').toLowerCase())).length;
  }

  emotionSummary(): string {
    const emotions = (this.summary()?.reviews ?? []).map(item => item.emotion).filter((value): value is string => !!value);
    if (!emotions.length) return 'Aún no hay emociones registradas';
    const counts = new Map<string, number>();
    emotions.forEach(value => counts.set(value, (counts.get(value) ?? 0) + 1));
    const [emotion, count] = [...counts.entries()].sort((a,b) => b[1]-a[1])[0];
    return emotion.charAt(0).toUpperCase() + emotion.slice(1) + (count > 1 ? ` · ${count} días` : '');
  }
}

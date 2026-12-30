import { Component, computed, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { getGreeting } from '../../core/utils/greeting';
import { AnalysisResponse, DailyReviewApiService, ReviewSummaryResponse, WeeklySummaryResponse } from '../../core/services/daily-review-api.service';
import { NavigationComponent } from '../../shared/navigation/navigation.component';

type HomeState = 'loading' | 'empty' | 'reviewed' | 'error';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [NavigationComponent, RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss'
})
export class HomeComponent {
  readonly greeting = getGreeting();
  readonly dateLabel = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC'
  }).format(new Date(`${getActiveReviewDateKey()}T12:00:00Z`));
  readonly state = signal<HomeState>('loading');
  readonly username = computed(() => this.auth.user()?.username ?? '');
  readonly analysis = signal<AnalysisResponse | null>(null);
  readonly summary = signal<ReviewSummaryResponse | null>(null);
  readonly weeklySummary = signal<WeeklySummaryResponse | null>(null);
  readonly weeklySummaryLoadError = signal(false);
  readonly weeklyNarrative = computed(() => this.weeklySummary()?.content ?? null);
  readonly weeklyRecommendation = computed(() => this.weeklySummary()?.recommendation ?? null);
  readonly weeklySummaryStatus = computed(() => this.weeklySummary()?.status ?? 'pending');
  readonly weeklySummaryIsCurrent = computed(() => this.weeklySummary()?.isCurrent ?? false);
  readonly weeklyIsEarly = computed(() => {
    const summary = this.weeklySummary();
    return summary?.status === 'insufficient_data' ||
      (typeof summary?.daysRecorded === 'number' && summary.daysRecorded < (summary.minDays ?? 3));
  });
  readonly dismissingWeeklyRecommendation = signal(false);
  readonly reviewedDays = computed(() => this.summary()?.reviews.length ?? 0);
  readonly isReviewed = computed(() => this.state() === 'reviewed');

  constructor(
    private readonly auth: AuthService,
    private readonly reviewApi: DailyReviewApiService,
    private readonly router: Router
  ) {
    void this.loadToday();
  }

  async loadToday(): Promise<void> {
    this.state.set('loading');
    this.weeklySummaryLoadError.set(false);

    const date = getActiveReviewDateKey();
    void this.loadWeeklySummary(date);

    try {
      const [review, summary] = await Promise.all([
        this.reviewApi.getTodayReview(date),
        this.reviewApi.getReviewSummary(date)
      ]);
      this.summary.set(summary);

      if (!review) {
        this.analysis.set(null);
        this.state.set('empty');
        return;
      }

      const analysis = await this.reviewApi.getAnalysis(review.analysisId);
      this.analysis.set(analysis);
      this.state.set('reviewed');
    } catch {
      this.state.set('error');
    }
  }

  weekdayLetter(index: number): string {
    const date = new Date((this.summary()?.from ?? getActiveReviewDateKey()) + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + index);
    return new Intl.DateTimeFormat('es-ES', { weekday: 'narrow', timeZone: 'UTC' }).format(date);
  }

  dateAtWeekIndex(index: number): string {
    const date = new Date((this.summary()?.from ?? getActiveReviewDateKey()) + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  }

  hasReviewAt(index: number): boolean {
    return (this.summary()?.reviews ?? []).some(review => review.date === this.dateAtWeekIndex(index));
  }

  private async loadWeeklySummary(date: string): Promise<void> {
    try {
      const weeklySummary = await this.reviewApi.getWeeklySummary(date);
      this.weeklySummary.set(weeklySummary);

      if (weeklySummary.status === 'pending' || weeklySummary.status === 'generating') {
        await this.waitForWeeklySummary(date);
      }
    } catch {
      this.weeklySummaryLoadError.set(true);
    }
  }

  private async waitForWeeklySummary(date: string): Promise<void> {
    const delays = [1000, 2000, 4000, 8000, 12000];

    for (const delay of delays) {
      await new Promise(resolve => setTimeout(resolve, delay));
      try {
        const contextHash = this.weeklySummary()?.contextHash ?? null;
        const updated = await this.reviewApi.getWeeklySummaryStatus(date, contextHash);
        this.weeklySummary.set(updated);
        if (updated.status !== 'pending' && updated.status !== 'generating') return;
      } catch {
        this.weeklySummaryLoadError.set(true);
        return;
      }
    }
  }

  async dismissWeeklyRecommendation(): Promise<void> {
    const current = this.weeklySummary();
    if (!current?.recommendation || this.dismissingWeeklyRecommendation()) return;
    this.dismissingWeeklyRecommendation.set(true);
    try {
      const result = await this.reviewApi.dismissWeeklyRecommendation(getActiveReviewDateKey());
      if (result.dismissed) this.weeklySummary.set({ ...current, recommendation: null });
    } catch {
      // Si falla la petición, la recomendación sigue visible para reintentar.
    } finally {
      this.dismissingWeeklyRecommendation.set(false);
    }
  }

  startReview(): void {
    void this.router.navigateByUrl('/review');
  }

  openAnalysis(): void {
    const analysisId = this.analysis()?.id;
    if (analysisId) void this.router.navigate(['/review'], { queryParams: { analysisId } });
    else void this.router.navigateByUrl('/history');
  }

}

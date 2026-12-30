import { Component, computed, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { getGreeting } from '../../core/utils/greeting';
import { clearReviewDraft, hasMeaningfulReviewDraft, readReviewDraft } from '../../core/utils/review-draft';
import { AnalysisResponse, DailyReviewApiService, ReviewSummaryResponse, WeeklySummaryResponse } from '../../core/services/daily-review-api.service';
import { NavigationComponent, ReviewOrbState } from '../../shared/navigation/navigation.component';

type HomeState = 'loading' | 'empty' | 'draft' | 'reviewed' | 'error';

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
  readonly analysisLoadFailed = signal(false);
  readonly existingAnalysisId = signal<string | null>(null);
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
  readonly orbState = computed<ReviewOrbState>(() => {
    if (this.state() === 'reviewed') return 'done';
    if (this.state() === 'draft') return 'draft';
    return 'pending';
  });
  private loadRequestId = 0;

  constructor(
    private readonly auth: AuthService,
    private readonly reviewApi: DailyReviewApiService,
    private readonly router: Router
  ) {
    void this.loadToday();
  }

  async loadToday(): Promise<void> {
    const requestId = ++this.loadRequestId;
    this.state.set('loading');
    this.analysisLoadFailed.set(false);
    this.weeklySummaryLoadError.set(false);

    const date = getActiveReviewDateKey();
    void this.loadWeeklySummary(date);
    void this.loadSummary(date, requestId);

    try {
      const review = await this.reviewApi.getTodayReview(date);
      if (requestId !== this.loadRequestId) return;

      if (!review) {
        this.analysis.set(null);
        this.existingAnalysisId.set(null);
        this.state.set(hasMeaningfulReviewDraft(readReviewDraft(date)) ? 'draft' : 'empty');
        return;
      }

      this.existingAnalysisId.set(review.analysisId);
      if (readReviewDraft(date)) clearReviewDraft();
      this.state.set('reviewed');
      try {
        const analysis = await this.reviewApi.getAnalysis(review.analysisId);
        if (requestId !== this.loadRequestId) return;
        this.analysis.set(analysis);
      } catch {
        if (requestId !== this.loadRequestId) return;
        this.analysis.set(null);
        this.analysisLoadFailed.set(true);
      }
    } catch {
      if (requestId === this.loadRequestId) this.state.set('error');
    }
  }

  private async loadSummary(date: string, requestId: number): Promise<void> {
    try {
      const summary = await this.reviewApi.getReviewSummary(date);
      if (requestId === this.loadRequestId) this.summary.set(summary);
    } catch {
      // The weekly dots are auxiliary; the daily card stays usable without them.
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

  continueReview(): void {
    void this.router.navigateByUrl('/review');
  }

  openAnalysis(): void {
    const analysisId = this.analysis()?.id ?? this.existingAnalysisId();
    if (analysisId) void this.router.navigate(['/review'], { queryParams: { analysisId } });
    else void this.router.navigateByUrl('/history');
  }

}

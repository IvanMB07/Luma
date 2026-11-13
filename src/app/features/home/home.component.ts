import { Component, computed, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AnalysisResponse, DailyReviewApiService, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';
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
  readonly greeting = (() => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Buenos días' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';
  })();
  readonly dateLabel = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long'
  }).format(new Date());
  readonly state = signal<HomeState>('loading');
  readonly username = computed(() => this.auth.user()?.username ?? '');
  readonly analysis = signal<AnalysisResponse | null>(null);
  readonly summary = signal<ReviewSummaryResponse | null>(null);
  readonly weeklyNarrative = computed(() => this.summary()?.weeklySummary.content ?? null);
  readonly weeklySummaryStatus = computed(() => this.summary()?.weeklySummary.status ?? 'pending');
  readonly weeklySummaryIsCurrent = computed(() => this.summary()?.weeklySummary.isCurrent ?? false);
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
    try {
      const date = this.todayKey();
      const [review, summary] = await Promise.all([this.reviewApi.getTodayReview(date), this.reviewApi.getReviewSummary(date)]);
      this.summary.set(summary);
      if (summary.weeklySummary.status === 'pending' || summary.weeklySummary.status === 'generating') {
        await this.waitForWeeklySummary(date);
      }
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
    const date = new Date((this.summary()?.from ?? this.todayKey()) + 'T12:00:00');
    date.setDate(date.getDate() + index);
    return new Intl.DateTimeFormat('es-ES', { weekday: 'narrow' }).format(date);
  }

  dateAtWeekIndex(index: number): string {
    const date = new Date((this.summary()?.from ?? this.todayKey()) + 'T12:00:00');
    date.setDate(date.getDate() + index);
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }

  hasReviewAt(index: number): boolean {
    return (this.summary()?.reviews ?? []).some(review => review.date === this.dateAtWeekIndex(index));
  }

  private async waitForWeeklySummary(date: string): Promise<void> {
    for (let attempt = 0; attempt < 12; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      try {
        const updated = await this.reviewApi.getReviewSummary(date);
        this.summary.set(updated);
        if (updated.weeklySummary.status !== 'pending' && updated.weeklySummary.status !== 'generating') return;
      } catch {
        return;
      }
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

  private todayKey(): string {
    return this.localDateKey(new Date());
  }

  private localDateKey(date: Date): string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }
}

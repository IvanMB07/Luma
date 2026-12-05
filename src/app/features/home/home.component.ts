import { Component, computed, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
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
  private readonly appTimeZone = 'Europe/Madrid';
  private readonly now = new Date();
  readonly greeting = (() => {
    const hour = Number(new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: this.appTimeZone
    }).format(this.now));
    return hour < 12 ? 'Buenos días' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';
  })();
  readonly dateLabel = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC'
  }).format(new Date(`${this.todayKey()}T12:00:00Z`));
  readonly state = signal<HomeState>('loading');
  readonly username = computed(() => this.auth.user()?.username ?? '');
  readonly analysis = signal<AnalysisResponse | null>(null);
  readonly summary = signal<ReviewSummaryResponse | null>(null);
  readonly weeklySummary = signal<WeeklySummaryResponse | null>(null);
  readonly weeklySummaryLoadError = signal(false);
  readonly weeklyNarrative = computed(() => this.weeklySummary()?.content ?? null);
  readonly weeklySummaryStatus = computed(() => this.weeklySummary()?.status ?? 'pending');
  readonly weeklySummaryIsCurrent = computed(() => this.weeklySummary()?.isCurrent ?? false);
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

    const date = this.todayKey();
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
    const date = new Date((this.summary()?.from ?? this.todayKey()) + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + index);
    return new Intl.DateTimeFormat('es-ES', { weekday: 'narrow', timeZone: 'UTC' }).format(date);
  }

  dateAtWeekIndex(index: number): string {
    const date = new Date((this.summary()?.from ?? this.todayKey()) + 'T12:00:00Z');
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
    for (let attempt = 0; attempt < 12; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      try {
        const updated = await this.reviewApi.getWeeklySummary(date);
        this.weeklySummary.set(updated);
        if (updated.status !== 'pending' && updated.status !== 'generating') return;
      } catch {
        this.weeklySummaryLoadError.set(true);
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
    // Keep the home screen aligned with the questionnaire: before 06:00 in Madrid,
    // the active review date is the previous calendar day.
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: this.appTimeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(new Date());
    const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
    const year = Number(part('year'));
    const month = Number(part('month'));
    const day = Number(part('day'));
    const hour = Number(part('hour'));
    const reviewDate = new Date(Date.UTC(year, month - 1, day - (hour < 6 ? 1 : 0)));
    return reviewDate.toISOString().slice(0, 10);
  }
}

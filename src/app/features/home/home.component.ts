import { Component, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AnalysisResponse, DailyReviewApiService, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';

type HomeState = 'loading' | 'empty' | 'reviewed' | 'error';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink],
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
  readonly analysis = signal<AnalysisResponse | null>(null);
  readonly summary = signal<ReviewSummaryResponse | null>(null);
  readonly showHistory = signal(false);
  readonly showProfile = signal(false);
  readonly averageDay = computed(() => this.average('dayRating'));
  readonly averageEnergy = computed(() => this.average('energy'));
  readonly averageRest = computed(() => this.average('rest'));
  readonly reviewedDays = computed(() => this.summary()?.reviews.length ?? 0);
  readonly isReviewed = computed(() => this.state() === 'reviewed');

  constructor(
    readonly auth: AuthService,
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

  average(key: 'dayRating' | 'energy' | 'rest'): string {
    const values = (this.summary()?.reviews ?? []).map(review => review[key]).filter((value): value is number => value !== null);
    if (!values.length) return '—';
    return (values.reduce((total, value) => total + value, 0) / values.length).toFixed(1).replace('.', ',');
  }

  dateOffset(offset: number): string {
    const date = new Date(); date.setDate(date.getDate() - offset); return this.localDateKey(date);
  }

  weekdayLetter(offset: number): string {
    const date = new Date(); date.setDate(date.getDate() - offset);
    return new Intl.DateTimeFormat('es-ES', { weekday: 'narrow' }).format(date);
  }

  toggleHistory(): void { this.showHistory.update(value => !value); this.showProfile.set(false); }
  toggleProfile(): void { this.showProfile.update(value => !value); this.showHistory.set(false); }
  closePanels(): void { this.showHistory.set(false); this.showProfile.set(false); }
  scrollToSummary(): void {
    document.getElementById('weekly-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  startReview(): void {
    void this.router.navigateByUrl('/review');
  }

  openAnalysis(): void {
    // The review screen resolves the existing daily review and opens its analysis.
    void this.router.navigateByUrl('/review');
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }

  private todayKey(): string {
    return this.localDateKey(new Date());
  }

  private localDateKey(date: Date): string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }
}

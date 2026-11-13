import { Component, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AnalysisResponse, DailyReviewApiService } from '../../core/services/daily-review-api.service';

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
      const review = await this.reviewApi.getTodayReview(date);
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

  startReview(): void {
    void this.router.navigateByUrl('/review');
  }

  openAnalysis(): void {
    // The review screen resolves the existing daily review and opens its analysis.
    void this.router.navigateByUrl('/review');
  }

  private todayKey(): string {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }
}

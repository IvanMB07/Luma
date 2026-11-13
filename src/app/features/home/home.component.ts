import { Component, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AnalysisResponse, DailyReviewApiService, ReviewSummaryResponse } from '../../core/services/daily-review-api.service';
import { NavigationComponent } from '../../shared/navigation/navigation.component';

type HomeState = 'loading' | 'empty' | 'reviewed' | 'error';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [NavigationComponent],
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
  readonly weeklyNarrative = computed(() => this.buildWeeklyNarrative());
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

  private buildWeeklyNarrative(): string {
    const reviews = this.summary()?.reviews ?? [];
    if (!reviews.length) return 'Todavía no hay días registrados esta semana. Cuando completes alguna revisión, podremos contarte cómo va evolucionando.';
    const count = reviews.length;
    const opening = count === 1
      ? 'Por ahora llevas un día registrado esta semana.'
      : `Por ahora llevas ${count} días registrados esta semana.`;
    const average = (key: 'dayRating' | 'energy' | 'rest') => {
      const values = reviews.map(item => item[key]).filter((value): value is number => value !== null);
      return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    };
    const day = average('dayRating');
    const energy = average('energy');
    const rest = average('rest');
    const observations: string[] = [];
    if (day !== null) observations.push(day >= 7.5 ? 'la valoración de tus días está siendo positiva' : day >= 5 ? 'la valoración de tus días se mantiene en un punto intermedio' : 'la valoración de estos días está siendo más baja');
    if (energy !== null) observations.push(energy >= 7 ? 'has tenido buena energía' : energy >= 5 ? 'tu energía se ha mantenido moderada' : 'tu energía ha estado algo baja');
    if (rest !== null) observations.push(rest >= 7 ? 'y el descanso también parece estar acompañando' : rest >= 5 ? 'y el descanso ha sido algo irregular' : 'y el descanso merece algo de atención');
    if (!observations.length) return opening + ' Aún no hay suficientes respuestas de escala para describir cómo está siendo la semana.';
    const joined = observations.length === 1 ? observations[0] : observations.length === 2 ? observations.join(' y ') : observations.slice(0, -1).join(', ') + ' ' + observations[observations.length - 1];
    return opening + ' ' + joined.charAt(0).toUpperCase() + joined.slice(1) + '.';
  }

  startReview(): void {
    void this.router.navigateByUrl('/review');
  }

  openAnalysis(): void { void this.router.navigateByUrl('/history'); }

  private todayKey(): string {
    return this.localDateKey(new Date());
  }

  private localDateKey(date: Date): string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }
}

import { Component, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DailyReviewApiService, ReviewHistoryEntry } from '../../core/services/daily-review-api.service';
import { NavigationComponent } from '../../shared/navigation/navigation.component';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [NavigationComponent],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss'
})
export class HistoryComponent {
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly entries = signal<ReviewHistoryEntry[]>([]);

  constructor(private readonly api: DailyReviewApiService, private readonly router: Router) {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true); this.error.set(false);
    try { this.entries.set(await this.api.getReviewHistory()); }
    catch { this.error.set(true); }
    finally { this.loading.set(false); }
  }

  formatDate(value: string): string {
    return new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value + 'T12:00:00'));
  }

  openAnalysis(id: string): void {
    void this.router.navigate(['/review'], { queryParams: { analysisId: id } });
  }
}

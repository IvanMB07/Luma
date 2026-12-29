import { Component, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  AnalysisResponse,
  DailyReviewApiService,
  ReviewCalendarEntry
} from '../../core/services/daily-review-api.service';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { NavigationComponent } from '../../shared/navigation/navigation.component';

interface CalendarDay {
  date: string;
  dayNumber: number;
  entry: ReviewCalendarEntry | null;
  isToday: boolean;
}

type CalendarCell = CalendarDay | null;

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
  readonly entries = signal<ReviewCalendarEntry[]>([]);
  readonly currentMonth = signal(this.startOfMonth(this.parseDateKey(getActiveReviewDateKey())));
  readonly selectedEntry = signal<ReviewCalendarEntry | null>(null);
  readonly selectedAnalysis = signal<AnalysisResponse | null>(null);
  readonly selectedLoading = signal(false);
  readonly selectedError = signal(false);

  private monthRequestId = 0;
  private selectionRequestId = 0;

  constructor(private readonly api: DailyReviewApiService, private readonly router: Router) {
    void this.loadMonth();
  }

  get monthLabel(): string {
    const month = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(this.currentMonth());
    const year = this.currentMonth().getFullYear();
    return `${month.charAt(0).toUpperCase()}${month.slice(1)}, ${year}`;
  }

  get savedDaysCount(): number {
    return this.entries().length;
  }

  get calendarCells(): CalendarCell[] {
    const month = this.currentMonth();
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const entriesByDate = new Map(this.entries().map(entry => [entry.reviewDate, entry]));
    const today = getActiveReviewDateKey();
    const cells: CalendarCell[] = Array.from({ length: firstWeekday }, () => null);

    for (let day = 1; day <= daysInMonth; day++) {
      const date = this.dateKey(new Date(year, monthIndex, day));
      cells.push({
        date,
        dayNumber: day,
        entry: entriesByDate.get(date) ?? null,
        isToday: date === today
      });
    }

    return cells;
  }

  async loadMonth(): Promise<void> {
    const requestId = ++this.monthRequestId;
    this.loading.set(true);
    this.error.set(false);
    this.entries.set([]);
    this.clearSelection();

    try {
      const entries = await this.api.getReviewCalendar(this.monthKey(this.currentMonth()));
      if (requestId === this.monthRequestId) this.entries.set(entries);
    } catch {
      if (requestId === this.monthRequestId) this.error.set(true);
    } finally {
      if (requestId === this.monthRequestId) this.loading.set(false);
    }
  }

  changeMonth(offset: number): void {
    const current = this.currentMonth();
    this.currentMonth.set(new Date(current.getFullYear(), current.getMonth() + offset, 1));
    void this.loadMonth();
  }

  canGoForward(): boolean {
    const current = this.currentMonth();
    const today = this.parseDateKey(getActiveReviewDateKey());
    return current.getFullYear() < today.getFullYear()
      || (current.getFullYear() === today.getFullYear() && current.getMonth() < today.getMonth());
  }

  async selectDay(entry: ReviewCalendarEntry): Promise<void> {
    const requestId = ++this.selectionRequestId;
    this.selectedEntry.set(entry);
    this.selectedAnalysis.set(null);
    this.selectedError.set(false);
    this.selectedLoading.set(true);

    try {
      const analysis = await this.api.getAnalysis(entry.analysisId);
      if (requestId === this.selectionRequestId) this.selectedAnalysis.set(analysis);
    } catch {
      if (requestId === this.selectionRequestId) this.selectedError.set(true);
    } finally {
      if (requestId === this.selectionRequestId) this.selectedLoading.set(false);
    }
  }

  clearSelection(): void {
    this.selectionRequestId++;
    this.selectedEntry.set(null);
    this.selectedAnalysis.set(null);
    this.selectedLoading.set(false);
    this.selectedError.set(false);
  }

  statusLabel(status: string): string {
    switch (status) {
      case 'completed': return 'Reflexión disponible';
      case 'insufficient_data': return 'Revisión guardada · sin reflexión';
      case 'pending':
      case 'generating': return 'Preparando tu reflexión';
      case 'error': return 'No se pudo generar la reflexión';
      default: return 'Revisión guardada';
    }
  }

  formatDate(value: string): string {
    return new Intl.DateTimeFormat('es-ES', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date(value + 'T12:00:00'));
  }

  openAnalysis(id: string): void {
    void this.router.navigate(['/review'], { queryParams: { analysisId: id } });
  }

  trackCell(index: number): number {
    return index;
  }

  private parseDateKey(key: string): Date {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private startOfMonth(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  private monthKey(date: Date): string {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
  }

  private dateKey(date: Date): string {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
      + '-' + String(date.getDate()).padStart(2, '0');
  }
}

import { Component, Input, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { DailyReviewApiService } from '../../core/services/daily-review-api.service';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { hasMeaningfulReviewDraft, readReviewDraft } from '../../core/utils/review-draft';

export type ReviewOrbState = 'pending' | 'draft' | 'done';

@Component({
  selector: 'app-navigation',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navigation.component.html',
  styleUrl: './navigation.component.scss'
})
export class NavigationComponent implements OnInit {
  @Input() orbState?: ReviewOrbState;
  private readonly fetchedState = signal<ReviewOrbState>('pending');

  constructor(private readonly reviewApi: DailyReviewApiService) {}

  get effectiveOrbState(): ReviewOrbState {
    return this.orbState ?? this.fetchedState();
  }

  get orbLabel(): string {
    if (this.effectiveOrbState === 'done') return 'Ver mi reflexión guardada';
    if (this.effectiveOrbState === 'draft') return 'Seguir la revisión donde la dejaste';
    return 'Comenzar la revisión diaria';
  }

  ngOnInit(): void {
    if (this.orbState !== undefined) return;
    const date = getActiveReviewDateKey();
    if (hasMeaningfulReviewDraft(readReviewDraft(date))) this.fetchedState.set('draft');
    if (typeof this.reviewApi.getTodayReview !== 'function') return;
    void this.reviewApi.getTodayReview(date)
      .then(review => { if (review) this.fetchedState.set('done'); })
      .catch(() => { /* La navegación sigue usable sin el estado. */ });
  }
}

import { Component, Input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

export type ReviewOrbState = 'pending' | 'draft' | 'done';

@Component({
  selector: 'app-navigation',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navigation.component.html',
  styleUrl: './navigation.component.scss'
})
export class NavigationComponent {
  @Input() orbState: ReviewOrbState = 'pending';

  get orbLabel(): string {
    if (this.orbState === 'done') return 'Ver mi reflexión guardada';
    if (this.orbState === 'draft') return 'Seguir la revisión donde la dejaste';
    return 'Comenzar la revisión diaria';
  }
}

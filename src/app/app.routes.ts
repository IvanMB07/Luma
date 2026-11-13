import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.component').then(component => component.LoginComponent)
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register.component').then(component => component.RegisterComponent)
  },
  {
    path: 'review',
    canActivate: [authGuard],
    loadComponent: () => import('./features/questionnaire/questionnaire.component')
      .then(component => component.QuestionnaireComponent)
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./features/home/home.component')
      .then(component => component.HomeComponent)
  },
  { path: '**', redirectTo: '' }
];

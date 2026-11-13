import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/questionnaire/questionnaire.component')
      .then(component => component.QuestionnaireComponent)
  },
  { path: '**', redirectTo: '' }
];

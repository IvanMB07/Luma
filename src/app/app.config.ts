import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';

import { AuthService } from './core/auth/auth.service';
import { routes } from './app.routes';

function registerLumaServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') return;
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
    // The app remains usable when service-worker registration is unavailable.
  });
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(() => registerLumaServiceWorker()),
    provideHttpClient(),
    provideRouter(routes),
    provideAppInitializer(() => inject(AuthService).initialize())
  ]
};

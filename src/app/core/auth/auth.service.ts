import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthUser } from './auth-user.model';

interface AuthResponse { user: AuthUser; }
interface ApiError { error?: string; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<AuthUser | null>(null);
  readonly initialized = signal(false);
  readonly busy = signal(false);
  private lastSessionRefreshAt = 0;

  constructor(private readonly http: HttpClient) {
    window.addEventListener('focus', () => void this.refreshSessionIfNeeded());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.refreshSessionIfNeeded();
    });
  }

  private async refreshSessionIfNeeded(): Promise<void> {
    if (!this.user() || Date.now() - this.lastSessionRefreshAt < 60 * 60 * 1000) return;
    try {
      const response = await firstValueFrom(
        this.http.get<AuthResponse>('/api/auth/me', { withCredentials: true })
      );
      this.user.set(response.user);
      this.lastSessionRefreshAt = Date.now();
    } catch {
      this.user.set(null);
    }
  }

  async initialize(): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.http.get<AuthResponse>('/api/auth/me', { withCredentials: true })
      );
      this.user.set(response.user);
      this.lastSessionRefreshAt = Date.now();
    } catch {
      this.user.set(null);
    } finally {
      this.initialized.set(true);
    }
  }

  async login(username: string, password: string): Promise<void> {
    const response = await firstValueFrom(
      this.http.post<AuthResponse>('/api/auth/login', { username, password }, { withCredentials: true })
    );
    this.user.set(response.user);
    this.lastSessionRefreshAt = Date.now();
  }

  async register(username: string, password: string): Promise<void> {
    const response = await firstValueFrom(
      this.http.post<AuthResponse>('/api/auth/register', { username, password }, { withCredentials: true })
    );
    this.user.set(response.user);
    this.lastSessionRefreshAt = Date.now();
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/auth/password', { currentPassword, newPassword }, { withCredentials: true })
    );
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', {}, { withCredentials: true }));
    } finally {
      this.user.set(null);
      this.lastSessionRefreshAt = 0;
    }
  }

  errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as ApiError | null;
      if (typeof body?.error === 'string') return body.error;
      if (error.status === 0) return 'No se ha podido conectar con Luma. Comprueba que el backend esté iniciado.';
      if (error.status >= 500) return 'Ha ocurrido un error en el servidor. Inténtalo de nuevo.';
    }
    return 'No se ha podido completar la operación. Inténtalo de nuevo.';
  }
}

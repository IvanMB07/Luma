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

  constructor(private readonly http: HttpClient) {}

  async initialize(): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.http.get<AuthResponse>('/api/auth/me', { withCredentials: true })
      );
      this.user.set(response.user);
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
  }

  async register(username: string, password: string): Promise<void> {
    const response = await firstValueFrom(
      this.http.post<AuthResponse>('/api/auth/register', { username, password }, { withCredentials: true })
    );
    this.user.set(response.user);
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', {}, { withCredentials: true }));
    } finally {
      this.user.set(null);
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

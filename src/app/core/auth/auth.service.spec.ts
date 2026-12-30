import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  const user = { id: 'user-1', username: 'ivan' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('initializes the session from the backend and marks initialization complete', async () => {
    const initialized = service.initialize();
    const request = http.expectOne('/api/auth/me');

    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ user });

    await initialized;
    expect(service.user()).toEqual(user);
    expect(service.initialized()).toBe(true);
  });

  it('treats a missing or expired session as unauthenticated without blocking initialization', async () => {
    const initialized = service.initialize();
    http.expectOne('/api/auth/me').flush(
      { error: 'No hay una sesión activa.' }, { status: 401, statusText: 'Unauthorized' }
    );

    await initialized;
    expect(service.user()).toBeNull();
    expect(service.initialized()).toBe(true);
  });

  it('sets the authenticated user after login', async () => {
    const login = service.login('ivan', 'a sufficiently long password');
    const request = http.expectOne('/api/auth/login');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ username: 'ivan', password: 'a sufficiently long password' });
    expect(request.request.withCredentials).toBe(true);
    request.flush({ user });

    await login;
    expect(service.user()).toEqual(user);
  });

  it('sets the authenticated user after registration', async () => {
    const registration = service.register('new_user', 'a sufficiently long password');
    const request = http.expectOne('/api/auth/register');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ username: 'new_user', password: 'a sufficiently long password' });
    request.flush({ user: { id: 'user-2', username: 'new_user' } });

    await registration;
    expect(service.user()).toEqual({ id: 'user-2', username: 'new_user' });
  });

  it('changes the password with the current and new password', async () => {
    const change = service.changePassword('current password', 'a sufficiently long password');
    const request = http.expectOne('/api/auth/password');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      currentPassword: 'current password',
      newPassword: 'a sufficiently long password'
    });
    expect(request.request.withCredentials).toBe(true);
    request.flush({ message: 'Contraseña actualizada.' });

    await change;
  });

  it('clears local authentication state after logout succeeds', async () => {
    service.user.set(user);
    const logout = service.logout();
    const request = http.expectOne('/api/auth/logout');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({});
    expect(request.request.withCredentials).toBe(true);
    request.flush({ message: 'Sesión cerrada.' });

    await logout;
    expect(service.user()).toBeNull();
  });

  it('clears local authentication state even if the logout request fails', async () => {
    service.user.set(user);
    const logout = service.logout();
    http.expectOne('/api/auth/logout').flush(
      { error: 'Server error' }, { status: 500, statusText: 'Server Error' }
    );

    await expect(logout).rejects.toBeTruthy();
    expect(service.user()).toBeNull();
  });

  it('maps API, connectivity and server errors to useful messages', () => {
    expect(service.errorMessage(new HttpErrorResponse({
      status: 400, error: { error: 'Datos inválidos.' }
    }))).toBe('Datos inválidos.');

    expect(service.errorMessage(new HttpErrorResponse({ status: 0 })))
      .toContain('Comprueba que el backend esté iniciado.');

    expect(service.errorMessage(new HttpErrorResponse({ status: 503 })))
      .toContain('error en el servidor');

    expect(service.errorMessage(new Error('unexpected')))
      .toBe('No se ha podido completar la operación. Inténtalo de nuevo.');
  });
});

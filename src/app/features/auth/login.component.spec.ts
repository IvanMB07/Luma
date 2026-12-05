import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let auth: { login: ReturnType<typeof vi.fn>; errorMessage: ReturnType<typeof vi.fn> };
  let router: { navigateByUrl: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    auth = {
      login: vi.fn().mockResolvedValue(undefined),
      errorMessage: vi.fn().mockReturnValue('No se ha podido iniciar sesión.')
    };
    router = { navigateByUrl: vi.fn().mockResolvedValue(true) };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { params: {}, queryParams: {}, queryParamMap: { get: () => null }, fragment: null } } },
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router }
      ]
    }).compileComponents();
  });

  it('starts with an invalid form and does not call authentication', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;

    await component.submit();

    expect(component.form.invalid).toBe(true);
    expect(auth.login).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('validates username length and allowed characters', () => {
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    const username = component.form.controls['username'];

    username.setValue('ab');
    expect(username.invalid).toBe(true);
    username.setValue('invalid username');
    expect(username.invalid).toBe(true);
    username.setValue('valid.user_1');
    expect(username.valid).toBe(true);
  });

  it('logs in and navigates home after a valid submission', async () => {
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    component.form.setValue({ username: 'ivan', password: 'password' });

    await component.submit();

    expect(auth.login).toHaveBeenCalledTimes(1);
    expect(auth.login).toHaveBeenCalledWith('ivan', 'password');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
    expect(component.submitting()).toBe(false);
    expect(component.error()).toBe('');
  });

  it('shows the service error and does not navigate when login fails', async () => {
    auth.login.mockRejectedValue(new Error('unauthorized'));
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    component.form.setValue({ username: 'ivan', password: 'wrong-password' });

    await component.submit();

    expect(auth.errorMessage).toHaveBeenCalled();
    expect(component.error()).toBe('No se ha podido iniciar sesión.');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(component.submitting()).toBe(false);
  });

  it('prevents duplicate submissions while a login is in progress', async () => {
    let resolveLogin!: () => void;
    auth.login.mockReturnValue(new Promise<void>(resolve => { resolveLogin = resolve; }));
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    component.form.setValue({ username: 'ivan', password: 'password' });

    const first = component.submit();
    await component.submit();
    expect(auth.login).toHaveBeenCalledOnce();

    resolveLogin();
    await first;
    expect(component.submitting()).toBe(false);
  });

  it('toggles password visibility', () => {
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    expect(component.passwordVisible()).toBe(false);
    component.togglePasswordVisibility();
    expect(component.passwordVisible()).toBe(true);
    component.togglePasswordVisibility();
    expect(component.passwordVisible()).toBe(false);
  });
});

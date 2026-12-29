import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let auth: { register: ReturnType<typeof vi.fn>; errorMessage: ReturnType<typeof vi.fn> };
  let router: Router;

  beforeEach(async () => {
    auth = {
      register: vi.fn().mockResolvedValue(undefined),
      errorMessage: vi.fn().mockReturnValue('No se ha podido crear la cuenta.')
    };

    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        provideRouter([])
      ]
    }).compileComponents();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('requires a valid username and a password of at least 12 characters', () => {
    const component = TestBed.createComponent(RegisterComponent).componentInstance;

    component.form.setValue({
      username: 'iv',
      password: 'short',
      confirmPassword: 'short'
    });
    expect(component.form.invalid).toBe(true);

    component.form.setValue({
      username: 'valid_user',
      password: 'long-enough-password',
      confirmPassword: 'long-enough-password'
    });
    expect(component.form.valid).toBe(true);
  });

  it('rejects mismatched passwords without calling the API', async () => {
    const component = TestBed.createComponent(RegisterComponent).componentInstance;
    component.form.setValue({
      username: 'ivan',
      password: 'long-enough-password',
      confirmPassword: 'different-password'
    });

    await component.submit();

    expect(component.error()).toBe('Las contraseñas no coinciden.');
    expect(auth.register).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('registers a valid account and navigates home', async () => {
    const component = TestBed.createComponent(RegisterComponent).componentInstance;
    component.form.setValue({
      username: 'ivan',
      password: 'long-enough-password',
      confirmPassword: 'long-enough-password'
    });

    await component.submit();

    expect(auth.register).toHaveBeenCalledTimes(1);
    expect(auth.register).toHaveBeenCalledWith('ivan', 'long-enough-password');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
    expect(component.submitting()).toBe(false);
    expect(component.error()).toBe('');
  });

  it('shows API errors and keeps the user on the registration form', async () => {
    auth.register.mockRejectedValue(new Error('registration failed'));
    const component = TestBed.createComponent(RegisterComponent).componentInstance;
    component.form.setValue({
      username: 'ivan',
      password: 'long-enough-password',
      confirmPassword: 'long-enough-password'
    });

    await component.submit();

    expect(component.error()).toBe('No se ha podido crear la cuenta.');
    expect(auth.errorMessage).toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(component.submitting()).toBe(false);
  });

  it('does not submit invalid forms and toggles both password fields independently', async () => {
    const component = TestBed.createComponent(RegisterComponent).componentInstance;
    await component.submit();

    expect(auth.register).not.toHaveBeenCalled();
    expect(component.passwordVisible()).toBe(false);
    expect(component.confirmPasswordVisible()).toBe(false);

    component.togglePasswordVisibility();
    expect(component.passwordVisible()).toBe(true);
    expect(component.confirmPasswordVisible()).toBe(false);
    component.toggleConfirmPasswordVisibility();
    expect(component.confirmPasswordVisible()).toBe(true);
  });

  it('explains Luma and its privacy terms and shows the password hint', () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Unos minutos cada noche para cerrar el día y ordenarlo, con una mirada de la IA al final.');
    expect(text).toContain('Tu diario es tuyo: tus revisiones se guardan en tu cuenta para tu historial y tus estadísticas, y una IA de Cloudflare las procesa para generar tu análisis. Luma no usa publicidad ni analítica.');
    expect(fixture.nativeElement.querySelector('#password').getAttribute('placeholder')).toBe('Mínimo 12 caracteres');
  });
});

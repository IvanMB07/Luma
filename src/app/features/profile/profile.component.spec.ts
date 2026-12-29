import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { NotificationApiService } from '../../core/services/notification-api.service';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent', () => {
  let auth: {
    user: WritableSignal<{ id: string; username: string } | null>;
    changePassword: ReturnType<typeof vi.fn>;
    errorMessage: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };
  let notifications: { getSettings: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false })
    });
    auth = {
      user: signal({ id: 'user-1', username: 'ivan' }),
      changePassword: vi.fn().mockResolvedValue(undefined),
      errorMessage: vi.fn().mockReturnValue('La contraseña actual no es correcta.'),
      logout: vi.fn().mockResolvedValue(undefined)
    };
    notifications = {
      getSettings: vi.fn().mockResolvedValue({ enabled: false, time: '21:30', timezone: 'Europe/Madrid' })
    };

    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: NotificationApiService, useValue: notifications },
        provideRouter([])
      ]
    }).compileComponents();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  it('shows an API error in the password form without clearing the fields', async () => {
    auth.changePassword.mockRejectedValue(new Error('current password incorrect'));
    const fixture = TestBed.createComponent(ProfileComponent);
    const component = fixture.componentInstance;
    component.passwordForm.setValue({
      currentPassword: 'wrong current password',
      newPassword: 'a sufficiently long password',
      confirmPassword: 'a sufficiently long password'
    });

    await component.changePassword();
    fixture.detectChanges();

    expect(auth.changePassword).toHaveBeenCalledWith('wrong current password', 'a sufficiently long password');
    expect(component.passwordError()).toBe('La contraseña actual no es correcta.');
    expect(component.passwordMessage()).toBe('');
    expect(fixture.nativeElement.textContent).toContain('La contraseña actual no es correcta.');
  });

  it('shows a success message and clears the form after changing the password', async () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    const component = fixture.componentInstance;
    component.passwordForm.setValue({
      currentPassword: 'current password',
      newPassword: 'a sufficiently long password',
      confirmPassword: 'a sufficiently long password'
    });

    await component.changePassword();
    fixture.detectChanges();

    expect(auth.changePassword).toHaveBeenCalledWith('current password', 'a sufficiently long password');
    expect(component.passwordMessage()).toBe('Contraseña actualizada correctamente.');
    expect(component.passwordError()).toBe('');
    expect(component.passwordForm.getRawValue()).toEqual({
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    });
    expect(fixture.nativeElement.textContent).toContain('Contraseña actualizada correctamente.');
  });

  it('rejects mismatched and too-short new passwords without calling the API', async () => {
    const component = TestBed.createComponent(ProfileComponent).componentInstance;

    component.passwordForm.setValue({
      currentPassword: 'current password',
      newPassword: 'short',
      confirmPassword: 'short'
    });
    await component.changePassword();
    expect(component.passwordError()).toBe('La contraseña nueva debe tener entre 12 y 128 caracteres.');

    component.passwordForm.setValue({
      currentPassword: 'current password',
      newPassword: 'a sufficiently long password',
      confirmPassword: 'a different long password'
    });
    await component.changePassword();
    expect(component.passwordError()).toBe('Las contraseñas nuevas no coinciden.');

    expect(auth.changePassword).not.toHaveBeenCalled();
  });
});

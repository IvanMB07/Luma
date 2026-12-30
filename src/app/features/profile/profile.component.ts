import { Component, OnInit, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { NotificationApiService, NotificationSettings } from '../../core/services/notification-api.service';
import { NavigationComponent } from '../../shared/navigation/navigation.component';

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

function encodeBase64Url(value: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(value))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [NavigationComponent, ReactiveFormsModule],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss'
})
export class ProfileComponent implements OnInit {
  readonly settings = signal<NotificationSettings>({
    enabled: false, time: '21:30', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid'
  });
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly supported = signal(false);
  readonly installed = signal(false);
  readonly permission = signal<NotificationPermission>('default');
  readonly message = signal('');
  readonly error = signal('');
  readonly passwordSubmitting = signal(false);
  readonly passwordMessage = signal('');
  readonly passwordError = signal('');
  readonly passwordForm: FormGroup;

  constructor(
    readonly auth: AuthService,
    private readonly router: Router,
    private readonly notifications: NotificationApiService,
    private readonly formBuilder: FormBuilder
  ) {
    this.passwordForm = this.formBuilder.nonNullable.group({
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
      confirmPassword: ['', [Validators.required]]
    });
  }

  async ngOnInit(): Promise<void> {
    this.supported.set('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
    this.installed.set(window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    if ('Notification' in window) this.permission.set(Notification.permission);
    try {
      const settings = await this.notifications.getSettings();
      const localTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || settings.timezone;
      const current = { ...settings, time: settings.time ?? '21:30', timezone: localTimezone };
      this.settings.set(current);
      if (localTimezone !== settings.timezone) {
        const updated = await this.notifications.saveSettings(current);
        this.settings.set(updated);
      }
      if (current.enabled && this.supported()) {
        try {
          const registration = await navigator.serviceWorker.ready;
          const subscription = await registration.pushManager.getSubscription();
          if (subscription) {
            // Reconcile the browser subscription with D1 whenever the user opens profile.
            await this.notifications.saveSubscription(subscription.toJSON());
          }
        } catch (error) {
          console.warn('[Luma] Could not reconcile push subscription', error);
        }
      }
    } catch {
      this.error.set('No se han podido cargar las preferencias de notificaciones.');
    } finally {
      this.loading.set(false);
    }
  }

  setTime(event: Event): void {
    const time = (event.target as HTMLInputElement).value;
    this.settings.update(current => ({ ...current, time }));
  }

  async saveTime(): Promise<void> {
    await this.persistSettings({ ...this.settings() });
  }

  async enableNotifications(): Promise<void> {
    if (!this.supported()) {
      this.error.set('Este navegador no ofrece las funciones necesarias para recibir notificaciones push.');
      return;
    }
    const userAgent = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS && !this.installed()) {
      this.error.set('En iPhone o iPad, añade primero Luma a la pantalla de inicio desde Safari y abre la aplicación instalada.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const permission = await Notification.requestPermission();
      this.permission.set(permission);
      if (permission !== 'granted') {
        this.error.set(permission === 'denied'
          ? 'Has bloqueado las notificaciones. Puedes cambiar el permiso desde los ajustes del navegador o del sistema.'
          : 'No se ha concedido permiso para enviar notificaciones.');
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const publicKey = await this.notifications.getPublicKey();
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeBase64Url(publicKey) as BufferSource
        });
      }
      await this.notifications.saveSubscription(subscription.toJSON());
      const saved = await this.notifications.saveSettings({ ...this.settings(), enabled: true });
      this.settings.set(saved);
      this.message.set('Recordatorio activado. Recibirás un aviso a la hora elegida.');
    } catch {
      this.error.set('No se ha podido activar el recordatorio. Comprueba la conexión e inténtalo de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }

  async disableNotifications(): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await this.notifications.removeSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      const saved = await this.notifications.saveSettings({ ...this.settings(), enabled: false });
      this.settings.set(saved);
      this.message.set('Recordatorios desactivados.');
    } catch {
      this.error.set('No se han podido desactivar los recordatorios. Inténtalo de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }

  private async persistSettings(settings: NotificationSettings): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const saved = await this.notifications.saveSettings(settings);
      this.settings.set(saved);
      this.message.set('Preferencias guardadas.');
    } catch {
      this.error.set('No se han podido guardar las preferencias.');
    } finally {
      this.saving.set(false);
    }
  }

  async changePassword(): Promise<void> {
    if (this.passwordSubmitting()) return;
    this.passwordMessage.set('');
    this.passwordError.set('');

    const { currentPassword, newPassword, confirmPassword } = this.passwordForm.getRawValue();
    if (!currentPassword) {
      this.passwordError.set('Escribe tu contraseña actual.');
      return;
    }
    if (!newPassword || newPassword.length < 12 || newPassword.length > 128) {
      this.passwordError.set('La contraseña nueva debe tener entre 12 y 128 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      this.passwordError.set('Las contraseñas nuevas no coinciden.');
      return;
    }

    this.passwordSubmitting.set(true);
    try {
      await this.auth.changePassword(currentPassword, newPassword);
      this.passwordForm.reset();
      this.passwordMessage.set('Contraseña actualizada correctamente.');
    } catch (error) {
      this.passwordError.set(this.auth.errorMessage(error));
    } finally {
      this.passwordSubmitting.set(false);
    }
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}

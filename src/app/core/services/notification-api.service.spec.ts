import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NotificationApiService } from './notification-api.service';

describe('NotificationApiService', () => {
  let service: NotificationApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(NotificationApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the persisted notification settings with credentials', async () => {
    const result = service.getSettings();
    const request = http.expectOne('/api/notifications/settings');

    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ enabled: false, time: '21:30', timezone: 'Europe/Madrid' });

    await expect(result).resolves.toEqual({
      enabled: false, time: '21:30', timezone: 'Europe/Madrid'
    });
  });

  it('saves settings without changing the server response', async () => {
    const settings = { enabled: true, time: '08:15', timezone: 'Europe/Madrid' };
    const result = service.saveSettings(settings);
    const request = http.expectOne('/api/notifications/settings');

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(settings);
    expect(request.request.withCredentials).toBe(true);
    request.flush(settings);

    await expect(result).resolves.toEqual(settings);
  });

  it('returns the public VAPID key from the API response', async () => {
    const result = service.getPublicKey();
    const request = http.expectOne('/api/notifications/public-key');

    expect(request.request.method).toBe('GET');
    request.flush({ publicKey: 'test-public-key' });

    await expect(result).resolves.toBe('test-public-key');
  });

  it('registers a push subscription with the backend', async () => {
    const subscription = {
      endpoint: 'https://push.example.test/subscription/1',
      keys: { p256dh: 'public-key', auth: 'auth-secret' }
    } as PushSubscriptionJSON;
    const result = service.saveSubscription(subscription);
    const request = http.expectOne('/api/notifications/subscriptions');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(subscription);
    expect(request.request.withCredentials).toBe(true);
    request.flush({ success: true });

    await expect(result).resolves.toBeUndefined();
  });

  it('removes only the subscription endpoint supplied by the caller', async () => {
    const endpoint = 'https://push.example.test/subscription/1';
    const result = service.removeSubscription(endpoint);
    const request = http.expectOne('/api/notifications/subscriptions');

    expect(request.request.method).toBe('DELETE');
    expect(request.request.body).toEqual({ endpoint });
    expect(request.request.withCredentials).toBe(true);
    request.flush({ success: true });

    await expect(result).resolves.toBeUndefined();
  });

  it('propagates subscription and settings failures', async () => {
    const settings = service.getSettings();
    http.expectOne('/api/notifications/settings').flush(
      { error: 'No hay una sesión activa.' }, { status: 401, statusText: 'Unauthorized' }
    );
    await expect(settings).rejects.toMatchObject({ status: 401 });
  });
});

import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface NotificationSettings {
  enabled: boolean;
  time: string | null;
  timezone: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationApiService {
  constructor(private readonly http: HttpClient) {}

  getSettings(): Promise<NotificationSettings> {
    return firstValueFrom(this.http.get<NotificationSettings>('/api/notifications/settings', { withCredentials: true }));
  }

  saveSettings(settings: NotificationSettings): Promise<NotificationSettings> {
    return firstValueFrom(this.http.put<NotificationSettings>('/api/notifications/settings', settings, { withCredentials: true }));
  }

  getPublicKey(): Promise<string> {
    return firstValueFrom(this.http.get<{ publicKey: string }>('/api/notifications/public-key', { withCredentials: true }))
      .then(response => response.publicKey);
  }

  saveSubscription(subscription: PushSubscriptionJSON): Promise<void> {
    return firstValueFrom(this.http.post('/api/notifications/subscriptions', subscription, { withCredentials: true })).then(() => undefined);
  }

  removeSubscription(endpoint: string): Promise<void> {
    return firstValueFrom(this.http.request('delete', '/api/notifications/subscriptions', {
      body: { endpoint }, withCredentials: true
    })).then(() => undefined);
  }
}

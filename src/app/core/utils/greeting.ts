const GREETING_TIME_ZONE = 'Europe/Madrid';

/**
 * Returns the time-of-day greeting in Madrid.
 * Night: 21:00–08:00, morning: 08:00–14:00, afternoon: 14:00–21:00.
 */
export function getGreeting(now: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: GREETING_TIME_ZONE
  }).format(now));

  if (hour < 8 || hour >= 21) return 'Buenas noches';
  if (hour < 14) return 'Buenos días';
  return 'Buenas tardes';
}

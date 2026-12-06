const REVIEW_TIME_ZONE = 'Europe/Madrid';
const REVIEW_DAY_CUTOFF_HOUR = 6;

/**
 * Returns the active review date in Madrid.
 * Reviews before 06:00 belong to the previous calendar day.
 */
export function getActiveReviewDateKey(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: REVIEW_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now);

  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  const year = Number(part('year'));
  const month = Number(part('month'));
  const day = Number(part('day'));
  const hour = Number(part('hour'));
  const reviewDate = new Date(Date.UTC(
    year,
    month - 1,
    day - (hour < REVIEW_DAY_CUTOFF_HOUR ? 1 : 0)
  ));

  return reviewDate.toISOString().slice(0, 10);
}

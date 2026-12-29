import { describe, expect, it } from 'vitest';
import { getGreeting } from './greeting';

// Madrid in December is UTC+1.
describe('getGreeting', () => {
  it('returns Buenas noches at 07:59', () => {
    expect(getGreeting(new Date('2026-12-29T06:59:00.000Z'))).toBe('Buenas noches');
  });

  it('returns Buenos días at 08:00', () => {
    expect(getGreeting(new Date('2026-12-29T07:00:00.000Z'))).toBe('Buenos días');
  });

  it('returns Buenos días at 13:59', () => {
    expect(getGreeting(new Date('2026-12-29T12:59:00.000Z'))).toBe('Buenos días');
  });

  it('returns Buenas tardes at 14:00', () => {
    expect(getGreeting(new Date('2026-12-29T13:00:00.000Z'))).toBe('Buenas tardes');
  });

  it('returns Buenas tardes at 20:59', () => {
    expect(getGreeting(new Date('2026-12-29T19:59:00.000Z'))).toBe('Buenas tardes');
  });

  it('returns Buenas noches at 21:00', () => {
    expect(getGreeting(new Date('2026-12-29T20:00:00.000Z'))).toBe('Buenas noches');
  });
});

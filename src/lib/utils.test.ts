import { describe, expect, it } from 'vitest';
import {
  extractJoinCode,
  formatDateTimeShort,
  formatDuration,
  plusDaysIso,
  toLocalDatetimeInput,
  todayIso,
} from './date-utils';
import { generateJoinCode, isUuid, sanitizeMember } from './trip-server';

describe('Date, Formatting & Server Utility Helpers', () => {
  it('extracts normalized join codes from raw codes and invite URLs', () => {
    expect(extractJoinCode('demo-7k4m')).toBe('DEMO-7K4M');
    expect(extractJoinCode('https://tripsplit.vercel.app/join/raja-4x9k')).toBe(
      'RAJA-4X9K'
    );
    expect(extractJoinCode('  trip-ab12  ')).toBe('TRIP-AB12');
  });

  it('formats durations and timestamps cleanly', () => {
    expect(formatDuration(null)).toBe('');
    expect(formatDuration(0)).toBe('');
    expect(formatDuration(45)).toBe('45m');
    expect(formatDuration(150)).toBe('2h 30m');
    expect(formatDuration(2790)).toBe('1d 22h 30m');

    expect(formatDateTimeShort(null)).toBe('—');
    expect(formatDateTimeShort('invalid-date')).toBe('invalid-date');
    expect(toLocalDatetimeInput(null)).toBe('');
    expect(toLocalDatetimeInput('2026-12-01T10:30:00.000Z')).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
    );
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(plusDaysIso(5) >= todayIso()).toBe(true);
  });

  it('validates UUIDs, generates uppercase join codes, and strips session_token', () => {
    expect(isUuid('11111111-1111-4111-8111-111111111111')).toBe(true);
    expect(isUuid('DEMO-7K4M')).toBe(false);

    const code = generateJoinCode('Rajasthan Trip');
    expect(code).toMatch(/^RAJA-[A-Z0-9]{4}$/);

    const sanitized = sanitizeMember({
      id: '11111111-1111-4111-8111-111111111111',
      trip_id: '22222222-2222-4222-8222-222222222222',
      name: 'Aman',
      role: 'admin',
      status: 'active',
      joined_at: '2026-12-01T00:00:00Z',
      left_at: null,
      created_at: '2026-12-01T00:00:00Z',
      session_token: 'super-secret-token',
    });

    expect(sanitized.name).toBe('Aman');
    expect('session_token' in sanitized).toBe(false);
  });
});

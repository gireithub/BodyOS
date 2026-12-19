import type { ISO, LocalDate, Unit } from '../types/models';

export const SEED_UPDATED_AT: ISO = '1970-01-01T00:00:00.000Z';
export const SEED_UPDATED_BY = 'seed';

export function nextHlc(nowMs: number = Date.now(), maxSeenIso?: ISO): ISO {
  const seenMs = maxSeenIso && maxSeenIso !== SEED_UPDATED_AT ? Date.parse(maxSeenIso) : 0;
  const validSeen = Number.isFinite(seenMs) ? seenMs : 0;
  const nextMs = Math.max(nowMs, validSeen + 1);
  return new Date(nextMs).toISOString();
}

export function observeHlc(remoteIso: ISO, currentMaxIso?: ISO): ISO | undefined {
  if (!remoteIso || remoteIso === SEED_UPDATED_AT) {
    return currentMaxIso;
  }
  const remoteMs = Date.parse(remoteIso);
  if (!Number.isFinite(remoteMs)) {
    return currentMaxIso;
  }
  const currentMs = currentMaxIso ? Date.parse(currentMaxIso) : 0;
  const validCurrent = Number.isFinite(currentMs) ? currentMs : 0;
  return remoteMs > validCurrent ? new Date(remoteMs).toISOString() : currentMaxIso;
}

export function compareClock(
  a: Pick<Unit, 'updatedAt' | 'updatedBy'>,
  b: Pick<Unit, 'updatedAt' | 'updatedBy'>,
): number {
  if (a.updatedAt !== b.updatedAt) {
    const aUtc = a.updatedAt.endsWith('Z') && a.updatedAt.length === 24;
    const bUtc = b.updatedAt.endsWith('Z') && b.updatedAt.length === 24;
    if (!aUtc || !bUtc) {
      const aMs = Date.parse(a.updatedAt);
      const bMs = Date.parse(b.updatedAt);
      if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) {
        return aMs < bMs ? -1 : 1;
      }
    }
    return a.updatedAt < b.updatedAt ? -1 : 1;
  }
  if (a.updatedBy !== b.updatedBy) {
    return a.updatedBy < b.updatedBy ? -1 : 1;
  }
  return 0;
}

export function isSeedUnit(u: Pick<Unit, 'updatedAt' | 'updatedBy'>): boolean {
  return u.updatedAt === SEED_UPDATED_AT && u.updatedBy === SEED_UPDATED_BY;
}

export function makeSeedUnit<T extends object>(data: T): T & Unit {
  return {
    ...data,
    updatedAt: SEED_UPDATED_AT,
    updatedBy: SEED_UPDATED_BY,
  };
}

export function makeUnit<T extends object>(
  data: T,
  updatedAt: ISO,
  updatedBy: string,
): T & Unit {
  return {
    ...data,
    updatedAt,
    updatedBy,
  };
}

export function toLocalDate(date: Date = new Date()): LocalDate {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toMonthKey(localDate: LocalDate): string {
  return localDate.slice(0, 7);
}

export function addDays(localDate: LocalDate, deltaDays: number): LocalDate {
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toLocalDate(dt);
}

export function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dev-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `dev-${Math.random().toString(36).slice(2, 10)}`;
}

import type { RoomStatus } from "./types";

export interface RoomVersionMeta {
  version: number;
  hostVersion: number;
  status: RoomStatus;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_BASE_CACHE_ENTRIES = 32;
const MAX_QUIZ_CACHE_ENTRIES = 32;

const versionCache = new Map<string, CacheEntry<RoomVersionMeta | null>>();
const versionInFlight = new Map<string, Promise<RoomVersionMeta | null>>();

const baseCache = new Map<string, CacheEntry<unknown>>();
const baseInFlight = new Map<string, Promise<unknown>>();

const quizQuestionsCache = new Map<string, CacheEntry<unknown>>();
const quizQuestionsInFlight = new Map<string, Promise<unknown>>();

let quizzesListInFlight: Promise<unknown> | null = null;

const roomPlayerCountHint = new Map<string, number>();

function setBounded<T>(map: Map<string, CacheEntry<T>>, key: string, entry: CacheEntry<T>, max: number) {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= max) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, entry);
}

/**
 * Coalesces high-frequency version polls across all concurrent SSE streams inside
 * the same warm Fluid Compute instance using single-flight + 250ms TTL.
 */
export async function getCachedRoomVersion(
  pin: string,
  loader: () => Promise<RoomVersionMeta | null>,
  bypass = false
): Promise<RoomVersionMeta | null> {
  const now = Date.now();
  if (!bypass) {
    const hit = versionCache.get(pin);
    if (hit && hit.expiresAt > now) {
      return hit.value;
    }
    const existing = versionInFlight.get(pin);
    if (existing) {
      return existing;
    }
  }

  const p = loader()
    .then((val) => {
      versionCache.set(pin, { value: val, expiresAt: Date.now() + 250 });
      return val;
    })
    .finally(() => {
      if (versionInFlight.get(pin) === p) {
        versionInFlight.delete(pin);
      }
    });

  if (!bypass) {
    versionInFlight.set(pin, p);
  }
  return p;
}

/**
 * Coalesces full room snapshot queries per `(pin, versionKey)` so 100 players waking
 * simultaneously on a phase transition trigger a single Neon DB fetch per instance.
 */
export async function getCachedRoomBase<T>(
  pin: string,
  versionKey: string,
  loader: () => Promise<T | null>,
  bypass = false
): Promise<T | null> {
  const cacheKey = `${pin}:${versionKey}`;
  const now = Date.now();

  if (!bypass) {
    const hit = baseCache.get(cacheKey) as CacheEntry<T | null> | undefined;
    if (hit && hit.expiresAt > now) {
      return hit.value;
    }
    const existing = baseInFlight.get(cacheKey) as Promise<T | null> | undefined;
    if (existing) {
      return existing;
    }
  }

  const p = loader()
    .then((val) => {
      if (val !== null) {
        setBounded(
          baseCache,
          cacheKey,
          { value: val, expiresAt: Date.now() + 8_000 },
          MAX_BASE_CACHE_ENTRIES
        );
      }
      return val;
    })
    .finally(() => {
      if (baseInFlight.get(cacheKey) === p) {
        baseInFlight.delete(cacheKey);
      }
    });

  if (!bypass) {
    baseInFlight.set(cacheKey, p);
  }
  return p;
}

/**
 * Caches quiz questions briefly (60s) since questions do not mutate mid-room.
 */
export async function getCachedQuizQuestions<T>(
  quizId: string,
  loader: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const hit = quizQuestionsCache.get(quizId) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }
  const existing = quizQuestionsInFlight.get(quizId) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const p = loader()
    .then((val) => {
      setBounded(
        quizQuestionsCache,
        quizId,
        { value: val, expiresAt: Date.now() + 60_000 },
        MAX_QUIZ_CACHE_ENTRIES
      );
      return val;
    })
    .finally(() => {
      if (quizQuestionsInFlight.get(quizId) === p) {
        quizQuestionsInFlight.delete(quizId);
      }
    });

  quizQuestionsInFlight.set(quizId, p);
  return p;
}

/**
 * Coalesces simultaneous homepage / schedule fetches across concurrent callers on the same
 * instance using single-flight deduplication without holding stale post-write TTL across routes.
 */
export async function getCachedQuizzesList<T>(loader: () => Promise<T>): Promise<T> {
  if (quizzesListInFlight) {
    return quizzesListInFlight as Promise<T>;
  }

  const p = loader().finally(() => {
    if (quizzesListInFlight === p) {
      quizzesListInFlight = null;
    }
  });

  quizzesListInFlight = p;
  return p;
}

export function rememberRoomPlayerCount(pin: string, count: number): void {
  if (roomPlayerCountHint.size >= MAX_BASE_CACHE_ENTRIES && !roomPlayerCountHint.has(pin)) {
    const oldest = roomPlayerCountHint.keys().next().value;
    if (oldest !== undefined) roomPlayerCountHint.delete(oldest);
  }
  roomPlayerCountHint.set(pin, count);
}

export function peekRoomPlayerCount(pin: string): number {
  return roomPlayerCountHint.get(pin) ?? 1;
}

export function invalidateRoomCache(pin: string): void {
  versionCache.delete(pin);
  versionInFlight.delete(pin);
  const prefix = `${pin}:`;
  for (const key of baseCache.keys()) {
    if (key.startsWith(prefix)) baseCache.delete(key);
  }
  for (const key of baseInFlight.keys()) {
    if (key.startsWith(prefix)) baseInFlight.delete(key);
  }
}

export function invalidateQuizQuestionsCache(quizId: string): void {
  quizQuestionsCache.delete(quizId);
  quizQuestionsInFlight.delete(quizId);
}

export function invalidateQuizzesListCache(): void {
  quizzesListInFlight = null;
}

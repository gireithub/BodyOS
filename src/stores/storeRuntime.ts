import { db, saveActiveSessionDraft } from '../storage/db';
import type { GitHubSyncEngine } from '../sync/githubSync';
import type {
  ActiveSessionDraft,
  RehabDraftPayload,
  WorkoutDraftPayload,
} from '../types/models';
import type { ThemeMode } from './storeTypes';

// 懒加载 GitHubSyncEngine，使首屏 bundle 不再静态引入同步与 zod 校验栈
let syncEnginePromise: Promise<GitHubSyncEngine> | null = null;
let syncEngineInstance: GitHubSyncEngine | null = null;

export async function getSyncEngine(): Promise<GitHubSyncEngine> {
  if (syncEngineInstance) return syncEngineInstance;
  if (!syncEnginePromise) {
    syncEnginePromise = import('../sync/githubSync').then(({ GitHubSyncEngine: Engine }) => {
      syncEngineInstance = new Engine(db);
      return syncEngineInstance;
    });
  }
  return syncEnginePromise;
}

export function getLoadedSyncEngine(): GitHubSyncEngine | null {
  return syncEngineInstance;
}

export async function getSyncEngineIfLoading(): Promise<GitHubSyncEngine | null> {
  if (syncEngineInstance) return syncEngineInstance;
  if (syncEnginePromise) {
    return syncEnginePromise.catch(() => null);
  }
  return null;
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let initInFlight: Promise<void> | null = null;
let syncDepth = 0;

export function getInitInFlight(): Promise<void> | null {
  return initInFlight;
}
export function setInitInFlight(p: Promise<void> | null): void {
  initInFlight = p;
}

export function incSyncDepth(): number {
  syncDepth += 1;
  return syncDepth;
}
export function decSyncDepth(): number {
  syncDepth = Math.max(0, syncDepth - 1);
  return syncDepth;
}

// 按槽位串行化草稿写入 & 防止结束/放弃后迟到的异步保存复活草稿
const draftGenBySlot = new Map<string, number>();
const draftWriteChainBySlot = new Map<string, Promise<void>>();
export const finishingSlots = new Set<string>();

export const DRAFT_DEBOUNCE_MS = 200;

export interface PendingDebouncedDraft {
  gen: number;
  draft: ActiveSessionDraft;
  timer: ReturnType<typeof setTimeout>;
  resolvers: Array<() => void>;
}

const pendingDebouncedDrafts = new Map<string, PendingDebouncedDraft>();

// 串行化状态单元写入，防止连点设备开关/负重微调互相覆盖
let stateWriteChain: Promise<void> = Promise.resolve();

export function enqueueStateWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = stateWriteChain.then(task, task);
  stateWriteChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function nextDraftGen(slot: string): number {
  const next = (draftGenBySlot.get(slot) ?? 0) + 1;
  draftGenBySlot.set(slot, next);
  return next;
}

export function cancelPendingDebouncedDraft(slot: string): void {
  const pending = pendingDebouncedDrafts.get(slot);
  if (!pending) return;
  clearTimeout(pending.timer);
  pendingDebouncedDrafts.delete(slot);
  for (const resolve of pending.resolvers) resolve();
}

export function cancelAllPendingDrafts(extraSlots: string[] = []): void {
  const slots = new Set<string>(['workout', 'acute', ...extraSlots]);
  for (const slot of draftGenBySlot.keys()) slots.add(slot);
  for (const [slot, pending] of pendingDebouncedDrafts.entries()) {
    slots.add(slot);
    clearTimeout(pending.timer);
    for (const resolve of pending.resolvers) resolve();
  }
  pendingDebouncedDrafts.clear();
  for (const slot of slots) {
    nextDraftGen(slot);
  }
}

export function enqueueDraftWrite(
  slot: string,
  gen: number,
  task: () => Promise<void>,
  onError?: (err: unknown) => void,
  onSuccess?: () => void,
): Promise<void> {
  const prev = draftWriteChainBySlot.get(slot) ?? Promise.resolve();
  const next = prev.then(async () => {
    if ((draftGenBySlot.get(slot) ?? 0) !== gen) return;
    try {
      await task();
      onSuccess?.();
    } catch (err) {
      console.error(`[BodyOS draft write failed:${slot}]`, err);
      onError?.(err);
    }
  });
  draftWriteChainBySlot.set(
    slot,
    next.catch(() => undefined),
  );
  return next;
}

export function scheduleDebouncedDraftWrite(
  slot: string,
  gen: number,
  draft: ActiveSessionDraft,
  onError: (err: unknown) => void,
  onSuccess: () => void,
): Promise<void> {
  const existing = pendingDebouncedDrafts.get(slot);
  const resolvers = existing ? existing.resolvers : [];
  if (existing) clearTimeout(existing.timer);
  return new Promise<void>((resolve) => {
    resolvers.push(resolve);
    const timer = setTimeout(() => {
      const currentPending = pendingDebouncedDrafts.get(slot);
      if (!currentPending || currentPending.gen !== gen) return;
      pendingDebouncedDrafts.delete(slot);
      void enqueueDraftWrite(
        slot,
        gen,
        () => saveActiveSessionDraft(db, currentPending.draft),
        onError,
        onSuccess,
      ).finally(() => {
        for (const r of currentPending.resolvers) r();
      });
    }, DRAFT_DEBOUNCE_MS);
    pendingDebouncedDrafts.set(slot, {
      gen,
      draft,
      timer,
      resolvers,
    });
  });
}

export async function flushAllPendingDrafts(
  onError: (err: unknown) => void,
  onSuccess: () => void,
): Promise<void> {
  const entries = Array.from(pendingDebouncedDrafts.entries());
  if (entries.length === 0) return;
  const writes: Array<Promise<void>> = [];
  for (const [slot, pending] of entries) {
    clearTimeout(pending.timer);
    pendingDebouncedDrafts.delete(slot);
    const p = enqueueDraftWrite(
      slot,
      pending.gen,
      () => saveActiveSessionDraft(db, pending.draft),
      onError,
      onSuccess,
    ).finally(() => {
      for (const resolve of pending.resolvers) resolve();
    });
    writes.push(p);
  }
  await Promise.all(writes);
}

const ACTIVE_REHAB_SLOT_STORAGE_KEY = 'bodyos:activeRehabSlot';

export function readPersistedRehabSlot(): string | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage.getItem(ACTIVE_REHAB_SLOT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function persistRehabSlot(slot: string | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (slot) sessionStorage.setItem(ACTIVE_REHAB_SLOT_STORAGE_KEY, slot);
    else sessionStorage.removeItem(ACTIVE_REHAB_SLOT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function clearDebounceSyncTimer(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

export function setDebounceSyncTimer(fn: () => void, delayMs = 3000): void {
  clearDebounceSyncTimer();
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    fn();
  }, delayMs);
}

export const DISCARD_UNDO_MS = 5000;
let discardUndoTimer: ReturnType<typeof setTimeout> | null = null;

export const ACTION_UNDO_MS = 6000;
let actionUndoTimer: ReturnType<typeof setTimeout> | null = null;

export function clearDiscardUndoTimer(): void {
  if (discardUndoTimer !== null) {
    clearTimeout(discardUndoTimer);
    discardUndoTimer = null;
  }
}

export function setDiscardUndoTimer(fn: () => void): void {
  clearDiscardUndoTimer();
  discardUndoTimer = setTimeout(() => {
    discardUndoTimer = null;
    fn();
  }, DISCARD_UNDO_MS);
}

export function clearActionUndoTimer(): void {
  if (actionUndoTimer !== null) {
    clearTimeout(actionUndoTimer);
    actionUndoTimer = null;
  }
}

export function setActionUndoTimer(fn: () => void): void {
  clearActionUndoTimer();
  actionUndoTimer = setTimeout(() => {
    actionUndoTimer = null;
    fn();
  }, ACTION_UNDO_MS);
}

export function formatStorageError(err: unknown, context?: string): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (name === 'QuotaExceededError' || /quota/i.test(msg)) {
    return '本地存储空间不足，进度可能无法保存，请立即应急导出备份并清理空间。';
  }
  if (name === 'DatabaseClosedError' || name === 'InvalidStateError') {
    return '本地数据库连接异常，请点击右侧导出应急备份后刷新页面。';
  }
  const prefix = context ? `${context}失败` : '本地数据写入失败';
  return msg ? `${prefix}：${msg}` : `${prefix}，建议立即导出应急备份。`;
}

export function formatDraftUndoLabel(draft: ActiveSessionDraft): string {
  if (draft.kind === 'workout') {
    const payload = draft.payload as WorkoutDraftPayload;
    return `W${payload.session.week}·${payload.session.day} ${payload.sessionName}`;
  }
  const payload = draft.payload as RehabDraftPayload;
  return payload.moduleName || '康复';
}

export function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#f2f4f7' : '#050608');
    }
  }
}

export function makeRecordId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

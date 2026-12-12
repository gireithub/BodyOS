import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultPlans } from '../../catalog/defaultPlans';
import { db, ensureSeeded, saveActiveSessionDraft } from '../../storage/db';
import type { RehabDraftPayload } from '../../types/models';
import {
  ACUTE_DRAFT_SLOT,
  ACUTE_RELIEF_TITLE,
  resolveAcuteReliefFlow,
  useAppStore,
} from '../useAppStore';

const EXPECTED_ACUTE_EXERCISES = [
  'acute-mckenzie-extension',
  'acute-hip-flexor-stretch',
  'acute-standing-cat-cow',
  'acute-standing-figure-4',
  'acute-supported-traction-breathing',
];

describe('acute lumbar relief flow & draft recovery', () => {
  beforeEach(async () => {
    await ensureSeeded(db);
    await db.activeSessions.clear();
    await useAppStore.getState().reloadData();
  });

  it('initializes a 5-step standing draft from acute-driving with unified title', async () => {
    await useAppStore.getState().startAcuteDriving();

    const draft = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT);
    expect(draft).toBeDefined();
    expect(draft?.kind).toBe('acute');

    const payload = draft?.payload as RehabDraftPayload;
    expect(payload.moduleName).toBe(ACUTE_RELIEF_TITLE);
    expect(payload.mode).toBe('acute_relief');
    expect(payload.steps.map((s) => s.exerciseId)).toEqual(EXPECTED_ACUTE_EXERCISES);
  });

  it('auto-recovers a pre-existing broken empty acute draft', async () => {
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const brokenPayload: RehabDraftPayload = {
      moduleId: 'core-back',
      moduleName: '长途开车 5 分钟护腰急救',
      mode: 'acute_relief',
      startedAt: now,
      steps: [],
      activeStepIdx: 0,
      note: '',
    };
    await saveActiveSessionDraft(db, {
      slot: ACUTE_DRAFT_SLOT,
      kind: 'acute',
      startedAt: now,
      updatedAt: now,
      expiresAt,
      payload: brokenPayload,
    });
    await useAppStore.getState().reloadData();

    await useAppStore.getState().startAcuteDriving();

    const recovered = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT);
    const payload = recovered?.payload as RehabDraftPayload;
    expect(payload.moduleName).toBe(ACUTE_RELIEF_TITLE);
    expect(payload.steps).toHaveLength(5);
    expect(payload.steps.map((s) => s.exerciseId)).toEqual(EXPECTED_ACUTE_EXERCISES);
  });

  it('preserves progress on a non-empty legacy acute draft while updating its title', async () => {
    await useAppStore.getState().startAcuteDriving();
    const initial = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT)!;
    const initialPayload = initial.payload as RehabDraftPayload;

    const legacyPayload: RehabDraftPayload = {
      ...initialPayload,
      moduleName: '长途开车 5 分钟护腰急救',
      activeStepIdx: 1,
      steps: initialPayload.steps.map((s, idx) =>
        idx === 0 ? { ...s, completedSets: 1 } : s,
      ),
    };
    await saveActiveSessionDraft(db, {
      ...initial,
      payload: legacyPayload,
    });
    await useAppStore.getState().reloadData();

    await useAppStore.getState().startAcuteDriving();

    const updated = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT);
    const payload = updated?.payload as RehabDraftPayload;
    expect(payload.moduleName).toBe(ACUTE_RELIEF_TITLE);
    expect(payload.activeStepIdx).toBe(1);
    expect(payload.steps[0].completedSets).toBe(1);
    expect(payload.steps).toHaveLength(5);
  });

  it('falls back to another active acute flow when acute-driving is soft-deleted', () => {
    const plans = createDefaultPlans();
    plans.flows['acute-driving'] = {
      ...plans.flows['acute-driving'],
      deletedAt: '2026-12-12T00:00:00.000Z',
    };
    plans.flows['acute-custom-office'] = {
      ...plans.flows['acute-driving'],
      id: 'acute-custom-office',
      deletedAt: undefined,
      items: [{ exerciseId: 'acute-mckenzie-extension', sets: 1, reps: 8 }],
    };

    const resolved = resolveAcuteReliefFlow(plans);
    expect(resolved?.id).toBe('acute-custom-office');
    expect(resolved?.items).toHaveLength(1);
  });
});

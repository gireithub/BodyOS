import { useEffect, useRef, useState } from 'react';
import { Activity, Check, Moon, Sun } from 'lucide-react';
import { useLocalToday } from '../hooks/useLocalToday';
import { useAppStore } from '../stores/useAppStore';
import type { EveningCheckIn } from '../types/models';

export function CheckInCard() {
  const checkIns = useAppStore((s) => s.checkIns);
  const saveMorningCheckIn = useAppStore((s) => s.saveMorningCheckIn);
  const saveEveningCheckIn = useAppStore((s) => s.saveEveningCheckIn);
  const today = useLocalToday();
  const existing = checkIns.find((c) => !c.deletedAt && c.date === today);

  const defaultTab: 'morning' | 'evening' =
    new Date().getHours() < 12 ? 'morning' : 'evening';
  const [segment, setSegment] = useState<'morning' | 'evening'>(defaultTab);
  const [savedMsg, setSavedMsg] = useState('');
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 晚间表单状态
  const [anklePain, setAnklePain] = useState<number>(existing?.evening?.anklePain ?? 1);
  const [sharpPain, setSharpPain] = useState<boolean>(existing?.evening?.sharpPain ?? false);
  const [walkingLoad, setWalkingLoad] = useState<EveningCheckIn['walkingLoad']>(
    existing?.evening?.walkingLoad ?? 'medium',
  );
  const [backComfort, setBackComfort] = useState<NonNullable<EveningCheckIn['backComfort']>>(
    existing?.evening?.backComfort ?? 'good',
  );
  const [drivingMinutes, setDrivingMinutes] = useState<string>(
    existing?.evening?.drivingMinutes !== undefined ? String(existing.evening.drivingMinutes) : '',
  );
  const [bodyWeightKg, setBodyWeightKg] = useState<string>(
    existing?.evening?.bodyWeightKg !== undefined ? String(existing.evening.bodyWeightKg) : '',
  );
  const [note, setNote] = useState<string>(existing?.evening?.note ?? '');

  useEffect(() => {
    if (existing?.evening) {
      setAnklePain(existing.evening.anklePain);
      setSharpPain(existing.evening.sharpPain);
      setWalkingLoad(existing.evening.walkingLoad);
      setBackComfort(existing.evening.backComfort ?? 'good');
      setDrivingMinutes(
        existing.evening.drivingMinutes !== undefined
          ? String(existing.evening.drivingMinutes)
          : '',
      );
      setBodyWeightKg(
        existing.evening.bodyWeightKg !== undefined ? String(existing.evening.bodyWeightKg) : '',
      );
      setNote(existing.evening.note ?? '');
    } else {
      setAnklePain(1);
      setSharpPain(false);
      setWalkingLoad('medium');
      setBackComfort('good');
      setDrivingMinutes('');
      setBodyWeightKg('');
      setNote('');
    }
  }, [today, existing?.evening?.updatedAt]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const flashSaved = (msg: string) => {
    setSavedMsg(msg);
    if (savedTimerRef.current !== null) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => {
      setSavedMsg('');
      savedTimerRef.current = null;
    }, 1800);
  };

  const [validationError, setValidationError] = useState('');

  const handleMorning = async (stiffness: 'better' | 'same' | 'worse') => {
    await saveMorningCheckIn(today, stiffness);
    flashSaved('早间已记录');
  };

  const handleEveningSave = async () => {
    setValidationError('');
    const driveTrim = drivingMinutes.trim();
    const bwTrim = bodyWeightKg.trim();

    let driveNum: number | undefined;
    if (driveTrim) {
      driveNum = Number.parseInt(driveTrim, 10);
      if (!Number.isFinite(driveNum) || driveNum < 0 || driveNum > 1440) {
        setValidationError('开车时长请填写 0～1440 之间的有效分钟数');
        return;
      }
    }

    let bwNum: number | undefined;
    if (bwTrim) {
      bwNum = Number.parseFloat(bwTrim);
      if (!Number.isFinite(bwNum) || bwNum < 30 || bwNum > 250) {
        setValidationError('体重请填写 30～250 kg 之间的有效数值');
        return;
      }
    }

    await saveEveningCheckIn(today, {
      anklePain,
      sharpPain,
      walkingLoad,
      backComfort,
      ...(driveNum !== undefined ? { drivingMinutes: driveNum } : {}),
      ...(bwNum !== undefined ? { bodyWeightKg: bwNum } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    flashSaved('晚间已保存');
  };

  return (
    <section className="surface-card rounded-3xl p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-[var(--accent)]" />
          <h2 className="font-bold">10 秒每日微日志</h2>
        </div>

        <div className="flex items-center gap-2">
          {savedMsg && (
            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--accent)]">
              <Check className="h-3.5 w-3.5" />
              {savedMsg}
            </span>
          )}
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSegment('morning')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold ${
                segment === 'morning'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Sun className="h-3 w-3" />
              早间{existing?.morning ? '✓' : ''}
            </button>
            <button
              type="button"
              onClick={() => setSegment('evening')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold ${
                segment === 'evening'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Moon className="h-3 w-3" />
              晚间{existing?.evening ? '✓' : ''}
            </button>
          </div>
        </div>
      </div>

      {segment === 'morning' ? (
        <div className="mt-3">
          <p className="mb-2 text-xs text-[var(--text-secondary)]">
            晨起脚踝僵痛与昨天相比（1 次点击即保存）：
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'better', label: '比昨天好' },
                { id: 'same', label: '一样' },
                { id: 'worse', label: '更差（红灯）' },
              ] as const
            ).map((opt) => {
              const active = existing?.morning?.stiffness === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleMorning(opt.id)}
                  className={`rounded-xl border py-3 text-xs font-bold transition-colors ${
                    active
                      ? opt.id === 'worse'
                        ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3 text-xs">
          {/* 脚踝痛感 0-10 */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-medium text-[var(--text-secondary)]">
                脚踝今日痛感（{anklePain}/10{anklePain > 3 ? ' · 触发红灯' : ''}）
              </span>
              <button
                type="button"
                onClick={() => setSharpPain((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 font-bold ${
                  sharpPain
                    ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                锐痛：{sharpPain ? '有' : '无'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              value={anklePain}
              onChange={(e) => setAnklePain(Number.parseInt(e.target.value, 10))}
              className="w-full accent-[var(--accent)]"
            />
            <div className="mt-0.5 flex justify-between font-mono text-[10px] text-[var(--text-secondary)]">
              <span>0 无痛</span>
              <span>3 警戒线</span>
              <span>10 剧痛</span>
            </div>
          </div>

          {/* 步行负荷 + 腰部状态 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-[var(--text-secondary)]">步行负荷</div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'low', label: '少' },
                    { id: 'medium', label: '中' },
                    { id: 'high', label: '多' },
                    { id: 'long', label: '长途' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setWalkingLoad(l.id)}
                    className={`rounded-lg border py-2 font-bold ${
                      walkingLoad === l.id
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[var(--text-secondary)]">腰部状态</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'good', label: '好' },
                    { id: 'tight', label: '发紧' },
                    { id: 'sore', label: '酸痛' },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBackComfort(b.id)}
                    className={`rounded-lg border py-2 font-bold ${
                      backComfort === b.id
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 可选：开车时长、体重、备注 */}
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              placeholder="开车时长（分钟，可选）"
              value={drivingMinutes}
              onChange={(e) => setDrivingMinutes(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 outline-none focus:border-[var(--accent)]"
            />
            <input
              type="number"
              step="0.1"
              min={30}
              placeholder="体重 kg（可选）"
              value={bodyWeightKg}
              onChange={(e) => setBodyWeightKg(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 outline-none focus:border-[var(--accent)]"
            />
          </div>

          <input
            type="text"
            placeholder="备注（可选，例如：久走 1 万步后外踝微紧）"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />

          {validationError && (
            <p className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2 text-xs font-bold text-[var(--danger)]">
              {validationError}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleEveningSave()}
            className="w-full rounded-xl bg-[var(--accent)] py-2.5 text-sm font-extrabold text-[var(--accent-fg)]"
          >
            保存晚间微日志
          </button>
        </div>
      )}
    </section>
  );
}

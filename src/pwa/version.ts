export interface AppVersionManifest {
  version: string;
  commit: string;
  buildTime: string;
  buildId: string;
}

export function getCurrentAppVersion(): AppVersionManifest {
  const version =
    typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : '0.0.0-dev';
  const commit = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : '';
  const buildTime = typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '';
  const buildId =
    typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__
      ? __APP_BUILD_ID__
      : commit
        ? `${version}+${commit}`
        : version;
  return { version, commit, buildTime, buildId };
}

export function formatVersionLabel(
  manifest: Pick<AppVersionManifest, 'version' | 'commit'>,
): string {
  return `v${manifest.version}${manifest.commit ? ` (${manifest.commit})` : ''}`;
}

export function parseVersionManifest(input: unknown): AppVersionManifest | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  if (!version) return null;
  const commit = typeof obj.commit === 'string' ? obj.commit.trim() : '';
  const buildTime = typeof obj.buildTime === 'string' ? obj.buildTime.trim() : '';
  const buildId =
    typeof obj.buildId === 'string' && obj.buildId.trim()
      ? obj.buildId.trim()
      : commit
        ? `${version}+${commit}`
        : version;
  return { version, commit, buildTime, buildId };
}

export function isRemoteVersionNewer(
  current: AppVersionManifest,
  remote: AppVersionManifest | null | undefined,
): boolean {
  if (!remote) return false;
  if (remote.buildId && current.buildId) {
    return remote.buildId !== current.buildId;
  }
  return remote.version !== current.version;
}

export type RemoteVersionResult =
  | { ok: true; manifest: AppVersionManifest }
  | { ok: false; error: string };

export async function fetchRemoteVersionManifestResult(
  fetchImpl: typeof fetch = fetch,
): Promise<RemoteVersionResult> {
  try {
    const baseHref =
      typeof window !== 'undefined' && window.location?.href
        ? window.location.href
        : 'http://localhost/';
    const url = new URL('./version.json', baseHref);
    url.searchParams.set('t', String(Date.now()));
    const res = await fetchImpl(url.toString(), {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { ok: false, error: `版本清单获取失败（HTTP ${res.status}）` };
    }
    const data: unknown = await res.json();
    const manifest = parseVersionManifest(data);
    if (!manifest) {
      return { ok: false, error: '版本清单格式无效' };
    }
    return { ok: true, manifest };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '网络异常，无法检查更新',
    };
  }
}

export async function fetchRemoteVersionManifest(
  fetchImpl: typeof fetch = fetch,
): Promise<AppVersionManifest | null> {
  const res = await fetchRemoteVersionManifestResult(fetchImpl);
  return res.ok ? res.manifest : null;
}

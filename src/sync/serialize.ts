const ID_SORTED_ARRAY_KEYS = new Set([
  'workouts',
  'rehab',
  'checkIns',
  'queueEvents',
  'settlements',
]);

function normalizeNode(value: unknown, parentKey?: string): unknown {
  if (Array.isArray(value)) {
    const mapped = value.map((item) => normalizeNode(item));
    if (parentKey && ID_SORTED_ARRAY_KEYS.has(parentKey)) {
      return [...mapped].sort((a, b) => {
        const aid = (a as { id?: string })?.id ?? '';
        const bid = (b as { id?: string })?.id ?? '';
        return aid < bid ? -1 : aid > bid ? 1 : 0;
      });
    }
    return mapped;
  }

  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      if (obj[key] !== undefined) {
        sorted[key] = normalizeNode(obj[key], key);
      }
    }
    return sorted;
  }

  return value;
}

/**
 * 规范化 JSON 序列化：键按字母序固定、日志数组按 id 排序、2 空格缩进 + 尾部换行。
 */
export function canonicalizeJson(value: unknown): string {
  return `${JSON.stringify(normalizeNode(value), null, 2)}\n`;
}

const CHUNK_SIZE = 32 * 1024;

/**
 * 分块 UTF-8 → Base64（32 KB 分块防调用栈溢出，兼容中文备注）。
 */
export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    let part = '';
    for (let j = 0; j < slice.length; j++) {
      part += String.fromCharCode(slice[j]);
    }
    binary += part;
  }
  return btoa(binary);
}

/**
 * Base64 → UTF-8（自动剔除 GitHub Contents API 返回的换行符）。
 */
export function base64ToUtf8(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

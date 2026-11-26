export const TECHNIQUE_SNAPSHOT_PREPARE_EVENT = 'horosa:prepare-module-snapshot';
export type TechniqueSnapshotPreparation = {
  module: string;
  sourceSignature: string;
  pending: Promise<void>[];
};

/** Visible pages may finish optional sections before an export reads storage. */
export async function prepareTechniqueSnapshot(module: string, sourceSignature: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const detail: TechniqueSnapshotPreparation = { module, sourceSignature, pending: [] };
  window.dispatchEvent(new CustomEvent(TECHNIQUE_SNAPSHOT_PREPARE_EVENT, { detail }));
  if (!detail.pending.length) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.all(detail.pending),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(Error('完整资料仍在计算，请稍后重试')), 30_000);
      }),
    ]);
  } finally { clearTimeout(timer); }
}

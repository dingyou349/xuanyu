import common from '@ohos.app.ability.common';
import picker from '@ohos.file.picker';
import fs from '@ohos.file.fs';
import util from '@ohos.util';
import systemDateTime from '@ohos.systemDateTime';

export interface ArchivePayload { handle?: string; requestId?: string; filename?: string; bytes?: number; index?: number; base64?: string; }
export interface ArchiveData { handle?: string; bytes?: number; byteCountVerified?: boolean; index?: number; base64?: string; done?: boolean; saved?: boolean; cancelled?: boolean; }
// The guard is consumed by the native bridge before serializing data; it never enters the wire payload.
export interface ArchiveReply { data: ArchiveData; current: () => boolean; }
export interface ArchiveCapabilities { version: number; actions: string[]; maxBytes: number; chunkBytes: number; }
const MAX_BYTES: number = 52428800;
const CHUNK_BYTES: number = 24576;
const PICKER_MS: number = 120000;
const IDLE_MS: number = 60000;
const TOTAL_MS: number = 900000;
function now(): number {
  try { return systemDateTime.getUptime(systemDateTime.TimeType.STARTUP); }
  catch (_) { throw new Error('备份时钟不可用，请重试。'); }
}

class Transfer {
  handle: string = util.generateRandomUUID();
  requestId: string;
  page: string;
  exporting: boolean;
  expected: number;
  created: number = now();
  touched: number = this.created;
  selected: boolean = false;
  busy: boolean = true;
  cancelled: boolean = false;
  closed: boolean = false;
  index: number = 0;
  bytes: number = 0;
  file?: fs.File;
  closing?: Promise<void>;
  rejectPending?: (reason: Error) => void;
  constructor(id: string, page: string, exporting: boolean, expected: number) {
    this.requestId = id; this.page = page; this.exporting = exporting; this.expected = expected;
  }
}

/** Async document IO, with one picker/transfer bound to the exact current WebView page. */
export class ArchiveFiles {
  static capabilities(): ArchiveCapabilities { return { version: 1, actions: ['import', 'export'], maxBytes: MAX_BYTES, chunkBytes: CHUNK_BYTES }; }
  private context: common.UIAbilityContext;
  private page: () => string;
  private active?: Transfer;
  private picking: boolean = false;
  private destroyed: boolean = false;
  private operations: number = 0;
  private closing: number = 0;
  private timer: number;
  private base64: util.Base64Helper = new util.Base64Helper();
  constructor(context: common.UIAbilityContext, page: () => string) {
    this.context = context; this.page = page;
    this.timer = setInterval(() => {
      const t = this.active;
      if (t) {
        try { if (this.page() !== t.page || this.expired(t)) this.cancel(t, '备份操作已取消或超时，请重选文件。'); }
        catch (_) { this.cancel(t, '备份时限检查失败，请重选文件。'); }
      }
    }, 500);
  }
  private expired(t: Transfer): boolean {
    const time = now();
    return time - t.created >= TOTAL_MS || (t.selected ? time - t.touched >= IDLE_MS : time - t.created >= PICKER_MS);
  }
  private check(t: Transfer): void {
    if (this.destroyed || t.cancelled || this.active !== t || this.page() !== t.page || this.expired(t)) throw new Error('备份操作已取消或超时，请重选文件。');
  }
  private async close(t: Transfer): Promise<void> {
    if (t.closing) return t.closing;
    t.closed = true;
    const file = t.file; t.file = undefined;
    if (file) {
      this.closing++;
      try { t.closing = fs.close(file).finally(() => { this.closing--; }); return t.closing; }
      catch (_) { this.closing--; throw new Error('备份文件关闭失败，请重新选择文件。'); }
    }
  }
  private cancel(t: Transfer, message: string): void {
    t.cancelled = true;
    if (this.active === t) this.active = undefined;
    const reject = t.rejectPending; t.rejectPending = undefined;
    if (reject) reject(new Error(message));
    this.close(t).catch(() => {});
  }
  invalidate(): void { if (this.active) this.cancel(this.active, '页面已变更，备份操作已取消。'); }
  destroy(): void { this.destroyed = true; clearInterval(this.timer); this.invalidate(); }
  private async operation(t: Transfer, work: () => Promise<ArchiveData>): Promise<ArchiveReply> {
    const cancelled = new Promise<ArchiveData>((_resolve, reject) => { t.rejectPending = reject; });
    this.operations++;
    // Cancellation settles the bridge promptly; a replacement still waits for previous async IO to drain.
    const running = work().finally(() => { this.operations--; });
    try {
      const data = await Promise.race([running, cancelled]);
      this.check(t); t.rejectPending = undefined; t.busy = false;
      if (data.done || data.saved || data.cancelled) this.active = undefined;
      return { data, current: () => !this.destroyed && !t.cancelled && this.page() === t.page && !this.expired(t) };
    } catch (error) {
      this.cancel(t, '备份文件操作失败或已取消，请重选文件。');
      // Only errors created here carry actionable Chinese text; SDK errors are never exposed.
      const message: string = (error as Error).message;
      throw new Error(message && /备份|文件|页面/.test(message) ? message : '备份文件操作失败，请重新选择文件。');
    }
  }
  async request(id: string, type: string, payload: ArchivePayload): Promise<ArchiveReply> {
    if (type === 'archiveCancel') {
      const t = this.active;
      if (t && ((payload.handle && payload.handle === t.handle) || (payload.requestId && payload.requestId === t.requestId))) this.cancel(t, '备份操作已取消。');
      return { data: { cancelled: true }, current: () => !this.destroyed };
    }
    if (type === 'archiveExportStart' || type === 'archiveImportStart') {
      if (this.active || this.picking || this.operations > 0 || this.closing > 0) throw new Error('已有备份操作，请先完成或取消文件选择。');
      const exporting = type === 'archiveExportStart';
      if (exporting && (!Number.isSafeInteger(payload.bytes) || (payload.bytes ?? 0) < 1 || (payload.bytes ?? 0) > MAX_BYTES)) throw new Error('备份超过 50 MiB 或为空。');
      const t = new Transfer(id, this.page(), exporting, payload.bytes ?? 0); this.active = t;
      return this.operation(t, async () => {
        this.picking = true;
        let selected: string[];
        try {
          const view = new picker.DocumentViewPicker(this.context);
          selected = exporting ? await view.save({ newFileNames: ['horosa-archive.json'], fileSuffixChoices: ['JSON|.json'] }) : await view.select({ maxSelectNumber: 1, fileSuffixFilters: ['JSON|.json'] });
        } finally { this.picking = false; }
        this.check(t);
        if (selected.length === 0) { await this.close(t); return { cancelled: true }; }
        if (selected.length !== 1) throw new Error('请选择一个 JSON 备份文件。');
        // Only this URI, returned by the system picker, can be opened; client-supplied paths are never used.
        const file = await fs.open(selected[0], exporting ? fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC : fs.OpenMode.READ_ONLY);
        if (t.closed || t.cancelled || this.destroyed || this.page() !== t.page) { await fs.close(file); throw new Error('备份操作已取消。'); }
        t.file = file; this.check(t);
        let bytes: number | undefined;
        if (!exporting) {
          const stat = await fs.stat(file.fd); this.check(t);
          if (stat.size > MAX_BYTES || stat.size < 0) throw new Error('备份超过 50 MiB，请选择较小文件。');
          bytes = stat.size;
        }
        t.selected = true; t.touched = now();
        return { handle: t.handle, bytes, byteCountVerified: bytes !== undefined };
      });
    }
    const t = this.active;
    if (!t || payload.handle !== t.handle) throw new Error('备份文件无效或已取消，请重选文件。');
    this.check(t);
    if (t.busy) throw new Error('备份文件正在读写，请稍后重试。');
    t.busy = true; t.touched = now();
    return this.operation(t, async () => {
      this.check(t);
      const file = t.file;
      if (!file || !t.selected) throw new Error('备份文件尚未选定。');
      if (type === 'archiveWrite') {
        const raw = payload.base64 ?? '';
        if (!t.exporting || !Number.isSafeInteger(payload.index) || payload.index !== t.index || raw.length < 4 || raw.length > 32768 || raw.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(raw)) throw new Error('备份分块顺序或大小无效。');
        const bytes = await this.base64.decode(raw); this.check(t);
        if (bytes.length < 1 || bytes.length > CHUNK_BYTES || t.bytes + bytes.length > t.expected || await this.base64.encodeToString(bytes) !== raw) throw new Error('备份分块无效或超过 50 MiB。');
        this.check(t);
        let written = 0;
        while (written < bytes.length) {
          this.check(t);
          // fs offset is relative to the current pointer. Sequential IO omits it entirely.
          const remaining = bytes.buffer.slice(bytes.byteOffset + written, bytes.byteOffset + bytes.length);
          const count = await fs.write(file.fd, remaining); this.check(t);
          if (!Number.isSafeInteger(count) || count <= 0 || count > remaining.byteLength) throw new Error('备份文件写入未完成。');
          written += count;
        }
        t.bytes += written; t.index++; t.touched = now();
        return { bytes: t.bytes };
      }
      if (type === 'archiveRead') {
        if (t.exporting || !Number.isSafeInteger(payload.index) || payload.index !== t.index) throw new Error('备份分块顺序无效。');
        const buffer = new ArrayBuffer(Math.min(CHUNK_BYTES, MAX_BYTES - t.bytes + 1));
        const count = await fs.read(file.fd, buffer); this.check(t);
        if (!Number.isSafeInteger(count) || count < 0 || count > buffer.byteLength) throw new Error('备份文件读取失败。');
        if (t.bytes + count > MAX_BYTES) throw new Error('备份超过 50 MiB，请选择较小文件。');
        t.bytes += count; t.index++;
        // ArkTS Base64Helper rejects empty arrays; EOF has the canonical empty encoding.
        const base64 = count === 0 ? '' : await this.base64.encodeToString(new Uint8Array(buffer.slice(0, count))); this.check(t);
        if (count === 0) { await this.close(t); this.check(t); }
        t.touched = now();
        return { index: payload.index, base64, bytes: t.bytes, done: count === 0 };
      }
      if (type === 'archiveFinish') {
        if (!t.exporting || t.bytes !== t.expected) throw new Error('备份写入不完整，请重新导出。');
        await fs.fsync(file.fd); this.check(t);
        await this.close(t); this.check(t);
        return { saved: true };
      }
      throw new Error('不支持此备份操作。');
    });
  }
}

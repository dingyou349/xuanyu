export interface DianjiReleaseFile {
  url: string;
  size: number;
  sha256: string;
}

export interface DianjiReleaseAssets {
  booksVersion: string;
  db: DianjiReleaseFile;
  worker: DianjiReleaseFile;
  runtime: DianjiReleaseFile[];
  totalBytes: number;
}

declare const __XUANYU_DIANJI_ASSETS__: DianjiReleaseAssets | null;

export const dianjiReleaseAssets: DianjiReleaseAssets | null =
  typeof __XUANYU_DIANJI_ASSETS__ === "undefined" ? null : __XUANYU_DIANJI_ASSETS__;

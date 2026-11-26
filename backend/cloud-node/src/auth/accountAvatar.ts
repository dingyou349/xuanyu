import { ApiError, apiErrors } from "../errors.js";
import { query, textColumnOrNull, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { allowedFields, asObject } from "./input.js";
import { isOAuthProviderName, type OAuthProviderName } from "./oauth.js";
import { unauthorized, type PrincipalResolver } from "./principal.js";

const JPEG_PREFIX = "data:image/jpeg;base64,";
const MAX_JPEG_BYTES = 48 * 1024;
const MAX_JPEG_SIDE = 256;
const MAX_BASE64_LENGTH = 4 * Math.ceil(MAX_JPEG_BYTES / 3);

const SOF_BASELINE = 0xc0;
const SOF_EXTENDED = 0xc1;
const SOF_PROGRESSIVE = 0xc2;
const DHT = 0xc4;
const RST_FIRST = 0xd0;
const RST_LAST = 0xd7;
const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const DQT = 0xdb;
const DRI = 0xdd;
const COMMENT = 0xfe;

export type AccountAvatar =
  | { readonly source: "default"; readonly url: null; readonly provider: OAuthProviderName | null }
  | { readonly source: "custom"; readonly url: string; readonly provider: OAuthProviderName | null }
  | { readonly source: OAuthProviderName; readonly url: string; readonly provider: OAuthProviderName };

export interface AccountAvatarRuntime {
  readonly resolvePrincipal: PrincipalResolver;
  get(request: Parameters<PrincipalResolver>[0]): Promise<AccountAvatar>;
  update(request: Parameters<PrincipalResolver>[0], body: unknown): Promise<AccountAvatar>;
}

export function accountAvatarStorageUnavailable(): ApiError {
  return new ApiError(503, "AVATAR_STORAGE_UNAVAILABLE", "头像存储暂不可用，请稍后重试");
}

// Walk JPEG marker segments (ITU-T T.81 Annex B) and entropy byte boundaries.
// Bound the decoded dimensions and remove optional metadata without decoding the pixels.
function cleanJpeg(bytes: Buffer): Buffer | null {
  if (bytes[0] !== 0xff || bytes[1] !== SOI) return null;
  let frameComponents = 0;
  let hasScan = false;
  let inScan = false;
  let scanHasData = false;
  let offset = 2;
  let keepFrom = 0;
  const retained: Buffer[] = [];

  while (offset < bytes.length) {
    const markerStart = offset;
    if (bytes[offset++] !== 0xff) {
      if (!inScan) return null;
      scanHasData = true;
      continue;
    }
    let marker = bytes[offset++];
    if (inScan && marker === 0) {
      scanHasData = true;
      continue;
    }
    while (marker === 0xff) marker = bytes[offset++];
    if (marker === undefined) return null;
    if (marker >= RST_FIRST && marker <= RST_LAST) {
      if (!inScan || !scanHasData) return null;
      scanHasData = false;
      continue;
    }
    if (inScan && !scanHasData) return null;
    inScan = false;
    if (marker === EOI) {
      if (!hasScan || offset !== bytes.length) return null;
      if (keepFrom === 0) return bytes;
      retained.push(bytes.subarray(keepFrom));
      return Buffer.concat(retained);
    }

    if (offset + 2 > bytes.length) return null;
    const length = bytes.readUInt16BE(offset);
    const end = offset + length;
    if (length < 2 || end > bytes.length) return null;

    if (marker === SOF_BASELINE || marker === SOF_EXTENDED || marker === SOF_PROGRESSIVE) {
      if (frameComponents > 0 || length < 8 || bytes[offset + 2] !== 8) return null;
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      const count = bytes[offset + 7]!;
      if (width < 1 || width > MAX_JPEG_SIDE || width !== height || count < 1 || count > 4 || length !== 8 + count * 3) return null;
      frameComponents = count;
    } else if (marker === SOS) {
      if (length < 6) return null;
      const count = bytes[offset + 2]!;
      if (count < 1 || count > frameComponents || length !== 6 + count * 2) return null;
      hasScan = true;
      inScan = true;
      scanHasData = false;
    } else if (marker === DRI) {
      if (length !== 4) return null;
    } else if (marker === COMMENT || (marker >= 0xe0 && marker <= 0xef)) {
      const plainJfif = marker === 0xe0 && length === 16 && bytes.toString("ascii", offset + 2, offset + 7) === "JFIF\0" &&
        bytes[end - 2] === 0 && bytes[end - 1] === 0;
      const adobeColors = marker === 0xee && length === 14 && bytes.toString("ascii", offset + 2, offset + 7) === "Adobe";
      if (!plainJfif && !adobeColors) {
        if (keepFrom < markerStart) retained.push(bytes.subarray(keepFrom, markerStart));
        keepFrom = end;
      }
    } else if (marker !== DQT && marker !== DHT) {
      return null;
    }
    offset = end;
  }
  return null;
}

function readJpegBase64(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith(JPEG_PREFIX) || value.length > JPEG_PREFIX.length + MAX_BASE64_LENGTH) {
    throw apiErrors.invalidInput();
  }
  const base64 = value.slice(JPEG_PREFIX.length);
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > MAX_JPEG_BYTES || bytes.toString("base64") !== base64) throw apiErrors.invalidInput();
  const clean = cleanJpeg(bytes);
  if (!clean) throw apiErrors.invalidInput();
  return clean.toString("base64");
}

function readUpdate(body: unknown) {
  const input = asObject(body);
  const mode = input.source;
  if (mode === "custom") {
    allowedFields(input, ["source", "image"]);
    return { mode, imageBase64: readJpegBase64(input.image) };
  }
  allowedFields(input, ["source"]);
  if (mode !== "provider" && mode !== "default") throw apiErrors.invalidInput();
  return { mode, imageBase64: null };
}

const AVATAR_COLUMNS = "mode, provider, provider_url, replace(encode(custom_image, 'base64'), chr(10), '') AS image_base64";

function toAvatar(row: Record<string, unknown> | undefined): AccountAvatar {
  const candidate = row?.provider;
  const provider = isOAuthProviderName(candidate) ? candidate : null;
  if (row?.mode === "custom") {
    const image = textColumnOrNull(row.image_base64, "auth_account_avatars.custom_image");
    if (image) return { source: "custom", url: JPEG_PREFIX + image, provider };
  }
  if (row?.mode === "provider" && provider) {
    const url = textColumnOrNull(row.provider_url, "auth_account_avatars.provider_url");
    if (url) return { source: provider, url, provider };
  }
  return { source: "default", url: null, provider };
}

export async function assertAccountAvatarStorage(driver: PgDriver): Promise<void> {
  await driver.query(query("SELECT account_id, mode, custom_image, provider, provider_url FROM auth_account_avatars LIMIT 0"));
  await driver.query(query("SELECT avatar_url FROM auth_oauth_attempts LIMIT 0"));
}

/** Called after provider proof while the account is locked in the same transaction. */
export async function recordProviderAvatar(driver: PgDriver, accountId: string, provider: OAuthProviderName, url: string): Promise<void> {
  await driver.query(query(`INSERT INTO auth_account_avatars (account_id, provider, provider_url) VALUES ($1, $2, $3)
    ON CONFLICT (account_id) DO UPDATE SET provider = EXCLUDED.provider, provider_url = EXCLUDED.provider_url
    WHERE (auth_account_avatars.provider, auth_account_avatars.provider_url) IS DISTINCT FROM (EXCLUDED.provider, EXCLUDED.provider_url)`,
  [accountId, provider, url]));
}

export function createAccountAvatarRuntime(driver: PgTransactionalDriver, resolvePrincipal: PrincipalResolver): AccountAvatarRuntime {
  return {
    resolvePrincipal,
    async get(request) {
      const { userId } = await resolvePrincipal(request);
      const { rows } = await driver.query(query(`SELECT ${AVATAR_COLUMNS} FROM auth_account_avatars WHERE account_id = $1`, [userId]));
      return toAvatar(rows[0]);
    },
    async update(request, body) {
      const { userId } = await resolvePrincipal(request);
      const { mode, imageBase64 } = readUpdate(body);
      return driver.withTransaction(async tx => {
        const account = await tx.query(query("SELECT status FROM accounts WHERE id = $1 FOR UPDATE", [userId]));
        if (account.rows[0]?.status !== "ACTIVE") throw unauthorized();
        const { rows } = await tx.query(query(`INSERT INTO auth_account_avatars (account_id, mode, custom_image)
          VALUES ($1, $2, decode($3, 'base64')) ON CONFLICT (account_id) DO UPDATE
          SET mode = EXCLUDED.mode, custom_image = EXCLUDED.custom_image RETURNING ${AVATAR_COLUMNS}`,
        [userId, mode, imageBase64]));
        return toAvatar(rows[0]);
      });
    },
  };
}

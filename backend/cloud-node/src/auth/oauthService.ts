import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { ApiError, apiErrors } from "../errors.js";
import { booleanColumn, query, textColumn, textColumnOrNull, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { createPgUserRepository } from "../repos/pg/users.js";
import { allowedFields, asObject, textField } from "./input.js";
import type { EmailAuthentication } from "./email.js";
import { createDiscordProvider, createGitHubProvider, createGoogleProvider, createLinuxDoProvider, createQqProvider,
  DISCORD_ISSUER, newOAuthCompletionCode, newOAuthSecret,
  normalizeOAuthCompletionCode, oauthChallenge, oauthErrors, oauthNames, oauthProof, requiresOAuthRegistrationEmail,
  type OAuthProvider, type OAuthProviderName, type OAuthProviderOptions } from "./oauth.js";
import type { PersistentAuthRuntime } from "./persistent.js";
import { unauthorized } from "./principal.js";
import { registrationMailbox } from "./registrationEmail.js";
import type { AuthSessionContext, IssuedTokens } from "./service.js";
import { sha256Hex } from "./tokens.js";

const LIFETIME_SECONDS = 300;
const ATTEMPT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const BROWSER_PROOF = /^[A-Za-z0-9_-]{43}$/;
const ATTEMPT_LOOKUP = "FROM auth_oauth_attempts WHERE id = $1 AND initiator_challenge = $2 AND provider = $3";
const EXPIRED = "expires_at <= clock_timestamp() AS expired";

export interface OAuthServiceOptions extends OAuthProviderOptions {
  readonly driver: PgTransactionalDriver;
  readonly auth: PersistentAuthRuntime;
  readonly admitRegistration?: (clientIp: string, mailbox: string) => Promise<void>;
  readonly rejectReservedRegistrationEmail?: boolean;
  readonly recordVerifiedEmail?: (tx: PgDriver, userId: string) => Promise<void>;
  readonly recordProviderAvatar?: (tx: PgDriver, accountId: string, provider: OAuthProviderName, url: string) => Promise<void>;
  readonly registerWithEmailProof?: EmailAuthentication["registerWithProof"];
  readonly allowWithoutEmail?: boolean;
}

type DesktopReturn = { readonly port: number; readonly token: string };
type CallbackResponse = {
  readonly status: "complete";
  readonly completionCode: string;
  readonly desktopReturn?: DesktopReturn & { readonly attemptId: string };
} |
  { readonly status: "browser-complete" | "cancelled" };
type FinishResponse = { readonly status: "pending" | "confirmation-required" | "linked" } |
  { readonly status: "email-verification-required"; readonly emailOptional?: true } |
  { readonly status: "signed-in"; readonly session: IssuedTokens };
type FinishOutcome = FinishResponse | { readonly status: "registration-admission"; readonly mailbox: string } | ApiError;
const pending = { status: "pending" } as const;

export function oauthBrowserCookieName(provider: OAuthProviderName, attemptId: string): string {
  return `__Host-horosa-${provider}-${attemptId}`;
}

function readBrowserBinding(provider: OAuthProviderName, cookieHeader: string | undefined, attemptId: string): string | undefined {
  const prefix = oauthBrowserCookieName(provider, attemptId) + "=";
  const cookies = cookieHeader?.split(";").map(part => part.trim()).filter(part => part.startsWith(prefix));
  if (cookies?.length !== 1) return;
  const value = cookies[0]!.slice(prefix.length);
  if (BROWSER_PROOF.test(value)) return value;
}

// The provider verifier stays on the server and is independent of public OAuth state.
function browserBindingFor(provider: OAuthProviderName, verifier: string, id: string): string {
  return createHmac("sha256", verifier).update(`horosa:${provider}:browser:v1:${id}`).digest("base64url");
}

const browserCompletionHash = (id: string, binding: string) => sha256Hex(id + ":browser:" + binding);

function desktopReturnFor(port: unknown, token: unknown): DesktopReturn {
  if (typeof port !== "number" || !Number.isInteger(port) || port < 1024 || port > 65535) throw apiErrors.invalidInput();
  return { port, token: oauthProof(token) };
}

function readCallbackState(value: unknown) {
  if (typeof value !== "string" || value.length > 93) throw apiErrors.invalidInput();
  const [nonce, port, token, extra] = value.split(".");
  oauthProof(nonce);
  if (port === undefined) return { state: value };
  if (extra !== undefined || !/^[1-9]\d{3,4}$/.test(port)) throw apiErrors.invalidInput();
  return { state: value, desktopReturn: desktopReturnFor(Number(port), token) };
}

function checkLifetime(row: Record<string, unknown>, provider: OAuthProviderName): void {
  if (booleanColumn(row.expired, "auth_oauth_attempts.expired") || row.status === "used") throw oauthErrors(provider).expired();
}

async function identityOwner(driver: PgDriver, provider: OAuthProviderName, subject: string): Promise<string | null> {
  const result = await driver.query(query("SELECT account_id FROM auth_oauth_identities WHERE provider = $1 AND provider_subject = $2", [provider, subject]));
  return textColumnOrNull(result.rows[0]?.account_id, "auth_oauth_identities.account_id");
}

async function accountIdentity(driver: PgDriver, provider: OAuthProviderName, accountId: string): Promise<string | null> {
  const result = await driver.query(query("SELECT provider_subject FROM auth_oauth_identities WHERE provider = $1 AND account_id = $2", [provider, accountId]));
  return textColumnOrNull(result.rows[0]?.provider_subject, "auth_oauth_identities.provider_subject");
}

async function linkIdentity(driver: PgDriver, provider: OAuthProviderName, subject: string, accountId: string): Promise<void> {
  await driver.query(query("INSERT INTO auth_oauth_identities (provider, provider_subject, account_id) VALUES ($1, $2, $3)", [provider, subject, accountId]));
}

export async function assertOAuthStorage(driver: PgDriver): Promise<void> {
  await driver.query(query(`SELECT id, provider, state_hash, initiator_challenge, provider_verifier, completion_hash, intent, status, account_id,
    password_fingerprint, provider_subject, verified_email, display_name, expires_at FROM auth_oauth_attempts LIMIT 0`));
  await driver.query(query("SELECT provider, provider_subject, account_id FROM auth_oauth_identities LIMIT 0"));
}

const extendedOAuthMigrations = {
  discord: "005_discord_oauth.sql",
  qq: "006_qq_oauth.sql",
  linuxdo: "007_linuxdo_oauth.sql",
} as const;

async function assertExtendedOAuthStorage(driver: PgDriver, provider: keyof typeof extendedOAuthMigrations): Promise<void> {
  // Limit deparsing to the current account tables. Other schemas can be dropped during parallel tests.
  const { rows } = await driver.query(query(`WITH account_constraints AS MATERIALIZED (
    SELECT oid FROM pg_constraint WHERE contype = 'c' AND convalidated
      AND (conrelid, conname) IN (
        (to_regclass('auth_oauth_identities'), 'auth_oauth_identities_provider_check'),
        (to_regclass('auth_oauth_identities'), 'auth_oauth_identities_provider_subject_check'),
        (to_regclass('auth_oauth_attempts'), 'auth_oauth_attempts_provider_check'),
        (to_regclass('auth_oauth_attempts'), 'auth_oauth_attempts_provider_subject_check'),
        (to_regclass('auth_account_avatars'), 'auth_account_avatars_provider_check')
      )
    )
    SELECT count(*) AS matched FROM account_constraints
    WHERE strpos(pg_get_constraintdef(oid), quote_literal($1::text)) > 0`, [provider]));
  if (Number(rows[0]?.matched) !== 5) {
    throw new Error(`${oauthNames[provider]} OAuth storage requires migration ${extendedOAuthMigrations[provider]}`);
  }
}

export function assertDiscordOAuthStorage(driver: PgDriver): Promise<void> {
  return assertExtendedOAuthStorage(driver, "discord");
}

export function assertQqOAuthStorage(driver: PgDriver): Promise<void> {
  return assertExtendedOAuthStorage(driver, "qq");
}

export function assertLinuxDoOAuthStorage(driver: PgDriver): Promise<void> {
  return assertExtendedOAuthStorage(driver, "linuxdo");
}

export async function pruneExpiredOAuth(driver: PgDriver): Promise<void> {
  await driver.query(query(`DELETE FROM auth_oauth_attempts WHERE id IN (SELECT id FROM auth_oauth_attempts
    WHERE expires_at <= clock_timestamp() ORDER BY expires_at LIMIT 1000 FOR UPDATE SKIP LOCKED)`));
}

export function createGitHubOAuth(options: OAuthServiceOptions) {
  return createProviderOAuth("github", createGitHubProvider(options), options);
}

export function createGoogleOAuth(options: OAuthServiceOptions) {
  return createProviderOAuth("google", createGoogleProvider(options), options);
}

export function createDiscordOAuth(options: OAuthServiceOptions) {
  return createProviderOAuth("discord", createDiscordProvider(options), options);
}

export function createQqOAuth(options: OAuthServiceOptions) {
  return createProviderOAuth("qq", createQqProvider(options), options);
}

export function createLinuxDoOAuth(options: OAuthServiceOptions) {
  return createProviderOAuth("linuxdo", createLinuxDoProvider(options), options);
}

export interface OAuthProviderStatus {
  readonly providers: OAuthProviderName[];
  readonly githubLinked: boolean;
  readonly googleLinked?: boolean;
  readonly discordLinked?: boolean;
  readonly qqLinked?: boolean;
  readonly linuxdoLinked?: boolean;
}

export function createProviderOAuth(provider: OAuthProviderName, protocol: OAuthProvider, options: Omit<OAuthServiceOptions, keyof OAuthProviderOptions>) {
  const { driver, auth, admitRegistration, recordProviderAvatar, registerWithEmailProof } = options;
  const errors = oauthErrors(provider);
  const requiresRegistrationEmail = requiresOAuthRegistrationEmail(provider);
  const emailOptional = requiresRegistrationEmail && options.allowWithoutEmail === true;

  async function useAttempt(tx: PgDriver, id: string): Promise<void> {
    const updated = await tx.query(query(`UPDATE auth_oauth_attempts SET status = 'used', account_id = NULL, password_fingerprint = NULL,
      provider_subject = NULL, verified_email = NULL, display_name = NULL, completion_hash = NULL${recordProviderAvatar ? ", avatar_url = NULL" : ""}
      WHERE id = $1 AND expires_at > clock_timestamp() RETURNING id`, [id]));
    if (updated.rows.length !== 1) throw errors.expired();
  }

  async function applyAvatar(tx: PgDriver, attempt: Record<string, unknown>, accountId: string): Promise<void> {
    const url = textColumnOrNull(attempt.avatar_url, "auth_oauth_attempts.avatar_url");
    if (url) await recordProviderAvatar?.(tx, accountId, provider, url);
  }

  async function providers(authorization?: string): Promise<OAuthProviderStatus> {
    const account = authorization ? (await auth.service.authenticate(authorization)).user.id : null;
    const linked = account !== null && (await accountIdentity(driver, provider, account)) !== null;
    return { providers: [provider], githubLinked: provider === "github" && linked,
      ...(provider !== "github" ? { [provider + "Linked"]: linked } : {}) };
  }

  async function start(body: unknown, authorization?: string, _clientIp?: string, browserSignIn = false) {
    const input = asObject(body);
    allowedFields(input, ["intent", "challenge", "password", "desktopReturn", ...(provider === "qq" ? ["display"] : [])]);
    const intent = input.intent;
    if ((intent !== "link" && intent !== "login") || (intent === "login" && input.password !== undefined)) throw apiErrors.invalidInput();
    if (input.display !== undefined && input.display !== "mobile") throw apiErrors.invalidInput();
    let desktopReturn: DesktopReturn | undefined;
    if (input.desktopReturn !== undefined) {
      if (intent !== "login") throw apiErrors.invalidInput();
      const destination = asObject(input.desktopReturn);
      allowedFields(destination, ["port", "token"]);
      desktopReturn = desktopReturnFor(destination.port, destination.token);
    }
    const challenge = oauthProof(input.challenge);
    const local = intent === "link" ? await auth.service.verifyForLink(authorization, textField(input, "password", 1, 256)) : null;
    if (local && !local.user.passwordHash) throw errors.linkPassword();

    const id = randomUUID(), verifier = newOAuthSecret();
    // The digest records the exact redirect parameters together with the random state.
    const state = newOAuthSecret() + (desktopReturn ? `.${desktopReturn.port}.${desktopReturn.token}` : "");
    const authorizationUrl = protocol.authorizationUrl(state, verifier, input.display === "mobile");
    await driver.query(query(`INSERT INTO auth_oauth_attempts (id, state_hash, initiator_challenge, provider_verifier, intent,
      status, account_id, password_fingerprint, expires_at, provider)
      VALUES ($1, $2, $3, $4, $5, 'waiting', $6, $7, clock_timestamp() + $8 * interval '1 second', $9)`,
    [id, sha256Hex(state), challenge, verifier, intent, local?.user.id ?? null,
      local?.user.passwordHash ? sha256Hex(local.user.passwordHash) : null, LIFETIME_SECONDS, provider]));
    return { attemptId: id, authorizationUrl, expiresIn: LIFETIME_SECONDS,
      ...(intent === "login" && browserSignIn && !desktopReturn ? { browserBinding: browserBindingFor(provider, verifier, id) } : {}) };
  }

  type CallbackSettlement = { status: "cancelled" | "failed" } |
    { status: "ready"; subject: string; email: string | null; displayName: string; completionHash: string; avatarUrl?: string };

  async function settleCallback(id: string, settlement: CallbackSettlement): Promise<void> {
    const result = settlement.status === "ready" ? settlement : null;
    const updated = await driver.query(query(`UPDATE auth_oauth_attempts SET status = $2, provider_subject = $3, verified_email = $4,
      display_name = $5, completion_hash = $6${recordProviderAvatar ? ", avatar_url = $7" : ""}
      WHERE id = $1 AND status = 'exchanging' AND expires_at > clock_timestamp() RETURNING id`,
    [id, settlement.status, result?.subject ?? null, result?.email ?? null, result?.displayName ?? null, result?.completionHash ?? null,
      ...(recordProviderAvatar ? [result?.avatarUrl ?? null] : [])]));
    if (updated.rows.length !== 1) throw oauthErrors(provider).expired();
  }

  async function callback(unsafeQuery: unknown, cookieHeader?: string): Promise<CallbackResponse> {
    const input = asObject(unsafeQuery);
    const cancelled = input.error === "access_denied" && input.code === undefined;
    if (provider === "discord" && input.iss !== DISCORD_ISSUER && !(cancelled && input.iss === undefined)) {
      throw apiErrors.invalidInput();
    }
    const { state, desktopReturn } = readCallbackState(input.state);
    const claimed = await driver.query(query(`WITH waiting AS (
      SELECT id, provider_verifier FROM auth_oauth_attempts WHERE state_hash = $1 AND provider = $2 AND status = 'waiting'
        AND expires_at > clock_timestamp() FOR UPDATE
    ) UPDATE auth_oauth_attempts AS attempt SET status = 'exchanging', provider_verifier = NULL
      FROM waiting WHERE attempt.id = waiting.id RETURNING attempt.id, attempt.intent, waiting.provider_verifier`, [sha256Hex(state), provider]));
    const attempt = claimed.rows[0];
    if (!attempt) throw apiErrors.invalidInput();
    const id = textColumn(attempt.id, "auth_oauth_attempts.id");

    if (cancelled) {
      await settleCallback(id, { status: "cancelled" });
      return { status: "cancelled" };
    }
    if (input.error !== undefined) {
      await settleCallback(id, { status: "failed" });
      throw errors.provider();
    }
    if (typeof input.code !== "string" || !/^[\x21-\x7e]{1,2048}$/.test(input.code)) {
      await settleCallback(id, { status: "failed" });
      throw apiErrors.invalidInput();
    }

    const verifier = textColumn(attempt.provider_verifier, "auth_oauth_attempts.provider_verifier");
    let result: Awaited<ReturnType<typeof protocol.exchangeIdentity>>;
    try {
      result = await protocol.exchangeIdentity(input.code, verifier,
        async subject => attempt.intent === "login" && (await identityOwner(driver, provider, subject)) === null);
    } catch {
      await settleCallback(id, { status: "failed" });
      throw errors.provider();
    }
    const binding = attempt.intent === "login" && !desktopReturn ? readBrowserBinding(provider, cookieHeader, id) : undefined;
    if (binding && timingSafeEqual(Buffer.from(binding), Buffer.from(browserBindingFor(provider, verifier, id)))) {
      await settleCallback(id, { status: "ready", ...result, completionHash: browserCompletionHash(id, binding) });
      return { status: "browser-complete" };
    }
    const completionCode = newOAuthCompletionCode();
    await settleCallback(id, { status: "ready", ...result, completionHash: sha256Hex(id + ":" + completionCode) });
    return { status: "complete", completionCode, ...(desktopReturn ? { desktopReturn: { ...desktopReturn, attemptId: id } } : {}) };
  }

  async function linkAtFinish(tx: PgDriver, attempt: Record<string, unknown>, id: string, subject: string, linkedAccount: string | null,
    local: AuthSessionContext | null): Promise<FinishOutcome> {
    if (!local || local.user.id !== attempt.account_id) throw unauthorized();
    const accountId = local.user.id;
    const account = await createPgUserRepository(tx).findByIdForUpdate(accountId);
    if (!account || account.status !== "ACTIVE") throw unauthorized();
    if (!account.passwordHash || sha256Hex(account.passwordHash) !== attempt.password_fingerprint) {
      await useAttempt(tx, id);
      return errors.linkPassword();
    }
    const session = await tx.query(query(`SELECT id FROM sessions WHERE id = $1 AND user_id = $2 AND revoked = false
      AND access_expires > clock_timestamp() AND refresh_expires > clock_timestamp() FOR UPDATE`, [local.session.id, accountId]));
    if (session.rows.length !== 1) throw unauthorized();
    const existingSubject = await accountIdentity(tx, provider, accountId);
    if ((linkedAccount !== null && linkedAccount !== accountId) || (existingSubject !== null && existingSubject !== subject)) {
      await useAttempt(tx, id);
      return errors.conflict();
    }
    if (linkedAccount === null) await linkIdentity(tx, provider, subject, accountId);
    await applyAvatar(tx, attempt, accountId);
    await useAttempt(tx, id);
    return { status: "linked" };
  }

  async function finishInTransaction(id: string, challenge: string, local: AuthSessionContext | null,
    proof: { code: unknown; browserBinding?: string; emailRegistration: unknown; continueWithoutEmail: boolean },
    admitted: boolean, clientIp?: string): Promise<FinishOutcome> {
    return driver.withTransaction(async tx => {
      const result = await tx.query(query(`SELECT intent, status, account_id, password_fingerprint, provider_subject, verified_email,
        display_name, completion_hash${recordProviderAvatar ? ", avatar_url" : ""}, ${EXPIRED} ${ATTEMPT_LOOKUP} FOR UPDATE`, [id, challenge, provider]));
      const attempt = result.rows[0];
      if (!attempt) throw unauthorized();
      checkLifetime(attempt, provider);
      if (attempt.status === "cancelled") throw errors.cancelled();
      if (attempt.status === "failed") throw errors.provider();
      if (attempt.status !== (admitted ? "admitting" : "ready")) return pending;
      const claimedHash = proof.code !== undefined
        ? sha256Hex(id + ":" + normalizeOAuthCompletionCode(proof.code, provider))
        : proof.browserBinding && attempt.intent === "login" ? browserCompletionHash(id, proof.browserBinding) : undefined;
      const expectedHash = textColumn(attempt.completion_hash, "auth_oauth_attempts.completion_hash");
      if (!claimedHash || !timingSafeEqual(Buffer.from(claimedHash, "hex"), Buffer.from(expectedHash, "hex"))) {
        if (proof.code === undefined) return { status: "confirmation-required" };
        throw errors.confirmation();
      }

      const subject = textColumn(attempt.provider_subject, "auth_oauth_attempts.provider_subject");
      // This lock is shared by login and link. Different OAuth attempts for
      // the same subject resolve to one identity, even on different instances.
      await tx.query(query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`oauth:${provider}:${subject}`]));
      const linked = await identityOwner(tx, provider, subject);
      if (attempt.intent === "link") return linkAtFinish(tx, attempt, id, subject, linked, local);

      const users = createPgUserRepository(tx);
      const email = textColumnOrNull(attempt.verified_email, "auth_oauth_attempts.verified_email");
      let owner;
      if (linked !== null) {
        owner = await users.findByIdForUpdate(linked);
        if (!owner || owner.status !== "ACTIVE") throw unauthorized();
      } else if (requiresRegistrationEmail && registerWithEmailProof && !proof.continueWithoutEmail) {
        if (proof.emailRegistration === undefined) return { status: "email-verification-required", ...(emailOptional ? { emailOptional: true } : {}) };
        if (!clientIp) throw apiErrors.invalidInput();
        owner = await registerWithEmailProof(tx, proof.emailRegistration, clientIp, textColumn(attempt.display_name, "auth_oauth_attempts.display_name"));
        if (owner instanceof ApiError) return owner;
        await linkIdentity(tx, provider, subject, owner.id);
      } else {
        const registrationEmail = proof.continueWithoutEmail ? null : email;
        let mailbox: string;
        if (proof.continueWithoutEmail) {
          mailbox = `${provider}:${subject}`;
        } else {
          if (!registrationEmail) throw errors.verifiedEmail();
          if (await users.findByEmail(registrationEmail)) {
            await useAttempt(tx, id);
            return errors.conflict();
          }
          try { mailbox = registrationMailbox(registrationEmail, options.rejectReservedRegistrationEmail); }
          catch (error) {
            if (!(error instanceof ApiError)) throw error;
            await useAttempt(tx, id);
            return error;
          }
        }
        if (admitRegistration && !admitted) {
          const reserved = await tx.query(query(`UPDATE auth_oauth_attempts SET status = 'admitting'
            WHERE id = $1 AND expires_at > clock_timestamp() RETURNING id`, [id]));
          if (reserved.rows.length !== 1) throw oauthErrors(provider).expired();
          return { status: "registration-admission", mailbox };
        }
        const displayName = textColumn(attempt.display_name, "auth_oauth_attempts.display_name");
        owner = registrationEmail ? await users.insertIfEmailAvailable({ email: registrationEmail, displayName, passwordHash: null })
          : await users.insertWithoutEmail(displayName);
        if (!owner) {
          await useAttempt(tx, id);
          return errors.conflict();
        }
        if (registrationEmail) await options.recordVerifiedEmail?.(tx, owner.id);
        await linkIdentity(tx, provider, subject, owner.id);
      }
      await applyAvatar(tx, attempt, owner.id);
      const session = await auth.issueSessionForLockedAccount(tx, owner);
      await useAttempt(tx, id);
      return { status: "signed-in", session };
    });
  }

  async function finish(body: unknown, authorization?: string, clientIp?: string, cookieHeader?: string): Promise<FinishResponse> {
    const input = asObject(body);
    allowedFields(input, ["attemptId", "verifier", "completionCode", ...(requiresRegistrationEmail ? ["emailRegistration"] : []),
      ...(emailOptional ? ["continueWithoutEmail"] : [])]);
    const continueWithoutEmail = input.continueWithoutEmail === true;
    if (input.continueWithoutEmail !== undefined && (!continueWithoutEmail || input.emailRegistration !== undefined)) throw apiErrors.invalidInput();
    const id = textField(input, "attemptId", 36, 36);
    if (!ATTEMPT_ID.test(id)) throw apiErrors.invalidInput();
    const challenge = oauthChallenge(oauthProof(input.verifier));
    const hint = (await driver.query(query(`SELECT intent, status, account_id, ${EXPIRED} ${ATTEMPT_LOOKUP}`, [id, challenge, provider]))).rows[0];
    if (!hint) throw unauthorized();
    checkLifetime(hint, provider);
    if ((continueWithoutEmail || input.emailRegistration !== undefined) && hint.intent !== "login") throw apiErrors.invalidInput();
    const local = hint.intent === "link" ? await auth.service.authenticate(authorization) : null;
    if (local && local.user.id !== hint.account_id) throw unauthorized();

    const proof = { code: input.completionCode, browserBinding: readBrowserBinding(provider, cookieHeader, id),
      emailRegistration: input.emailRegistration, continueWithoutEmail };
    let outcome = await finishInTransaction(id, challenge, local, proof, false, clientIp);
    if (!(outcome instanceof ApiError) && outcome.status === "registration-admission") {
      try {
        if (!clientIp || !admitRegistration) throw apiErrors.invalidInput();
        await admitRegistration(clientIp, outcome.mailbox);
        outcome = await finishInTransaction(id, challenge, local, proof, true, clientIp);
      } catch (error) {
        try {
          await driver.query(query(`UPDATE auth_oauth_attempts SET status = 'ready'
            WHERE id = $1 AND status = 'admitting' AND expires_at > clock_timestamp()`, [id]));
        } catch { /* The reservation expires even if PostgreSQL is unavailable during cleanup. */ }
        throw error;
      }
    }
    if (outcome instanceof ApiError) throw outcome;
    if (outcome.status === "registration-admission") throw apiErrors.internal();
    return outcome;
  }

  return Object.freeze({ providers, start, callback, finish });
}

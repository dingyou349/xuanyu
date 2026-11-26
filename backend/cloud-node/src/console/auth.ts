import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PersistentAuthRuntime } from '../auth/persistent.js';
import { allowedFields, emailField, textField } from '../auth/input.js';
import { hashPassword, passwordByteLength, verifyAccountPassword } from '../auth/password.js';
import { registrationMailbox } from '../auth/registrationEmail.js';
import type { AuthThrottle } from '../auth/throttle.js';
import { affectedRows, booleanColumn, query, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { ConsoleError, objectBody } from './http.js';
import { isoInstant, wireVersion } from '../memberships/resolver.js';
import { consoleEmailProof, consoleEmailTicket, createConsoleEmailMfa, invalidConsoleEmailCode, type ConsoleEmailMfaOptions } from './emailMfa.js';

const ACCESS_SECONDS = 600;
const REFRESH_SECONDS = 7 * 86400;
const MAX_RECOVERY_DELIVERIES = 2;
const MIN_ADMIN_PASSWORD_CHARACTERS = 12;
const CAPABILITIES = ['users:read','users:write','memberships:read','memberships:write','products:read','products:write','models:read','models:write','orders:read','orders:refund','audits:read','quality:read','quality:write'];
type Row = Record<string,unknown>;
type Platform = 'web'|'native';
export interface ConsolePrincipal {userId:string;sessionId:string;platform:Platform}
export interface ConsoleAuthOptions {
  driver:PgTransactionalDriver;
  auth:PersistentAuthRuntime;
  origins:readonly string[];
  secureCookies?:boolean;
  now?:()=>Date;
  authThrottle?:AuthThrottle;
  emailMfa?:ConsoleEmailMfaOptions;
}
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const unauthorized=()=>new ConsoleError(401,'UNAUTHORIZED','管理会话已失效，请重新登录');
function readNewPassword(body: Record<string, unknown>) {
  const password = textField(body, 'newPassword', MIN_ADMIN_PASSWORD_CHARACTERS, 72);
  if (passwordByteLength(password) > 72)
    throw new ConsoleError(400, 'INVALID_PASSWORD', `新密码至少 ${MIN_ADMIN_PASSWORD_CHARACTERS} 个字符，最多 72 个 UTF-8 字节`);
  return password;
}
function platformOf(value:unknown):Platform {
  if(value!=='web'&&value!=='native')throw new ConsoleError(400,'INVALID_INPUT','会话平台无效');
  return value;
}
function tokenOf(value:unknown,prefix:string):string|null {
  return typeof value==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9_-]{43}$').test(value)?value:null;
}
function accessOf(request:FastifyRequest):string|null {
  const header=request.headers.authorization;
  return typeof header==='string'&&header.startsWith('Bearer ')?tokenOf(header.slice(7),'hca_'):null;
}
function userView(row:Row) {
  return {id:String(row.id),email:String(row.email),displayName:String(row.display_name),role:String(row.role),status:String(row.status),
    createdAt:isoInstant(row.created_at,'accounts.created_at'),version:wireVersion(row.admin_version,'accounts.admin_version'),membershipRevision:wireVersion(row.membership_revision,'accounts.membership_revision')};
}

export function createConsoleAuth(options:ConsoleAuthOptions) {
  const now=options.now??(()=>new Date());
  const recoveryDeliveries = new Set<Promise<void>>();
  const recoveryDispatches = new Set<string>();
  let recoveryClosing = false;
  const emailMfa=options.emailMfa?createConsoleEmailMfa(options.emailMfa,options.driver,now,options.authThrottle):undefined;
  function requireEmailMfa() {
    if(!emailMfa)throw new ConsoleError(404,'NOT_FOUND','邮箱验证尚未配置');
    return emailMfa;
  }
  const allowed=new Set(options.origins);
  const cookieName=options.secureCookies?'__Secure-horosa_admin_refresh':'horosa_admin_refresh';
  const cookiePath='/api/v1/admin/console/session';
  function checkOrigin(request:FastifyRequest,required:boolean):void {
    const origin=request.headers.origin;
    const fetchSite=request.headers['sec-fetch-site'];
    if((typeof origin==='string'&&!allowed.has(origin))||(required&&typeof origin!=='string')||fetchSite==='cross-site')
      throw new ConsoleError(403,'ORIGIN_REJECTED','管理操作来源无效');
  }
  function cookieToken(request:FastifyRequest):string|null {
    const values=(request.headers.cookie??'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(cookieName+'='));
    if(values.length!==1)return null;
    return tokenOf(values[0]!.slice(cookieName.length+1),'hcr_');
  }
  function cookie(reply:FastifyReply,value:string,maxAge:number):void {
    reply.header('set-cookie',`${cookieName}=${value}; Path=${cookiePath}; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${options.secureCookies?'; Secure':''}`);
  }
  function response(row:Row,access:string,refresh:string,platform:Platform,reply:FastifyReply) {
    const expiresIn=Math.max(0,Math.floor((new Date(String(row.access_expires)).getTime()-now().getTime())/1000));
    if(platform==='web')cookie(reply,refresh,Math.max(0,Math.floor((new Date(String(row.refresh_expires)).getTime()-now().getTime())/1000)));
    return {accessToken:access,expiresIn,user:userView(row),capabilities:[...CAPABILITIES],...(platform==='native'?{refreshToken:refresh}:{})};
  }
  async function account(tx:PgDriver,id:string,exclusive=false):Promise<Row> {
    const row=(await tx.query(query(`SELECT id,created_at,email,display_name,role,status,password_hash,admin_version,membership_revision
      FROM accounts WHERE id=$1 FOR ${exclusive?'UPDATE':'SHARE'}`,[id]))).rows[0];
    if(!row||row.status!=='ACTIVE')throw unauthorized();
    if(row.role!=='ADMIN')throw new ConsoleError(403,'FORBIDDEN','需要管理员权限');
    return row;
  }
  async function authorizeConsole(request:FastifyRequest):Promise<ConsolePrincipal> {
    checkOrigin(request,false);
    const access=accessOf(request);
    if(!access)throw unauthorized();
    const row=(await options.driver.query(query(`SELECT s.id,s.user_id,s.platform,a.role,a.status FROM admin_console_sessions s JOIN accounts a ON a.id=s.user_id
      WHERE s.access_hash=$1 AND s.revoked=false AND s.access_expires>$2::timestamptz AND s.refresh_expires>$2::timestamptz`,[sha(access),now().toISOString()]))).rows[0];
    if(!row||row.status!=='ACTIVE')throw unauthorized();
    if(row.role!=='ADMIN')throw new ConsoleError(403,'FORBIDDEN','需要管理员权限');
    const platform=platformOf(row.platform);
    if(!['GET','HEAD','OPTIONS'].includes(request.method))checkOrigin(request,platform==='web');
    return {userId:String(row.user_id),sessionId:String(row.id),platform};
  }
  async function lockActiveSession(tx:PgDriver,principal:ConsolePrincipal,request:FastifyRequest) {
    const active=(await tx.query(query(`SELECT id FROM admin_console_sessions WHERE id=$1 AND user_id=$2 AND access_hash=$3
      AND revoked=false AND access_expires>$4::timestamptz AND refresh_expires>$4::timestamptz FOR UPDATE`,
      [principal.sessionId,principal.userId,sha(accessOf(request)!),now().toISOString()]))).rows[0];
    if(!active)throw unauthorized();
  }
  async function verifyCurrentPassword(principal:ConsolePrincipal,request:FastifyRequest,password:string) {
    await options.authThrottle?.check('login',request.ip,principal.userId);
    const found=await account(options.driver,principal.userId);
    if(!await verifyAccountPassword(password,found.password_hash))
      throw new ConsoleError(400,'CURRENT_PASSWORD_INVALID','当前密码不正确');
    return found.password_hash;
  }
  async function issueSession(tx:PgDriver,owner:Row,platform:Platform) {
    userView(owner);
    const access='hca_'+randomBytes(32).toString('base64url'),refresh='hcr_'+randomBytes(32).toString('base64url');
    const instant=now();
    const inserted=(await tx.query(query(`INSERT INTO admin_console_sessions(id,user_id,platform,created_at,access_hash,refresh_hash,access_expires,refresh_expires,revoked)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,false) RETURNING access_expires,refresh_expires`,
    [randomUUID(),String(owner.id),platform,instant.toISOString(),sha(access),sha(refresh),new Date(instant.getTime()+ACCESS_SECONDS*1000).toISOString(),new Date(instant.getTime()+REFRESH_SECONDS*1000).toISOString()]))).rows[0]!;
    return {row:{...owner,...inserted},access,refresh};
  }
  function challengeBinding(owner:Row,platform:Platform,sessionId:string|null=null) {
    return {userId:String(owner.id),version:wireVersion(owner.admin_version,'accounts.admin_version'),platform,sessionId};
  }
  async function login(request:FastifyRequest,reply:FastifyReply) {
    const body=objectBody(request.body);allowedFields(body,['email','password','platform']);
    const platform=platformOf(body.platform);checkOrigin(request,platform==='web');
    const email=emailField(body),password=textField(body,'password',1,256);
    await options.authThrottle?.check('login',request.ip,email);
    const found=(await options.driver.query(query('SELECT id,password_hash,role,status FROM accounts WHERE email=$1',[email]))).rows[0];
    const verified=await verifyAccountPassword(password,found?.password_hash);
    if(!found||!verified||found.status!=='ACTIVE')throw unauthorized();
    if(found.role!=='ADMIN')throw new ConsoleError(403,'FORBIDDEN','需要管理员权限');
    const result=await options.driver.withTransaction(async tx=>{
      const locked=await account(tx,String(found.id));
      if(locked.password_hash!==found.password_hash||locked.email!==email)throw unauthorized();
      if(emailMfa) {
        const destination=await emailMfa.factor(tx,String(locked.id));
        if(destination!==null) return {pending:await emailMfa.reserve(tx,challengeBinding(locked,platform),'login',destination)} as const;
      }
      return {issued:await issueSession(tx,locked,platform)} as const;
    });
    if(result.pending)return emailMfa!.deliver(result.pending,request.ip);
    return response(result.issued.row,result.issued.access,result.issued.refresh,platform,reply);
  }
  async function completeEmailLogin(request:FastifyRequest,reply:FastifyReply) {
    const mfa=requireEmailMfa();
    const body=objectBody(request.body);allowedFields(body,['challengeId','code','platform']);
    const platform=platformOf(body.platform);checkOrigin(request,platform==='web');
    const proof=consoleEmailProof(body);
    const userId=await mfa.challengeOwner(proof.challengeId,'login',request.ip);
    const result=await options.driver.withTransaction(async tx=>{
      const owner=await account(tx,userId);
      const email=await mfa.consume(tx,challengeBinding(owner,platform),'login',proof);
      if(!email||await mfa.factor(tx,userId)!==email)return null;
      return issueSession(tx,owner,platform);
    });
    if(!result)throw invalidConsoleEmailCode();
    return response(result.row,result.access,result.refresh,platform,reply);
  }
  async function emailMfaStatus(request:FastifyRequest) {
    const principal=await authorizeConsole(request);
    return requireEmailMfa().status(principal.userId);
  }
  async function requestEmailEnrollment(request:FastifyRequest) {
    const principal=await authorizeConsole(request);
    const mfa=requireEmailMfa();
    const body=objectBody(request.body);allowedFields(body,['email','currentPassword']);
    const email=emailField(body),password=textField(body,'currentPassword',1,256);
    registrationMailbox(email);
    const passwordHash=await verifyCurrentPassword(principal,request,password);
    const pending=await options.driver.withTransaction(async tx=>{
      const owner=await account(tx,principal.userId);
      if(owner.password_hash!==passwordHash)throw unauthorized();
      await lockActiveSession(tx,principal,request);
      return mfa.reserve(tx,challengeBinding(owner,principal.platform,principal.sessionId),'enroll',email);
    });
    return mfa.deliver(pending,request.ip);
  }
  async function confirmEmailEnrollment(request:FastifyRequest,reply:FastifyReply) {
    const principal=await authorizeConsole(request);
    const mfa=requireEmailMfa();
    const body=objectBody(request.body);allowedFields(body,['challengeId','code']);
    const proof=consoleEmailProof(body);
    await options.authThrottle?.check('console-email-complete',request.ip,principal.userId);
    const confirmed=await options.driver.withTransaction(async tx=>{
      const owner=await account(tx,principal.userId,true);
      await lockActiveSession(tx,principal,request);
      const binding=challengeBinding(owner,principal.platform,principal.sessionId);
      const email=await mfa.consume(tx,binding,'enroll',proof);
      if(!email)return false;
      if(binding.version>=Number.MAX_SAFE_INTEGER)throw new ConsoleError(409,'VERSION_CONFLICT','账号版本已变化，请重新登录');
      const previous=await mfa.factor(tx,principal.userId);
      const instant=now().toISOString();
      await mfa.bindFactor(tx,principal.userId,email);
      await tx.query(query('UPDATE accounts SET admin_version=admin_version+1 WHERE id=$1',[principal.userId]));
      await tx.query(query('DELETE FROM admin_console_password_recovery_grants WHERE user_id=$1',[principal.userId]));
      await tx.query(query(`DELETE FROM admin_console_email_challenges WHERE user_id=$1 AND purpose='login'`,[principal.userId]));
      const revoked=await tx.query(query('UPDATE admin_console_sessions SET revoked=true WHERE user_id=$1 AND revoked=false',[principal.userId]));
      await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
        VALUES($1,$2,$3,$4,$3,$5,$6,$7::jsonb,$8::jsonb)`,[randomUUID(),instant,principal.userId,'CONSOLE_EMAIL_MFA_BOUND','管理员本人验证登录邮箱',request.id,
        JSON.stringify({configured:previous!==null}),JSON.stringify({configured:true,sessionsRevoked:affectedRows(revoked)})]));
      return true;
    });
    if(!confirmed)throw invalidConsoleEmailCode();
    if(principal.platform==='web')cookie(reply,'',0);
    return {ok:true,reauthenticate:true};
  }
  async function requestPasswordRecovery(request: FastifyRequest) {
    const mfa = requireEmailMfa();
    const body = objectBody(request.body);
    allowedFields(body, ['email', 'recoveryEmail', 'platform']);
    const platform = platformOf(body.platform);
    checkOrigin(request, platform === 'web');
    const email = emailField(body);
    const recoveryEmail = emailField({ email: body.recoveryEmail });
    await options.authThrottle?.check('console-recovery-request', request.ip);
    const ticket = consoleEmailTicket();
    if (recoveryClosing) return ticket;

    async function findRecipient(storage: PgDriver, lock: boolean) {
      const owner = (await storage.query(query(`SELECT id,admin_version FROM accounts
        WHERE email=$1 AND role='ADMIN' AND status='ACTIVE'${lock ? ' FOR SHARE' : ''}`, [email]))).rows[0];
      if (!owner) return null;
      const binding = challengeBinding(owner, platform);
      const codeExpiry = new Date(now().getTime() + ticket.expiresIn * 1000);
      const destination = (await mfa.factor(storage, binding.userId)) ?? (await mfa.initialRecoveryEmail(storage, binding, codeExpiry));
      return destination === recoveryEmail ? binding : null;
    }

    // A recovery ticket does not disclose whether the mailbox exists or whether delivery succeeded.
    const delivery = new Promise<void>(resolve => setImmediate(resolve)).then(async () => {
      const recipient = await findRecipient(options.driver, false);
      if (!recipient || !await mfa.maySendRecovery(recipient.userId)) return;
      const { userId } = recipient;
      if (recoveryDispatches.has(userId) || recoveryDispatches.size >= MAX_RECOVERY_DELIVERIES) return;
      recoveryDispatches.add(userId);
      try {
        await mfa.checkDeliveryLimits('reset', userId, request.ip);
        await options.driver.withTransaction(async tx => {
          const admission = (await tx.query(query("SELECT pg_try_advisory_xact_lock(hashtext('console-password-recovery'), hashtext($1)) AS admitted",
            [userId]))).rows[0];
          if (!booleanColumn(admission?.admitted, 'password recovery admission')) return;
          const current = await findRecipient(tx, true);
          if (!current || current.userId !== userId || current.version !== recipient.version) return;
          const pending = await mfa.reserve(tx, current, 'reset', recoveryEmail, ticket.challengeId);
          // Roll back the reservation if the provider rejects the replacement code.
          await mfa.deliverReserved(pending, tx);
        });
      } finally { recoveryDispatches.delete(userId); }
    }).catch(error => {
      if (!(error && typeof error === 'object' && 'status' in error && error.status === 429))
        request.log.warn({code:'CONSOLE_PASSWORD_RECOVERY_DELIVERY_FAILED'}, 'Management password recovery email failed');
    }).finally(() => recoveryDeliveries.delete(delivery));
    recoveryDeliveries.add(delivery);
    return ticket;
  }
  async function stopRecoveryDeliveries() {
    recoveryClosing = true;
    await Promise.all(recoveryDeliveries);
  }
  async function completePasswordRecovery(request: FastifyRequest, reply: FastifyReply) {
    const mfa = requireEmailMfa();
    const body = objectBody(request.body);
    allowedFields(body, ['challengeId', 'code', 'newPassword', 'platform']);
    const platform = platformOf(body.platform);
    checkOrigin(request, platform === 'web');
    const proof = consoleEmailProof(body);
    const nextPassword = readNewPassword(body);
    const userId = await mfa.challengeOwner(proof.challengeId, 'reset', request.ip);
    const confirmed = await options.driver.withTransaction(async tx => {
      const owner = (await tx.query(query(`SELECT id,admin_version FROM accounts
        WHERE id=$1 AND role='ADMIN' AND status='ACTIVE' FOR UPDATE`, [userId]))).rows[0];
      if (!owner) return false;
      const binding = challengeBinding(owner, platform);
      const verified = await mfa.consume(tx, binding, 'reset', proof);
      if (!verified) return false;
      const factor = await mfa.factor(tx, userId);
      if ((factor ?? await mfa.initialRecoveryEmail(tx, binding)) !== verified) return false;
      const nextHash = await hashPassword(nextPassword, options.auth.config.bcryptCost);
      if (factor === null) await mfa.bindFactor(tx, userId, verified);
      await replacePassword(tx, binding, nextHash, request.id, 'CONSOLE_PASSWORD_RECOVERED', '管理员验证邮箱后重置登录密码');
      await tx.query(query('DELETE FROM admin_console_password_recovery_grants WHERE user_id=$1', [userId]));
      await tx.query(query("DELETE FROM admin_console_email_challenges WHERE user_id=$1 AND purpose IN ('login', 'enroll')", [userId]));
      return true;
    });
    if (!confirmed) throw invalidConsoleEmailCode();
    if (platform === 'web') cookie(reply, '', 0);
    return { ok: true, reauthenticate: true };
  }
  async function refresh(request:FastifyRequest,reply:FastifyReply) {
    const body=objectBody(request.body);allowedFields(body,['platform','refreshToken']);
    const platform=platformOf(body.platform);checkOrigin(request,platform==='web');
    if(platform==='web'&&body.refreshToken!==undefined)throw new ConsoleError(400,'INVALID_INPUT','网页会话只能通过安全 Cookie 续期');
    await options.authThrottle?.check('refresh',request.ip);
    const refresh=platform==='web'?cookieToken(request):tokenOf(body.refreshToken,'hcr_');
    if(!refresh)throw unauthorized();
    const hash=sha(refresh),access='hca_'+randomBytes(32).toString('base64url'),next='hcr_'+randomBytes(32).toString('base64url');
    const result=await options.driver.withTransaction(async tx=>{
      const found=(await tx.query(query('SELECT user_id FROM admin_console_sessions WHERE refresh_hash=$1 AND platform=$2',[hash,platform]))).rows[0];
      if(!found)throw unauthorized();
      const owner=await account(tx,String(found.user_id));
      const instant=now();
      const updated=(await tx.query(query(`UPDATE admin_console_sessions SET previous_access_hash=access_hash,previous_refresh_hash=refresh_hash,access_hash=$3,refresh_hash=$4,access_expires=$5
        WHERE refresh_hash=$1 AND platform=$2 AND revoked=false AND refresh_expires>$6::timestamptz RETURNING access_expires,refresh_expires`,[hash,platform,sha(access),sha(next),new Date(instant.getTime()+ACCESS_SECONDS*1000).toISOString(),instant.toISOString()]))).rows[0];
      if(!updated)throw unauthorized();
      return {...owner,...updated};
    });
    return response(result,access,next,platform,reply);
  }
  async function logout(request:FastifyRequest,reply:FastifyReply) {
    const body=objectBody(request.body);allowedFields(body,['platform','refreshToken']);
    const platform=platformOf(body.platform);checkOrigin(request,platform==='web');
    const access=accessOf(request),refresh=platform==='web'?cookieToken(request):tokenOf(body.refreshToken,'hcr_');
    if(platform==='web'&&body.refreshToken!==undefined)throw new ConsoleError(400,'INVALID_INPUT','网页会话只能通过安全 Cookie 退出');
    // The immediately preceding credentials can revoke, never authenticate, a rotated session.
    // This closes the network race between a refresh response and a user choosing logout.
    if(access||refresh)await options.driver.query(query(`UPDATE admin_console_sessions SET revoked=true WHERE platform=$1 AND
      (access_hash=$2 OR previous_access_hash=$2 OR refresh_hash=$3 OR previous_refresh_hash=$3)`,[platform,access?sha(access):null,refresh?sha(refresh):null]));
    if(platform==='web')cookie(reply,'',0);
    return {ok:true};
  }
  async function replacePassword(tx: PgDriver, owner: { userId: string; version: number }, nextHash: string, requestId: string,
    action: 'PASSWORD_CHANGED' | 'CONSOLE_PASSWORD_RECOVERED', reason: string) {
    const {userId, version} = owner;
    if (version >= Number.MAX_SAFE_INTEGER) throw new ConsoleError(409, 'VERSION_CONFLICT', '账号版本已变化，请重新登录');
    await tx.query(query('UPDATE accounts SET password_hash=$2,admin_version=admin_version+1 WHERE id=$1', [userId, nextHash]));
    const business = await tx.query(query('UPDATE sessions SET revoked=true WHERE user_id=$1 AND revoked=false', [userId]));
    const consoleSessions = await tx.query(query('UPDATE admin_console_sessions SET revoked=true WHERE user_id=$1 AND revoked=false', [userId]));
    await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
      VALUES($1,$2,$3,$4,$3,$5,$6,$7::jsonb,$8::jsonb)`, [randomUUID(), now().toISOString(), userId, action, reason, requestId,
      JSON.stringify({version}), JSON.stringify({version:version+1,sessionsRevoked:affectedRows(business)+affectedRows(consoleSessions)})]));
  }
  async function changePassword(request:FastifyRequest,reply:FastifyReply) {
    const principal=await authorizeConsole(request);
    const body=objectBody(request.body);allowedFields(body,['currentPassword','newPassword']);
    const currentPassword=textField(body,'currentPassword',1,256),nextPassword=readNewPassword(body);
    if(passwordByteLength(currentPassword)>72||nextPassword===currentPassword)
      throw new ConsoleError(400,'INVALID_PASSWORD',`新密码至少 ${MIN_ADMIN_PASSWORD_CHARACTERS} 个字符，最多 72 个 UTF-8 字节，且不能与当前密码相同`);
    const passwordHash=await verifyCurrentPassword(principal,request,currentPassword);
    const nextHash=await hashPassword(nextPassword,options.auth.config.bcryptCost);
    await options.driver.withTransaction(async tx=>{
      const locked=await account(tx,principal.userId,true);
      if(locked.password_hash!==passwordHash)throw unauthorized();
      await lockActiveSession(tx,principal,request);
      await replacePassword(tx,challengeBinding(locked,principal.platform),nextHash,request.id,'PASSWORD_CHANGED','管理员本人修改登录密码');
    });
    if(principal.platform==='web')cookie(reply,'',0);
    return {ok:true,reauthenticate:true};
  }
  async function session(request:FastifyRequest) {
    const principal=await authorizeConsole(request);
    const owner=(await options.driver.query(query('SELECT id,created_at,email,display_name,role,status,admin_version,membership_revision FROM accounts WHERE id=$1',[principal.userId]))).rows[0]!;
    return {user:userView(owner),capabilities:[...CAPABILITIES]};
  }
  return {authorizeConsole,login,completeEmailLogin,emailMfaStatus,requestEmailEnrollment,confirmEmailEnrollment,
    requestPasswordRecovery,completePasswordRecovery,stopRecoveryDeliveries,refresh,logout,session,changePassword};
}

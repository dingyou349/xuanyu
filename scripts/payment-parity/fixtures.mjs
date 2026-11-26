// 构造对拍 fixtures：三对 RSA-2048 密钥 + openssl 自签平台证书 + 微信 v3 / 支付宝 notify 的正反例。
// 结论只落盘到 .artifacts/（根 .gitignore:34 忽略），不写任何真实商户密钥。
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const hex32 = () => crypto.randomBytes(16).toString('hex');
const alnum = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[crypto.randomInt(36)]).join('');
const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');

export const CONFIG = {
  wechat: {
    'app-id': 'wxPARITYTEST0001',
    'merchant-id': '1900000001',
    'private-key-path': 'memory:wechatMerchantPrivateKeyPem',
    'public-key-path': 'memory:wechatPlatformPublicKeyPem',
    'notify-url': 'https://api.horosa.test/api/v1/payments/wechat/notify',
    serial: '5157F09EFDC096DE15EBE81A47057A7232F1B8E1',
    'platform-serial': '3D2B1F0A9C8E7D6B5A4F3E2D1C0B9A8F7E6D5C4B',
    'api-v3-key': 'parity-api-v3-key-0123456789abcd',
  },
  alipay: {
    'app-id': '2021000000000001',
    'merchant-id': '2088000000000001',
    'private-key-path': 'memory:alipayPrivateKeyPem',
    'public-key-path': 'memory:alipayPublicKeyPem',
    'notify-url': 'https://api.horosa.test/api/v1/payments/alipay/notify',
  },
};

function rsaPair() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  return {
    privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    publicPem: publicKey.export({ type: 'spki', format: 'pem' }),
    privateKey,
    publicKey,
  };
}

/** 用 openssl 生成自签平台证书，并从证书里取出公钥 PEM（微信 v3 平台证书形态）。 */
export function platformCertificate({ keyDir, privatePem }) {
  fs.mkdirSync(keyDir, { recursive: true });
  const keyFile = path.join(keyDir, 'wechat-platform-private.pem');
  const certFile = path.join(keyDir, 'wechat-platform-cert.pem');
  const pubFile = path.join(keyDir, 'wechat-platform-public.pem');
  fs.writeFileSync(keyFile, privatePem, 'utf8');
  try {
    execFileSync('openssl', ['version'], { stdio: 'pipe' });
    execFileSync('openssl', [
      'req', '-x509', '-new', '-sha256', '-days', '2', '-key', keyFile,
      '-subj', '/CN=WeChat Pay Platform Parity Test/O=Horosa Parity Test',
      '-out', certFile,
    ], { stdio: 'pipe' });
    execFileSync('openssl', ['x509', '-in', certFile, '-pubkey', '-noout', '-out', pubFile], { stdio: 'pipe' });
    const certPem = fs.readFileSync(certFile, 'utf8');
    const publicPem = fs.readFileSync(pubFile, 'utf8');
    const opensslVersion = execFileSync('openssl', ['version'], { encoding: 'utf8' }).trim();
    return { certPem, publicPem, opensslVersion, selfSigned: true };
  } catch (error) {
    return { certPem: null, publicPem: null, opensslVersion: null, selfSigned: false, error: String(error.message || error) };
  }
}

export function signWechat(platformPrivateKey, ts, nonce, body) {
  return crypto.createSign('RSA-SHA256').update(ts + '\n' + nonce + '\n' + body + '\n', 'utf8').sign(platformPrivateKey, 'base64');
}

export function encryptResource(plaintext, apiV3Key, { nonce = '', aad = null } = {}) {
  const iv = Buffer.from(nonce || alnum(12), 'utf8');
  const associated = aad === null ? 'transaction' : aad;
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(apiV3Key, 'utf8'), iv);
  cipher.setAAD(Buffer.from(associated, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: Buffer.concat([encrypted, tag]).toString('base64'),
    nonce: iv.toString('utf8').length === iv.length ? iv.toString('utf8') : iv.toString('base64'),
    associatedData: associated,
  };
}

function wechatCase({ id, expect, data, eventType, configPatch, mutate, parity = 'strict', note }) {
  // 始终用"正确长度"的 key 加密；configPatch 里的 api-v3-key 只影响判定侧（模拟配置错）
  const encrypted = encryptResource(JSON.stringify(data), CONFIG.wechat['api-v3-key']);
  let resource = {
    algorithm: 'AEAD_AES_256_GCM',
    ciphertext: encrypted.ciphertext,
    associated_data: encrypted.associatedData,
    nonce: encrypted.nonce,
    original_type: eventType.startsWith('REFUND') ? 'refund' : 'transaction',
  };
  if (mutate && mutate.resource) resource = mutate.resource(resource);
  const body = JSON.stringify({
    id: 'EV-' + hex32().toUpperCase(),
    create_time: '2026-10-22T15:47:03+08:00',
    resource_type: 'encrypt-resource',
    event_type: eventType,
    summary: 'Parity fixture',
    resource,
  });
  const patch = configPatch ? { wechat: { ...configPatch } } : undefined;
  return { id, provider: 'wechat', expect, parity, note, configPatch: patch, headers: null, body, _sign: true };
}

/**
 * @returns {{config, keys, cases, meta}} cases 里每个 wechat 用例的 headers 依赖签名时间，
 * 因此由调用方传入 nowSeconds 并在同一时刻完成签名。
 */
export function buildFixtures({ nowSeconds = Math.floor(Date.now() / 1000), keyDir } = {}) {
  const platform = rsaPair();
  const merchant = rsaPair();
  const alipayMerchant = rsaPair();
  const alipayPlatform = rsaPair();
  const cert = platformCertificate({ keyDir, privatePem: platform.privatePem });
  const platformPublicPem = cert.publicPem || platform.publicPem;

  const keys = {
    wechatPlatformPrivateKeyPem: platform.privatePem,
    wechatPlatformPublicKeyPem: platformPublicPem,
    wechatMerchantPrivateKeyPem: merchant.privatePem,
    alipayPrivateKeyPem: alipayMerchant.privatePem,
    alipayPublicKeyPem: alipayPlatform.publicPem,
    platformCertPem: cert.certPem,
    opensslVersion: cert.opensslVersion,
    platformPublicFromCert: Boolean(cert.publicPem),
  };

  const cases = [];
  const push = (item) => cases.push(item);
  const sign = (body, ts, nonce) => signWechat(platform.privateKey, ts, nonce, body);
  const headersFor = (ts, nonce, serial, signature) => ({
    'Wechatpay-Timestamp': ts,
    'Wechatpay-Nonce': nonce,
    'Wechatpay-Serial': serial,
    'Wechatpay-Signature': signature,
  });

  const tradeNo = hex32();
  const transaction = {
    mchid: CONFIG.wechat['merchant-id'],
    appid: CONFIG.wechat['app-id'],
    out_trade_no: tradeNo,
    transaction_id: '4200000000202610220000000001',
    trade_type: 'NATIVE',
    trade_state: 'SUCCESS',
    trade_state_desc: '支付成功',
    bank_type: 'OTHERS',
    success_time: '2026-10-22T15:47:00+08:00',
    amount: { total: 100, payer_total: 100, currency: 'CNY', payer_currency: 'CNY' },
  };
  const refund = {
    mchid: CONFIG.wechat['merchant-id'],
    out_trade_no: tradeNo,
    out_refund_no: 'refund' + tradeNo,
    transaction_id: '4200000000202610220000000001',
    refund_id: '503000000000000000000000000001',
    refund_status: 'SUCCESS',
    success_time: '2026-10-22T15:48:00+08:00',
    amount: { total: 100, refund: 100, payer_total: 100, payer_refund: 100, currency: 'CNY' },
  };

  const mk = (spec) => {
    const item = wechatCase(spec);
    if (spec.headers) {
      item.headers = spec.headers;
    } else {
      const ts = String(spec.ts !== undefined ? spec.ts : nowSeconds);
      const nonce = spec.nonce || alnum(16);
      const serial = spec.serial || CONFIG.wechat['platform-serial'];
      const bodyToSign = spec.signBody !== undefined ? spec.signBody : item.body;
      let signature = spec.signature || sign(bodyToSign, ts, nonce);
      if (spec.mutateSignature) signature = spec.mutateSignature(signature);
      item.headers = headersFor(ts, spec.headerNonce || nonce, spec.headerSerial || serial, signature);
    }
    return item;
  };

  // ---- 微信正例 ----
  push(mk({ id: 'wechat-transaction-ok', expect: 'accepted', data: transaction, eventType: 'TRANSACTION.SUCCESS', note: '正例：交易成功回调' }));
  push(mk({ id: 'wechat-refund-ok', expect: 'accepted', data: refund, eventType: 'REFUND.SUCCESS', note: '正例：退款成功回调' }));

  // ---- 微信签名层反例（报文未加密内容不变）----
  push(mk({ id: 'wechat-timestamp-skew', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', ts: nowSeconds - 301, note: '时间戳偏移 301s，但签名自洽' }));
  push(mk({ id: 'wechat-timestamp-nan', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', ts: 'not-a-number', note: '时间戳非数字，触发 NumberFormatException 路径' }));
  push(mk({ id: 'wechat-nonce-mismatch', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', headerNonce: alnum(16), note: '头里的 nonce 与签名串不一致' }));
  push(mk({ id: 'wechat-serial-mismatch', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', serial: '0000000000000000000000000000000000000000', note: '平台证书序列号不匹配' }));
  push(mk({
    id: 'wechat-signature-tampered', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS',
    note: '签名尾部字节被改（仍为合法 base64）',
    mutateSignature: (sig) => {
      const bytes = Buffer.from(sig, 'base64');
      bytes[bytes.length - 1] = bytes[bytes.length - 1] ^ 0x01;
      return bytes.toString('base64');
    },
  }));
  push(mk({ id: 'wechat-signature-bad-base64', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', signature: 'not*a*base64*string!', note: '签名非合法 base64' }));
  push(mk({ id: 'wechat-body-tampered', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', signBody: '{"event_type":"TRANSACTION.SUCCESS","resource":{}}', note: 'body 被改但签名对应原 body' }));
  push(mk({ id: 'wechat-header-missing', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', headers: {}, note: '缺少全部微信签名头' }));

  // 先改完资源再签名：签名合法，考验解密/业务校验
  const resign = (item, mutate) => {
    const parsed = JSON.parse(item.body);
    parsed.resource = mutate(parsed.resource);
    item.body = JSON.stringify(parsed);
    const ts = String(nowSeconds);
    const nonce = alnum(16);
    item.headers = headersFor(ts, nonce, CONFIG.wechat['platform-serial'], sign(item.body, ts, nonce));
    return item;
  };

  push(resign(mk({ id: 'wechat-aad-mismatch', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', note: 'AAD 被换，签名对篡改后的 body 有效' }),
    (r) => ({ ...r, associated_data: 'not-the-same-aad' })));
  push(resign(mk({ id: 'wechat-ciphertext-tampered', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', note: '密文尾部翻转一位' }),
    (r) => {
      const bytes = Buffer.from(r.ciphertext, 'base64');
      bytes[bytes.length - 20] = bytes[bytes.length - 20] ^ 0x01;
      return { ...r, ciphertext: bytes.toString('base64') };
    }));
  push(resign(mk({ id: 'wechat-algorithm-wrong', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', note: 'algorithm 非 AEAD_AES_256_GCM' }),
    (r) => ({ ...r, algorithm: 'AES_256_GCM' })));
  push(mk({ id: 'wechat-event-type-unknown', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.CLOSED', note: 'event_type 不在白名单' }));
  push(mk({ id: 'wechat-amount-not-integer', expect: 'rejected', data: { ...transaction, amount: { total: 100.5, currency: 'CNY' } }, eventType: 'TRANSACTION.SUCCESS', note: 'amount.total 非整数' }));
  push(mk({ id: 'wechat-amount-string', expect: 'rejected', data: { ...transaction, amount: { total: '100', currency: 'CNY' } }, eventType: 'TRANSACTION.SUCCESS', note: 'amount.total 是字符串' }));
  push(mk({ id: 'wechat-out-trade-no-dashed', expect: 'rejected', data: { ...transaction, out_trade_no: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }, eventType: 'TRANSACTION.SUCCESS', note: 'out_trade_no 带横线，不是 32 位 hex' }));
  push(mk({ id: 'wechat-refund-no-prefix', expect: 'rejected', data: { ...refund, out_refund_no: 'rf' + tradeNo }, eventType: 'REFUND.SUCCESS', note: 'out_refund_no 未以 refund+out_trade_no 组成' }));
  push(mk({ id: 'wechat-refund-amount-mismatch', expect: 'rejected', data: { ...refund, amount: { ...refund.amount, refund: 99 } }, eventType: 'REFUND.SUCCESS', note: '退款金额与总额不等' }));
  push(mk({ id: 'wechat-api-v3-key-short', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', configPatch: { 'api-v3-key': 'too-short-api-v3-key' }, note: 'api-v3-key 非 32 字节' }));
  push(mk({ id: 'wechat-config-missing', expect: 'rejected', data: transaction, eventType: 'TRANSACTION.SUCCESS', configPatch: { 'merchant-id': '' }, note: '必填配置缺省 → 503' }));
  push(mk({ id: 'wechat-currency-missing', expect: 'accepted', data: { ...transaction, amount: { total: 100 } }, eventType: 'TRANSACTION.SUCCESS', note: 'amount.currency 缺省，确认结果 currency 为空串' }));

  // ---- 支付宝 ----
  const alipayCanonical = (params) => Object.keys(params)
    .filter((k) => k !== 'sign' && k !== 'sign_type')
    .filter((k) => params[k] !== null && params[k] !== undefined && params[k] !== '')
    .sort()
    .map((k) => k + '=' + params[k])
    .join('&');
  const alipaySign = (params) => crypto.createSign('RSA-SHA256').update(alipayCanonical(params), 'utf8').sign(alipayPlatform.privateKey, 'base64');
  const alipayBase = () => ({
    notify_time: '2026-10-22 15:47:03',
    notify_type: 'trade_status_sync',
    notify_id: 'ac05099524730693a8b330c5ecf72da9786',
    app_id: CONFIG.alipay['app-id'],
    charset: 'utf-8',
    version: '1.0',
    sign_type: 'RSA2',
    trade_no: '2026102222001400000000000001',
    out_trade_no: hex32(),
    trade_status: 'TRADE_SUCCESS',
    total_amount: '100.00',
    seller_id: CONFIG.alipay['merchant-id'],
    buyer_id: '2088100000000001',
    gmt_payment: '2026-10-22 15:47:00',
    subject: 'Horosa 付费咨询',
    currency: 'CNY',
  });
  const alipayCase = ({ id, expect, params, signWith, configPatch, parity = 'strict', note }) => {
    const finalParams = signWith ? signWith({ ...params }) : { ...params, sign: alipaySign(params) };
    const patch = configPatch ? { alipay: { ...configPatch } } : undefined;
    return { id, provider: 'alipay', expect, parity, note, configPatch: patch, params: finalParams };
  };

  push(alipayCase({ id: 'alipay-ok', expect: 'accepted', params: alipayBase(), note: '正例：TRADE_SUCCESS' }));
  push(alipayCase({ id: 'alipay-amount-tampered', expect: 'rejected', params: alipayBase(), note: '签名后篡改 total_amount',
    signWith: (p) => { p.sign = alipaySign(p); p.total_amount = '1.00'; return p; } }));
  push(alipayCase({ id: 'alipay-sign-bad-base64', expect: 'rejected', params: alipayBase(), note: 'sign 非合法 base64',
    signWith: (p) => { p.sign = '!!!not-base64!!!'; return p; } }));
  push(alipayCase({ id: 'alipay-sign-type-rsa1', expect: 'rejected', params: alipayBase(), note: 'sign_type=RSA1（签名仍是 RSA2）',
    signWith: (p) => { p.sign = alipaySign(p); p.sign_type = 'RSA1'; return p; } }));
  push(alipayCase({ id: 'alipay-sign-missing', expect: 'rejected', params: alipayBase(), note: '缺少 sign',
    signWith: (p) => p }));
  push(alipayCase({ id: 'alipay-amount-milli', expect: 'rejected', params: { ...alipayBase(), total_amount: '1.005' }, note: '金额 1.005 → intValueExact 抛异常' }));
  push(alipayCase({ id: 'alipay-amount-trailing', expect: 'accepted', params: { ...alipayBase(), total_amount: '1.500' }, note: '金额 1.500 → 150 分' }));
  push(alipayCase({ id: 'alipay-out-trade-no-dashed', expect: 'rejected', params: { ...alipayBase(), out_trade_no: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }, note: 'out_trade_no 非 32 位 hex' }));
  push(alipayCase({ id: 'alipay-extra-unsigned-param', expect: 'rejected', params: alipayBase(), note: '签名后追加未签名参数',
    signWith: (p) => { p.sign = alipaySign(p); p.extra = 'x'; return p; } }));
  push(alipayCase({ id: 'alipay-currency-missing', expect: 'accepted', params: (() => { const p = alipayBase(); delete p.currency; return p; })(), note: 'currency 缺省 → CNY' }));
  push(alipayCase({ id: 'alipay-empty-value-param', expect: 'accepted', params: { ...alipayBase(), passback_params: '' }, note: '空值参数：Java canonical 跳过空值' }));
  push(alipayCase({ id: 'alipay-config-missing', expect: 'rejected', params: alipayBase(), configPatch: { 'app-id': '' }, note: '必填配置缺省 → 503' }));

  return {
    config: CONFIG,
    keys,
    cases,
    meta: {
      nowSeconds,
      generatedAt: new Date(nowSeconds * 1000).toISOString(),
      keyDir,
      certSelfSigned: cert.selfSigned,
      opensslVersion: cert.opensslVersion,
      note: '所有密钥均为本次运行现场生成的测试密钥，禁止用于任何真实商户环境。',
      tradeNo,
    },
  };
}

export function writeFixtureFiles(fixtures, { fixturePath, keyDir }) {
  fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
  fs.writeFileSync(fixturePath, JSON.stringify(fixtures, null, 2) + '\n', 'utf8');
  for (const [name, value] of Object.entries(fixtures.keys)) {
    if (typeof value !== 'string' || !value.includes('BEGIN')) continue;
    const file = path.join(keyDir, name + '.pem');
    fs.writeFileSync(file, value, 'utf8');
  }
  return { fixturePath, sha256: sha256(fixtures.cases.map((c) => c.id).join('|')) };
}

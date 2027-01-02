import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import { buildDefaultEmailOtpConfig, store } from './server/store.ts';
import {
  checkOtpSendLimits,
  getOtpRuntimeStats,
  isDomainAllowed,
  issueAndSendOtp,
  isValidEmailFormat,
  resolveSmtpAuthCode,
  sendTestOtpEmail,
  verifyAndConsumeOtp,
} from './server/emailService.ts';
import {
  decryptSecret,
  encryptSecret,
  generateTotpCode,
  generateTotpSecret,
  hashPassword,
  isValidHttpUrl,
  maskSecret,
  randomOrderNo,
  randomReqId,
  signToken,
  verifyPassword,
  verifyToken,
  verifyTotpCode,
} from './server/crypto.ts';
import { TenantDatabase, UserRecord } from './server/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_TENANTS = new Set(['tenant_001', 'tenant_002']);

function sendOk<T>(res: Response, data: T, reqId = randomReqId()) {
  res.json({ code: 0, message: 'ok', data, request_id: reqId });
}

function sendErr(res: Response, status: number, code: number, message: string, reqId = randomReqId()) {
  res.status(status).json({ code, message, data: null, request_id: reqId });
}

interface AuthedUserReq extends Request {
  authUser?: {
    userId: number;
    tenantId: string;
    tokenVersion: number;
  };
}

interface AuthedAdminReq extends Request {
  authAdmin?: {
    email: string;
  };
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

function requireUser(req: AuthedUserReq, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (!token) {
    sendErr(res, 401, 40101, '未提供有效的用户访问令牌');
    return;
  }
  const payload = verifyToken(token, 'user');
  if (!payload || !payload.tenant_id || !ALLOWED_TENANTS.has(payload.tenant_id)) {
    sendErr(res, 401, 40102, '用户令牌无效或已过期');
    return;
  }
  const userId = Number(payload.sub);
  const db = store.getTenantDb(payload.tenant_id);
  const user = db.users.find((u) => u.id === userId);
  if (!user || user.status !== 'active') {
    sendErr(res, 403, 40301, '账号已被停用或不存在');
    return;
  }
  if (user.token_version !== payload.ver) {
    sendErr(res, 401, 40102, '会话已失效或被强制下线，请重新登录');
    return;
  }
  req.authUser = { userId, tenantId: payload.tenant_id, tokenVersion: payload.ver };
  next();
}

const ONLY_ADMIN_EMAIL = 'dayou@sotik.cn';

function requireAdmin(req: AuthedAdminReq, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (!token) {
    sendErr(res, 401, 40101, '未提供管理员会话令牌');
    return;
  }
  const payload = verifyToken(token, 'admin');
  if (!payload || payload.sub.toLowerCase() !== ONLY_ADMIN_EMAIL) {
    sendErr(res, 401, 40102, '管理员会话无效或已过期');
    return;
  }
  const adminDb = store.getAdminDb();
  const admin = adminDb.platform_admins.find((a) => a.email.toLowerCase() === ONLY_ADMIN_EMAIL);
  if (!admin && !process.env.GEOFACE_ADMIN_PASSWORD) {
    sendErr(res, 401, 40102, '管理员账户不存在');
    return;
  }
  if (admin && admin.token_version !== payload.ver) {
    sendErr(res, 401, 40102, '管理员会话已撤销，请重新登录');
    return;
  }
  req.authAdmin = { email: ONLY_ADMIN_EMAIL };
  next();
}

function resolveTenantParam(raw: unknown): string {
  const val = typeof raw === 'string' && raw.trim() ? raw.trim() : 'tenant_001';
  if (!ALLOWED_TENANTS.has(val)) {
    throw Object.assign(new Error('无效的租户库标识'), { code: 40001 });
  }
  return val;
}

function computeEntitlement(db: TenantDatabase, userId: number) {
  const nowMs = Date.now();
  const activeSubs = db.subscriptions
    .filter((s) => s.user_id === userId && new Date(s.expires_at).getTime() > nowMs)
    .sort((a, b) => new Date(b.expires_at).getTime() - new Date(a.expires_at).getTime());

  const activeTrial = db.trial_grants
    .filter((t) => t.user_id === userId && t.status === 'active' && t.expires_at && new Date(t.expires_at).getTime() > nowMs)
    .sort((a, b) => new Date(b.expires_at!).getTime() - new Date(a.expires_at!).getTime())[0];

  const pendingTrial = db.trial_grants.find((t) => t.user_id === userId && t.status === 'pending_review');
  const wallet = db.wallet_accounts.find((w) => w.user_id === userId);

  let entitlementSource: 'subscription' | 'trial' | 'expired' = 'expired';
  let expiresAt: string | null = null;
  let planName = '无有效授权';
  if (activeSubs.length > 0) {
    entitlementSource = 'subscription';
    expiresAt = activeSubs[0].expires_at;
    planName = activeSubs[0].plan_name;
  } else if (activeTrial) {
    entitlementSource = 'trial';
    expiresAt = activeTrial.expires_at;
    planName = `免费试用（${activeTrial.days} 天）`;
  }

  return {
    entitlement_active: entitlementSource !== 'expired',
    source: entitlementSource,
    plan_name: planName,
    expires_at: expiresAt,
    pending_trial_review: Boolean(pendingTrial),
    balance_cents: wallet?.balance_cents ?? 0,
    wallet_version: wallet?.version ?? 0,
    synced_at: new Date().toISOString(),
  };
}

// Strict user-side projection — NEVER expose protocol_price_cents, gross_margin_cents, or platform tokens!
function sanitizeServiceOrderForUser(order: TenantDatabase['service_orders'][number]) {
  return {
    order_no: order.order_no,
    sku: order.sku,
    media_name: order.media_name,
    title: order.title,
    requirement_text: order.requirement_text,
    customer_price_cents: order.customer_price_cents,
    external_status: order.external_status,
    published_url: order.published_url,
    reject_reason: order.reject_reason,
    status: order.status,
    created_at: order.created_at,
    updated_at: order.updated_at,
  };
}

function sanitizeUser(u: UserRecord) {
  return {
    id: u.id,
    account: u.account,
    display_name: u.display_name,
    status: u.status,
    created_at: u.created_at,
    last_login_at: u.last_login_at,
  };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Security headers (no X-Frame-Options to remain compatible with preview iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Strict opt-in CORS allowlist for packaged desktop clients (never wildcard *)
const ALLOWED_ORIGINS = new Set(
  (process.env.GEOFACE_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

// ========================
// Health & Public Meta
// ========================
app.get('/healthz', (_req, res) => {
  const adminDb = store.getAdminDb();
  const conservation = adminDb.tenant_registry.map((t) =>
    store.computeConservation(store.getTenantDb(t.tenant_id))
  );
  sendOk(res, {
    status: 'ok',
    service: 'geoface-saas-cloud',
    version: '1.0.0',
    tenants_online: conservation.length,
    all_ledgers_balanced: conservation.every((c) => c.is_balanced),
    timestamp: new Date().toISOString(),
  });
});

app.get('/v1/client/meta', (_req, res) => {
  const adminDb = store.getAdminDb();
  sendOk(res, {
    min_client_version: adminDb.global_configs.min_client_version,
    announcement: adminDb.global_configs.announcement,
    trial_days: adminDb.global_configs.trial_days,
    topup_tiers_cents: adminDb.global_configs.topup_tiers_cents,
    topup_min_cents: adminDb.global_configs.topup_min_cents,
    topup_max_cents: adminDb.global_configs.topup_max_cents,
  });
});

// ========================
// User Auth (/v1/auth/*)
// ========================
app.post('/v1/auth/demo-session', async (req, res) => {
  await store.withLock(() => {
    const db = store.getTenantDb('tenant_001');
    const user = db.users.find((u) => u.id === 1);
    if (!user || user.status !== 'active') {
      sendErr(res, 403, 40301, '演示账号已被停用，可在管理后台恢复');
      return;
    }
    user.last_login_at = new Date().toISOString();
    store.saveTenantDb(db);
    const token = signToken({
      sub: String(user.id),
      aud: 'user',
      tenant_id: 'tenant_001',
      ver: user.token_version,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
    });
    sendOk(res, {
      access_token: token,
      token_type: 'Bearer',
      expires_in: 43200,
      user: sanitizeUser(user),
      entitlements: computeEntitlement(db, user.id),
    });
  });
});

app.get('/v1/auth/email/config', (_req, res) => {
  const adminDb = store.getAdminDb();
  const cfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();
  sendOk(res, {
    enabled: cfg.enabled,
    auto_register: cfg.auto_register,
    code_length: cfg.code_length,
    ttl_seconds: cfg.ttl_seconds,
    cooldown_seconds: cfg.cooldown_seconds,
    smtp_configured: Boolean(resolveSmtpAuthCode(cfg)),
  });
});

app.post('/v1/auth/email/send-code', async (req, res) => {
  const { email: rawEmail, account, password } = req.body || {};
  if (password !== undefined && String(password).length > 0) {
    sendErr(res, 400, 40001, '当前仅支持邮箱验证码登录，不接受密码');
    return;
  }
  const email = String(rawEmail ?? account ?? '').trim().toLowerCase();
  if (!isValidEmailFormat(email)) {
    sendErr(res, 400, 40001, '请输入有效的邮箱地址');
    return;
  }
  const adminDb = store.getAdminDb();
  const cfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();
  if (!cfg.enabled) {
    sendErr(res, 403, 40301, '邮箱验证码登录通道暂未开启，请联系管理员');
    return;
  }
  if (!isDomainAllowed(email, cfg.allowed_domains)) {
    sendErr(res, 403, 40301, '当前邮箱域名不在允许登录的白名单内');
    return;
  }
  const ip = getClientIp(req);
  const limitCheck = checkOtpSendLimits(email, ip, cfg);
  if (!limitCheck.ok) {
    sendErr(res, limitCheck.status, limitCheck.code, limitCheck.message);
    return;
  }
  try {
    const result = await issueAndSendOtp({ email, ip, cfg, isProd: IS_PROD });
    sendOk(res, {
      email,
      ...result,
    });
  } catch (err: any) {
    const status = err?.status || 502;
    const code = err?.code || 50201;
    sendErr(res, status, code, err?.message || '验证码邮件发送失败，请检查发信邮箱配置');
  }
});

app.post('/v1/auth/email/verify', async (req, res) => {
  const { email: rawEmail, account, code, password, install_id, fingerprint_hash, client_version } = req.body || {};
  if (password !== undefined && String(password).length > 0) {
    sendErr(res, 400, 40001, '当前仅支持邮箱验证码登录，不接受密码');
    return;
  }
  const email = String(rawEmail ?? account ?? '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();
  if (!isValidEmailFormat(email)) {
    sendErr(res, 400, 40001, '请输入有效的邮箱地址');
    return;
  }
  if (!/^\d{4,8}$/.test(cleanCode)) {
    sendErr(res, 400, 40001, '请输入有效的数字验证码');
    return;
  }
  const adminDb = store.getAdminDb();
  const cfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();
  if (!cfg.enabled) {
    sendErr(res, 403, 40301, '邮箱验证码登录通道暂未开启');
    return;
  }
  if (!isDomainAllowed(email, cfg.allowed_domains)) {
    sendErr(res, 403, 40301, '当前邮箱域名不在允许登录的白名单内');
    return;
  }
  const verifyResult = verifyAndConsumeOtp(email, cleanCode);
  if (!verifyResult.ok) {
    sendErr(res, 401, 40101, verifyResult.message);
    return;
  }

  await store.withLock(() => {
    const db = store.getTenantDb('tenant_001');
    const now = new Date().toISOString();
    let user = db.users.find((u) => u.account === email);
    let isNewUser = false;

    if (!user) {
      if (!cfg.auto_register) {
        sendErr(res, 403, 40301, '该邮箱尚未注册，当前已关闭登录自动注册');
        return;
      }
      isNewUser = true;
      const nextId = db.users.reduce((m, u) => Math.max(m, u.id), 0) + 1;
      user = {
        id: nextId,
        account: email,
        display_name: email.split('@')[0].slice(0, 40),
        password_hash: '',
        status: 'active',
        token_version: 1,
        created_at: now,
        last_login_at: now,
      };
      db.users.push(user);
      db.wallet_accounts.push({ user_id: nextId, balance_cents: 0, version: 0, updated_at: now });
      if (install_id && fingerprint_hash) {
        db.devices.push({
          id: db.devices.reduce((m, d) => Math.max(m, d.id), 0) + 1,
          user_id: nextId,
          install_id: String(install_id).slice(0, 64),
          fingerprint_hash: String(fingerprint_hash).slice(0, 64),
          device_name: 'DESKTOP-CLIENT',
          os_info: 'Tauri Desktop',
          client_version: String(client_version || '1.0.0').slice(0, 20),
          status: 'active',
          created_at: now,
          last_seen_at: now,
        });
      }
    } else {
      if (user.status !== 'active') {
        sendErr(res, 403, 40301, '该账号已被平台停用');
        return;
      }
      user.last_login_at = now;
    }

    store.saveTenantDb(db);
    const token = signToken({
      sub: String(user.id),
      aud: 'user',
      tenant_id: 'tenant_001',
      ver: user.token_version,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
    });
    sendOk(res, {
      access_token: token,
      token_type: 'Bearer',
      expires_in: 43200,
      is_new_user: isNewUser,
      user: sanitizeUser(user),
      entitlements: computeEntitlement(db, user.id),
    });
  });
});

// Password-based user registration & login disabled — unified Email OTP only
app.post('/v1/auth/register', (_req, res) => {
  sendErr(res, 410, 41001, '已切换为邮箱验证码统一登录，不接受密码；未注册邮箱验证后将自动注册');
});

app.post('/v1/auth/login', (_req, res) => {
  sendErr(res, 410, 41001, '已切换为邮箱验证码统一登录，不接受密码；未注册邮箱验证后将自动注册');
});

app.post('/v1/auth/refresh', requireUser, (req: AuthedUserReq, res) => {
  const { userId, tenantId, tokenVersion } = req.authUser!;
  const token = signToken({
    sub: String(userId),
    aud: 'user',
    tenant_id: tenantId,
    ver: tokenVersion,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
  });
  sendOk(res, { access_token: token, token_type: 'Bearer', expires_in: 43200 });
});

app.post('/v1/auth/logout', requireUser, (_req, res) => {
  sendOk(res, { logged_out: true });
});

// ========================
// User Protected Routes (/v1/*)
// ========================
app.post('/v1/devices/register', requireUser, async (req: AuthedUserReq, res) => {
  const { install_id, fingerprint_hash, device_name, os_info, client_version } = req.body || {};
  if (!install_id || !fingerprint_hash) {
    sendErr(res, 400, 40001, 'install_id 与 fingerprint_hash 为必填字段');
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(req.authUser!.tenantId);
    const now = new Date().toISOString();
    let device = db.devices.find((d) => d.install_id === String(install_id));
    if (device) {
      if (device.user_id !== req.authUser!.userId) {
        sendErr(res, 409, 40901, '该设备已绑定其他账号');
        return;
      }
      device.last_seen_at = now;
      device.client_version = String(client_version || device.client_version).slice(0, 20);
    } else {
      device = {
        id: db.devices.reduce((m, d) => Math.max(m, d.id), 0) + 1,
        user_id: req.authUser!.userId,
        install_id: String(install_id).slice(0, 64),
        fingerprint_hash: String(fingerprint_hash).slice(0, 64),
        device_name: String(device_name || 'DESKTOP-DEVICE').slice(0, 60),
        os_info: String(os_info || 'Windows 11').slice(0, 60),
        client_version: String(client_version || '1.0.0').slice(0, 20),
        status: 'active',
        created_at: now,
        last_seen_at: now,
      };
      db.devices.push(device);
    }
    store.saveTenantDb(db);
    sendOk(res, device);
  });
});

app.post('/v1/trials/activate', requireUser, async (req: AuthedUserReq, res) => {
  const { fingerprint_hash, reason } = req.body || {};
  const fp = String(fingerprint_hash || '').trim();
  if (fp.length < 16) {
    sendErr(res, 400, 40001, '设备指纹哈希格式无效');
    return;
  }
  await store.withLock(() => {
    const adminDb = store.getAdminDb();
    const db = store.getTenantDb(req.authUser!.tenantId);
    const existing = db.trial_grants.find((t) => t.fingerprint_hash === fp);
    if (existing) {
      sendErr(res, 409, 40901, `该设备指纹已领取或正在审核试用（状态：${existing.status}）`);
      return;
    }
    const userPrior = db.trial_grants.some((t) => t.user_id === req.authUser!.userId);
    const now = new Date().toISOString();
    const days = adminDb.global_configs.trial_days;
    const trial = {
      id: db.trial_grants.reduce((m, t) => Math.max(m, t.id), 0) + 1,
      user_id: req.authUser!.userId,
      fingerprint_hash: fp,
      days,
      status: userPrior ? ('pending_review' as const) : ('active' as const),
      reason: String(reason || (userPrior ? '换机试用转管理员审核' : '首次绑定设备自动激活')).slice(0, 120),
      starts_at: userPrior ? null : now,
      expires_at: userPrior ? null : new Date(Date.now() + days * 86_400_000).toISOString(),
      reviewed_by: userPrior ? null : 'system',
      reviewed_at: userPrior ? null : now,
      created_at: now,
    };
    db.trial_grants.push(trial);
    store.saveTenantDb(db);
    sendOk(res, trial);
  });
});

app.get('/v1/account/entitlements', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const user = db.users.find((u) => u.id === req.authUser!.userId)!;
  const devices = db.devices.filter((d) => d.user_id === user.id);
  sendOk(res, {
    user: sanitizeUser(user),
    devices,
    ...computeEntitlement(db, user.id),
  });
});

app.get('/v1/wallet', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const account = db.wallet_accounts.find((w) => w.user_id === req.authUser!.userId);
  sendOk(res, {
    balance_cents: account?.balance_cents ?? 0,
    version: account?.version ?? 0,
    updated_at: account?.updated_at ?? new Date().toISOString(),
    synced_at: new Date().toISOString(),
  });
});

app.get('/v1/wallet/ledger', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const typeFilter = typeof req.query.entry_type === 'string' ? req.query.entry_type : '';
  const items = db.wallet_ledger
    .filter((l) => l.user_id === req.authUser!.userId)
    .filter((l) => !typeFilter || l.entry_type === typeFilter)
    .sort((a, b) => b.id - a.id);
  sendOk(res, { items, synced_at: new Date().toISOString() });
});

app.get('/v1/topups', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const items = db.topup_orders
    .filter((o) => o.user_id === req.authUser!.userId)
    .sort((a, b) => b.id - a.id);
  sendOk(res, { items });
});

app.post('/v1/topups', requireUser, async (req: AuthedUserReq, res) => {
  const { channel, amount_cents } = req.body || {};
  const idempotencyKey = String(req.headers['idempotency-key'] || randomOrderNo('IDEMP'));
  if (channel !== 'wechat' && channel !== 'alipay') {
    sendErr(res, 400, 40001, '仅支持 wechat 或 alipay 充值渠道');
    return;
  }
  const amount = Number(amount_cents);
  const adminDb = store.getAdminDb();
  if (
    !Number.isInteger(amount) ||
    amount < adminDb.global_configs.topup_min_cents ||
    amount > adminDb.global_configs.topup_max_cents
  ) {
    sendErr(
      res,
      400,
      40001,
      `充值金额须在 ¥${(adminDb.global_configs.topup_min_cents / 100).toFixed(2)} – ¥${(adminDb.global_configs.topup_max_cents / 100).toFixed(2)} 之间`
    );
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(req.authUser!.tenantId);
    const existing = db.topup_orders.find((o) => o.idempotency_key === idempotencyKey);
    if (existing) {
      sendOk(res, existing);
      return;
    }
    const orderNo = randomOrderNo('TP');
    const order = {
      id: db.topup_orders.reduce((m, o) => Math.max(m, o.id), 0) + 1,
      order_no: orderNo,
      user_id: req.authUser!.userId,
      channel: channel as 'wechat' | 'alipay',
      amount_cents: amount,
      status: 'pending' as const,
      provider_trade_no: null,
      code_url:
        channel === 'wechat'
          ? `weixin://wxpay/bizpayurl?pr=${orderNo}`
          : `https://qr.alipay.com/${orderNo}`,
      idempotency_key: idempotencyKey,
      created_at: new Date().toISOString(),
      paid_at: null,
    };
    db.topup_orders.push(order);
    store.saveTenantDb(db);
    sendOk(res, order);
  });
});

app.get('/v1/topups/:order_no', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const order = db.topup_orders.find(
    (o) => o.order_no === req.params.order_no && o.user_id === req.authUser!.userId
  );
  if (!order) {
    sendErr(res, 404, 40001, '未找到对应充值订单');
    return;
  }
  sendOk(res, order);
});

// Simulated payment webhook callback (idempotent) for testing PRD §19 MVP #7/#8
app.post('/v1/webhooks/:channel', async (req, res) => {
  const channel = req.params.channel;
  if (channel !== 'wechat' && channel !== 'alipay') {
    sendErr(res, 400, 40001, '不支持的支付渠道');
    return;
  }
  const { order_no, provider_trade_no, notification_id, amount_cents } = req.body || {};
  if (!order_no) {
    sendErr(res, 400, 40001, '缺少 order_no');
    return;
  }
  const tenantId = 'tenant_001';
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const order = db.topup_orders.find((o) => o.order_no === order_no && o.channel === channel);
    if (!order) {
      sendErr(res, 404, 40001, '充值订单不存在');
      return;
    }
    const notifId = String(notification_id || `notif_${channel}_${order.order_no}`);
    const dupEvent = db.payment_events.find(
      (e) => e.channel === channel && e.notification_id === notifId
    );
    if (dupEvent || order.status === 'paid') {
      sendOk(res, { idempotent_replayed: true, order_no: order.order_no, status: order.status });
      return;
    }
    if (typeof amount_cents === 'number' && amount_cents !== order.amount_cents) {
      sendErr(res, 400, 40001, '回调金额与订单金额不一致，已拒绝入账');
      return;
    }
    const tradeNo = String(
      provider_trade_no || (channel === 'wechat' ? `WX${Date.now()}` : `ALI${Date.now()}`)
    );
    const ledgerKey = `topup:${channel}:${tradeNo}`;
    store.appendLedgerEntry(db, {
      user_id: order.user_id,
      entry_type: 'topup',
      amount_cents: order.amount_cents,
      idempotency_key: ledgerKey,
      ref_type: 'topup_order',
      ref_no: order.order_no,
      memo: channel === 'wechat' ? '微信 Native 充值到账' : '支付宝当面付充值到账',
      created_by: `webhook:${channel}`,
    });
    order.status = 'paid';
    order.provider_trade_no = tradeNo;
    order.paid_at = new Date().toISOString();
    db.payment_events.push({
      id: db.payment_events.reduce((m, e) => Math.max(m, e.id), 0) + 1,
      channel,
      notification_id: notifId,
      order_no: order.order_no,
      amount_cents: order.amount_cents,
      verified: true,
      processed_at: new Date().toISOString(),
    });
    store.saveTenantDb(db);
    sendOk(res, { idempotent_replayed: false, order_no: order.order_no, status: 'paid', provider_trade_no: tradeNo });
  });
});

app.get('/v1/subscription-plans', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  sendOk(res, { items: db.subscription_plans.filter((p) => p.active) });
});

app.get('/v1/subscriptions', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const items = db.subscriptions
    .filter((s) => s.user_id === req.authUser!.userId)
    .sort((a, b) => b.id - a.id);
  sendOk(res, { items });
});

app.post('/v1/subscriptions/renew', requireUser, async (req: AuthedUserReq, res) => {
  const { plan_code } = req.body || {};
  const idempotencyKey = String(req.headers['idempotency-key'] || '').trim();
  if (!idempotencyKey) {
    sendErr(res, 400, 40001, '续费请求必须携带 Idempotency-Key 请求头');
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(req.authUser!.tenantId);
    const existingLedger = db.wallet_ledger.find((l) => l.idempotency_key === idempotencyKey);
    if (existingLedger) {
      const existingSub = db.subscriptions.find((s) => s.ledger_id === existingLedger.id);
      sendOk(res, { idempotent_replayed: true, subscription: existingSub, entitlements: computeEntitlement(db, req.authUser!.userId) });
      return;
    }
    const plan = db.subscription_plans.find((p) => p.code === plan_code && p.active);
    if (!plan) {
      sendErr(res, 400, 40001, '所选订阅套餐不存在或已停售');
      return;
    }
    const subNo = randomOrderNo('SUB');
    let ledgerEntry;
    try {
      ledgerEntry = store.appendLedgerEntry(db, {
        user_id: req.authUser!.userId,
        entry_type: 'subscription_charge',
        amount_cents: -plan.price_cents,
        idempotency_key: idempotencyKey,
        ref_type: 'subscription',
        ref_no: subNo,
        memo: `${plan.name}手动续费（${plan.duration_days} 天）`,
        created_by: `user:${req.authUser!.userId}`,
      }).entry;
    } catch (err: any) {
      sendErr(res, err.code === 40201 ? 402 : 400, err.code || 40001, err.message);
      return;
    }

    const nowMs = Date.now();
    const activeSubs = db.subscriptions
      .filter((s) => s.user_id === req.authUser!.userId && new Date(s.expires_at).getTime() > nowMs)
      .sort((a, b) => new Date(b.expires_at).getTime() - new Date(a.expires_at).getTime());

    const startMs = activeSubs.length > 0 ? new Date(activeSubs[0].expires_at).getTime() : nowMs;
    const expiresAt = new Date(startMs + plan.duration_days * 86_400_000).toISOString();
    const sub = {
      id: db.subscriptions.reduce((m, s) => Math.max(m, s.id), 0) + 1,
      sub_no: subNo,
      user_id: req.authUser!.userId,
      plan_code: plan.code,
      plan_name: plan.name,
      price_cents: plan.price_cents,
      duration_days: plan.duration_days,
      starts_at: new Date(startMs).toISOString(),
      expires_at: expiresAt,
      ledger_id: ledgerEntry.id,
      status: 'active' as const,
      created_at: new Date().toISOString(),
    };
    db.subscriptions.push(sub);
    store.saveTenantDb(db);
    sendOk(res, { idempotent_replayed: false, subscription: sub, entitlements: computeEntitlement(db, req.authUser!.userId) });
  });
});

// Catalog — strictly customer_price_cents ONLY!
app.get('/v1/catalog', requireUser, (_req, res) => {
  const adminDb = store.getAdminDb();
  const goodimg = adminDb.external_channels.find((c) => c.channel_code === 'goodimg');
  const items = (goodimg?.protocol_prices || [])
    .filter((p) => p.active)
    .map((p) => ({
      sku: p.sku,
      media_name: p.media_name,
      fields_name: p.fields_name,
      customer_price_cents: p.customer_price_cents,
      description: p.description,
    }));
  sendOk(res, { items });
});

app.post('/v1/purchases', requireUser, async (req: AuthedUserReq, res) => {
  const { sku, title, requirement_text } = req.body || {};
  const idempotencyKey = String(req.headers['idempotency-key'] || '').trim();
  if (!idempotencyKey) {
    sendErr(res, 400, 40001, '下单必须携带 Idempotency-Key 请求头');
    return;
  }
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle || cleanTitle.length > 120) {
    sendErr(res, 400, 40001, '请输入 1–120 字的软文标题');
    return;
  }
  await store.withLock(() => {
    const adminDb = store.getAdminDb();
    const db = store.getTenantDb(req.authUser!.tenantId);
    const existing = db.service_orders.find((o) => o.idempotency_key === idempotencyKey);
    if (existing) {
      sendOk(res, { idempotent_replayed: true, order: sanitizeServiceOrderForUser(existing) });
      return;
    }
    const goodimg = adminDb.external_channels.find((c) => c.channel_code === 'goodimg');
    const skuItem = goodimg?.protocol_prices.find((p) => p.sku === sku && p.active);
    if (!skuItem) {
      sendErr(res, 400, 40001, '所选软文 SKU 不存在或已下架');
      return;
    }
    const orderNo = randomOrderNo('SVC');
    let ledgerEntry;
    try {
      ledgerEntry = store.appendLedgerEntry(db, {
        user_id: req.authUser!.userId,
        entry_type: 'service_charge',
        amount_cents: -skuItem.customer_price_cents,
        idempotency_key: idempotencyKey,
        ref_type: 'service_order',
        ref_no: orderNo,
        memo: `软文订单扣款：${skuItem.media_name}`,
        created_by: `user:${req.authUser!.userId}`,
      }).entry;
    } catch (err: any) {
      sendErr(res, err.code === 40201 ? 402 : 400, err.code || 40001, err.message);
      return;
    }
    const now = new Date().toISOString();
    const order = {
      id: db.service_orders.reduce((m, o) => Math.max(m, o.id), 0) + 1,
      order_no: orderNo,
      user_id: req.authUser!.userId,
      sku: skuItem.sku,
      media_id: skuItem.media_id,
      media_name: skuItem.media_name,
      title: cleanTitle,
      requirement_text: String(requirement_text || '').slice(0, 500),
      customer_price_cents: skuItem.customer_price_cents,
      protocol_price_cents: skuItem.protocol_price_cents,
      gross_margin_cents: skuItem.customer_price_cents - skuItem.protocol_price_cents,
      ledger_id: ledgerEntry.id,
      external_order_id: null,
      external_status: null,
      published_url: null,
      reject_reason: null,
      status: 'queued' as const,
      idempotency_key: idempotencyKey,
      created_at: now,
      updated_at: now,
    };
    db.service_orders.push(order);
    store.saveTenantDb(db);
    sendOk(res, { idempotent_replayed: false, order: sanitizeServiceOrderForUser(order) });
  });
});

app.get('/v1/services', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const items = db.service_orders
    .filter((o) => o.user_id === req.authUser!.userId)
    .sort((a, b) => b.id - a.id)
    .map(sanitizeServiceOrderForUser);
  sendOk(res, { items });
});

app.post('/v1/services/:no/submit', requireUser, async (req: AuthedUserReq, res) => {
  const { title, requirement_text } = req.body || {};
  await store.withLock(() => {
    const db = store.getTenantDb(req.authUser!.tenantId);
    const order = db.service_orders.find(
      (o) => o.order_no === req.params.no && o.user_id === req.authUser!.userId
    );
    if (!order) {
      sendErr(res, 404, 40001, '未找到对应软文订单');
      return;
    }
    if (order.status !== 'draft' && order.status !== 'queued' && order.status !== 'rejected') {
      sendErr(res, 409, 40901, `当前订单状态 ${order.status} 不允许重新提交素材`);
      return;
    }
    if (title) order.title = String(title).slice(0, 120);
    if (requirement_text !== undefined) order.requirement_text = String(requirement_text).slice(0, 500);
    order.status = 'queued';
    order.reject_reason = null;
    order.updated_at = new Date().toISOString();
    store.saveTenantDb(db);
    sendOk(res, sanitizeServiceOrderForUser(order));
  });
});

app.post('/v1/services/:no/fulfill-external', requireUser, async (req: AuthedUserReq, res) => {
  await store.withLock(() => {
    const db = store.getTenantDb(req.authUser!.tenantId);
    const order = db.service_orders.find(
      (o) => o.order_no === req.params.no && o.user_id === req.authUser!.userId
    );
    if (!order) {
      sendErr(res, 404, 40001, '未找到对应软文订单');
      return;
    }
    if (order.status !== 'queued') {
      sendErr(res, 409, 40901, `仅 queued 状态可触发外部渠道提交，当前为 ${order.status}`);
      return;
    }
    order.external_order_id = order.external_order_id || `GI_ORD_${Math.floor(10000 + Math.random() * 89999)}`;
    order.external_status = 'in_review';
    order.status = 'in_review';
    order.updated_at = new Date().toISOString();
    store.saveTenantDb(db);
    sendOk(res, sanitizeServiceOrderForUser(order));
  });
});

app.post('/v1/services/:no/sync-external', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const order = db.service_orders.find(
    (o) => o.order_no === req.params.no && o.user_id === req.authUser!.userId
  );
  if (!order) {
    sendErr(res, 404, 40001, '未找到对应软文订单');
    return;
  }
  sendOk(res, sanitizeServiceOrderForUser(order));
});

app.get('/v1/invoices', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const items = db.invoices
    .filter((i) => i.user_id === req.authUser!.userId)
    .sort((a, b) => b.id - a.id);
  const eligibleTopups = db.topup_orders.filter(
    (t) =>
      t.user_id === req.authUser!.userId &&
      t.status === 'paid' &&
      !db.invoices.some((i) => i.topup_order_no === t.order_no && i.status !== 'rejected' && i.status !== 'red_flushed')
  );
  sendOk(res, { items, eligible_topups: eligibleTopups });
});

app.post('/v1/invoices/request', requireUser, async (req: AuthedUserReq, res) => {
  const { topup_order_no, title, tax_id, email } = req.body || {};
  if (!topup_order_no || !title || !tax_id) {
    sendErr(res, 400, 40001, '充值单号、发票抬头与税号为必填项');
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(req.authUser!.tenantId);
    const topup = db.topup_orders.find(
      (t) => t.order_no === topup_order_no && t.user_id === req.authUser!.userId && t.status === 'paid'
    );
    if (!topup) {
      sendErr(res, 404, 40001, '仅可对已支付的本人充值订单申请开票');
      return;
    }
    const existing = db.invoices.find(
      (i) => i.topup_order_no === topup.order_no && i.status !== 'rejected' && i.status !== 'red_flushed'
    );
    if (existing) {
      sendErr(res, 409, 40901, '该充值单已存在有效开票记录，不可重复开票');
      return;
    }
    const now = new Date().toISOString();
    const invoice = {
      id: db.invoices.reduce((m, i) => Math.max(m, i.id), 0) + 1,
      invoice_no: randomOrderNo('INV'),
      user_id: req.authUser!.userId,
      topup_order_no: topup.order_no,
      amount_cents: topup.amount_cents,
      title: String(title).slice(0, 100),
      tax_id: String(tax_id).slice(0, 32),
      email: String(email || '').slice(0, 80),
      status: 'requested' as const,
      issued_ref: null,
      red_flush_ref: null,
      reject_reason: null,
      created_at: now,
      updated_at: now,
    };
    db.invoices.push(invoice);
    store.saveTenantDb(db);
    sendOk(res, invoice);
  });
});

app.get('/v1/refunds', requireUser, (req: AuthedUserReq, res) => {
  const db = store.getTenantDb(req.authUser!.tenantId);
  const items = db.refunds
    .filter((r) => r.user_id === req.authUser!.userId)
    .sort((a, b) => b.id - a.id);
  sendOk(res, { items });
});

app.post('/v1/refunds/request', requireUser, async (req: AuthedUserReq, res) => {
  const { refund_type, ref_order_no, amount_cents, reason } = req.body || {};
  if (refund_type !== 'service_refund' && refund_type !== 'topup_original_refund') {
    sendErr(res, 400, 40001, 'refund_type 仅支持 service_refund 或 topup_original_refund');
    return;
  }
  const amount = Number(amount_cents);
  if (!Number.isInteger(amount) || amount <= 0 || !ref_order_no || !reason) {
    sendErr(res, 400, 40001, '关联单号、金额（正整数分）与原因均为必填项');
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(req.authUser!.tenantId);
    if (refund_type === 'service_refund') {
      const order = db.service_orders.find(
        (o) => o.order_no === ref_order_no && o.user_id === req.authUser!.userId
      );
      if (!order) {
        sendErr(res, 404, 40001, '未找到对应软文订单');
        return;
      }
      if (amount > order.customer_price_cents) {
        sendErr(res, 400, 40001, '退款金额不可超过订单客户价');
        return;
      }
    } else {
      const topup = db.topup_orders.find(
        (t) => t.order_no === ref_order_no && t.user_id === req.authUser!.userId && t.status === 'paid'
      );
      if (!topup) {
        sendErr(res, 404, 40001, '未找到对应已支付充值单');
        return;
      }
      if (amount > topup.amount_cents) {
        sendErr(res, 400, 40001, '退款金额不可超过充值单实付金额');
        return;
      }
    }
    const now = new Date().toISOString();
    const refund = {
      id: db.refunds.reduce((m, r) => Math.max(m, r.id), 0) + 1,
      refund_no: randomOrderNo('RF'),
      user_id: req.authUser!.userId,
      refund_type: refund_type as 'service_refund' | 'topup_original_refund',
      ref_order_no: String(ref_order_no),
      amount_cents: amount,
      reason: String(reason).slice(0, 240),
      status: 'pending' as const,
      provider_refund_no: null,
      failure_note: null,
      ledger_id: null,
      reviewed_by: null,
      created_at: now,
      updated_at: now,
    };
    db.refunds.push(refund);
    store.saveTenantDb(db);
    sendOk(res, refund);
  });
});

// ========================
// Admin Auth (/admin/api/auth/*)
// ========================
app.get('/admin/api/auth/status', (_req, res) => {
  const adminDb = store.getAdminDb();
  const hasEnvPassword = Boolean(process.env.GEOFACE_ADMIN_PASSWORD && process.env.GEOFACE_ADMIN_PASSWORD.trim());
  const hasClaimed = adminDb.platform_admins.some((a) => a.email.toLowerCase() === ONLY_ADMIN_EMAIL);
  const otpCfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();
  const smtpConfigured = Boolean(resolveSmtpAuthCode(otpCfg));
  sendOk(res, {
    needs_setup: !hasEnvPassword && !hasClaimed,
    env_override: hasEnvPassword,
    admin_email: ONLY_ADMIN_EMAIL,
    totp_enabled: Boolean(
      adminDb.platform_admins.find((a) => a.email.toLowerCase() === ONLY_ADMIN_EMAIL)?.totp_enabled
    ),
    email_otp_configured: smtpConfigured,
    email_otp_required: smtpConfigured || !IS_PROD,
    email_code_length: otpCfg.code_length,
    email_cooldown_seconds: otpCfg.cooldown_seconds,
  });
});

app.post('/admin/api/auth/send-email-code', async (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (cleanEmail !== ONLY_ADMIN_EMAIL) {
    sendErr(res, 403, 40301, '管理后台仅允许唯一指定邮箱 dayou@sotik.cn 获取验证码');
    return;
  }
  const adminDb = store.getAdminDb();
  const envPwd = process.env.GEOFACE_ADMIN_PASSWORD?.trim();
  const admin = adminDb.platform_admins.find((a) => a.email.toLowerCase() === ONLY_ADMIN_EMAIL);
  if (!envPwd && !admin) {
    sendErr(res, 409, 40901, '尚未完成首次管理员初始化认领');
    return;
  }
  // Verify password BEFORE sending OTP to prevent anonymous email bombing
  const passwordValid = envPwd ? password === envPwd : verifyPassword(String(password || ''), admin!.password_hash);
  if (!passwordValid) {
    sendErr(res, 401, 40101, '请先输入正确的管理员口令再获取验证码');
    return;
  }
  const cfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();
  const adminKey = `admin:${ONLY_ADMIN_EMAIL}`;
  const ip = getClientIp(req);
  const limitCheck = checkOtpSendLimits(adminKey, ip, cfg);
  if (!limitCheck.ok) {
    sendErr(res, limitCheck.status, limitCheck.code, limitCheck.message);
    return;
  }
  try {
    const result = await issueAndSendOtp({
      email: ONLY_ADMIN_EMAIL,
      challengeKey: adminKey,
      ip,
      cfg,
      isProd: IS_PROD,
    });
    sendOk(res, {
      email: ONLY_ADMIN_EMAIL,
      ...result,
    });
  } catch (err: any) {
    sendErr(res, err?.status || 502, err?.code || 50201, err?.message || '管理员验证码发送失败');
  }
});

app.post('/admin/api/auth/setup', async (req, res) => {
  const hasEnvPassword = Boolean(process.env.GEOFACE_ADMIN_PASSWORD && process.env.GEOFACE_ADMIN_PASSWORD.trim());
  if (hasEnvPassword) {
    sendErr(res, 409, 40901, '已通过环境变量配置管理员口令，初始化入口已锁定');
    return;
  }
  const { email, password } = req.body || {};
  const cleanEmail = String(email || ONLY_ADMIN_EMAIL).trim().toLowerCase();
  if (cleanEmail !== ONLY_ADMIN_EMAIL) {
    sendErr(res, 403, 40301, '管理后台仅允许唯一指定邮箱 dayou@sotik.cn 认领与登录');
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    sendErr(res, 400, 40001, '管理员密码至少需要 8 位字符');
    return;
  }
  await store.withLock(async () => {
    const adminDb = store.getAdminDb();
    if (adminDb.platform_admins.length > 0) {
      sendErr(res, 409, 40901, '平台唯一管理员已完成初始化认领');
      return;
    }
    const totpSecret = generateTotpSecret(20);
    const otpauthUrl = `otpauth://totp/GeoFace%20Admin:${encodeURIComponent(cleanEmail)}?secret=${totpSecret}&issuer=GeoFace`;
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 168 });
    adminDb.platform_admins.push({
      id: 1,
      email: cleanEmail,
      password_hash: hashPassword(password),
      totp_secret: totpSecret,
      totp_enabled: true,
      token_version: 1,
      claimed_at: new Date().toISOString(),
    });
    store.appendGlobalAudit(adminDb, {
      tenant_id: null,
      actor: cleanEmail,
      action: 'admin.initial_claim',
      target: 'platform_admins:1',
      source_ip: getClientIp(req),
      detail: '首次安全认领唯一管理员账号并绑定 TOTP MFA',
    });
    store.saveAdminDb(adminDb);
    const token = signToken({
      sub: cleanEmail,
      aud: 'admin',
      ver: 1,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 2,
    });
    sendOk(res, {
      access_token: token,
      email: cleanEmail,
      totp_secret: totpSecret,
      totp_qr_data_url: qrDataUrl,
      current_totp_preview: generateTotpCode(totpSecret),
    });
  });
});

app.post('/admin/api/auth/login', async (req, res) => {
  const { email, password, email_code, totp_code } = req.body || {};
  const adminDb = store.getAdminDb();
  const envPwd = process.env.GEOFACE_ADMIN_PASSWORD?.trim();
  const admin = adminDb.platform_admins.find((a) => a.email.toLowerCase() === ONLY_ADMIN_EMAIL);

  const cleanEmail = String(email || '').trim().toLowerCase();
  if (cleanEmail !== ONLY_ADMIN_EMAIL) {
    sendErr(res, 403, 40301, '管理后台仅允许唯一指定邮箱 dayou@sotik.cn 登录');
    return;
  }
  if (!envPwd && !admin) {
    sendErr(res, 409, 40901, '尚未完成首次管理员初始化认领');
    return;
  }
  const expectedEmail = ONLY_ADMIN_EMAIL;
  const passwordValid = envPwd ? password === envPwd : verifyPassword(String(password || ''), admin!.password_hash);
  if (!passwordValid) {
    sendErr(res, 401, 40101, '管理员账号或口令错误');
    return;
  }

  const otpCfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();
  const smtpConfigured = Boolean(resolveSmtpAuthCode(otpCfg));
  const requireEmailOtp = smtpConfigured || !IS_PROD;
  if (requireEmailOtp) {
    const cleanEmailCode = String(email_code || '').trim();
    if (!/^\d{4,8}$/.test(cleanEmailCode)) {
      sendErr(res, 401, 40101, '请输入发往 dayou@sotik.cn 的邮箱验证码');
      return;
    }
    const otpCheck = verifyAndConsumeOtp(ONLY_ADMIN_EMAIL, cleanEmailCode, `admin:${ONLY_ADMIN_EMAIL}`);
    if (!otpCheck.ok) {
      sendErr(res, 401, 40101, otpCheck.message);
      return;
    }
  }

  if (admin?.totp_enabled && !verifyTotpCode(admin.totp_secret, String(totp_code || ''))) {
    sendErr(res, 401, 40101, 'TOTP 6 位动态验证码错误或已过期');
    return;
  }

  const token = signToken({
    sub: expectedEmail,
    aud: 'admin',
    ver: admin?.token_version || 1,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 2,
  });
  await store.withLock(() => {
    const db = store.getAdminDb();
    store.appendGlobalAudit(db, {
      tenant_id: null,
      actor: expectedEmail,
      action: requireEmailOtp ? 'admin.login_dual_factor' : 'admin.login_bootstrap',
      target: 'admin_session',
      source_ip: getClientIp(req),
      detail: requireEmailOtp
        ? '通过管理员口令 + 邮箱验证码双验证登录独立管理后台'
        : 'SMTP 尚未配置，通过唯一邮箱口令引导登录（请尽快填入授权码启用双验证）',
    });
    store.saveAdminDb(db);
  });
  sendOk(res, { access_token: token, email: expectedEmail, expires_in: 7200 });
});

app.get('/admin/api/auth/totp-current', requireAdmin, (_req, res) => {
  const adminDb = store.getAdminDb();
  const admin = adminDb.platform_admins[0];
  if (!admin?.totp_enabled) {
    sendOk(res, { enabled: false, code: null });
    return;
  }
  sendOk(res, {
    enabled: true,
    code: generateTotpCode(admin.totp_secret),
    remaining_seconds: 30 - (Math.floor(Date.now() / 1000) % 30),
  });
});

// ========================
// Admin Protected Routes (/admin/api/*)
// ========================
app.get('/admin/api/tenants', requireAdmin, (_req, res) => {
  const adminDb = store.getAdminDb();
  const tenants = adminDb.tenant_registry.map((t) => ({
    ...t,
    conservation: store.computeConservation(store.getTenantDb(t.tenant_id)),
  }));
  sendOk(res, { items: tenants });
});

app.get('/admin/api/overview', requireAdmin, (req, res) => {
  let tenantId: string;
  try {
    tenantId = resolveTenantParam(req.query.tenant_id);
  } catch (err: any) {
    sendErr(res, 400, err.code || 40001, err.message);
    return;
  }
  const db = store.getTenantDb(tenantId);
  const conservation = store.computeConservation(db);
  const paidTopups = db.topup_orders.filter((t) => t.status === 'paid');
  const totalTopupCents = paidTopups.reduce((s, t) => s + t.amount_cents, 0);
  const totalServiceCustomerCents = db.service_orders.reduce((s, o) => s + o.customer_price_cents, 0);
  const totalProtocolCostCents = db.service_orders.reduce((s, o) => s + o.protocol_price_cents, 0);
  const totalMarginCents = db.service_orders.reduce((s, o) => s + o.gross_margin_cents, 0);
  const pendingReviews = {
    devices: db.devices.filter((d) => d.status === 'pending_review').length,
    trials: db.trial_grants.filter((t) => t.status === 'pending_review').length,
    invoices: db.invoices.filter((i) => i.status === 'requested').length,
    refunds: db.refunds.filter((r) => r.status === 'pending' || r.status === 'manual_required').length,
    services: db.service_orders.filter((s) => s.status === 'queued' || s.status === 'in_review').length,
  };
  const nowMs = Date.now();
  const activeLicensedUsers = db.users.filter((u) => {
    const hasSub = db.subscriptions.some((s) => s.user_id === u.id && new Date(s.expires_at).getTime() > nowMs);
    const hasTrial = db.trial_grants.some(
      (t) => t.user_id === u.id && t.status === 'active' && t.expires_at && new Date(t.expires_at).getTime() > nowMs
    );
    return hasSub || hasTrial;
  }).length;

  sendOk(res, {
    tenant_id: tenantId,
    db_name: db.db_name,
    conservation,
    metrics: {
      total_balance_cents: conservation.total_balance_cents,
      total_topup_cents: totalTopupCents,
      total_service_customer_cents: totalServiceCustomerCents,
      total_protocol_cost_cents: totalProtocolCostCents,
      total_margin_cents: totalMarginCents,
      active_licensed_users: activeLicensedUsers,
      total_users: db.users.length,
    },
    pending_reviews: pendingReviews,
    daily_series: [
      { day: '12-23', topup_yuan: 2000, cost_yuan: 245, margin_yuan: 205 },
      { day: '12-24', topup_yuan: 0, cost_yuan: 390, margin_yuan: 290 },
      { day: '12-25', topup_yuan: 2000, cost_yuan: 245, margin_yuan: 205 },
      { day: '12-26', topup_yuan: 0, cost_yuan: 0, margin_yuan: 0 },
      { day: '12-27', topup_yuan: 0, cost_yuan: 760, margin_yuan: 520 },
      { day: '12-28', topup_yuan: paidTopups.reduce((s, t) => s + t.amount_cents, 0) / 100 / 2, cost_yuan: totalProtocolCostCents / 100 / 2, margin_yuan: totalMarginCents / 100 / 2 },
    ],
  });
});

app.get('/admin/api/users', requireAdmin, (req, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const db = store.getTenantDb(tenantId);
  const q = String(req.query.q || '').trim().toLowerCase();
  const items = db.users
    .filter((u) => !q || u.account.toLowerCase().includes(q) || u.display_name.toLowerCase().includes(q))
    .map((u) => ({
      ...sanitizeUser(u),
      token_version: u.token_version,
      entitlement: computeEntitlement(db, u.id),
      device_count: db.devices.filter((d) => d.user_id === u.id).length,
    }));
  sendOk(res, { items });
});

app.post('/admin/api/users/:id/status', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const status = req.body?.status;
  if (status !== 'active' && status !== 'disabled') {
    sendErr(res, 400, 40001, '状态须为 active 或 disabled');
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const adminDb = store.getAdminDb();
    const user = db.users.find((u) => u.id === Number(req.params.id));
    if (!user) {
      sendErr(res, 404, 40001, '用户不存在');
      return;
    }
    user.status = status;
    if (status === 'disabled') user.token_version += 1;
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: status === 'disabled' ? 'user.disabled' : 'user.enabled',
      target: `user:${user.id}`,
      source_ip: getClientIp(req),
      detail: `${status === 'disabled' ? '停用并强制下线' : '恢复'}账号 ${user.account}`,
    });
    store.appendGlobalAudit(adminDb, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: status === 'disabled' ? 'user.disabled' : 'user.enabled',
      target: `${tenantId}:user:${user.id}`,
      source_ip: getClientIp(req),
      detail: `账号 ${user.account} 状态变更为 ${status}`,
    });
    store.saveTenantDb(db);
    store.saveAdminDb(adminDb);
    sendOk(res, sanitizeUser(user));
  });
});

app.post('/admin/api/users/:id/force-logout', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const user = db.users.find((u) => u.id === Number(req.params.id));
    if (!user) {
      sendErr(res, 404, 40001, '用户不存在');
      return;
    }
    user.token_version += 1;
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: 'user.force_logout',
      target: `user:${user.id}`,
      source_ip: getClientIp(req),
      detail: `递增 token_version 至 ${user.token_version}，强制下线全部设备`,
    });
    store.saveTenantDb(db);
    sendOk(res, { user_id: user.id, token_version: user.token_version });
  });
});

app.post('/admin/api/users/:id/adjust-wallet', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const { amount_cents, memo, confirm_text } = req.body || {};
  const amount = Number(amount_cents);
  if (!Number.isInteger(amount) || amount === 0) {
    sendErr(res, 400, 40001, '调账金额必须为非零整数分');
    return;
  }
  if (!String(memo || '').trim()) {
    sendErr(res, 400, 40001, '必须填写调账原因');
    return;
  }
  if (confirm_text !== 'CONFIRM') {
    sendErr(res, 400, 40001, '敏感调账操作需完成二次确认（输入 CONFIRM）');
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const adminDb = store.getAdminDb();
    const user = db.users.find((u) => u.id === Number(req.params.id));
    if (!user) {
      sendErr(res, 404, 40001, '用户不存在');
      return;
    }
    let result;
    try {
      result = store.appendLedgerEntry(db, {
        user_id: user.id,
        entry_type: 'admin_adjust',
        amount_cents: amount,
        idempotency_key: `adj:${user.id}:${randomOrderNo('A')}`,
        ref_type: 'admin_adjust',
        ref_no: randomOrderNo('ADJ'),
        memo: String(memo).slice(0, 160),
        created_by: req.authAdmin!.email,
      });
    } catch (err: any) {
      sendErr(res, 400, err.code || 40001, err.message);
      return;
    }
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: 'wallet.admin_adjust',
      target: `user:${user.id}`,
      source_ip: getClientIp(req),
      detail: `调账 ${amount > 0 ? '+' : ''}¥${(amount / 100).toFixed(2)}，原因：${memo}`,
    });
    store.appendGlobalAudit(adminDb, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: 'wallet.admin_adjust',
      target: `${tenantId}:user:${user.id}`,
      source_ip: getClientIp(req),
      detail: `账本 #${result.entry.id}：${amount > 0 ? '+' : ''}¥${(amount / 100).toFixed(2)}（${memo}）`,
    });
    store.saveTenantDb(db);
    store.saveAdminDb(adminDb);
    sendOk(res, { ledger_entry: result.entry, conservation: store.computeConservation(db) });
  });
});

app.get('/admin/api/devices', requireAdmin, (req, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const db = store.getTenantDb(tenantId);
  const items = db.devices.map((d) => ({
    ...d,
    user_account: db.users.find((u) => u.id === d.user_id)?.account || `#${d.user_id}`,
  }));
  sendOk(res, { items });
});

app.post('/admin/api/devices/:id/status', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const { status } = req.body || {};
  if (!['active', 'pending_review', 'banned', 'revoked'].includes(status)) {
    sendErr(res, 400, 40001, '设备状态不合法');
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const device = db.devices.find((d) => d.id === Number(req.params.id));
    if (!device) {
      sendErr(res, 404, 40001, '设备不存在');
      return;
    }
    device.status = status;
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: 'device.status_changed',
      target: `device:${device.install_id}`,
      source_ip: getClientIp(req),
      detail: `设备状态变更为 ${status}`,
    });
    store.saveTenantDb(db);
    sendOk(res, device);
  });
});

app.get('/admin/api/trials', requireAdmin, (req, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const db = store.getTenantDb(tenantId);
  const items = db.trial_grants.map((t) => ({
    ...t,
    user_account: db.users.find((u) => u.id === t.user_id)?.account || `#${t.user_id}`,
  }));
  sendOk(res, { items });
});

app.post('/admin/api/trials/:id/review', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const { decision } = req.body || {};
  if (decision !== 'approve' && decision !== 'reject') {
    sendErr(res, 400, 40001, 'decision 须为 approve 或 reject');
    return;
  }
  await store.withLock(() => {
    const adminDb = store.getAdminDb();
    const db = store.getTenantDb(tenantId);
    const trial = db.trial_grants.find((t) => t.id === Number(req.params.id));
    if (!trial) {
      sendErr(res, 404, 40001, '试用记录不存在');
      return;
    }
    const now = new Date().toISOString();
    if (decision === 'approve') {
      trial.status = 'active';
      trial.days = adminDb.global_configs.trial_days;
      trial.starts_at = now;
      trial.expires_at = new Date(Date.now() + trial.days * 86_400_000).toISOString();
    } else {
      trial.status = 'rejected';
    }
    trial.reviewed_by = req.authAdmin!.email;
    trial.reviewed_at = now;
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: `trial.${decision}`,
      target: `trial:${trial.id}`,
      source_ip: getClientIp(req),
      detail: `试用申请 ${decision === 'approve' ? `批准（${trial.days} 天）` : '驳回'}`,
    });
    store.saveTenantDb(db);
    sendOk(res, trial);
  });
});

app.get('/admin/api/plans', requireAdmin, (req, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const db = store.getTenantDb(tenantId);
  sendOk(res, {
    plans: db.subscription_plans,
    subscriptions: db.subscriptions.map((s) => ({
      ...s,
      user_account: db.users.find((u) => u.id === s.user_id)?.account || `#${s.user_id}`,
    })),
  });
});

app.put('/admin/api/plans/:code', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const { price_cents, duration_days, active } = req.body || {};
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const plan = db.subscription_plans.find((p) => p.code === req.params.code);
    if (!plan) {
      sendErr(res, 404, 40001, '套餐不存在');
      return;
    }
    if (price_cents !== undefined) {
      const p = Number(price_cents);
      if (!Number.isInteger(p) || p <= 0) {
        sendErr(res, 400, 40001, '价格必须为正整数分');
        return;
      }
      plan.price_cents = p;
    }
    if (duration_days !== undefined) {
      const d = Number(duration_days);
      if (!Number.isInteger(d) || d <= 0) {
        sendErr(res, 400, 40001, '天数必须为正整数');
        return;
      }
      plan.duration_days = d;
    }
    if (typeof active === 'boolean') plan.active = active;
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: 'plan.updated',
      target: plan.code,
      source_ip: getClientIp(req),
      detail: `更新套餐 ${plan.name}：¥${(plan.price_cents / 100).toFixed(2)} / ${plan.duration_days}天 / active=${plan.active}`,
    });
    store.saveTenantDb(db);
    sendOk(res, plan);
  });
});

app.get('/admin/api/finance', requireAdmin, (req, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const db = store.getTenantDb(tenantId);
  const entryType = String(req.query.entry_type || '').trim();
  sendOk(res, {
    conservation: store.computeConservation(db),
    topup_orders: db.topup_orders.map((o) => ({
      ...o,
      user_account: db.users.find((u) => u.id === o.user_id)?.account || `#${o.user_id}`,
    })).sort((a, b) => b.id - a.id),
    ledger: db.wallet_ledger
      .filter((l) => !entryType || l.entry_type === entryType)
      .map((l) => ({
        ...l,
        user_account: db.users.find((u) => u.id === l.user_id)?.account || `#${l.user_id}`,
      }))
      .sort((a, b) => b.id - a.id),
    profit_summary: {
      customer_revenue_cents: db.service_orders.reduce((s, o) => s + o.customer_price_cents, 0),
      protocol_cost_cents: db.service_orders.reduce((s, o) => s + o.protocol_price_cents, 0),
      gross_margin_cents: db.service_orders.reduce((s, o) => s + o.gross_margin_cents, 0),
      order_count: db.service_orders.length,
    },
  });
});

app.get('/admin/api/invoices', requireAdmin, (req, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const db = store.getTenantDb(tenantId);
  sendOk(res, {
    items: db.invoices.map((i) => ({
      ...i,
      user_account: db.users.find((u) => u.id === i.user_id)?.account || `#${i.user_id}`,
    })).sort((a, b) => b.id - a.id),
  });
});

app.post('/admin/api/invoices/:id/action', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const { action, issued_ref, red_flush_ref, reject_reason } = req.body || {};
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const inv = db.invoices.find((i) => i.id === Number(req.params.id));
    if (!inv) {
      sendErr(res, 404, 40001, '发票记录不存在');
      return;
    }
    if (action === 'issue') {
      if (!String(issued_ref || '').trim()) {
        sendErr(res, 400, 40001, '开具发票必须填写电子发票号');
        return;
      }
      inv.status = 'issued';
      inv.issued_ref = String(issued_ref).trim().slice(0, 64);
    } else if (action === 'red_flush') {
      if (inv.status !== 'issued') {
        sendErr(res, 409, 40901, '仅已开具的发票可执行红冲');
        return;
      }
      if (!String(red_flush_ref || '').trim()) {
        sendErr(res, 400, 40001, '红冲必须填写红冲凭证号');
        return;
      }
      inv.status = 'red_flushed';
      inv.red_flush_ref = String(red_flush_ref).trim().slice(0, 64);
    } else if (action === 'reject') {
      inv.status = 'rejected';
      inv.reject_reason = String(reject_reason || '资料不符').slice(0, 120);
    } else {
      sendErr(res, 400, 40001, '不支持的发票动作');
      return;
    }
    inv.updated_at = new Date().toISOString();
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: `invoice.${action}`,
      target: inv.invoice_no,
      source_ip: getClientIp(req),
      detail: action === 'red_flush' ? `红冲凭证：${inv.red_flush_ref}` : action === 'issue' ? `开票号：${inv.issued_ref}` : `驳回原因：${inv.reject_reason}`,
    });
    store.saveTenantDb(db);
    sendOk(res, inv);
  });
});

app.get('/admin/api/refunds', requireAdmin, (req, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const db = store.getTenantDb(tenantId);
  sendOk(res, {
    items: db.refunds.map((r) => {
      const blockingInvoice =
        r.refund_type === 'topup_original_refund'
          ? db.invoices.find((i) => i.topup_order_no === r.ref_order_no && i.status === 'issued')
          : null;
      return {
        ...r,
        user_account: db.users.find((u) => u.id === r.user_id)?.account || `#${r.user_id}`,
        blocked_by_invoice_no: blockingInvoice?.invoice_no || null,
      };
    }).sort((a, b) => b.id - a.id),
  });
});

app.post('/admin/api/refunds/:id/review', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const { decision, simulate_provider_failure, confirm_text } = req.body || {};
  if (confirm_text !== 'CONFIRM') {
    sendErr(res, 400, 40001, '退款审批属于资金敏感操作，需二次确认');
    return;
  }
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const refund = db.refunds.find((r) => r.id === Number(req.params.id));
    if (!refund) {
      sendErr(res, 404, 40001, '退款记录不存在');
      return;
    }
    if (decision === 'reject') {
      refund.status = 'rejected';
      refund.reviewed_by = req.authAdmin!.email;
      refund.updated_at = new Date().toISOString();
      store.appendTenantAudit(db, {
        tenant_id: tenantId,
        actor: req.authAdmin!.email,
        action: 'refund.rejected',
        target: refund.refund_no,
        source_ip: getClientIp(req),
        detail: '驳回退款申请',
      });
      store.saveTenantDb(db);
      sendOk(res, refund);
      return;
    }
    if (decision !== 'approve') {
      sendErr(res, 400, 40001, 'decision 须为 approve 或 reject');
      return;
    }

    if (refund.refund_type === 'topup_original_refund') {
      // PRD §18.1 / §18.2 hard guard: block if invoice is issued and not red-flushed!
      const issuedInv = db.invoices.find(
        (i) => i.topup_order_no === refund.ref_order_no && i.status === 'issued'
      );
      if (issuedInv) {
        sendErr(res, 409, 40901, `拦截：充值单 ${refund.ref_order_no} 已开具发票 ${issuedInv.invoice_no} 且未红冲，请先完成红冲后再审批退款`);
        return;
      }
      if (simulate_provider_failure) {
        refund.status = 'manual_required';
        refund.failure_note = '模拟微信/支付宝商户退款接口超时，已转入人工处理队列，未执行自动冲正';
        refund.reviewed_by = req.authAdmin!.email;
        refund.updated_at = new Date().toISOString();
        store.appendTenantAudit(db, {
          tenant_id: tenantId,
          actor: req.authAdmin!.email,
          action: 'refund.provider_failed_manual',
          target: refund.refund_no,
          source_ip: getClientIp(req),
          detail: refund.failure_note,
        });
        store.saveTenantDb(db);
        sendOk(res, refund);
        return;
      }
      let ledger;
      try {
        ledger = store.appendLedgerEntry(db, {
          user_id: refund.user_id,
          entry_type: 'refund_debit',
          amount_cents: -refund.amount_cents,
          idempotency_key: `rf_tp:${refund.refund_no}`,
          ref_type: 'refund',
          ref_no: refund.refund_no,
          memo: `充值原路退款前扣减余额（${refund.ref_order_no}）`,
          created_by: req.authAdmin!.email,
        });
      } catch (err: any) {
        sendErr(res, 402, err.code || 40201, err.message);
        return;
      }
      refund.ledger_id = ledger.entry.id;
      refund.provider_refund_no = randomOrderNo('PRF');
      refund.status = 'approved';
    } else {
      const ledger = store.appendLedgerEntry(db, {
        user_id: refund.user_id,
        entry_type: 'refund_credit',
        amount_cents: refund.amount_cents,
        idempotency_key: `rf_svc:${refund.refund_no}`,
        ref_type: 'refund',
        ref_no: refund.refund_no,
        memo: `软文服务退款退回平台余额（${refund.ref_order_no}）`,
        created_by: req.authAdmin!.email,
      });
      refund.ledger_id = ledger.entry.id;
      refund.status = 'approved';
      const order = db.service_orders.find((o) => o.order_no === refund.ref_order_no);
      if (order) {
        order.status = 'refunded';
        order.updated_at = new Date().toISOString();
      }
    }
    refund.reviewed_by = req.authAdmin!.email;
    refund.updated_at = new Date().toISOString();
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: 'refund.approved',
      target: refund.refund_no,
      source_ip: getClientIp(req),
      detail: `批准 ${refund.refund_type} ¥${(refund.amount_cents / 100).toFixed(2)}，账本 #${refund.ledger_id}`,
    });
    store.saveTenantDb(db);
    sendOk(res, refund);
  });
});

app.get('/admin/api/services', requireAdmin, (req, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const db = store.getTenantDb(tenantId);
  sendOk(res, {
    items: db.service_orders.map((o) => ({
      ...o,
      user_account: db.users.find((u) => u.id === o.user_id)?.account || `#${o.user_id}`,
    })).sort((a, b) => b.id - a.id),
  });
});

app.post('/admin/api/services/:order_no/status', requireAdmin, async (req: AuthedAdminReq, res) => {
  const tenantId = resolveTenantParam(req.query.tenant_id);
  const { status, published_url, reject_reason } = req.body || {};
  if (!['draft', 'queued', 'in_review', 'published', 'rejected', 'refunded', 'cancelled'].includes(status)) {
    sendErr(res, 400, 40001, '无效的订单状态');
    return;
  }
  if (status === 'published') {
    if (!published_url || !isValidHttpUrl(String(published_url))) {
      sendErr(res, 400, 40001, 'published_url 必须为合法的 http:// 或 https:// 链接');
      return;
    }
  }
  await store.withLock(() => {
    const db = store.getTenantDb(tenantId);
    const order = db.service_orders.find((o) => o.order_no === req.params.order_no);
    if (!order) {
      sendErr(res, 404, 40001, '订单不存在');
      return;
    }
    order.status = status;
    order.external_status = status;
    if (status === 'published') {
      order.published_url = String(published_url).trim();
    }
    if (status === 'rejected') {
      order.reject_reason = String(reject_reason || '不符合媒体审校规范').slice(0, 160);
    }
    if (status === 'in_review' && !order.external_order_id) {
      order.external_order_id = `GI_ORD_${Math.floor(10000 + Math.random() * 89999)}`;
    }
    order.updated_at = new Date().toISOString();
    store.appendTenantAudit(db, {
      tenant_id: tenantId,
      actor: req.authAdmin!.email,
      action: `service.${status}`,
      target: order.order_no,
      source_ip: getClientIp(req),
      detail: status === 'published' ? `交付链接：${order.published_url}` : `状态变更为 ${status}`,
    });
    store.saveTenantDb(db);
    sendOk(res, order);
  });
});

app.get('/admin/api/goodimg', requireAdmin, (_req, res) => {
  const adminDb = store.getAdminDb();
  const channel = adminDb.external_channels.find((c) => c.channel_code === 'goodimg');
  if (!channel) {
    sendErr(res, 404, 40001, '未找到 Goodimg 渠道配置');
    return;
  }
  sendOk(res, {
    channel_code: channel.channel_code,
    channel_name: channel.channel_name,
    base_url: channel.base_url,
    enabled: channel.enabled,
    has_token: Boolean(channel.token_ciphertext),
    token_mask: channel.token_mask || '未配置',
    last_check_status: channel.last_check_status,
    last_check_message: channel.last_check_message,
    last_check_at: channel.last_check_at,
    remote_member_id: channel.remote_member_id,
    remote_balance_cents: channel.remote_balance_cents,
    protocol_prices: channel.protocol_prices,
  });
});

app.put('/admin/api/goodimg', requireAdmin, async (req: AuthedAdminReq, res) => {
  const { base_url, enabled, token, protocol_prices } = req.body || {};
  await store.withLock(() => {
    const adminDb = store.getAdminDb();
    const channel = adminDb.external_channels.find((c) => c.channel_code === 'goodimg');
    if (!channel) {
      sendErr(res, 404, 40001, '渠道不存在');
      return;
    }
    if (base_url !== undefined) {
      if (!isValidHttpUrl(String(base_url))) {
        sendErr(res, 400, 40001, 'Base URL 必须以 http:// 或 https:// 开头');
        return;
      }
      channel.base_url = String(base_url).trim();
    }
    if (typeof enabled === 'boolean') channel.enabled = enabled;
    // Empty token MUST NOT overwrite existing token (PRD §13.3)
    if (typeof token === 'string' && token.trim().length > 0) {
      const cleanToken = token.trim();
      channel.token_ciphertext = encryptSecret(cleanToken, 'goodimg');
      channel.token_mask = maskSecret(cleanToken);
      channel.last_check_status = 'untested';
      channel.last_check_message = 'Token 已加密更新，请点击“测试连接”验证';
    }
    if (Array.isArray(protocol_prices)) {
      channel.protocol_prices = protocol_prices.map((p: any, idx: number) => ({
        id: String(p.id || `pp_${idx + 1}`),
        sku: String(p.sku || '').slice(0, 64),
        media_id: String(p.media_id || '').slice(0, 40),
        media_name: String(p.media_name || '').slice(0, 80),
        fields_name: String(p.fields_name || '').slice(0, 120),
        customer_price_cents: Math.max(100, Math.round(Number(p.customer_price_cents || 100))),
        protocol_price_cents: Math.max(0, Math.round(Number(p.protocol_price_cents || 0))),
        description: String(p.description || '').slice(0, 200),
        active: Boolean(p.active),
      }));
    }
    store.appendGlobalAudit(adminDb, {
      tenant_id: null,
      actor: req.authAdmin!.email,
      action: 'goodimg.config_updated',
      target: 'goodimg',
      source_ip: getClientIp(req),
      detail: `更新 Goodimg 配置（enabled=${channel.enabled}, token变更=${Boolean(token && token.trim())}）`,
    });
    store.saveAdminDb(adminDb);
    sendOk(res, {
      token_mask: channel.token_mask || '未配置',
      enabled: channel.enabled,
      base_url: channel.base_url,
      protocol_prices: channel.protocol_prices,
    });
  });
});

app.post('/admin/api/goodimg/test', requireAdmin, async (req: AuthedAdminReq, res) => {
  await store.withLock(() => {
    const adminDb = store.getAdminDb();
    const channel = adminDb.external_channels.find((c) => c.channel_code === 'goodimg');
    if (!channel) {
      sendErr(res, 404, 40001, '渠道不存在');
      return;
    }
    const decrypted = channel.token_ciphertext ? decryptSecret(channel.token_ciphertext, 'goodimg') : null;
    channel.last_check_at = new Date().toISOString();
    if (!decrypted) {
      channel.last_check_status = 'error';
      channel.last_check_message = '尚未保存有效 Token，模拟 /api/v1/me 校验失败（已脱敏）';
      store.saveAdminDb(adminDb);
      sendOk(res, {
        ok: false,
        status: 'error',
        message: channel.last_check_message,
        checked_at: channel.last_check_at,
      });
      return;
    }
    channel.last_check_status = 'ok';
    channel.remote_member_id = 'GI_MBR_20498';
    channel.last_check_message = '模拟 Goodimg /api/v1/me 连通成功，Token 校验通过';
    store.appendGlobalAudit(adminDb, {
      tenant_id: null,
      actor: req.authAdmin!.email,
      action: 'goodimg.connection_tested',
      target: 'goodimg',
      source_ip: getClientIp(req),
      detail: `连通校验成功，member_id=${channel.remote_member_id}`,
    });
    store.saveAdminDb(adminDb);
    sendOk(res, {
      ok: true,
      status: 'ok',
      member_id: channel.remote_member_id,
      balance_cents: channel.remote_balance_cents,
      message: channel.last_check_message,
      checked_at: channel.last_check_at,
    });
  });
});

app.get('/admin/api/configs', requireAdmin, (_req, res) => {
  const adminDb = store.getAdminDb();
  sendOk(res, adminDb.global_configs);
});

app.put('/admin/api/configs', requireAdmin, async (req: AuthedAdminReq, res) => {
  const { trial_days, topup_min_cents, topup_max_cents, topup_tiers_cents, min_client_version, announcement } = req.body || {};
  await store.withLock(() => {
    const adminDb = store.getAdminDb();
    if (trial_days !== undefined) adminDb.global_configs.trial_days = Math.max(1, Math.min(365, Math.round(Number(trial_days))));
    if (topup_min_cents !== undefined) adminDb.global_configs.topup_min_cents = Math.max(1, Math.round(Number(topup_min_cents)));
    if (topup_max_cents !== undefined) adminDb.global_configs.topup_max_cents = Math.max(100, Math.round(Number(topup_max_cents)));
    if (Array.isArray(topup_tiers_cents)) {
      adminDb.global_configs.topup_tiers_cents = topup_tiers_cents
        .map((n: any) => Math.round(Number(n)))
        .filter((n: number) => Number.isInteger(n) && n > 0);
    }
    if (min_client_version) adminDb.global_configs.min_client_version = String(min_client_version).slice(0, 20);
    if (announcement !== undefined) adminDb.global_configs.announcement = String(announcement).slice(0, 240);
    store.appendGlobalAudit(adminDb, {
      tenant_id: null,
      actor: req.authAdmin!.email,
      action: 'config.updated',
      target: 'global_configs',
      source_ip: getClientIp(req),
      detail: `更新试用天数=${adminDb.global_configs.trial_days}，最低版本=${adminDb.global_configs.min_client_version}`,
    });
    store.saveAdminDb(adminDb);
    sendOk(res, adminDb.global_configs);
  });
});

app.get('/admin/api/email-otp/config', requireAdmin, (_req, res) => {
  const adminDb = store.getAdminDb();
  const cfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();
  const { smtp_auth_code_ciphertext, ...safeCfg } = cfg;
  sendOk(res, {
    ...safeCfg,
    smtp_auth_code_configured: Boolean(smtp_auth_code_ciphertext || process.env.GEOFACE_SMTP_AUTH_CODE?.trim()),
    runtime_stats: getOtpRuntimeStats(),
  });
});

app.put('/admin/api/email-otp/config', requireAdmin, async (req: AuthedAdminReq, res) => {
  const body = req.body || {};
  await store.withLock(() => {
    const adminDb = store.getAdminDb();
    const cfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();

    if (body.enabled !== undefined) cfg.enabled = Boolean(body.enabled);
    if (body.auto_register !== undefined) cfg.auto_register = Boolean(body.auto_register);
    if (body.provider_name !== undefined) cfg.provider_name = String(body.provider_name).trim().slice(0, 40) || '腾讯微信企业邮箱';
    if (body.smtp_host !== undefined) {
      const host = String(body.smtp_host).trim().replace(/[\r\n\s]/g, '');
      if (!host || !/^[a-zA-Z0-9.-]+$/.test(host)) {
        sendErr(res, 400, 40001, 'SMTP 服务器地址格式无效');
        return;
      }
      cfg.smtp_host = host;
    }
    if (body.smtp_port !== undefined) {
      const port = Math.round(Number(body.smtp_port));
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        sendErr(res, 400, 40001, 'SMTP 端口须在 1–65535 之间');
        return;
      }
      cfg.smtp_port = port;
    }
    if (body.smtp_secure !== undefined) cfg.smtp_secure = Boolean(body.smtp_secure);
    if (body.sender_email !== undefined) {
      const sender = String(body.sender_email).trim().toLowerCase();
      if (!isValidEmailFormat(sender)) {
        sendErr(res, 400, 40001, '发件邮箱地址格式无效');
        return;
      }
      cfg.sender_email = sender;
    }
    if (body.sender_name !== undefined) cfg.sender_name = String(body.sender_name).trim().slice(0, 40) || 'GeoFace SaaS';

    // Blank auth code preserves existing encrypted credential
    if (typeof body.smtp_auth_code === 'string' && body.smtp_auth_code.trim().length > 0) {
      const rawCode = body.smtp_auth_code.trim();
      cfg.smtp_auth_code_ciphertext = encryptSecret(rawCode, 'email_otp_smtp');
      cfg.smtp_auth_code_mask = maskSecret(rawCode);
    }

    if (body.code_length !== undefined) cfg.code_length = Math.max(4, Math.min(8, Math.round(Number(body.code_length))));
    if (body.ttl_seconds !== undefined) cfg.ttl_seconds = Math.max(60, Math.min(1800, Math.round(Number(body.ttl_seconds))));
    if (body.cooldown_seconds !== undefined) cfg.cooldown_seconds = Math.max(30, Math.min(300, Math.round(Number(body.cooldown_seconds))));
    if (body.max_per_email_per_hour !== undefined) cfg.max_per_email_per_hour = Math.max(1, Math.min(30, Math.round(Number(body.max_per_email_per_hour))));
    if (body.max_per_email_per_day !== undefined) cfg.max_per_email_per_day = Math.max(1, Math.min(100, Math.round(Number(body.max_per_email_per_day))));
    if (body.max_per_ip_per_hour !== undefined) cfg.max_per_ip_per_hour = Math.max(1, Math.min(200, Math.round(Number(body.max_per_ip_per_hour))));
    if (body.max_verify_attempts !== undefined) cfg.max_verify_attempts = Math.max(3, Math.min(10, Math.round(Number(body.max_verify_attempts))));

    if (Array.isArray(body.allowed_domains)) {
      cfg.allowed_domains = body.allowed_domains
        .map((d: unknown) => String(d || '').trim().toLowerCase().replace(/^@/, ''))
        .filter((d: string) => d.length > 0 && /^[a-z0-9.-]+$/.test(d))
        .slice(0, 50);
    }
    if (body.subject_template !== undefined) cfg.subject_template = String(body.subject_template).replace(/[\r\n]/g, '').slice(0, 100);
    if (body.body_template !== undefined) cfg.body_template = String(body.body_template).slice(0, 500);

    adminDb.email_otp_config = cfg;
    store.appendGlobalAudit(adminDb, {
      tenant_id: null,
      actor: req.authAdmin!.email,
      action: 'email_otp.config_updated',
      target: cfg.sender_email,
      source_ip: getClientIp(req),
      detail: `更新邮箱验证码规则：${cfg.smtp_host}:${cfg.smtp_port}，长度=${cfg.code_length}，冷却=${cfg.cooldown_seconds}s，自动注册=${cfg.auto_register}`,
    });
    store.saveAdminDb(adminDb);

    const { smtp_auth_code_ciphertext, ...safeCfg } = cfg;
    sendOk(res, {
      ...safeCfg,
      smtp_auth_code_configured: Boolean(smtp_auth_code_ciphertext || process.env.GEOFACE_SMTP_AUTH_CODE?.trim()),
      runtime_stats: getOtpRuntimeStats(),
    });
  });
});

app.post('/admin/api/email-otp/test', requireAdmin, async (req: AuthedAdminReq, res) => {
  const targetEmail = String(req.body?.target_email || '').trim().toLowerCase();
  if (!isValidEmailFormat(targetEmail)) {
    sendErr(res, 400, 40001, '请输入有效的测试收件邮箱');
    return;
  }
  const adminDb = store.getAdminDb();
  const cfg = adminDb.email_otp_config || buildDefaultEmailOtpConfig();
  try {
    await sendTestOtpEmail(cfg, targetEmail);
    await store.withLock(() => {
      const db = store.getAdminDb();
      const targetCfg = db.email_otp_config || buildDefaultEmailOtpConfig();
      targetCfg.last_test_status = 'ok';
      targetCfg.last_test_message = `已成功向 ${targetEmail} 发送测试验证码邮件`;
      targetCfg.last_test_at = new Date().toISOString();
      db.email_otp_config = targetCfg;
      store.appendGlobalAudit(db, {
        tenant_id: null,
        actor: req.authAdmin!.email,
        action: 'email_otp.test_sent',
        target: targetEmail,
        source_ip: getClientIp(req),
        detail: `通过 ${targetCfg.sender_email} 发送 SMTP 测试邮件成功`,
      });
      store.saveAdminDb(db);
    });
    sendOk(res, { ok: true, message: `测试邮件已成功发送至 ${targetEmail}` });
  } catch (err: any) {
    const errMsg = String(err?.message || 'SMTP 连接或鉴权失败').slice(0, 180);
    await store.withLock(() => {
      const db = store.getAdminDb();
      const targetCfg = db.email_otp_config || buildDefaultEmailOtpConfig();
      targetCfg.last_test_status = 'error';
      targetCfg.last_test_message = errMsg;
      targetCfg.last_test_at = new Date().toISOString();
      db.email_otp_config = targetCfg;
      store.saveAdminDb(db);
    });
    sendErr(res, 502, 50201, `测试发送失败：${errMsg}`);
  }
});

app.get('/admin/api/audit-logs', requireAdmin, (req, res) => {
  const tenantId = String(req.query.tenant_id || '').trim();
  const adminDb = store.getAdminDb();
  const globalLogs = adminDb.global_audit_logs;
  const tenantLogs =
    tenantId && ALLOWED_TENANTS.has(tenantId)
      ? store.getTenantDb(tenantId).admin_audit_logs
      : [];
  const combined = [...globalLogs, ...tenantLogs].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  sendOk(res, { items: combined.slice(0, 120) });
});

// ========================
// Vite Dev Middleware / Static Prod
// ========================
async function bootstrap() {
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GeoFace SaaS server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start GeoFace SaaS server:', err);
  process.exit(1);
});

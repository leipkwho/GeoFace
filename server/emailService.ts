import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { decryptSecret } from './crypto.ts';
import { EmailOtpConfig } from './types.ts';

const OTP_AAD = 'email_otp_smtp';

interface OtpChallenge {
  email: string;
  salt: string;
  codeHash: string;
  expiresAt: number;
  createdAt: number;
  attempts: number;
  maxAttempts: number;
}

interface SendHistoryItem {
  email: string;
  ip: string;
  sentAt: number;
}

const challenges = new Map<string, OtpChallenge>();
const sendHistory: SendHistoryItem[] = [];

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashOtpCode(code: string, salt: string): string {
  return crypto.createHmac('sha256', salt).update(code, 'utf8').digest('hex');
}

function generateNumericCode(length: number): string {
  const safeLen = Math.max(4, Math.min(8, Math.round(length)));
  let result = '';
  for (let i = 0; i < safeLen; i++) {
    result += String(crypto.randomInt(0, 10));
  }
  return result;
}

function pruneExpired(): void {
  const now = Date.now();
  for (const [key, ch] of challenges.entries()) {
    if (ch.expiresAt <= now) {
      challenges.delete(key);
    }
  }
  const dayAgo = now - 86_400_000;
  while (sendHistory.length > 0 && sendHistory[0].sentAt < dayAgo) {
    sendHistory.shift();
  }
}

export function resolveSmtpAuthCode(cfg: EmailOtpConfig): string | null {
  if (cfg.smtp_auth_code_ciphertext) {
    const plain = decryptSecret(cfg.smtp_auth_code_ciphertext, OTP_AAD);
    if (plain && plain.trim()) return plain.trim();
  }
  const envCode = process.env.GEOFACE_SMTP_AUTH_CODE?.trim();
  return envCode || null;
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
}

export function isDomainAllowed(email: string, allowedDomains: string[]): boolean {
  const list = allowedDomains.map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
  if (list.length === 0) return true;
  const domain = email.split('@')[1]?.toLowerCase() || '';
  return list.includes(domain);
}

export function checkOtpSendLimits(
  email: string,
  ip: string,
  cfg: EmailOtpConfig
): { ok: true } | { ok: false; code: number; status: number; message: string; retryAfterSeconds?: number } {
  pruneExpired();
  const now = Date.now();
  const hourAgo = now - 3_600_000;
  const dayAgo = now - 86_400_000;

  const emailHistory = sendHistory.filter((item) => item.email === email);
  const lastForEmail = emailHistory[emailHistory.length - 1];
  if (lastForEmail) {
    const elapsedSec = Math.floor((now - lastForEmail.sentAt) / 1000);
    if (elapsedSec < cfg.cooldown_seconds) {
      const wait = cfg.cooldown_seconds - elapsedSec;
      return {
        ok: false,
        status: 429,
        code: 42901,
        message: `发送过于频繁，请在 ${wait} 秒后重试`,
        retryAfterSeconds: wait,
      };
    }
  }

  const emailLastHour = emailHistory.filter((item) => item.sentAt >= hourAgo).length;
  if (emailLastHour >= cfg.max_per_email_per_hour) {
    return {
      ok: false,
      status: 429,
      code: 42901,
      message: `该邮箱每小时最多发送 ${cfg.max_per_email_per_hour} 次验证码，请稍后再试`,
    };
  }

  const emailLastDay = emailHistory.filter((item) => item.sentAt >= dayAgo).length;
  if (emailLastDay >= cfg.max_per_email_per_day) {
    return {
      ok: false,
      status: 429,
      code: 42901,
      message: `该邮箱今日已达发送上限（${cfg.max_per_email_per_day} 次），请明日再试`,
    };
  }

  const ipLastHour = sendHistory.filter((item) => item.ip === ip && item.sentAt >= hourAgo).length;
  if (ipLastHour >= cfg.max_per_ip_per_hour) {
    return {
      ok: false,
      status: 429,
      code: 42901,
      message: `当前网络请求过于频繁（每小时上限 ${cfg.max_per_ip_per_hour} 次），请稍后再试`,
    };
  }

  return { ok: true };
}

function renderEmailContent(cfg: EmailOtpConfig, code: string) {
  const minutes = Math.max(1, Math.round(cfg.ttl_seconds / 60));
  const rawSubject = (cfg.subject_template || '【GeoFace】您的登录验证码')
    .replace(/[\r\n]/g, '')
    .replace(/\{\{code\}\}/g, code)
    .replace(/\{\{minutes\}\}/g, String(minutes));
  const rawBody = (cfg.body_template || '您的登录验证码为：{{code}}，有效期 {{minutes}} 分钟。')
    .replace(/\{\{code\}\}/g, code)
    .replace(/\{\{minutes\}\}/g, String(minutes));

  const safeHtmlBody = escapeHtml(rawBody)
    .replace(/\n/g, '<br/>')
    .replace(
      escapeHtml(code),
      `<strong style="font-size:22px;letter-spacing:4px;color:#1d4ed8;font-family:monospace;">${escapeHtml(code)}</strong>`
    );

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;color:#0f172a;">
      <div style="font-size:16px;font-weight:700;margin-bottom:16px;">${escapeHtml(cfg.sender_name || 'GeoFace SaaS')}</div>
      <div style="font-size:14px;line-height:1.7;color:#334155;">${safeHtmlBody}</div>
      <div style="margin-top:24px;padding-top:12px;border-top:1px solid #f1f5f9;font-size:12px;color:#94a3b8;">
        此邮件由系统自动发出，请勿直接回复。如非本人操作，请忽略本邮件。
      </div>
    </div>
  `.trim();

  return { subject: rawSubject, text: rawBody, html };
}

async function sendViaSmtp(cfg: EmailOtpConfig, authCode: string, toEmail: string, code: string): Promise<void> {
  const transporter = nodemailer.createTransport({
    host: cfg.smtp_host.trim(),
    port: Number(cfg.smtp_port) || 465,
    secure: Boolean(cfg.smtp_secure),
    auth: {
      user: cfg.sender_email.trim(),
      pass: authCode,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  const { subject, text, html } = renderEmailContent(cfg, code);
  const safeSenderName = (cfg.sender_name || 'GeoFace SaaS').replace(/[\r\n"<>]/g, '');

  await transporter.sendMail({
    from: `"${safeSenderName}" <${cfg.sender_email.trim()}>`,
    to: toEmail,
    subject,
    text,
    html,
  });
}

export async function issueAndSendOtp(params: {
  email: string;
  challengeKey?: string;
  ip: string;
  cfg: EmailOtpConfig;
  isProd: boolean;
}): Promise<{
  expires_in: number;
  cooldown_seconds: number;
  code_length: number;
  delivery_mode: 'smtp' | 'preview_unconfigured';
  dev_preview_code?: string;
}> {
  const { email, challengeKey, ip, cfg, isProd } = params;
  const storeKey = challengeKey || email;
  const code = generateNumericCode(cfg.code_length);
  const salt = crypto.randomBytes(16).toString('hex');
  const now = Date.now();
  const authCode = resolveSmtpAuthCode(cfg);

  if (authCode) {
    await sendViaSmtp(cfg, authCode, email, code);
  } else if (isProd) {
    throw Object.assign(
      new Error('邮箱发信服务尚未配置授权码，请联系管理员在后台「发码规则与邮箱」中配置腾讯企业邮箱授权码'),
      { status: 503, code: 50301 }
    );
  }

  challenges.set(storeKey, {
    email,
    salt,
    codeHash: hashOtpCode(code, salt),
    expiresAt: now + cfg.ttl_seconds * 1000,
    createdAt: now,
    attempts: 0,
    maxAttempts: cfg.max_verify_attempts,
  });
  sendHistory.push({ email: storeKey, ip, sentAt: now });

  if (authCode) {
    return {
      expires_in: cfg.ttl_seconds,
      cooldown_seconds: cfg.cooldown_seconds,
      code_length: cfg.code_length,
      delivery_mode: 'smtp',
    };
  }
  return {
    expires_in: cfg.ttl_seconds,
    cooldown_seconds: cfg.cooldown_seconds,
    code_length: cfg.code_length,
    delivery_mode: 'preview_unconfigured',
    dev_preview_code: code,
  };
}

export function verifyAndConsumeOtp(
  email: string,
  submittedCode: string,
  challengeKey?: string
): { ok: true } | { ok: false; message: string } {
  pruneExpired();
  const storeKey = challengeKey || email;
  const ch = challenges.get(storeKey);
  if (!ch) {
    return { ok: false, message: '验证码不存在或已过期，请重新获取' };
  }
  if (ch.expiresAt <= Date.now()) {
    challenges.delete(storeKey);
    return { ok: false, message: '验证码已过期，请重新获取' };
  }
  const cleanCode = submittedCode.trim();
  const actualBuf = Buffer.from(hashOtpCode(cleanCode, ch.salt), 'hex');
  const expectedBuf = Buffer.from(ch.codeHash, 'hex');
  const matched =
    actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);

  if (!matched) {
    ch.attempts += 1;
    if (ch.attempts >= ch.maxAttempts) {
      challenges.delete(storeKey);
      return { ok: false, message: '验证码错误次数过多，已作废，请重新获取' };
    }
    const left = ch.maxAttempts - ch.attempts;
    return { ok: false, message: `验证码错误，还可尝试 ${left} 次` };
  }

  challenges.delete(storeKey);
  return { ok: true };
}

export async function sendTestOtpEmail(cfg: EmailOtpConfig, targetEmail: string): Promise<void> {
  const authCode = resolveSmtpAuthCode(cfg);
  if (!authCode) {
    throw Object.assign(new Error('请先填写并保存腾讯企业邮箱授权码'), { status: 400, code: 40001 });
  }
  const sampleCode = generateNumericCode(cfg.code_length);
  await sendViaSmtp(cfg, authCode, targetEmail, sampleCode);
}

export function getOtpRuntimeStats() {
  pruneExpired();
  const now = Date.now();
  const hourAgo = now - 3_600_000;
  return {
    active_challenges: challenges.size,
    sent_last_hour: sendHistory.filter((i) => i.sentAt >= hourAgo).length,
    sent_last_24h: sendHistory.length,
  };
}

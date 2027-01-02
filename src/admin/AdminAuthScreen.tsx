import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

interface AdminAuthScreenProps {
  onSuccess: (payload: {
    access_token: string;
    email: string;
    totp_qr_data_url?: string;
    totp_secret?: string;
    current_totp_preview?: string;
  }) => void;
}

const ONLY_ADMIN_EMAIL = 'dayou@sotik.cn';

export const AdminAuthScreen: React.FC<AdminAuthScreenProps> = ({ onSuccess }) => {
  const [status, setStatus] = useState<{
    loading: boolean;
    needs_setup: boolean;
    env_override: boolean;
    admin_email: string;
    totp_enabled: boolean;
    email_otp_configured: boolean;
    email_otp_required: boolean;
    email_code_length: number;
    email_cooldown_seconds: number;
  }>({
    loading: true,
    needs_setup: false,
    env_override: false,
    admin_email: ONLY_ADMIN_EMAIL,
    totp_enabled: false,
    email_otp_configured: false,
    email_otp_required: true,
    email_code_length: 6,
    email_cooldown_seconds: 60,
  });

  const [password, setPassword] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [devPreviewCode, setDevPreviewCode] = useState('');

  // First-run TOTP enrollment card
  const [claimedInfo, setClaimedInfo] = useState<{
    access_token: string;
    email: string;
    totp_qr_data_url: string;
    totp_secret: string;
    current_totp_preview: string;
  } | null>(null);

  useEffect(() => {
    fetch('/admin/api/auth/status')
      .then((r) => r.json())
      .then((json) => {
        if (json.code === 0) {
          setStatus({
            loading: false,
            needs_setup: Boolean(json.data.needs_setup),
            env_override: Boolean(json.data.env_override),
            admin_email: ONLY_ADMIN_EMAIL,
            totp_enabled: Boolean(json.data.totp_enabled),
            email_otp_configured: Boolean(json.data.email_otp_configured),
            email_otp_required: Boolean(json.data.email_otp_required),
            email_code_length: Number(json.data.email_code_length) || 6,
            email_cooldown_seconds: Number(json.data.email_cooldown_seconds) || 60,
          });
        }
      })
      .catch(() => {
        setStatus((s) => ({ ...s, loading: false }));
        setError('无法连接管理认证接口');
      });
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/admin/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ONLY_ADMIN_EMAIL, password }),
      });
      const json = await res.json();
      if (json.code !== 0) {
        setError(json.message);
      } else {
        setClaimedInfo(json.data);
      }
    } catch {
      setError('初始化失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendAdminOtp = async () => {
    if (!password) {
      setError('请先输入管理员口令，再点击获取验证码');
      return;
    }
    setError('');
    setNotice('');
    setDevPreviewCode('');
    setSendingCode(true);
    try {
      const res = await fetch('/admin/api/auth/send-email-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ONLY_ADMIN_EMAIL, password }),
      });
      const json = await res.json();
      if (json.code !== 0) {
        setError(json.message || '验证码发送失败');
        return;
      }
      setCooldown(Number(json.data?.cooldown_seconds) || status.email_cooldown_seconds);
      if (json.data?.delivery_mode === 'preview_unconfigured' && json.data?.dev_preview_code) {
        setDevPreviewCode(String(json.data.dev_preview_code));
        setNotice('预览环境尚未配置企业邮箱授权码，已生成管理员双验证演示码。');
      } else {
        setNotice(`验证码已发送至 ${ONLY_ADMIN_EMAIL}，请查收企业邮箱。`);
      }
    } catch {
      setError('发送验证码请求失败');
    } finally {
      setSendingCode(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/admin/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: ONLY_ADMIN_EMAIL,
          password,
          email_code: emailCode.trim(),
          totp_code: totpCode,
        }),
      });
      const json = await res.json();
      if (json.code !== 0) {
        setError(json.message);
      } else {
        onSuccess(json.data);
      }
    } catch {
      setError('登录请求失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (status.loading) {
    return (
      <div className="min-h-[calc(100vh-48px)] bg-[#F3F4F6] flex items-center justify-center text-sm text-slate-500">
        正在检查管理后台安全会话状态...
      </div>
    );
  }

  if (claimedInfo) {
    return (
      <div className="min-h-[calc(100vh-48px)] bg-[#F3F4F6] flex items-center justify-center p-6">
        <div className="w-full max-w-[480px] bg-white border border-slate-200 rounded-xl p-8 space-y-5 shadow-sm">
          <div className="flex items-center gap-2.5 text-[#0F2137]">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            <h1 className="text-lg font-bold">唯一管理员已完成首次认领</h1>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            初始化接口已永久锁定。请使用任意支持 TOTP（RFC 6238）的验证器扫描下方二维码保存密钥，后续登录将强制要求密码 + 动态验证。
          </p>
          <div className="flex flex-col items-center gap-3 py-3 bg-slate-50 border border-slate-200 rounded-lg">
            <img
              src={claimedInfo.totp_qr_data_url}
              alt="TOTP 二维码"
              className="w-40 h-40 rounded border border-slate-200 bg-white"
            />
            <div className="text-[11px] font-mono text-slate-600 select-all">
              密钥：{claimedInfo.totp_secret}
            </div>
            <div className="text-xs font-mono text-emerald-700 font-semibold">
              当前演示动态码：{claimedInfo.current_totp_preview}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSuccess(claimedInfo)}
            className="w-full h-10 bg-[#0F2137] hover:bg-[#193354] text-white text-sm font-medium rounded-lg"
          >
            我已保存密钥，进入管理后台
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#F3F4F6] flex items-center justify-center p-6">
      <div className="w-full max-w-[460px] bg-white border border-slate-200 rounded-xl p-8 space-y-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 rounded-lg bg-[#0F2137] text-white font-bold text-xs flex items-center justify-center">
              ADM
            </div>
            <span className="text-base font-bold text-slate-900">GeoFace 独立云端管理后台</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {status.needs_setup ? '首次管理员安全认领' : '管理员密码 + 邮箱验证码双验证'}
          </h1>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            {status.needs_setup
              ? '检测到环境变量未预设管理口令。请立即为唯一管理员 dayou@sotik.cn 设置密码；认领后此入口将永久锁定。'
              : '仅允许唯一指定邮箱 dayou@sotik.cn 登录。先验证口令再向该邮箱发送一次性验证码，双重校验通过后方可进入后台。'}
          </p>
        </div>

        {!status.needs_setup && !status.email_otp_required && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
            发信邮箱授权码尚未配置，本次可先凭口令引导登录；进入后台后请立即前往「发码规则与邮箱」填入授权码以正式启用双验证。
          </div>
        )}

        <form onSubmit={status.needs_setup ? handleSetup : handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">唯一管理员邮箱</label>
            <input
              type="email"
              required
              readOnly
              value={ONLY_ADMIN_EMAIL}
              className="w-full h-10 px-3 text-sm border border-slate-200 bg-slate-50 text-slate-700 font-mono rounded-lg cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {status.needs_setup ? '设置管理员密码（至少 8 位）' : '第一步：管理员口令'}
            </label>
            <input
              type="password"
              required
              minLength={status.needs_setup ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入管理员口令"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-500"
            />
          </div>

          {!status.needs_setup && status.email_otp_required && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                第二步：邮箱验证码（{status.email_code_length} 位）
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={8}
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
                  placeholder={`输入 ${status.email_code_length} 位验证码`}
                  className="flex-1 h-10 px-3 text-sm font-mono tracking-widest border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-500"
                />
                <button
                  type="button"
                  disabled={sendingCode || cooldown > 0}
                  onClick={handleSendAdminOtp}
                  className="h-10 px-3.5 border border-[#0F2137] text-[#0F2137] hover:bg-slate-100 disabled:border-slate-300 disabled:text-slate-400 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums"
                >
                  {sendingCode ? '发送中...' : cooldown > 0 ? `${cooldown}s` : '获取验证码'}
                </button>
              </div>
            </div>
          )}

          {!status.needs_setup && status.totp_enabled && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">TOTP 6 位动态验证码</label>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="000000"
                className="w-full h-10 px-3 text-sm font-mono tracking-[0.25em] border border-slate-300 rounded-lg"
              />
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 space-y-1">
              <div>{notice}</div>
              {devPreviewCode && (
                <div className="font-mono font-semibold text-blue-900">
                  预览测试验证码：{devPreviewCode}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 bg-[#0F2137] hover:bg-[#193354] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {submitting
              ? '正在验证...'
              : status.needs_setup
                ? '完成首次认领并生成 TOTP'
                : status.email_otp_required
                  ? '双重验证并进入管理后台'
                  : '验证口令并引导进入后台'}
          </button>
        </form>
      </div>
    </div>
  );
};

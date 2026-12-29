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

export const AdminAuthScreen: React.FC<AdminAuthScreenProps> = ({ onSuccess }) => {
  const [status, setStatus] = useState<{
    loading: boolean;
    needs_setup: boolean;
    env_override: boolean;
    admin_email: string | null;
    totp_enabled: boolean;
  }>({ loading: true, needs_setup: false, env_override: false, admin_email: null, totp_enabled: false });

  const [email, setEmail] = useState('admin@geoface.local');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
          setStatus({ loading: false, ...json.data });
          if (json.data.admin_email) setEmail(json.data.admin_email);
        }
      })
      .catch(() => {
        setStatus((s) => ({ ...s, loading: false }));
        setError('无法连接管理认证接口');
      });
  }, []);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/admin/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/admin/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, totp_code: totpCode }),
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
            初始化接口已永久锁定。请使用任意支持 TOTP（RFC 6238）的验证器扫描下方二维码保存密钥，后续登录将强制要求 6 位动态验证码。
          </p>
          <div className="flex flex-col items-center gap-3 py-3 bg-slate-50 border border-slate-200 rounded-lg">
            <img
              src={claimedInfo.totp_qr_data_url}
              alt="TOTP 二维码"
              className="w-40 h-40 rounded"
            />
            <div className="text-[11px] font-mono text-slate-700 break-all px-4 text-center">
              密钥：{claimedInfo.totp_secret}
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              当前 6 位动态码预览：<strong className="font-mono text-slate-900">{claimedInfo.current_totp_preview}</strong>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSuccess(claimedInfo)}
            className="w-full h-10 bg-[#0F2137] hover:bg-[#193354] text-white text-sm font-medium rounded-lg"
          >
            我已保存密钥，进入独立管理后台
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#F3F4F6] flex items-center justify-center p-6">
      <div className="w-full max-w-[440px] bg-white border border-slate-200 rounded-xl p-8 space-y-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 rounded-lg bg-[#0F2137] text-white font-bold text-xs flex items-center justify-center">
              ADM
            </div>
            <span className="text-base font-bold text-slate-900">GeoFace 独立云端管理后台</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {status.needs_setup ? '首次管理员安全认领' : '管理员 MFA 登录'}
          </h1>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            {status.needs_setup
              ? '检测到环境变量未预设管理口令。请立即设置唯一平台管理员密码并自动生成 TOTP 双因子密钥；认领后此入口将永久锁定。'
              : '仅平台唯一管理员可访问。敏感操作（调账、退款审批、发票红冲）采用单人双重校验并写入全局审计。'}
          </p>
        </div>

        <form onSubmit={status.needs_setup ? handleSetup : handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">管理员邮箱</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {status.needs_setup ? '设置管理员密码（至少 8 位）' : '管理员口令'}
            </label>
            <input
              type="password"
              required
              minLength={status.needs_setup ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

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
              ? '正在处理...'
              : status.needs_setup
                ? '完成首次认领并生成 TOTP'
                : '验证并进入管理后台'}
          </button>
        </form>
      </div>
    </div>
  );
};

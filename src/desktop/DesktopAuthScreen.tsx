import React, { useEffect, useState } from 'react';
import { Lock, Mail, Monitor, ShieldCheck } from 'lucide-react';
import { resolveApiUrl } from '../lib/apiBase.ts';

interface DesktopAuthProps {
  offlineMode: boolean;
  onSuccess: (payload: { access_token: string; user: any; entitlements: any; is_new_user?: boolean }) => void;
  onEnterOffline: () => void;
}

export const DesktopAuthScreen: React.FC<DesktopAuthProps> = ({
  offlineMode,
  onSuccess,
  onEnterOffline,
}) => {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [devPreviewCode, setDevPreviewCode] = useState('');
  const [ruleMeta, setRuleMeta] = useState<{
    enabled: boolean;
    auto_register: boolean;
    code_length: number;
    ttl_seconds: number;
    cooldown_seconds: number;
  }>({
    enabled: true,
    auto_register: true,
    code_length: 6,
    ttl_seconds: 300,
    cooldown_seconds: 60,
  });

  useEffect(() => {
    fetch(resolveApiUrl('/v1/auth/email/config'))
      .then((r) => r.json())
      .then((json) => {
        if (json.code === 0 && json.data) {
          setRuleMeta({
            enabled: Boolean(json.data.enabled),
            auto_register: Boolean(json.data.auto_register),
            code_length: Number(json.data.code_length) || 6,
            ttl_seconds: Number(json.data.ttl_seconds) || 300,
            cooldown_seconds: Number(json.data.cooldown_seconds) || 60,
          });
        }
      })
      .catch(() => {
        // Keep safe defaults if offline
      });
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleDemoSignIn = async () => {
    setError('');
    setNotice('');
    setVerifying(true);
    try {
      const res = await fetch(resolveApiUrl('/v1/auth/demo-session'), { method: 'POST' });
      const json = await res.json();
      if (json.code !== 0) {
        setError(json.message || '登录失败');
      } else {
        onSuccess(json.data);
      }
    } catch {
      setError('无法连接云端服务，请确认服务已启动或切换离线只读模式');
    } finally {
      setVerifying(false);
    }
  };

  const handleSendCode = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('请输入有效的邮箱地址');
      return;
    }
    setError('');
    setNotice('');
    setDevPreviewCode('');
    setSending(true);
    try {
      const res = await fetch(resolveApiUrl('/v1/auth/email/send-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const json = await res.json();
      if (json.code !== 0) {
        setError(json.message || '验证码发送失败');
        return;
      }
      const nextCooldown = Number(json.data?.cooldown_seconds) || ruleMeta.cooldown_seconds;
      setCooldown(nextCooldown);
      const mins = Math.max(1, Math.round((Number(json.data?.expires_in) || ruleMeta.ttl_seconds) / 60));
      if (json.data?.delivery_mode === 'preview_unconfigured' && json.data?.dev_preview_code) {
        setDevPreviewCode(String(json.data.dev_preview_code));
        setNotice(`预览环境尚未配置企业邮箱授权码，已生成演示验证码（有效期 ${mins} 分钟）。`);
      } else {
        setNotice(`验证码已发送至 ${cleanEmail}，有效期 ${mins} 分钟，请查收邮件（含垃圾箱）。`);
      }
    } catch {
      setError('网络请求失败，请检查云端连接后重试');
    } finally {
      setSending(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('请输入有效的邮箱地址');
      return;
    }
    if (!/^\d{4,8}$/.test(cleanCode)) {
      setError(`请输入 ${ruleMeta.code_length} 位数字验证码`);
      return;
    }
    setError('');
    setVerifying(true);
    try {
      const res = await fetch(resolveApiUrl('/v1/auth/email/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          code: cleanCode,
          install_id: `inst_web_${Math.random().toString(36).slice(2, 8)}`,
          fingerprint_hash: Array.from({ length: 64 }, () =>
            Math.floor(Math.random() * 16).toString(16)
          ).join(''),
          client_version: '1.0.0',
        }),
      });
      const json = await res.json();
      if (json.code !== 0) {
        setError(json.message || '验证失败');
      } else {
        onSuccess(json.data);
      }
    } catch {
      setError('网络请求失败，请检查连接后重试');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#F5F7FA] flex items-center justify-center p-6">
      <div className="w-full max-w-[920px] grid grid-cols-1 md:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {/* Left brand panel */}
        <div className="md:col-span-5 bg-[#F8FAFC] border-b md:border-b-0 md:border-r border-slate-200 p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-8">
              <div className="w-8 h-8 rounded-lg bg-blue-700 text-white font-bold text-sm flex items-center justify-center">
                GF
              </div>
              <span className="text-lg font-bold tracking-tight text-slate-900">GeoFace</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 leading-snug mb-3 text-balance">
              桌面端 GEO 实施与验证工作台
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              本地 SQLite 管理项目、事实库、题库、双账本采样与纠偏；云端负责授权校验、平台余额与软文服务履约。
            </p>
            <div className="space-y-3 text-xs text-slate-600 border-t border-slate-200 pt-5">
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>纯邮箱验证码免密登录，未注册邮箱验证通过后自动创建账号</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>个人大模型 API Key 仅存本机安全存储，永不上传云端</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Monitor className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>API 与网页采样结果严格分账，未测量数据如实标注</span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>普通用户客户端入口，不含任何平台管理或协议价信息</span>
              </div>
            </div>
          </div>

          <div className="pt-6 text-xs text-slate-400 tabular-nums">
            Client v1.0.0 · 邮箱验证码免密登录
          </div>
        </div>

        {/* Right single unified Email OTP entry panel */}
        <div className="md:col-span-7 p-8 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">邮箱验证码登录</h2>
            <p className="text-xs text-slate-500 mt-1.5">
              {ruleMeta.auto_register
                ? '无需密码，注册与登录合一：未注册邮箱验证成功后将自动创建账号并登录。'
                : '当前仅限已开通邮箱通过一次性验证码登录。'}
            </p>
          </div>

          {!ruleMeta.enabled && (
            <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              邮箱验证码登录通道当前已由管理员暂停，请稍后再试或使用离线只读模式浏览本地缓存。
            </div>
          )}

          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">邮箱地址</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {ruleMeta.code_length} 位邮箱验证码
              </label>
              <div className="flex gap-2.5">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder={`请输入 ${ruleMeta.code_length} 位数字`}
                  className="flex-1 h-10 px-3 text-sm font-mono tracking-widest bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 tabular-nums"
                />
                <button
                  type="button"
                  disabled={sending || cooldown > 0 || !ruleMeta.enabled}
                  onClick={handleSendCode}
                  className="h-10 px-4 border border-blue-700 text-blue-700 hover:bg-blue-50 disabled:border-slate-300 disabled:text-slate-400 disabled:hover:bg-transparent text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums"
                >
                  {sending ? '发送中...' : cooldown > 0 ? `${cooldown}s 后重发` : '获取验证码'}
                </button>
              </div>
            </div>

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
              disabled={verifying || !ruleMeta.enabled}
              className="w-full h-10 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {verifying ? '正在验证并登录...' : '验证并进入工作台'}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-slate-200 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={verifying}
              onClick={handleDemoSignIn}
              className="flex-1 h-9 px-3 border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              以预置演示顾问进入
            </button>
            <button
              type="button"
              onClick={onEnterOffline}
              className="h-9 px-3 border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              {offlineMode ? '继续离线只读浏览' : '离线查看本地缓存'}
            </button>
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            验证码由系统发信邮箱发送，不接受密码登录或密码注册；首次验证的新邮箱将自动建档并绑定本机。
          </p>
        </div>
      </div>
    </div>
  );
};

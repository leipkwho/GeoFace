import React, { useState } from 'react';
import { Lock, Monitor, ShieldCheck } from 'lucide-react';
import { resolveApiUrl } from '../lib/apiBase.ts';

interface DesktopAuthProps {
  offlineMode: boolean;
  onSuccess: (payload: { access_token: string; user: any; entitlements: any }) => void;
  onEnterOffline: () => void;
}

export const DesktopAuthScreen: React.FC<DesktopAuthProps> = ({
  offlineMode,
  onSuccess,
  onEnterOffline,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [account, setAccount] = useState('advisor@cloudpeak.cn');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDemoSignIn = async () => {
    setError('');
    setLoading(true);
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
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/v1/auth/login' : '/v1/auth/register';
      const body =
        mode === 'login'
          ? { account, password }
          : {
              account,
              password,
              display_name: displayName || account.split('@')[0],
              install_id: `inst_web_${Math.random().toString(36).slice(2, 8)}`,
              fingerprint_hash: Array.from({ length: 64 }, () =>
                Math.floor(Math.random() * 16).toString(16)
              ).join(''),
              client_version: '1.0.0',
            };
      const res = await fetch(resolveApiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (json.code !== 0) {
        setError(json.message || '操作失败');
      } else {
        onSuccess(json.data);
      }
    } catch {
      setError('网络请求失败，请检查连接后重试');
    } finally {
      setLoading(false);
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
            Client v1.0.0 · 设备绑定单机单账号
          </div>
        </div>

        {/* Right form panel */}
        <div className="md:col-span-7 p-8 flex flex-col justify-center">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              账号登录
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                if (account === 'advisor@cloudpeak.cn') setAccount('');
              }}
              className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              新用户注册
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">显示名称</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="例如：张顾问"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">邮箱账号</label>
              <input
                type="email"
                required
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder="name@company.com"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">登录密码</label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? '至少 8 位字符' : '请输入密码'}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {loading ? '正在验证...' : mode === 'login' ? '登录桌面客户端' : '注册并绑定本机'}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-slate-200 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={loading}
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
            注：预置演示账号无硬编码密码，可点击上方按钮进入体验完整本地 GEO 与云端账本闭环，或注册新邮箱测试独立账号。
          </p>
        </div>
      </div>
    </div>
  );
};

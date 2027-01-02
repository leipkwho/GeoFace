import React, { useEffect, useState } from 'react';
import { Mail, Save, Send, ShieldCheck } from 'lucide-react';
import { formatDateTime } from '../lib/format.ts';

interface AdminEmailOtpPanelProps {
  adminCall: (path: string, init?: RequestInit) => Promise<{ status: number; json: any }>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const AdminEmailOtpPanel: React.FC<AdminEmailOtpPanelProps> = ({ adminCall, onNotify }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [autoRegister, setAutoRegister] = useState(true);
  const [providerName, setProviderName] = useState('腾讯微信企业邮箱');
  const [smtpHost, setSmtpHost] = useState('smtp.exmail.qq.com');
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [senderEmail, setSenderEmail] = useState('noreply@sotik.cn');
  const [senderName, setSenderName] = useState('GeoFace SaaS');
  const [smtpAuthCode, setSmtpAuthCode] = useState('');
  const [authCodeMask, setAuthCodeMask] = useState('');
  const [authCodeConfigured, setAuthCodeConfigured] = useState(false);

  const [codeLength, setCodeLength] = useState(6);
  const [ttlSeconds, setTtlSeconds] = useState(300);
  const [cooldownSeconds, setCooldownSeconds] = useState(60);
  const [maxEmailHour, setMaxEmailHour] = useState(5);
  const [maxEmailDay, setMaxEmailDay] = useState(10);
  const [maxIpHour, setMaxIpHour] = useState(20);
  const [maxVerifyAttempts, setMaxVerifyAttempts] = useState(5);
  const [allowedDomainsText, setAllowedDomainsText] = useState('');
  const [subjectTemplate, setSubjectTemplate] = useState('【GeoFace】您的登录验证码');
  const [bodyTemplate, setBodyTemplate] = useState(
    '您好，您的 GeoFace 登录验证码为：{{code}}，有效期 {{minutes}} 分钟。若非本人操作请忽略本邮件。'
  );

  const [lastTest, setLastTest] = useState<{ status: string; message: string; at: string | null }>({
    status: 'untested',
    message: '',
    at: null,
  });
  const [stats, setStats] = useState<{ active_challenges: number; sent_last_hour: number; sent_last_24h: number }>({
    active_challenges: 0,
    sent_last_hour: 0,
    sent_last_24h: 0,
  });
  const [testEmail, setTestEmail] = useState('');

  const loadConfig = async () => {
    setLoading(true);
    try {
      const { json } = await adminCall('/admin/api/email-otp/config');
      if (json.code === 0 && json.data) {
        const d = json.data;
        setEnabled(Boolean(d.enabled));
        setAutoRegister(Boolean(d.auto_register));
        setProviderName(d.provider_name || '腾讯微信企业邮箱');
        setSmtpHost(d.smtp_host || 'smtp.exmail.qq.com');
        setSmtpPort(Number(d.smtp_port) || 465);
        setSmtpSecure(Boolean(d.smtp_secure));
        setSenderEmail(d.sender_email || 'noreply@sotik.cn');
        setSenderName(d.sender_name || 'GeoFace SaaS');
        setAuthCodeMask(d.smtp_auth_code_mask || '');
        setAuthCodeConfigured(Boolean(d.smtp_auth_code_configured));
        setCodeLength(Number(d.code_length) || 6);
        setTtlSeconds(Number(d.ttl_seconds) || 300);
        setCooldownSeconds(Number(d.cooldown_seconds) || 60);
        setMaxEmailHour(Number(d.max_per_email_per_hour) || 5);
        setMaxEmailDay(Number(d.max_per_email_per_day) || 10);
        setMaxIpHour(Number(d.max_per_ip_per_hour) || 20);
        setMaxVerifyAttempts(Number(d.max_verify_attempts) || 5);
        setAllowedDomainsText(Array.isArray(d.allowed_domains) ? d.allowed_domains.join('\n') : '');
        setSubjectTemplate(d.subject_template || '【GeoFace】您的登录验证码');
        setBodyTemplate(d.body_template || '');
        setLastTest({
          status: d.last_test_status || 'untested',
          message: d.last_test_message || '',
          at: d.last_test_at || null,
        });
        if (d.runtime_stats) setStats(d.runtime_stats);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const domains = allowedDomainsText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const { json } = await adminCall('/admin/api/email-otp/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          auto_register: autoRegister,
          provider_name: providerName,
          smtp_host: smtpHost,
          smtp_port: Number(smtpPort),
          smtp_secure: smtpSecure,
          sender_email: senderEmail,
          sender_name: senderName,
          smtp_auth_code: smtpAuthCode,
          code_length: Number(codeLength),
          ttl_seconds: Number(ttlSeconds),
          cooldown_seconds: Number(cooldownSeconds),
          max_per_email_per_hour: Number(maxEmailHour),
          max_per_email_per_day: Number(maxEmailDay),
          max_per_ip_per_hour: Number(maxIpHour),
          max_verify_attempts: Number(maxVerifyAttempts),
          allowed_domains: domains,
          subject_template: subjectTemplate,
          body_template: bodyTemplate,
        }),
      });
      if (json.code !== 0) {
        onNotify(json.message || '保存失败', 'err');
        return;
      }
      setSmtpAuthCode('');
      onNotify('邮箱验证码规则与发信参数已加密保存');
      await loadConfig();
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testEmail.trim()) {
      onNotify('请先填写测试收件邮箱', 'err');
      return;
    }
    setTesting(true);
    try {
      const { json } = await adminCall('/admin/api/email-otp/test', {
        method: 'POST',
        body: JSON.stringify({ target_email: testEmail.trim() }),
      });
      if (json.code !== 0) {
        onNotify(json.message || '测试发送失败', 'err');
      } else {
        onNotify(json.data?.message || '测试邮件发送成功');
      }
      await loadConfig();
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return <div className="text-xs text-slate-500 py-8">正在加载发码规则与邮箱配置...</div>;
  }

  return (
    <div className="space-y-5 animate-panel-in">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">当前待验证挑战</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.active_challenges}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">近 1 小时发码次数</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.sent_last_hour}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">近 24 小时发码次数</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.sent_last_24h}
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* SMTP Settings */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#0F2137]" />
              <h3 className="text-sm font-semibold text-slate-900">腾讯微信企业邮箱（SMTP 发信配置）</h3>
            </div>
            <span
              className={`text-xs font-medium ${
                authCodeConfigured ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {authCodeConfigured ? `授权码已加密保存 ${authCodeMask ? `(${authCodeMask})` : ''}` : '尚未配置授权码'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">邮箱服务商备注</span>
              <input
                type="text"
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-md"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">SMTP 服务器地址</span>
              <input
                type="text"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                placeholder="smtp.exmail.qq.com"
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="font-medium text-slate-700">端口</span>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(Number(e.target.value))}
                  className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono tabular-nums"
                />
              </label>
              <label className="flex items-end h-full pb-2 gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={smtpSecure}
                  onChange={(e) => setSmtpSecure(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span className="font-medium text-slate-700">启用 SSL</span>
              </label>
            </div>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">发件邮箱账号</span>
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="noreply@sotik.cn"
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">发件人显示名</span>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="GeoFace SaaS"
                className="w-full h-9 px-3 border border-slate-300 rounded-md"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">客户端专用授权码（留空保留原值）</span>
              <input
                type="password"
                autoComplete="new-password"
                value={smtpAuthCode}
                onChange={(e) => setSmtpAuthCode(e.target.value)}
                placeholder={authCodeConfigured ? '已加密保存，留空不覆盖' : '填入微信企业邮箱客户端专用密码'}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono"
              />
            </label>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600 leading-relaxed flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
            <span>
              微信企业邮箱获取方式：登录 <span className="font-mono">noreply@sotik.cn</span> 邮箱网页端 → 设置 → 微信绑定/安全登录 →
              生成<strong>客户端专用密码</strong>（勿填网页登录密码）。授权码经服务端 AES-256-GCM 加密托管，永不返回明文或进入桌面客户端。
            </span>
          </div>
        </div>

        {/* OTP Policy Rules */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">验证码发码规则与统一登录策略</h3>
            <div className="flex items-center gap-5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                <span className="font-medium text-slate-700">启用邮箱验证码登录</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRegister}
                  onChange={(e) => setAutoRegister(e.target.checked)}
                />
                <span className="font-medium text-slate-700">未注册邮箱自动注册</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">验证码位数 (4–8)</span>
              <input
                type="number"
                min={4}
                max={8}
                value={codeLength}
                onChange={(e) => setCodeLength(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">有效期（秒）</span>
              <input
                type="number"
                min={60}
                max={1800}
                value={ttlSeconds}
                onChange={(e) => setTtlSeconds(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">重发冷却（秒）</span>
              <input
                type="number"
                min={30}
                max={300}
                value={cooldownSeconds}
                onChange={(e) => setCooldownSeconds(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">最大输错次数</span>
              <input
                type="number"
                min={3}
                max={10}
                value={maxVerifyAttempts}
                onChange={(e) => setMaxVerifyAttempts(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">单邮箱每小时上限</span>
              <input
                type="number"
                min={1}
                max={30}
                value={maxEmailHour}
                onChange={(e) => setMaxEmailHour(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">单邮箱每日上限</span>
              <input
                type="number"
                min={1}
                max={100}
                value={maxEmailDay}
                onChange={(e) => setMaxEmailDay(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">单 IP 每小时上限</span>
              <input
                type="number"
                min={1}
                max={200}
                value={maxIpHour}
                onChange={(e) => setMaxIpHour(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1">
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">邮件主题模板</span>
              <input
                type="text"
                value={subjectTemplate}
                onChange={(e) => setSubjectTemplate(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-md"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700">邮箱域名白名单（每行一个，留空允许全部域名）</span>
              <textarea
                rows={2}
                value={allowedDomainsText}
                onChange={(e) => setAllowedDomainsText(e.target.value)}
                placeholder={'例如：\nsotik.cn'}
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </label>
            <label className="md:col-span-2 space-y-1.5">
              <span className="font-medium text-slate-700">
                邮件正文模板（支持占位符 <span className="font-mono">{'{{code}}'}</span> 与{' '}
                <span className="font-mono">{'{{minutes}}'}</span>）
              </span>
              <textarea
                rows={3}
                value={bodyTemplate}
                onChange={(e) => setBodyTemplate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </label>
          </div>

          <div className="flex items-center justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F2137] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? '保存中...' : '保存发码规则与邮箱配置'}
            </button>
          </div>
        </div>
      </form>

      {/* SMTP Live Test Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">发送测试验证码邮件</h3>
          {lastTest.at && (
            <span className="text-[11px] text-slate-500 tabular-nums">
              最近测试：{formatDateTime(lastTest.at)}
            </span>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="email"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            placeholder="输入你的测试收件邮箱"
            className="flex-1 h-9 px-3 text-xs border border-slate-300 rounded-md"
          />
          <button
            type="button"
            disabled={testing}
            onClick={handleSendTest}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 text-slate-800 text-xs font-medium rounded-md whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            {testing ? '发送测试中...' : '发送测试邮件'}
          </button>
        </div>
        {lastTest.message && (
          <p
            className={`text-xs ${
              lastTest.status === 'ok'
                ? 'text-emerald-700'
                : lastTest.status === 'error'
                ? 'text-red-700'
                : 'text-slate-500'
            }`}
          >
            {lastTest.message}
          </p>
        )}
      </div>
    </div>
  );
};

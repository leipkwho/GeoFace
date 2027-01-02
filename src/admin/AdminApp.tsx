import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Database,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Package,
  Receipt,
  RefreshCcw,
  ScrollText,
  Settings,
  Smartphone,
  Users,
} from 'lucide-react';
import { EChartBox } from '../components/EChartBox.tsx';
import { formatDateTime, formatYuan } from '../lib/format.ts';
import { AdminAuthScreen } from './AdminAuthScreen.tsx';
import { AdminFinanceOps } from './AdminFinanceOps.tsx';
import { AdminEmailOtpPanel } from './AdminEmailOtpPanel.tsx';

type AdminSection =
  | 'overview'
  | 'users'
  | 'devices'
  | 'plans'
  | 'finance'
  | 'invoices'
  | 'refunds'
  | 'goodimg'
  | 'email-otp'
  | 'services'
  | 'configs'
  | 'audit';

export const AdminApp: React.FC = () => {
  // Admin session strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [tenantId, setTenantId] = useState<'tenant_001' | 'tenant_002'>('tenant_001');
  const [section, setSection] = useState<AdminSection>('overview');
  const [tenants, setTenants] = useState<any[]>([]);
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [trials, setTrials] = useState<any[]>([]);
  const [plansData, setPlansData] = useState<{ plans: any[]; subscriptions: any[] }>({ plans: [], subscriptions: [] });
  const [userQuery, setUserQuery] = useState('');
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);

  // Wallet adjust modal state (double confirmation)
  const [adjustTarget, setAdjustTarget] = useState<any>(null);
  const [adjustYuan, setAdjustYuan] = useState('');
  const [adjustMemo, setAdjustMemo] = useState('');
  const [adjustConfirm, setAdjustConfirm] = useState('');

  const notify = (msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 4000);
  };

  const adminCall = async (path: string, init?: RequestInit) => {
    const res = await fetch(path, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        ...(init?.headers || {}),
      },
    });
    const json = await res.json();
    return { status: res.status, json };
  };

  const loadCore = async () => {
    if (!adminToken) return;
    const [tRes, ovRes] = await Promise.all([
      adminCall('/admin/api/tenants'),
      adminCall(`/admin/api/overview?tenant_id=${tenantId}`),
    ]);
    if (tRes.json.code === 0) setTenants(tRes.json.data.items);
    if (ovRes.json.code === 0) setOverview(ovRes.json.data);

    if (section === 'users') {
      const { json } = await adminCall(`/admin/api/users?tenant_id=${tenantId}&q=${encodeURIComponent(userQuery)}`);
      if (json.code === 0) setUsers(json.data.items);
    } else if (section === 'devices') {
      const [dRes, trRes] = await Promise.all([
        adminCall(`/admin/api/devices?tenant_id=${tenantId}`),
        adminCall(`/admin/api/trials?tenant_id=${tenantId}`),
      ]);
      if (dRes.json.code === 0) setDevices(dRes.json.data.items);
      if (trRes.json.code === 0) setTrials(trRes.json.data.items);
    } else if (section === 'plans') {
      const { json } = await adminCall(`/admin/api/plans?tenant_id=${tenantId}`);
      if (json.code === 0) setPlansData(json.data);
    }
  };

  useEffect(() => {
    loadCore();
  }, [adminToken, tenantId, section, userQuery]);

  const profitOption = useMemo(() => {
    const rows = overview?.daily_series || [];
    return {
      grid: { top: 32, right: 16, bottom: 28, left: 48 },
      tooltip: { trigger: 'axis' },
      legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#475569' } },
      xAxis: {
        type: 'category',
        data: rows.map((r: any) => r.day),
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { fontSize: 11, color: '#64748b' },
      },
      yAxis: {
        type: 'value',
        axisLabel: { formatter: '¥{value}', fontSize: 11, color: '#64748b' },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      series: [
        { name: '充值实收', type: 'bar', data: rows.map((r: any) => r.topup_yuan), itemStyle: { color: '#0f2137', borderRadius: [3, 3, 0, 0] } },
        { name: '协议成本', type: 'bar', data: rows.map((r: any) => r.cost_yuan), itemStyle: { color: '#94a3b8', borderRadius: [3, 3, 0, 0] } },
        { name: '平台毛利', type: 'line', smooth: true, data: rows.map((r: any) => r.margin_yuan), lineStyle: { width: 2, color: '#059669' }, itemStyle: { color: '#059669' } },
      ],
    };
  }, [overview]);

  if (!adminToken) {
    return (
      <AdminAuthScreen
        onSuccess={(p) => {
          setAdminToken(p.access_token);
          setAdminEmail(p.email);
        }}
      />
    );
  }

  const navItems: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: '运营总览', icon: LayoutDashboard },
    { id: 'users', label: '用户与余额', icon: Users },
    { id: 'devices', label: '设备与试用', icon: Smartphone },
    { id: 'plans', label: '套餐与订阅', icon: Package },
    { id: 'finance', label: '流水与利润', icon: FileSpreadsheet },
    { id: 'invoices', label: '发票处理', icon: Receipt },
    { id: 'refunds', label: '退款管理', icon: RefreshCcw },
    { id: 'services', label: '软文交付', icon: ClipboardList },
    { id: 'goodimg', label: 'Goodimg 渠道', icon: KeyRound },
    { id: 'email-otp', label: '发码规则与邮箱', icon: Mail },
    { id: 'configs', label: '系统配置', icon: Settings },
    { id: 'audit', label: '审计日志', icon: ScrollText },
  ];

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const cents = Math.round(Number(adjustYuan) * 100);
    const { json } = await adminCall(`/admin/api/users/${adjustTarget.id}/adjust-wallet?tenant_id=${tenantId}`, {
      method: 'POST',
      body: JSON.stringify({ amount_cents: cents, memo: adjustMemo, confirm_text: adjustConfirm }),
    });
    if (json.code !== 0) {
      onNotifyError(json.message);
      return;
    }
    notify(`调账成功：账本 #${json.data.ledger_entry.id}，守恒差值 ${json.data.conservation.diff_cents} 分`);
    setAdjustTarget(null);
    setAdjustYuan('');
    setAdjustMemo('');
    setAdjustConfirm('');
    loadCore();
  };

  const onNotifyError = (m: string) => notify(m, 'err');

  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#F3F4F6] flex">
      {/* Deep Slate Independent Admin Rail */}
      <aside className="w-[228px] shrink-0 bg-[#0F2137] text-slate-200 flex flex-col">
        <div className="px-4 py-4 border-b border-white/10">
          <div className="text-sm font-bold text-white tracking-tight">GeoFace 云端管理</div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">唯一管理员 · MFA 已验证</div>
        </div>

        <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/15 text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <span className="truncate">{adminEmail}</span>
          <button
            type="button"
            onClick={() => setAdminToken('')}
            className="text-slate-400 hover:text-white"
            title="退出管理会话"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">独立管理后台</span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-900">
              {navItems.find((n) => n.id === section)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <Database className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value as any)}
                className="h-8 px-2.5 border border-slate-300 rounded-md bg-white text-xs font-mono text-slate-800"
              >
                {(tenants.length > 0 ? tenants : [{ tenant_id: 'tenant_001', db_name: 'geoface_tenant_001' }, { tenant_id: 'tenant_002', db_name: 'geoface_tenant_002' }]).map((t) => (
                  <option key={t.tenant_id} value={t.tenant_id}>
                    隔离库：{t.db_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto space-y-5">
          {toast && (
            <div className={`px-4 py-2.5 rounded-lg border text-xs font-medium ${toast.tone === 'err' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
              {toast.msg}
            </div>
          )}

          {section === 'overview' && overview && (
            <div className="space-y-5 animate-panel-in">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">当前库总余额</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {formatYuan(overview.metrics.total_balance_cents)}
                  </div>
                  <div className={`text-[11px] mt-1 font-medium ${overview.conservation.is_balanced ? 'text-emerald-700' : 'text-red-700'}`}>
                    {overview.conservation.is_balanced ? '账本守恒校验通过 (diff=0)' : '异常：存在守恒差额'}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">累计充值实收</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {formatYuan(overview.metrics.total_topup_cents)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">{overview.db_name}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">软文毛利合计</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {formatYuan(overview.metrics.total_margin_cents)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                    成本 {formatYuan(overview.metrics.total_protocol_cost_cents)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">有效授权用户</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {overview.metrics.active_licensed_users} / {overview.metrics.total_users}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">订阅与试用均在有效期内</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">收支与毛利趋势（{overview.tenant_id}）</h3>
                  <EChartBox option={profitOption} height={240} />
                </div>
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">待办审校队列</h3>
                  <div className="divide-y divide-slate-100 text-xs">
                    {[
                      ['待审设备绑定', overview.pending_reviews.devices, 'devices'],
                      ['待审换机试用', overview.pending_reviews.trials, 'devices'],
                      ['待开电子发票', overview.pending_reviews.invoices, 'invoices'],
                      ['待处理退款/异常', overview.pending_reviews.refunds, 'refunds'],
                      ['待交付软文订单', overview.pending_reviews.services, 'services'],
                    ].map(([label, count, target]) => (
                      <div key={String(label)} className="py-2.5 flex items-center justify-between">
                        <span className="text-slate-600">{label}</span>
                        <button
                          type="button"
                          onClick={() => setSection(target as AdminSection)}
                          className={`font-mono font-semibold tabular-nums ${Number(count) > 0 ? 'text-amber-700 hover:underline' : 'text-slate-400'}`}
                        >
                          {count}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === 'users' && (
            <div className="space-y-4 animate-panel-in">
              <div className="flex items-center justify-between">
                <input
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="搜索用户邮箱或名称..."
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md w-72"
                />
                <span className="text-xs text-slate-500 font-mono">{tenantId} · {users.length} 名用户</span>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-4 font-medium">用户账号</th>
                      <th className="py-2.5 px-3 font-medium">授权状态</th>
                      <th className="py-2.5 px-3 font-medium text-right">余额</th>
                      <th className="py-2.5 px-3 font-medium">状态</th>
                      <th className="py-2.5 px-4 font-medium text-right">管理操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{u.display_name}</div>
                          <div className="font-mono text-[11px] text-slate-400">{u.account}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{u.entitlement.plan_name}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{formatYuan(u.entitlement.balance_cents)}</td>
                        <td className="py-2.5 px-3">
                          <span className={u.status === 'active' ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                            {u.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2.5 whitespace-nowrap">
                          <button type="button" onClick={() => setAdjustTarget(u)} className="text-blue-700 hover:underline font-medium">
                            调账
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const { json } = await adminCall(`/admin/api/users/${u.id}/force-logout?tenant_id=${tenantId}`, { method: 'POST' });
                              if (json.code === 0) {
                                notify(`已递增 token_version 至 ${json.data.token_version}，强制下线`);
                                loadCore();
                              }
                            }}
                            className="text-slate-600 hover:underline"
                          >
                            强退
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const next = u.status === 'active' ? 'disabled' : 'active';
                              const { json } = await adminCall(`/admin/api/users/${u.id}/status?tenant_id=${tenantId}`, {
                                method: 'POST',
                                body: JSON.stringify({ status: next }),
                              });
                              if (json.code === 0) {
                                notify(`账号状态已变更为 ${next}`);
                                loadCore();
                              }
                            }}
                            className={u.status === 'active' ? 'text-red-700 hover:underline' : 'text-emerald-700 hover:underline'}
                          >
                            {u.status === 'active' ? '停用' : '恢复'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {adjustTarget && (
                <form onSubmit={handleAdjustSubmit} className="bg-white border border-amber-300 rounded-lg p-5 space-y-3 max-w-[540px] text-xs">
                  <div className="font-semibold text-slate-900">
                    单人双重校验调账：{adjustTarget.display_name}（{adjustTarget.account}）
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={adjustYuan}
                      onChange={(e) => setAdjustYuan(e.target.value)}
                      placeholder="金额（元，负数为扣减）"
                      className="h-9 px-3 font-mono border border-slate-300 rounded-md"
                    />
                    <input
                      required
                      value={adjustConfirm}
                      onChange={(e) => setAdjustConfirm(e.target.value)}
                      placeholder="输入 CONFIRM 确认"
                      className="h-9 px-3 font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <input
                    required
                    value={adjustMemo}
                    onChange={(e) => setAdjustMemo(e.target.value)}
                    placeholder="必填：调账原因（写入只增账本与审计日志）"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                  <div className="flex gap-2">
                    <button type="submit" className="h-8 px-4 bg-[#0F2137] text-white rounded-md font-medium">确认执行调账</button>
                    <button type="button" onClick={() => setAdjustTarget(null)} className="h-8 px-3 border border-slate-300 rounded-md">取消</button>
                  </div>
                </form>
              )}
            </div>
          )}

          {section === 'devices' && (
            <div className="space-y-5 animate-panel-in">
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">试用审批记录（fingerprint_hash UNIQUE）</div>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-4 font-medium">用户</th>
                      <th className="py-2.5 px-3 font-medium">设备指纹</th>
                      <th className="py-2.5 px-3 font-medium">原因</th>
                      <th className="py-2.5 px-3 font-medium">状态</th>
                      <th className="py-2.5 px-4 font-medium text-right">审批</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {trials.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-4 text-slate-800">{t.user_account}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{t.fingerprint_hash.slice(0, 14)}...</td>
                        <td className="py-2.5 px-3 text-slate-600">{t.reason}</td>
                        <td className="py-2.5 px-3 font-medium">{t.status}</td>
                        <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                          {t.status === 'pending_review' ? (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  const { json } = await adminCall(`/admin/api/trials/${t.id}/review?tenant_id=${tenantId}`, { method: 'POST', body: JSON.stringify({ decision: 'approve' }) });
                                  if (json.code === 0) { notify('已批准试用'); loadCore(); }
                                }}
                                className="text-emerald-700 hover:underline font-medium"
                              >
                                批准
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const { json } = await adminCall(`/admin/api/trials/${t.id}/review?tenant_id=${tenantId}`, { method: 'POST', body: JSON.stringify({ decision: 'reject' }) });
                                  if (json.code === 0) { notify('已驳回试用'); loadCore(); }
                                }}
                                className="text-red-700 hover:underline"
                              >
                                驳回
                              </button>
                            </>
                          ) : <span className="text-slate-300">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">绑定设备列表</div>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-4 font-medium">设备</th>
                      <th className="py-2.5 px-3 font-medium">用户</th>
                      <th className="py-2.5 px-3 font-medium">系统</th>
                      <th className="py-2.5 px-3 font-medium">状态</th>
                      <th className="py-2.5 px-4 font-medium text-right">处置</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {devices.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{d.device_name}</div>
                          <div className="font-mono text-[11px] text-slate-400">{d.install_id}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{d.user_account}</td>
                        <td className="py-2.5 px-3 text-slate-500">{d.os_info}</td>
                        <td className="py-2.5 px-3 font-medium">{d.status}</td>
                        <td className="py-2.5 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const next = d.status === 'active' ? 'banned' : 'active';
                              const { json } = await adminCall(`/admin/api/devices/${d.id}/status?tenant_id=${tenantId}`, {
                                method: 'POST',
                                body: JSON.stringify({ status: next }),
                              });
                              if (json.code === 0) { notify(`设备状态更新为 ${next}`); loadCore(); }
                            }}
                            className="text-blue-700 hover:underline font-medium"
                          >
                            {d.status === 'active' ? '封禁' : '恢复正常'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'plans' && (
            <div className="space-y-5 animate-panel-in">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {plansData.plans.map((p) => (
                  <div key={p.code} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
                    <div className="font-semibold text-slate-900">{p.name} ({p.code})</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
                      {formatYuan(p.price_cents)} <span className="text-xs font-normal text-slate-500">/ {p.duration_days} 天</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const { json } = await adminCall(`/admin/api/plans/${p.code}?tenant_id=${tenantId}`, {
                          method: 'PUT',
                          body: JSON.stringify({ active: !p.active }),
                        });
                        if (json.code === 0) { notify(`套餐 ${p.name} 已${json.data.active ? '上架' : '停售'}`); loadCore(); }
                      }}
                      className="text-blue-700 hover:underline font-medium"
                    >
                      {p.active ? '停售该套餐' : '恢复上架'}
                    </button>
                  </div>
                ))}
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">用户订阅履约记录</div>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-4 font-medium">订阅单号</th>
                      <th className="py-2.5 px-3 font-medium">用户</th>
                      <th className="py-2.5 px-3 font-medium">套餐</th>
                      <th className="py-2.5 px-3 font-medium text-right">金额</th>
                      <th className="py-2.5 px-4 font-medium">到期时间</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {plansData.subscriptions.map((s) => (
                      <tr key={s.sub_no}>
                        <td className="py-2.5 px-4 font-mono">{s.sub_no}</td>
                        <td className="py-2.5 px-3">{s.user_account}</td>
                        <td className="py-2.5 px-3">{s.plan_name}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatYuan(s.price_cents)}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{formatDateTime(s.expires_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'email-otp' && (
            <AdminEmailOtpPanel adminCall={adminCall} onNotify={notify} />
          )}

          {(section === 'finance' || section === 'invoices' || section === 'refunds' || section === 'goodimg' || section === 'services' || section === 'configs' || section === 'audit') && (
            <AdminFinanceOps
              section={section}
              tenantId={tenantId}
              adminCall={adminCall}
              onNotify={notify}
            />
          )}
        </main>
      </div>
    </div>
  );
};

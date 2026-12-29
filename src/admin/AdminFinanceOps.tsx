import React, { useEffect, useState } from 'react';
import { formatDateTime, formatYuan, isSafeHttpUrl } from '../lib/format.ts';

interface AdminFinanceOpsProps {
  section: 'finance' | 'invoices' | 'refunds' | 'goodimg' | 'services' | 'configs' | 'audit';
  tenantId: string;
  adminCall: (path: string, init?: RequestInit) => Promise<{ status: number; json: any }>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const AdminFinanceOps: React.FC<AdminFinanceOpsProps> = ({
  section,
  tenantId,
  adminCall,
  onNotify,
}) => {
  const [finance, setFinance] = useState<any>(null);
  const [entryFilter, setEntryFilter] = useState('');
  const [invoices, setInvoices] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [goodimg, setGoodimg] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [configs, setConfigs] = useState<any>(null);
  const [audits, setAudits] = useState<any[]>([]);

  // Inline inputs
  const [invRefMap, setInvRefMap] = useState<Record<number, string>>({});
  const [simRefundFail, setSimRefundFail] = useState<Record<number, boolean>>({});
  const [publishUrlMap, setPublishUrlMap] = useState<Record<string, string>>({});
  const [giBaseUrl, setGiBaseUrl] = useState('');
  const [giTokenInput, setGiTokenInput] = useState('');
  const [giEnabled, setGiEnabled] = useState(true);

  const loadSection = async () => {
    if (section === 'finance') {
      const q = entryFilter ? `&entry_type=${entryFilter}` : '';
      const { json } = await adminCall(`/admin/api/finance?tenant_id=${tenantId}${q}`);
      if (json.code === 0) setFinance(json.data);
    } else if (section === 'invoices') {
      const { json } = await adminCall(`/admin/api/invoices?tenant_id=${tenantId}`);
      if (json.code === 0) setInvoices(json.data.items);
    } else if (section === 'refunds') {
      const { json } = await adminCall(`/admin/api/refunds?tenant_id=${tenantId}`);
      if (json.code === 0) setRefunds(json.data.items);
    } else if (section === 'goodimg') {
      const { json } = await adminCall('/admin/api/goodimg');
      if (json.code === 0) {
        setGoodimg(json.data);
        setGiBaseUrl(json.data.base_url);
        setGiEnabled(json.data.enabled);
      }
    } else if (section === 'services') {
      const { json } = await adminCall(`/admin/api/services?tenant_id=${tenantId}`);
      if (json.code === 0) setServices(json.data.items);
    } else if (section === 'configs') {
      const { json } = await adminCall('/admin/api/configs');
      if (json.code === 0) setConfigs(json.data);
    } else if (section === 'audit') {
      const { json } = await adminCall(`/admin/api/audit-logs?tenant_id=${tenantId}`);
      if (json.code === 0) setAudits(json.data.items);
    }
  };

  useEffect(() => {
    loadSection();
  }, [section, tenantId, entryFilter]);

  if (section === 'finance' && finance) {
    return (
      <div className="space-y-5 animate-panel-in">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">账本守恒差值</div>
            <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${finance.conservation.is_balanced ? 'text-emerald-700' : 'text-red-700'}`}>
              {finance.conservation.diff_cents} 分
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              负余额账户：{finance.conservation.negative_accounts}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">客户价收入合计</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatYuan(finance.profit_summary.customer_revenue_cents)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">软文单数：{finance.profit_summary.order_count}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Goodimg 协议成本</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatYuan(finance.profit_summary.protocol_cost_cents)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">仅管理端可见</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">平台毛利合计</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {formatYuan(finance.profit_summary.gross_margin_cents)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">毛利 = 客户价 − 协议价</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">钱包不可变流水（{tenantId}）</span>
            <select
              value={entryFilter}
              onChange={(e) => setEntryFilter(e.target.value)}
              className="h-8 px-2.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="">全部 entry_type</option>
              <option value="topup">topup</option>
              <option value="subscription_charge">subscription_charge</option>
              <option value="service_charge">service_charge</option>
              <option value="refund_credit">refund_credit</option>
              <option value="refund_debit">refund_debit</option>
              <option value="admin_adjust">admin_adjust</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">#ID</th>
                  <th className="py-2.5 px-3 font-medium">用户</th>
                  <th className="py-2.5 px-3 font-medium">entry_type</th>
                  <th className="py-2.5 px-3 font-medium">幂等键</th>
                  <th className="py-2.5 px-3 font-medium text-right">金额</th>
                  <th className="py-2.5 px-4 font-medium text-right">变动后余额</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {finance.ledger.map((l: any) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 font-mono text-slate-500">{l.id}</td>
                    <td className="py-2 px-3 text-slate-700">{l.user_account}</td>
                    <td className="py-2 px-3 font-mono text-slate-800">{l.entry_type}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-400 max-w-[200px] truncate">{l.idempotency_key}</td>
                    <td className={`py-2 px-3 text-right font-mono tabular-nums font-medium ${l.amount_cents > 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                      {formatYuan(l.amount_cents, true)}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatYuan(l.balance_after_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'invoices') {
    const actInvoice = async (id: number, action: 'issue' | 'red_flush' | 'reject') => {
      const refVal = invRefMap[id] || '';
      const { json } = await adminCall(`/admin/api/invoices/${id}/action?tenant_id=${tenantId}`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          issued_ref: action === 'issue' ? refVal : undefined,
          red_flush_ref: action === 'red_flush' ? refVal : undefined,
          reject_reason: action === 'reject' ? refVal || '资料待核实' : undefined,
        }),
      });
      if (json.code !== 0) onNotify(json.message, 'err');
      else {
        onNotify(`发票状态已更新为 ${json.data.status}`);
        loadSection();
      }
    };

    return (
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden animate-panel-in">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900">电子发票处理（invoice_provider 适配器占位，当前人工）</span>
        </div>
        {invoices.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">该租户库暂无发票记录</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {invoices.map((inv) => (
              <div key={inv.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-medium text-slate-900">
                    <span className="font-mono mr-2">{inv.invoice_no}</span>
                    {inv.title} · <span className="font-mono tabular-nums">{formatYuan(inv.amount_cents)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    关联充值：{inv.topup_order_no} · 税号：{inv.tax_id} · 状态：<strong>{inv.status}</strong>
                    {inv.issued_ref && ` · 发票号：${inv.issued_ref}`}
                    {inv.red_flush_ref && ` · 红冲凭证：${inv.red_flush_ref}`}
                  </div>
                </div>
                {(inv.status === 'requested' || inv.status === 'issued') && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      value={invRefMap[inv.id] || ''}
                      onChange={(e) => setInvRefMap((m) => ({ ...m, [inv.id]: e.target.value }))}
                      placeholder={inv.status === 'requested' ? '填入电子发票号' : '填入红冲凭证号'}
                      className="h-8 px-2.5 text-xs font-mono border border-slate-300 rounded-md w-44"
                    />
                    {inv.status === 'requested' ? (
                      <>
                        <button type="button" onClick={() => actInvoice(inv.id, 'issue')} className="h-8 px-3 bg-[#0F2137] text-white rounded-md font-medium">
                          确认开具
                        </button>
                        <button type="button" onClick={() => actInvoice(inv.id, 'reject')} className="h-8 px-3 border border-slate-300 text-slate-700 rounded-md">
                          驳回
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={() => actInvoice(inv.id, 'red_flush')} className="h-8 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-medium">
                        执行红冲
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === 'refunds') {
    const reviewRefund = async (id: number, decision: 'approve' | 'reject') => {
      const { json } = await adminCall(`/admin/api/refunds/${id}/review?tenant_id=${tenantId}`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          simulate_provider_failure: Boolean(simRefundFail[id]),
          confirm_text: 'CONFIRM',
        }),
      });
      if (json.code !== 0) onNotify(json.message, 'err');
      else {
        onNotify(`退款单 ${json.data.refund_no} 状态：${json.data.status}`);
        loadSection();
      }
    };

    return (
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden animate-panel-in">
        <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
          退款审批队列（已开票未红冲硬拦截；失败转 manual_required 不自动冲正）
        </div>
        {refunds.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">该租户库暂无退款申请</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {refunds.map((r) => (
              <div key={r.id} className="p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-slate-900 mr-2">{r.refund_no}</span>
                    <span>{r.refund_type}</span>
                    <span className="text-slate-300 mx-1.5">·</span>
                    <span className="font-mono">{r.ref_order_no}</span>
                    <span className="text-slate-300 mx-1.5">·</span>
                    <strong className="font-mono tabular-nums">{formatYuan(r.amount_cents)}</strong>
                  </div>
                  <span className={`font-medium ${r.status === 'approved' ? 'text-emerald-700' : r.status === 'manual_required' ? 'text-amber-700' : 'text-slate-700'}`}>
                    {r.status}
                  </span>
                </div>
                <div className="text-slate-600">{r.reason}</div>
                {r.blocked_by_invoice_no && r.status === 'pending' && (
                  <div className="text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
                    拦截预警：关联发票 {r.blocked_by_invoice_no} 尚未红冲，直接点击批准将被服务端 40901 拦截。
                  </div>
                )}
                {r.failure_note && (
                  <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5">
                    人工处理队列：{r.failure_note}
                  </div>
                )}
                {r.status === 'pending' && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {r.refund_type === 'topup_original_refund' && (
                      <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(simRefundFail[r.id])}
                          onChange={(e) => setSimRefundFail((m) => ({ ...m, [r.id]: e.target.checked }))}
                        />
                        模拟原路退款失败转人工队列
                      </label>
                    )}
                    <button type="button" onClick={() => reviewRefund(r.id, 'approve')} className="h-8 px-3 bg-[#0F2137] text-white rounded-md font-medium">
                      二次确认批准
                    </button>
                    <button type="button" onClick={() => reviewRefund(r.id, 'reject')} className="h-8 px-3 border border-slate-300 text-slate-700 rounded-md">
                      驳回
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === 'goodimg' && goodimg) {
    const saveGoodimg = async () => {
      const { json } = await adminCall('/admin/api/goodimg', {
        method: 'PUT',
        body: JSON.stringify({ base_url: giBaseUrl, enabled: giEnabled, token: giTokenInput }),
      });
      if (json.code !== 0) onNotify(json.message, 'err');
      else {
        setGiTokenInput('');
        onNotify(`已保存 Goodimg 配置（掩码：${json.data.token_mask}，留空不覆盖原值）`);
        loadSection();
      }
    };

    const testGoodimg = async () => {
      const { json } = await adminCall('/admin/api/goodimg/test', { method: 'POST' });
      if (json.code !== 0) onNotify(json.message, 'err');
      else {
        onNotify(json.data.message, json.data.ok ? 'ok' : 'err');
        loadSection();
      }
    };

    return (
      <div className="space-y-5 animate-panel-in">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{goodimg.channel_name}</h3>
              <p className="text-slate-500 mt-0.5">平台级 Token 使用 AES-256-GCM 加密托管（AAD 绑定 goodimg），客户端永不可见。</p>
            </div>
            <span className="font-mono text-slate-600">当前掩码：{goodimg.token_mask}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label className="block text-slate-500 mb-1">Base URL</label>
              <input value={giBaseUrl} onChange={(e) => setGiBaseUrl(e.target.value)} className="w-full h-9 px-3 font-mono border border-slate-300 rounded-md" />
            </div>
            <div className="md:col-span-5">
              <label className="block text-slate-500 mb-1">平台 Token（留空不覆盖原值）</label>
              <input
                type="password"
                value={giTokenInput}
                onChange={(e) => setGiTokenInput(e.target.value)}
                placeholder="输入新 Token 更新..."
                className="w-full h-9 px-3 font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div className="md:col-span-2 flex items-end pb-2">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={giEnabled} onChange={(e) => setGiEnabled(e.target.checked)} />
                启用渠道
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className={goodimg.last_check_status === 'ok' ? 'text-emerald-700' : goodimg.last_check_status === 'error' ? 'text-red-700' : 'text-slate-500'}>
              {goodimg.last_check_message}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={saveGoodimg} className="h-8 px-4 bg-[#0F2137] text-white rounded-md font-medium">
                保存配置
              </button>
              <button type="button" onClick={testGoodimg} className="h-8 px-3 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md font-medium">
                测试连接 /api/v1/me
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">协议价表与毛利快照规则（仅管理端可见）</div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">SKU / 媒体</th>
                  <th className="py-2.5 px-3 font-medium">规格说明</th>
                  <th className="py-2.5 px-3 font-medium text-right">客户价</th>
                  <th className="py-2.5 px-3 font-medium text-right">协议价</th>
                  <th className="py-2.5 px-4 font-medium text-right">单笔毛利</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {goodimg.protocol_prices.map((p: any) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{p.media_name}</div>
                      <div className="font-mono text-[11px] text-slate-400">{p.sku} · {p.media_id}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{p.fields_name}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatYuan(p.customer_price_cents)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">{formatYuan(p.protocol_price_cents)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatYuan(p.customer_price_cents - p.protocol_price_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'services') {
    const updateServiceStatus = async (orderNo: string, status: string) => {
      const { json } = await adminCall(`/admin/api/services/${orderNo}/status?tenant_id=${tenantId}`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          published_url: status === 'published' ? publishUrlMap[orderNo] || 'https://tech.example.com/published-demo' : undefined,
        }),
      });
      if (json.code !== 0) onNotify(json.message, 'err');
      else {
        onNotify(`订单 ${orderNo} 已更新为 ${status}`);
        loadSection();
      }
    };

    return (
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden animate-panel-in">
        <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
          服务订单与双价格利润交付（{tenantId}）
        </div>
        <div className="divide-y divide-slate-100">
          {services.map((o) => (
            <div key={o.order_no} className="p-4 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium text-slate-900">
                  <span className="font-mono text-slate-400 mr-2">{o.order_no}</span>
                  {o.title}
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span>客户 {formatYuan(o.customer_price_cents)}</span>
                  <span className="text-slate-500">协议 {formatYuan(o.protocol_price_cents)}</span>
                  <span className="text-emerald-700 font-semibold">毛利 {formatYuan(o.gross_margin_cents)}</span>
                </div>
              </div>
              <div className="text-[11px] text-slate-500">
                {o.user_account} · {o.media_name} · 状态：<strong>{o.status}</strong>
                {o.published_url && isSafeHttpUrl(o.published_url) && ` · 链接：${o.published_url}`}
              </div>
              {(o.status === 'queued' || o.status === 'in_review') && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    value={publishUrlMap[o.order_no] || ''}
                    onChange={(e) => setPublishUrlMap((m) => ({ ...m, [o.order_no]: e.target.value }))}
                    placeholder="回填发布链接 https://..."
                    className="h-8 px-2.5 font-mono text-xs border border-slate-300 rounded-md w-72"
                  />
                  {o.status === 'queued' && (
                    <button type="button" onClick={() => updateServiceStatus(o.order_no, 'in_review')} className="h-8 px-3 border border-slate-300 rounded-md">
                      提交审核
                    </button>
                  )}
                  <button type="button" onClick={() => updateServiceStatus(o.order_no, 'published')} className="h-8 px-3 bg-[#0F2137] text-white rounded-md font-medium">
                    交付发布
                  </button>
                  <button type="button" onClick={() => updateServiceStatus(o.order_no, 'rejected')} className="h-8 px-3 text-red-700 hover:underline">
                    拒稿
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'configs' && configs) {
    const saveConfigs = async () => {
      const { json } = await adminCall('/admin/api/configs', {
        method: 'PUT',
        body: JSON.stringify(configs),
      });
      if (json.code !== 0) onNotify(json.message, 'err');
      else onNotify('全局系统配置已更新并写入审计日志');
    };

    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 text-xs max-w-[640px] animate-panel-in">
        <h3 className="text-sm font-semibold text-slate-900">全局系统配置</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-500 mb-1">默认免费试用天数</label>
            <input
              type="number"
              value={configs.trial_days}
              onChange={(e) => setConfigs({ ...configs, trial_days: Number(e.target.value) })}
              className="w-full h-9 px-3 font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">最低客户端版本</label>
            <input
              value={configs.min_client_version}
              onChange={(e) => setConfigs({ ...configs, min_client_version: e.target.value })}
              className="w-full h-9 px-3 font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">单笔充值下限（分）</label>
            <input
              type="number"
              value={configs.topup_min_cents}
              onChange={(e) => setConfigs({ ...configs, topup_min_cents: Number(e.target.value) })}
              className="w-full h-9 px-3 font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">单笔充值上限（分）</label>
            <input
              type="number"
              value={configs.topup_max_cents}
              onChange={(e) => setConfigs({ ...configs, topup_max_cents: Number(e.target.value) })}
              className="w-full h-9 px-3 font-mono border border-slate-300 rounded-md"
            />
          </div>
        </div>
        <div>
          <label className="block text-slate-500 mb-1">客户端全局公告</label>
          <textarea
            rows={3}
            value={configs.announcement}
            onChange={(e) => setConfigs({ ...configs, announcement: e.target.value })}
            className="w-full p-2.5 border border-slate-300 rounded-md"
          />
        </div>
        <button type="button" onClick={saveConfigs} className="h-9 px-5 bg-[#0F2137] text-white font-medium rounded-md">
          保存系统配置
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden animate-panel-in">
      <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
        只增不删审计日志（全局 + {tenantId}）
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-4 font-medium">时间</th>
              <th className="py-2.5 px-3 font-medium">操作人</th>
              <th className="py-2.5 px-3 font-medium">动作</th>
              <th className="py-2.5 px-3 font-medium">目标</th>
              <th className="py-2.5 px-4 font-medium">明细</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {audits.map((a, idx) => (
              <tr key={`${a.id}-${idx}`} className="hover:bg-slate-50/70">
                <td className="py-2 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">{formatDateTime(a.created_at)}</td>
                <td className="py-2 px-3 text-slate-700 whitespace-nowrap">{a.actor}</td>
                <td className="py-2 px-3 font-mono text-slate-900 whitespace-nowrap">{a.action}</td>
                <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">{a.target}</td>
                <td className="py-2 px-4 text-slate-700">{a.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

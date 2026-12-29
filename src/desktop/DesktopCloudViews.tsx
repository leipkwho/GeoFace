import React, { useEffect, useState } from 'react';
import { formatDateTime, formatYuan, isSafeHttpUrl, makeIdempotencyKey } from '../lib/format.ts';
import { RefreshCw } from 'lucide-react';
import { resolveApiUrl } from '../lib/apiBase.ts';

interface DesktopCloudViewsProps {
  token: string;
  offlineMode: boolean;
  initialTab?: 'topup' | 'subscription' | 'service' | 'wallet' | 'invoice';
  onSyncEntitlements: (ent: any) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const DesktopCloudViews: React.FC<DesktopCloudViewsProps> = ({
  token,
  offlineMode,
  initialTab = 'topup',
  onSyncEntitlements,
  onNotify,
}) => {
  const [tab, setTab] = useState<'topup' | 'subscription' | 'service' | 'wallet' | 'invoice'>(initialTab);
  const [meta, setMeta] = useState<any>(null);
  const [wallet, setWallet] = useState<any>(null);
  const [ledger, setLedger] = useState<any[]>([]);
  const [topups, setTopups] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [eligibleTopups, setEligibleTopups] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Forms
  const [topupAmount, setTopupAmount] = useState(200000);
  const [topupChannel, setTopupChannel] = useState<'wechat' | 'alipay'>('wechat');
  const [pendingOrder, setPendingOrder] = useState<any>(null);

  const [selectedSku, setSelectedSku] = useState('');
  const [articleTitle, setArticleTitle] = useState('');
  const [articleReq, setArticleReq] = useState('');

  const [invOrderNo, setInvOrderNo] = useState('');
  const [invTitle, setInvTitle] = useState('');
  const [invTaxId, setInvTaxId] = useState('');
  const [invEmail, setInvEmail] = useState('');

  const [rfType, setRfType] = useState<'service_refund' | 'topup_original_refund'>('service_refund');
  const [rfOrderNo, setRfOrderNo] = useState('');
  const [rfAmountYuan, setRfAmountYuan] = useState('');
  const [rfReason, setRfReason] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const apiCall = async (path: string, init?: RequestInit) => {
    const res = await fetch(resolveApiUrl(path), {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init?.headers || {}),
      },
    });
    const json = await res.json();
    return { status: res.status, json };
  };

  const loadAll = async () => {
    if (offlineMode || !token) return;
    setLoading(true);
    try {
      const [mRes, entRes, wRes, lRes, tRes, pRes, sRes, cRes, svcRes, invRes, rfRes] = await Promise.all([
        fetch(resolveApiUrl('/v1/client/meta')).then((r) => r.json()),
        apiCall('/v1/account/entitlements'),
        apiCall('/v1/wallet'),
        apiCall('/v1/wallet/ledger'),
        apiCall('/v1/topups'),
        apiCall('/v1/subscription-plans'),
        apiCall('/v1/subscriptions'),
        apiCall('/v1/catalog'),
        apiCall('/v1/services'),
        apiCall('/v1/invoices'),
        apiCall('/v1/refunds'),
      ]);
      if (mRes.code === 0) setMeta(mRes.data);
      if (entRes.json.code === 0) onSyncEntitlements(entRes.json.data);
      if (wRes.json.code === 0) setWallet(wRes.json.data);
      if (lRes.json.code === 0) setLedger(lRes.json.data.items);
      if (tRes.json.code === 0) setTopups(tRes.json.data.items);
      if (pRes.json.code === 0) setPlans(pRes.json.data.items);
      if (sRes.json.code === 0) setSubs(sRes.json.data.items);
      if (cRes.json.code === 0) {
        setCatalog(cRes.json.data.items);
        if (!selectedSku && cRes.json.data.items[0]) setSelectedSku(cRes.json.data.items[0].sku);
      }
      if (svcRes.json.code === 0) setServices(svcRes.json.data.items);
      if (invRes.json.code === 0) {
        setInvoices(invRes.json.data.items);
        setEligibleTopups(invRes.json.data.eligible_topups);
        if (!invOrderNo && invRes.json.data.eligible_topups[0]) {
          setInvOrderNo(invRes.json.data.eligible_topups[0].order_no);
        }
      }
      if (rfRes.json.code === 0) setRefunds(rfRes.json.data.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [token, offlineMode]);

  const handleCreateTopup = async () => {
    if (offlineMode) return;
    const { json } = await apiCall('/v1/topups', {
      method: 'POST',
      headers: { 'Idempotency-Key': makeIdempotencyKey('tp') },
      body: JSON.stringify({ channel: topupChannel, amount_cents: topupAmount }),
    });
    if (json.code !== 0) {
      onNotify(json.message, 'err');
      return;
    }
    setPendingOrder(json.data);
    onNotify(`已创建充值预下单 ${json.data.order_no}，等待支付回调`);
    loadAll();
  };

  const handleSimulateWebhook = async (order: any, replay = false) => {
    const res = await fetch(resolveApiUrl(`/v1/webhooks/${order.channel}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_no: order.order_no,
        notification_id: `notif_${order.channel}_${order.order_no}`,
        amount_cents: order.amount_cents,
      }),
    });
    const json = await res.json();
    if (json.code !== 0) {
      onNotify(json.message, 'err');
      return;
    }
    if (json.data.idempotent_replayed) {
      onNotify(`幂等重放验证通过：${order.order_no} 未重复入账`, 'ok');
    } else {
      onNotify(`支付回调入账成功：${formatYuan(order.amount_cents)} 已计入不可变账本`, 'ok');
      setPendingOrder(json.data);
    }
    if (!replay) setPendingOrder(null);
    loadAll();
  };

  const handleRenew = async (planCode: string) => {
    if (offlineMode) return;
    const { json } = await apiCall('/v1/subscriptions/renew', {
      method: 'POST',
      headers: { 'Idempotency-Key': makeIdempotencyKey('sub') },
      body: JSON.stringify({ plan_code: planCode }),
    });
    if (json.code === 40201) {
      onNotify('余额不足（40201），未写入订阅，请先充值', 'err');
      setTab('topup');
      return;
    }
    if (json.code !== 0) {
      onNotify(json.message, 'err');
      return;
    }
    onNotify(`续费成功：${json.data.subscription.plan_name}，已顺延至 ${String(json.data.subscription.expires_at).slice(0, 10)}`);
    loadAll();
  };

  const handlePurchaseArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (offlineMode || !selectedSku || !articleTitle.trim()) return;
    const { json } = await apiCall('/v1/purchases', {
      method: 'POST',
      headers: { 'Idempotency-Key': makeIdempotencyKey('svc') },
      body: JSON.stringify({ sku: selectedSku, title: articleTitle.trim(), requirement_text: articleReq.trim() }),
    });
    if (json.code === 40201) {
      onNotify('余额不足（40201），请先充值', 'err');
      setTab('topup');
      return;
    }
    if (json.code !== 0) {
      onNotify(json.message, 'err');
      return;
    }
    setArticleTitle('');
    setArticleReq('');
    onNotify(`软文下单成功：${json.data.order.order_no}（已扣客户价 ${formatYuan(json.data.order.customer_price_cents)}）`);
    loadAll();
  };

  const handleTriggerFulfill = async (orderNo: string) => {
    const { json } = await apiCall(`/v1/services/${orderNo}/fulfill-external`, { method: 'POST' });
    if (json.code !== 0) {
      onNotify(json.message, 'err');
      return;
    }
    onNotify(`已由云端代理提交审核：${orderNo}`);
    loadAll();
  };

  const handleRequestInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invOrderNo || !invTitle.trim() || !invTaxId.trim()) return;
    const { json } = await apiCall('/v1/invoices/request', {
      method: 'POST',
      body: JSON.stringify({
        topup_order_no: invOrderNo,
        title: invTitle.trim(),
        tax_id: invTaxId.trim(),
        email: invEmail.trim(),
      }),
    });
    if (json.code !== 0) {
      onNotify(json.message, 'err');
      return;
    }
    setInvTitle('');
    setInvTaxId('');
    setInvEmail('');
    onNotify(`开票申请已提交：${json.data.invoice_no}（待管理员后台人工开具）`);
    loadAll();
  };

  const handleRequestRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = Math.round(Number(rfAmountYuan) * 100);
    const { json } = await apiCall('/v1/refunds/request', {
      method: 'POST',
      body: JSON.stringify({
        refund_type: rfType,
        ref_order_no: rfOrderNo.trim(),
        amount_cents: amountCents,
        reason: rfReason.trim(),
      }),
    });
    if (json.code !== 0) {
      onNotify(json.message, 'err');
      return;
    }
    setRfOrderNo('');
    setRfAmountYuan('');
    setRfReason('');
    onNotify(`退款申请已提交：${json.data.refund_no}`);
    loadAll();
  };

  return (
    <div className="space-y-5 animate-panel-in">
      {offlineMode && (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
          当前处于离线只读模式：商业充值、续费、下单、开票与退款不可用；本地显示内容为上次同步缓存（可能过期）。
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {([
            ['topup', '余额充值'],
            ['subscription', '订阅续费'],
            ['service', '软文服务'],
            ['wallet', '钱包流水'],
            ['invoice', '发票与退款'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
          <span>
            权威余额：<strong className="font-mono text-slate-900">{formatYuan(wallet?.balance_cents ?? 0)}</strong>
          </span>
          <button
            type="button"
            disabled={offlineMode || loading}
            onClick={loadAll}
            className="h-8 px-2.5 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 同步
          </button>
        </div>
      </div>

      {/* Topup */}
      {tab === 'topup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">平台余额充值（仅用于订阅与软文服务）</h3>
            <div className="flex flex-wrap gap-2">
              {(meta?.topup_tiers_cents || [200000, 500000, 1000000]).map((c: number) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTopupAmount(c)}
                  className={`px-4 py-2 rounded-lg border text-xs font-mono font-medium tabular-nums ${
                    topupAmount === c ? 'border-blue-700 bg-blue-50 text-blue-800' : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {formatYuan(c)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setTopupAmount(100)}
                className={`px-3 py-2 rounded-lg border text-xs font-mono tabular-nums ${
                  topupAmount === 100 ? 'border-blue-700 bg-blue-50 text-blue-800' : 'border-slate-300 text-slate-700'
                }`}
              >
                ¥1.00 实测
              </button>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={topupChannel === 'wechat'} onChange={() => setTopupChannel('wechat')} />
                微信 Native APIv3
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={topupChannel === 'alipay'} onChange={() => setTopupChannel('alipay')} />
                支付宝当面付 RSA2
              </label>
            </div>
            <button
              type="button"
              disabled={offlineMode}
              onClick={handleCreateTopup}
              className="h-9 px-5 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-medium rounded-lg"
            >
              生成充值预下单（{formatYuan(topupAmount)}）
            </button>

            {pendingOrder && (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="font-medium text-slate-900">
                  订单 <span className="font-mono">{pendingOrder.order_no}</span> · {formatYuan(pendingOrder.amount_cents)}
                </div>
                <div className="font-mono text-[11px] text-slate-500 break-all">{pendingOrder.code_url}</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleSimulateWebhook(pendingOrder, false)}
                    className="h-8 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md font-medium"
                  >
                    模拟支付回调到账
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateWebhook(pendingOrder, true)}
                    className="h-8 px-3 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-md"
                  >
                    重放回调测试幂等
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">我的充值记录</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-4 font-medium">订单号</th>
                    <th className="py-2.5 px-3 font-medium">渠道</th>
                    <th className="py-2.5 px-3 font-medium text-right">金额</th>
                    <th className="py-2.5 px-4 font-medium">状态</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topups.map((o) => (
                    <tr key={o.order_no}>
                      <td className="py-2.5 px-4 font-mono text-slate-800">{o.order_no}</td>
                      <td className="py-2.5 px-3 text-slate-600">{o.channel === 'wechat' ? '微信' : '支付宝'}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">{formatYuan(o.amount_cents)}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {o.status === 'paid' ? (
                          <span className="text-emerald-700 font-medium">已到账</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSimulateWebhook(o, false)}
                            className="text-blue-700 hover:underline font-medium"
                          >
                            模拟回调入账
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Subscription */}
      {tab === 'subscription' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((p) => (
              <div key={p.code} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{p.name}</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
                    {formatYuan(p.price_cents)}
                    <span className="text-xs font-normal text-slate-500 ml-1">/ {p.duration_days} 天</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">{p.description}</p>
                </div>
                <button
                  type="button"
                  disabled={offlineMode}
                  onClick={() => handleRenew(p.code)}
                  className="h-9 w-full bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-medium rounded-lg"
                >
                  扣余额手动续费
                </button>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">历史订阅快照</div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">订阅单号</th>
                  <th className="py-2.5 px-3 font-medium">套餐</th>
                  <th className="py-2.5 px-3 font-medium text-right">扣款金额</th>
                  <th className="py-2.5 px-3 font-medium">有效期至</th>
                  <th className="py-2.5 px-4 font-medium text-right">账本号</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subs.map((s) => (
                  <tr key={s.sub_no}>
                    <td className="py-2.5 px-4 font-mono text-slate-800">{s.sub_no}</td>
                    <td className="py-2.5 px-3 text-slate-700">{s.plan_name}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatYuan(s.price_cents)}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">{formatDateTime(s.expires_at)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-500">#{s.ledger_id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Soft-article Services (Strictly NO protocol price / margin!) */}
      {tab === 'service' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handlePurchaseArticle} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">软文服务下单（客户价）</h3>
              <p className="text-[11px] text-slate-500 mt-1">稿件正文由本地保存，经平台代理渠道履约，完成后回填发布链接。</p>
            </div>
            <div className="space-y-2">
              {catalog.map((item) => (
                <label
                  key={item.sku}
                  className={`block p-3 rounded-lg border cursor-pointer text-xs ${
                    selectedSku === item.sku ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">
                      <input
                        type="radio"
                        className="mr-2"
                        checked={selectedSku === item.sku}
                        onChange={() => setSelectedSku(item.sku)}
                      />
                      {item.media_name}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatYuan(item.customer_price_cents)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 pl-5">{item.fields_name}</div>
                </label>
              ))}
            </div>
            <input
              value={articleTitle}
              onChange={(e) => setArticleTitle(e.target.value)}
              placeholder="输入软文标题..."
              required
              className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              value={articleReq}
              onChange={(e) => setArticleReq(e.target.value)}
              placeholder="编辑要求与信源说明..."
              className="w-full p-2.5 text-xs border border-slate-300 rounded-lg resize-none"
            />
            <button
              type="submit"
              disabled={offlineMode}
              className="w-full h-9 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-medium rounded-lg"
            >
              扣平台余额下单
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">我的软文订单</div>
            <div className="divide-y divide-slate-100">
              {services.map((o) => (
                <div key={o.order_no} className="p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">{o.title}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatYuan(o.customer_price_cents)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                    <span className="font-mono">{o.order_no}</span>
                    <span>·</span>
                    <span>{o.media_name}</span>
                    <span>·</span>
                    <span className="font-medium text-slate-800">{o.status}</span>
                  </div>
                  {o.published_url && isSafeHttpUrl(o.published_url) && (
                    <a
                      href={o.published_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-mono text-blue-700 hover:underline block truncate"
                    >
                      {o.published_url}
                    </a>
                  )}
                  {o.status === 'queued' && (
                    <button
                      type="button"
                      disabled={offlineMode}
                      onClick={() => handleTriggerFulfill(o.order_no)}
                      className="text-[11px] text-blue-700 hover:underline font-medium pt-1"
                    >
                      触发云端代理提交审核
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Wallet Ledger */}
      {tab === 'wallet' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">不可变钱包流水快照（只增不删）</span>
            <span className="text-[11px] font-mono text-slate-400">
              synced_at: {formatDateTime(wallet?.synced_at)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">流水号</th>
                  <th className="py-2.5 px-3 font-medium">类型</th>
                  <th className="py-2.5 px-3 font-medium">摘要</th>
                  <th className="py-2.5 px-3 font-medium text-right">变动金额</th>
                  <th className="py-2.5 px-4 font-medium text-right">变动后余额</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-500">#{l.id}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{l.entry_type}</td>
                    <td className="py-2.5 px-3 text-slate-800">{l.memo}</td>
                    <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${l.amount_cents > 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                      {formatYuan(l.amount_cents, true)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatYuan(l.balance_after_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invoices & Refunds */}
      {tab === 'invoice' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-4">
            <form onSubmit={handleRequestInvoice} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900">申请电子发票（仅限已支付充值单）</h3>
              <select
                value={invOrderNo}
                onChange={(e) => setInvOrderNo(e.target.value)}
                className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">选择可开票充值单...</option>
                {eligibleTopups.map((t) => (
                  <option key={t.order_no} value={t.order_no}>
                    {t.order_no} · {formatYuan(t.amount_cents)}
                  </option>
                ))}
              </select>
              <input value={invTitle} onChange={(e) => setInvTitle(e.target.value)} placeholder="公司发票抬头" className="w-full h-9 px-3 border border-slate-300 rounded-lg" />
              <input value={invTaxId} onChange={(e) => setInvTaxId(e.target.value)} placeholder="纳税人识别号" className="w-full h-9 px-3 font-mono border border-slate-300 rounded-lg" />
              <input value={invEmail} onChange={(e) => setInvEmail(e.target.value)} placeholder="接收电子发票邮箱" className="w-full h-9 px-3 border border-slate-300 rounded-lg" />
              <button type="submit" disabled={offlineMode || !invOrderNo} className="w-full h-9 bg-slate-900 text-white font-medium rounded-lg disabled:opacity-40">
                提交开票申请
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">发票与红冲状态</div>
              <div className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <div key={inv.invoice_no} className="p-4 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="font-mono font-medium text-slate-900">{inv.invoice_no}</span>
                      <span className="font-mono tabular-nums">{formatYuan(inv.amount_cents)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {inv.topup_order_no} · 状态：<strong>{inv.status}</strong>
                      {inv.issued_ref && ` · 发票号 ${inv.issued_ref}`}
                      {inv.red_flush_ref && ` · 红冲凭证 ${inv.red_flush_ref}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <form onSubmit={handleRequestRefund} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900">申请退款</h3>
              <select
                value={rfType}
                onChange={(e) => setRfType(e.target.value as any)}
                className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="service_refund">软文服务退款（退回平台余额）</option>
                <option value="topup_original_refund">充值原路退款（已开票需先红冲）</option>
              </select>
              <input value={rfOrderNo} onChange={(e) => setRfOrderNo(e.target.value)} placeholder="关联订单号（SVC... 或 TP...）" className="w-full h-9 px-3 font-mono border border-slate-300 rounded-lg" />
              <input type="number" step="0.01" value={rfAmountYuan} onChange={(e) => setRfAmountYuan(e.target.value)} placeholder="退款金额（元）" className="w-full h-9 px-3 font-mono border border-slate-300 rounded-lg" />
              <input value={rfReason} onChange={(e) => setRfReason(e.target.value)} placeholder="申请退款原因" className="w-full h-9 px-3 border border-slate-300 rounded-lg" />
              <button type="submit" disabled={offlineMode} className="w-full h-9 bg-slate-900 text-white font-medium rounded-lg disabled:opacity-40">
                提交退款申请
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">退款进度</div>
              <div className="divide-y divide-slate-100">
                {refunds.map((r) => (
                  <div key={r.refund_no} className="p-4 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="font-mono font-medium text-slate-900">{r.refund_no}</span>
                      <span className="font-mono tabular-nums">{formatYuan(r.amount_cents)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {r.refund_type} · {r.ref_order_no} · 状态：<strong>{r.status}</strong>
                    </div>
                    {r.failure_note && <div className="text-[11px] text-amber-700">{r.failure_note}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

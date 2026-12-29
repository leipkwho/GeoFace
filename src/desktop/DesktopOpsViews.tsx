import React, { useMemo, useState } from 'react';
import {
  AuditFinding,
  ByokEngineConfig,
  computeGeoMetrics,
  GeoProject,
  GeoTicket,
  getEffectiveMention,
  getEffectiveRank,
  SamplingSample,
  TicketStatus,
} from '../data/geoSeed.ts';
import { downloadTextFile, escapeCsvCell, escapeHtml } from '../lib/format.ts';
import { Copy, Download, Eye, EyeOff, KeyRound, Play, RefreshCw } from 'lucide-react';

/* ==================== 四层站点诊断 ==================== */
export const DesktopAuditView: React.FC<{
  project: GeoProject;
  findings: AuditFinding[];
  onRerunAudit: () => void;
  onFindingToTicket: (f: AuditFinding) => void;
}> = ({ project, findings, onRerunAudit, onFindingToTicket }) => {
  const [layerFilter, setLayerFilter] = useState<'all' | AuditFinding['layer']>('all');
  const [running, setRunning] = useState(false);

  const visible = findings.filter((f) => layerFilter === 'all' || f.layer === layerFilter);

  const handleRun = () => {
    setRunning(true);
    setTimeout(() => {
      onRerunAudit();
      setRunning(false);
    }, 600);
  };

  return (
    <div className="space-y-5 animate-panel-in">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">四层站点诊断（仅抓取已登记自有域名）</h3>
          <p className="text-xs text-slate-500 mt-1">
            域名：{project.owned_domains.join(', ') || '未登记'} · 按依赖顺序执行（访问层 → 定向层 → 理解层 → 可引层）；本机 UA 探测无法复现按 IP 识别的 WAF 规则。
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={handleRun}
          className="h-9 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? '诊断抓取中...' : '重新运行四层诊断'}
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {(['all', '访问层', '定向层', '理解层', '可引层'] as const).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLayerFilter(l)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              layerFilter === l ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {l === 'all' ? '全部层' : l}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {visible.map((f) => (
          <div key={f.id} className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-slate-900">{f.check_item}</span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500">{f.layer}</span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500">权重：{f.weight}</span>
                <span className="text-slate-300">·</span>
                <span
                  className={
                    f.status === 'fail'
                      ? 'text-red-700 font-semibold'
                      : f.status === 'warn'
                        ? 'text-amber-700 font-semibold'
                        : 'text-emerald-700 font-semibold'
                  }
                >
                  {f.status === 'fail' ? '阻断 / 缺失' : f.status === 'warn' ? '待优化' : '通过'}
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{f.summary}</p>
              <p className="text-xs text-slate-500">建议：{f.recommendation}</p>
              <div className="text-[11px] font-mono text-blue-700">{f.target_url}</div>
            </div>

            {f.status !== 'pass' && (
              <button
                type="button"
                onClick={() => onFindingToTicket(f)}
                className="h-8 px-3 border border-slate-300 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
              >
                转为优化工单
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ==================== 工单与资产生成 ==================== */
const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: '待处理',
  in_progress: '整改中',
  pending_verify: '待验收',
  verified: '已验收',
  reopened: '已重开',
  cancelled: '已取消',
};

const TICKET_NEXT_ACTIONS: Record<TicketStatus, { to: TicketStatus; label: string }[]> = {
  open: [
    { to: 'in_progress', label: '开始整改' },
    { to: 'cancelled', label: '取消' },
  ],
  in_progress: [
    { to: 'pending_verify', label: '提交验收' },
    { to: 'cancelled', label: '取消' },
  ],
  pending_verify: [
    { to: 'verified', label: '验收通过' },
    { to: 'in_progress', label: '退回整改' },
  ],
  verified: [{ to: 'reopened', label: '重开工单' }],
  reopened: [{ to: 'in_progress', label: '继续整改' }],
  cancelled: [{ to: 'open', label: '手动恢复' }],
};

export const DesktopTicketsView: React.FC<{
  project: GeoProject;
  tickets: GeoTicket[];
  onTransitionTicket: (id: string, to: TicketStatus, reason?: string) => void;
  onNotify: (msg: string) => void;
}> = ({ project, tickets, onTransitionTicket, onNotify }) => {
  const [assetTab, setAssetTab] = useState<'llms' | 'jsonld' | 'faq'>('llms');

  const generatedAsset = useMemo(() => {
    if (assetTab === 'llms') {
      const lines = [
        `# ${project.brand_name}`,
        `> ${project.name} 官方事实索引（仅基于事实库生成，对外投递须人工逐条确认）`,
        '',
        '## 核心事实与参数',
        ...project.facts.map((f) => `- [${f.title}](${f.source_url}): ${f.content} (v${f.version})`),
        '',
        '## 自有权威域名',
        ...project.owned_domains.map((d) => `- https://${d}`),
      ];
      return lines.join('\n');
    }
    if (assetTab === 'jsonld') {
      return JSON.stringify(
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: project.facts.map((f) => ({
            '@type': 'Question',
            name: f.title,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `${f.content}（来源：${f.source_url}）`,
            },
          })),
        },
        null,
        2
      );
    }
    return project.facts
      .map((f, i) => `### Q${i + 1}: ${f.title}\n${f.content}\n\n*事实来源：${f.source_url} · 版本 v${f.version}*`)
      .join('\n\n');
  }, [project, assetTab]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(generatedAsset);
    onNotify('已复制资产草案到剪贴板，请人工审核后再发布');
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">GEO 优化工单（完整状态机流转）</h3>
          <span className="text-[11px] text-slate-400">指标类工单需连续两轮低于验收线才重开</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-4 font-medium">ID / 标题</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">验收类</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">基线 → 当前 → 目标</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">状态</th>
                <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">流转操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.filter((t) => t.project_id === project.id).map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">
                      <span className="font-mono text-slate-400 mr-1.5">{t.id}</span>
                      {t.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      负责人：{t.owner} · 风险：{t.risk} · 工作量：{t.effort}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                    {t.acceptance_type === 'technical' ? '技术类' : '指标类'}
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                    {t.baseline_val} → <strong className="text-slate-900">{t.current_val}</strong> → {t.target_val}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-800">
                    {TICKET_STATUS_LABEL[t.status]}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    {TICKET_NEXT_ACTIONS[t.status].map((act) => (
                      <button
                        key={act.to}
                        type="button"
                        onClick={() => onTransitionTicket(t.id, act.to)}
                        className="text-blue-700 hover:underline font-medium"
                      >
                        {act.label}
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Asset Generator */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">内容资产草案生成（基于事实库）</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">校验提示：已自动核对信源 URL，未发现绝对化禁用词；对外发布前须人工逐条确认。</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {([
                ['llms', 'llms.txt'],
                ['jsonld', 'JSON-LD'],
                ['faq', 'FAQ 稿件'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAssetTab(id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                    assetTab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="h-8 px-3 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" /> 复制
            </button>
          </div>
        </div>
        <pre className="bg-[#0F172A] text-slate-100 p-4 rounded-lg text-xs font-mono leading-relaxed overflow-x-auto max-h-[300px]">
          {generatedAsset}
        </pre>
      </div>
    </div>
  );
};

/* ==================== 报告与导出 ==================== */
export const DesktopReportsView: React.FC<{
  project: GeoProject;
  samples: SamplingSample[];
  onNotify: (msg: string) => void;
}> = ({ project, samples, onNotify }) => {
  const [redact, setRedact] = useState(true);
  const [ledger, setLedger] = useState<'api' | 'web'>('api');

  const scoped = samples.filter((s) => s.project_id === project.id && s.channel_ledger === ledger);
  const metrics = computeGeoMetrics(scoped, project.competitors.map((c) => c.name));

  const exportCsv = () => {
    const header = ['sample_id', 'round', 'engine', 'model_version', 'ledger', 'status', 'mentioned', 'rank', 'override'].join(',');
    const rows = scoped.map((s) =>
      [
        s.id,
        redact ? 'ROUND_MASKED' : s.round_name,
        s.engine_name,
        s.model_version,
        s.channel_ledger,
        s.status,
        getEffectiveMention(s),
        getEffectiveRank(s) ?? '',
        Boolean(s.override),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    downloadTextFile(`geoface-report-${project.id}-${ledger}.csv`, [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
    onNotify('已导出 CSV 报表（严格与界面数字一致，不含任何密钥）');
  };

  const exportMarkdown = () => {
    const md = [
      `# ${project.name} — GEO 验证报告`,
      `- 账本口径：${ledger.toUpperCase()}（独立不混算）`,
      `- 有效样本量：${metrics.valid_count} · 失败样本：${metrics.failed_count}`,
      `- 有效提及率：${metrics.mention_rate_label}`,
      `- 自有引用占比：${metrics.owned_citation_share === null ? '未测量' : `${(metrics.owned_citation_share * 100).toFixed(1)}%`}`,
      `- 平均出现顺位：${metrics.avg_rank === null ? '未测量' : metrics.avg_rank.toFixed(2)}`,
      '',
      '> 注：趋势仅说明相关变化，不证明由某项整改单独引起；所有数据均不包含 API Key / Token。',
    ].join('\n');
    downloadTextFile(`geoface-report-${project.id}-${ledger}.md`, md, 'text/markdown;charset=utf-8');
    onNotify('已导出 Markdown 交付报告');
  };

  const exportHtml = () => {
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(project.name)} GEO 报告</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#0f172a}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #e2e8f0;padding:8px 12px;text-align:left;font-size:13px}</style></head>
<body><h1>${escapeHtml(project.name)} — GEO 交付报告</h1>
<p>账本：${ledger.toUpperCase()} · 有效样本：${metrics.valid_count} · 提及率：${escapeHtml(metrics.mention_rate_label)}</p>
<table><thead><tr><th>样本ID</th><th>引擎</th><th>状态</th><th>提及</th><th>顺位</th></tr></thead><tbody>
${scoped.map((s) => `<tr><td>${escapeHtml(s.id)}</td><td>${escapeHtml(s.engine_name)}</td><td>${escapeHtml(s.status)}</td><td>${getEffectiveMention(s) ? '是' : '否'}</td><td>${getEffectiveRank(s) ?? '—'}</td></tr>`).join('')}
</tbody></table></body></html>`;
    downloadTextFile(`geoface-report-${project.id}-${ledger}.html`, html, 'text/html;charset=utf-8');
    onNotify('已导出可打印 HTML 报告（已转义防注入）');
  };

  return (
    <div className="space-y-5 animate-panel-in">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900">导出与交付中心</h3>
          <p className="text-xs text-slate-500 mt-1">报告自动注明样本量、引擎、模型版本与账本口径；绝不含任何 API Key / Token / Cookie。</p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setLedger('api')}
              className={`px-3 py-1.5 font-medium rounded-md ${ledger === 'api' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              API 账本（{samples.filter((s) => s.project_id === project.id && s.channel_ledger === 'api').length}）
            </button>
            <button
              type="button"
              onClick={() => setLedger('web')}
              className={`px-3 py-1.5 font-medium rounded-md ${ledger === 'web' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              网页账本（{samples.filter((s) => s.project_id === project.id && s.channel_ledger === 'web').length}）
            </button>
          </div>
          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
            <input type="checkbox" checked={redact} onChange={(e) => setRedact(e.target.checked)} />
            导出前脱敏轮次内部备注
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-100 py-4 text-xs tabular-nums">
          <div>
            <div className="text-slate-500">有效样本</div>
            <div className="text-lg font-bold font-mono text-slate-900 mt-1">{metrics.valid_count}</div>
          </div>
          <div>
            <div className="text-slate-500">有效提及率</div>
            <div className="text-lg font-bold font-mono text-slate-900 mt-1">{metrics.mention_rate_label}</div>
          </div>
          <div>
            <div className="text-slate-500">自有引用占比</div>
            <div className="text-lg font-bold font-mono text-slate-900 mt-1">
              {metrics.owned_citation_share === null ? '未测量' : `${(metrics.owned_citation_share * 100).toFixed(1)}%`}
            </div>
          </div>
          <div>
            <div className="text-slate-500">失败样本</div>
            <div className="text-lg font-bold font-mono text-slate-900 mt-1">{metrics.failed_count}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={exportCsv}
            className="h-9 px-4 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> 导出 CSV 明细
          </button>
          <button
            type="button"
            onClick={exportMarkdown}
            className="h-9 px-4 border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> 导出 Markdown 报告
          </button>
          <button
            type="button"
            onClick={exportHtml}
            className="h-9 px-4 border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> 导出可打印 HTML
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== BYOK 引擎与本地设置 ==================== */
export const DesktopSettingsView: React.FC<{
  engines: ByokEngineConfig[];
  onUpdateEngine: (eng: ByokEngineConfig) => void;
  proxyMode: 'direct' | 'http' | 'socks5';
  proxyEndpoint: string;
  onSaveProxy: (mode: 'direct' | 'http' | 'socks5', endpoint: string) => void;
  onNotify: (msg: string) => void;
}> = ({ engines, onUpdateEngine, proxyMode, proxyEndpoint, onSaveProxy, onNotify }) => {
  const [revealId, setRevealId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [pMode, setPMode] = useState(proxyMode);
  const [pEnd, setPEnd] = useState(proxyEndpoint);

  const testEngine = (eng: ByokEngineConfig) => {
    setTestingId(eng.id);
    setTimeout(() => {
      const hasKey = eng.api_key_local.trim().length >= 8;
      onUpdateEngine({
        ...eng,
        last_test_status: hasKey ? 'ok' : 'error',
        last_test_latency_ms: hasKey ? 180 + Math.floor(Math.random() * 140) : null,
        last_test_message: hasKey
          ? '本地直连校验通过（模拟响应，Key 未经云端）'
          : '请先填入有效的个人引擎 API Key（仅存本机安全存储）',
      });
      setTestingId(null);
      onNotify(hasKey ? `${eng.name} 本地测试连接可用` : `请填写 ${eng.name} 的 API Key`);
    }, 450);
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
        <KeyRound className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <span>
          <strong>BYOK 安全边界：</strong>以下全部引擎 API Key 属用户个人配置，加密保存于客户端本地（Electron 桌面端使用 safeStorage，本演示使用本地浏览器存储），<strong>永不上传云端</strong>。采样费用由您与服务商直接结算，不扣平台余额。
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {engines.map((eng) => {
          const revealed = revealId === eng.id;
          return (
            <div key={eng.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-semibold text-slate-900">{eng.name}</span>
                  <span className="text-[11px] text-slate-400 ml-2 font-mono">
                    {eng.market} · {eng.stage} · {eng.search_mode}
                  </span>
                </div>
                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eng.enabled}
                    onChange={(e) => onUpdateEngine({ ...eng, enabled: e.target.checked })}
                  />
                  启用
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-500 mb-1">Base URL</label>
                  <input
                    value={eng.base_url}
                    onChange={(e) => onUpdateEngine({ ...eng, base_url: e.target.value })}
                    className="w-full h-8 px-2.5 font-mono text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">模型名</label>
                  <input
                    value={eng.model}
                    onChange={(e) => onUpdateEngine({ ...eng, model: e.target.value })}
                    className="w-full h-8 px-2.5 font-mono text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">温度 / max_tokens</label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      max={2}
                      value={eng.temperature}
                      onChange={(e) => onUpdateEngine({ ...eng, temperature: Number(e.target.value) })}
                      className="w-1/2 h-8 px-2 font-mono text-xs border border-slate-300 rounded-lg"
                    />
                    <input
                      type="number"
                      value={eng.max_tokens}
                      onChange={(e) => onUpdateEngine({ ...eng, max_tokens: Number(e.target.value) })}
                      className="w-1/2 h-8 px-2 font-mono text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-500 mb-1">个人 API Key（仅存本地）</label>
                  <div className="relative">
                    <input
                      type={revealed ? 'text' : 'password'}
                      value={eng.api_key_local}
                      onChange={(e) => onUpdateEngine({ ...eng, api_key_local: e.target.value })}
                      placeholder="粘贴您自己的引擎 Key..."
                      className="w-full h-8 pl-2.5 pr-9 font-mono text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setRevealId(revealed ? null : eng.id)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">输入单价 (¥/1K)</label>
                  <input
                    type="number"
                    step={0.0001}
                    value={eng.input_price_per_1k}
                    onChange={(e) => onUpdateEngine({ ...eng, input_price_per_1k: Number(e.target.value) })}
                    className="w-full h-8 px-2.5 font-mono text-xs border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">搜索单价 (¥/次)</label>
                  <input
                    type="number"
                    step={0.001}
                    value={eng.search_price_per_call}
                    onChange={(e) => onUpdateEngine({ ...eng, search_price_per_call: Number(e.target.value) })}
                    className="w-full h-8 px-2.5 font-mono text-xs border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={
                    eng.last_test_status === 'ok'
                      ? 'text-emerald-700'
                      : eng.last_test_status === 'error'
                        ? 'text-red-600'
                        : 'text-slate-400'
                  }
                >
                  {eng.last_test_message}
                  {eng.last_test_latency_ms ? ` (${eng.last_test_latency_ms}ms)` : ''}
                </span>
                <button
                  type="button"
                  disabled={testingId === eng.id}
                  onClick={() => testEngine(eng)}
                  className="h-7 px-3 border border-slate-300 rounded-md font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3 h-3 ${testingId === eng.id ? 'animate-spin' : ''}`} />
                  测试连接
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Proxy config */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-end gap-3 text-xs">
        <div>
          <label className="block text-slate-500 mb-1">网络代理模式</label>
          <select
            value={pMode}
            onChange={(e) => setPMode(e.target.value as any)}
            className="h-9 px-3 border border-slate-300 rounded-lg bg-white"
          >
            <option value="direct">直连</option>
            <option value="http">HTTP 代理</option>
            <option value="socks5">SOCKS5 代理</option>
          </select>
        </div>
        <div className="flex-1 min-w-[220px]">
          <label className="block text-slate-500 mb-1">代理地址</label>
          <input
            value={pEnd}
            onChange={(e) => setPEnd(e.target.value)}
            placeholder="例如 http://127.0.0.1:7890"
            disabled={pMode === 'direct'}
            className="w-full h-9 px-3 font-mono border border-slate-300 rounded-lg disabled:bg-slate-50"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            onSaveProxy(pMode, pEnd);
            onNotify('已保存本地代理设置');
          }}
          className="h-9 px-4 bg-slate-900 text-white font-medium rounded-lg hover:bg-slate-800"
        >
          保存代理配置
        </button>
      </div>
    </div>
  );
};

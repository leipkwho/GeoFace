import React, { useMemo, useState } from 'react';
import { EChartBox } from '../components/EChartBox.tsx';
import {
  computeGeoMetrics,
  DIAGNOSIS_META,
  GeoProject,
  LedgerChannel,
  SamplingRound,
  SamplingSample,
} from '../data/geoSeed.ts';
import { formatYuan } from '../lib/format.ts';

interface DesktopOverviewProps {
  project: GeoProject;
  rounds: SamplingRound[];
  samples: SamplingSample[];
  entitlements: any;
  offlineMode: boolean;
  onCreateTicketFromDiag: (diag: {
    question_text: string;
    engine_name: string;
    diagnosis: string;
    mention_rate: number;
  }) => void;
  onNavigateCloud: (tab: 'topup' | 'subscription') => void;
}

export const DesktopOverview: React.FC<DesktopOverviewProps> = ({
  project,
  rounds,
  samples,
  entitlements,
  offlineMode,
  onCreateTicketFromDiag,
  onNavigateCloud,
}) => {
  const [ledger, setLedger] = useState<LedgerChannel>('api');
  const [engineFilter, setEngineFilter] = useState<string>('all');
  const [roundFilter, setRoundFilter] = useState<string>('all');

  const projectRounds = rounds.filter((r) => r.project_id === project.id && r.channel_ledger === ledger);
  const filteredSamples = useMemo(() => {
    return samples.filter((s) => {
      if (s.project_id !== project.id) return false;
      if (s.channel_ledger !== ledger) return false;
      if (engineFilter !== 'all' && s.engine_id !== engineFilter) return false;
      if (roundFilter !== 'all' && s.round_id !== roundFilter) return false;
      return true;
    });
  }, [samples, project.id, ledger, engineFilter, roundFilter]);

  const competitors = project.competitors.map((c) => c.name);
  const metrics = useMemo(() => computeGeoMetrics(filteredSamples, competitors), [filteredSamples, competitors]);

  const trendOption = useMemo(() => {
    const rList = rounds.filter((r) => r.project_id === project.id && r.channel_ledger === ledger);
    const labels = rList.length > 0 ? rList.map((r) => r.name.replace(/（.*?）/g, '')) : ['暂无轮次'];
    const mentionSeries = rList.map((r) => {
      const m = computeGeoMetrics(
        samples.filter((s) => s.project_id === project.id && s.round_id === r.id && s.channel_ledger === ledger),
        competitors
      );
      return m.mention_rate === null ? 0 : Number((m.mention_rate * 100).toFixed(1));
    });
    const ownedSeries = rList.map((r) => {
      const m = computeGeoMetrics(
        samples.filter((s) => s.project_id === project.id && s.round_id === r.id && s.channel_ledger === ledger),
        competitors
      );
      return m.owned_citation_share === null ? 0 : Number((m.owned_citation_share * 100).toFixed(1));
    });

    return {
      grid: { top: 36, right: 24, bottom: 32, left: 44 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v}%` },
      legend: { top: 0, right: 0, textStyle: { fontSize: 12, color: '#475569' } },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { color: '#475569', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { formatter: '{value}%', color: '#64748b', fontSize: 11 },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      series: [
        {
          name: '有效提及率',
          type: 'line',
          smooth: true,
          symbolSize: 7,
          data: mentionSeries,
          lineStyle: { width: 2.5, color: '#1d4ed8' },
          itemStyle: { color: '#1d4ed8' },
          areaStyle: { color: 'rgba(29,78,216,0.08)' },
        },
        {
          name: '自有引用占比',
          type: 'line',
          smooth: true,
          symbolSize: 7,
          data: ownedSeries,
          lineStyle: { width: 2, color: '#059669' },
          itemStyle: { color: '#059669' },
        },
      ],
    };
  }, [rounds, samples, project.id, ledger, competitors]);

  const compOption = useMemo(() => {
    const names = [project.brand_name, ...metrics.competitor_counts.map((c) => c.name)];
    const values = [
      metrics.mention_rate === null ? 0 : Number((metrics.mention_rate * 100).toFixed(1)),
      ...metrics.competitor_counts.map((c) => Number((c.rate * 100).toFixed(1))),
    ];
    return {
      grid: { top: 24, right: 16, bottom: 28, left: 44 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v}%` },
      xAxis: {
        type: 'category',
        data: names,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { color: '#334155', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { formatter: '{value}%', color: '#64748b', fontSize: 11 },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      series: [
        {
          type: 'bar',
          barWidth: 32,
          data: values.map((v, idx) => ({
            value: v,
            itemStyle: {
              color: idx === 0 ? '#1d4ed8' : '#cbd5e1',
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
      ],
    };
  }, [project.brand_name, metrics]);

  const domainOption = useMemo(() => {
    const top = metrics.domain_breakdown.slice(0, 6);
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c} 次 ({d}%)' },
      series: [
        {
          type: 'pie',
          radius: ['52%', '78%'],
          center: ['50%', '50%'],
          label: { fontSize: 11, color: '#334155' },
          data: top.map((d) => ({
            name: d.domain,
            value: d.count,
            itemStyle: {
              color: d.category === 'owned' ? '#1d4ed8' : d.category === 'authority' ? '#059669' : '#94a3b8',
            },
          })),
        },
      ],
    };
  }, [metrics.domain_breakdown]);

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Filter strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setLedger('api');
                setRoundFilter('all');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                ledger === 'api' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              API 账本
            </button>
            <button
              type="button"
              onClick={() => {
                setLedger('web');
                setRoundFilter('all');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                ledger === 'web' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              网页账本（人工）
            </button>
          </div>

          <select
            value={roundFilter}
            onChange={(e) => setRoundFilter(e.target.value)}
            className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">全部采样轮次</option>
            {projectRounds.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            value={engineFilter}
            onChange={(e) => setEngineFilter(e.target.value)}
            className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">全部引擎</option>
            <option value="deepseek">DeepSeek</option>
            <option value="qwen">通义千问（百炼）</option>
            <option value="openai">OpenAI</option>
          </select>
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          有效样本 {metrics.valid_count} · 失败 {metrics.failed_count} · 未联网单独列出 {metrics.unsearched_count}
        </div>
      </div>

      {/* Honest sample warning */}
      {metrics.insufficient_sample && (
        <div className="px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
          当前筛选下有效样本少于 10 条（{metrics.valid_count} 条），按指标口径标注为“样本不足”，仅作参考，不可用于跨轮趋势判定。
        </div>
      )}

      {/* KPI Row — Single-level hairline borders */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-2">有效提及率</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.mention_rate_label}
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">
            人工纠偏值优先 · {ledger === 'api' ? '仅含联网样本' : '独立网页口径'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-2">自有引用占比</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.owned_citation_share === null ? '未测量' : `${(metrics.owned_citation_share * 100).toFixed(1)}%`}
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">
            覆盖率 {metrics.citation_coverage === null ? '未测量' : `${(metrics.citation_coverage * 100).toFixed(1)}%`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-2">平均出现顺位</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.avg_rank === null ? '未测量' : metrics.avg_rank.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">仅统计首次出现顺序，未提及不计 0</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-2">请求失败率</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.failure_rate === null ? '未测量' : `${(metrics.failure_rate * 100).toFixed(1)}%`}
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">失败样本不进入提及率分母</div>
        </div>
      </div>

      {/* ECharts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">多轮提及与自有引用趋势</h3>
            <span className="text-[11px] text-slate-400">API 与网页账本物理隔离展示</span>
          </div>
          <EChartBox option={trendOption} height={248} />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">品牌与竞品提及率对比</h3>
            <span className="text-[11px] text-slate-400">目标品牌高亮蓝</span>
          </div>
          <EChartBox option={compOption} height={248} />
        </div>
      </div>

      {/* Diagnostics + Citation Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">问题级诊断清单（按问题 × 引擎 × 账本）</h3>
            <span className="text-[11px] text-slate-400">至少 3 个有效样本才触发判定</span>
          </div>
          {metrics.question_diagnostics.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">当前筛选暂无有效采样记录，请前往采样中心发起任务或导入网页样本。</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2.5 px-4 font-medium">问题</th>
                    <th className="py-2.5 px-3 font-medium whitespace-nowrap">引擎</th>
                    <th className="py-2.5 px-3 font-medium whitespace-nowrap">诊断判定</th>
                    <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">有效样本</th>
                    <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">提及率</th>
                    <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.question_diagnostics.map((d) => {
                    const meta = DIAGNOSIS_META[d.diagnosis];
                    return (
                      <tr key={`${d.question_id}-${d.engine_name}`} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-4 text-slate-800 max-w-[300px] truncate" title={d.question_text}>
                          {d.question_text}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{d.engine_name}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`font-medium ${meta.colorClass.split(' ')[0]}`}>{meta.label}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{d.valid_count}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                          {(d.mention_rate * 100).toFixed(0)}%
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {d.diagnosis !== 'healthy' && d.diagnosis !== 'insufficient' ? (
                            <button
                              type="button"
                              onClick={() =>
                                onCreateTicketFromDiag({
                                  question_text: d.question_text,
                                  engine_name: d.engine_name,
                                  diagnosis: meta.label,
                                  mention_rate: d.mention_rate,
                                })
                              }
                              className="text-blue-700 hover:underline font-medium"
                            >
                              生成工单
                            </button>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-baseline justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900">引用域名占比</h3>
            <span className="text-[11px] text-slate-400">蓝=自有 · 绿=权威 · 灰=其他</span>
          </div>
          {metrics.domain_breakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-12">暂无引用数据</div>
          ) : (
            <EChartBox option={domainOption} height={240} />
          )}
        </div>
      </div>

      {/* Bottom cloud entitlement strip (client-only view — NO protocol price/margin!) */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 tabular-nums">
          <span>
            平台余额：<strong className="font-mono text-slate-900">{formatYuan(entitlements?.balance_cents ?? 0)}</strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            当前授权：<strong className="text-slate-900">{entitlements?.plan_name || '离线缓存'}</strong>
          </span>
          {entitlements?.expires_at && (
            <>
              <span className="text-slate-300">|</span>
              <span>到期：{String(entitlements.expires_at).slice(0, 10)}</span>
            </>
          )}
          {offlineMode && (
            <>
              <span className="text-slate-300">|</span>
              <span className="text-amber-700 font-medium">离线只读缓存（可能过期）</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={offlineMode}
            onClick={() => onNavigateCloud('topup')}
            className="h-8 px-3.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            余额充值
          </button>
          <button
            type="button"
            disabled={offlineMode}
            onClick={() => onNavigateCloud('subscription')}
            className="h-8 px-3.5 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
          >
            续费订阅
          </button>
        </div>
      </div>
    </div>
  );
};

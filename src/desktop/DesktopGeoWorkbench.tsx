import React, { useMemo, useState } from 'react';
import {
  ByokEngineConfig,
  GeoProject,
  GeoQuestion,
  getEffectiveMention,
  getEffectiveNegative,
  getEffectiveRank,
  KeywordCandidate,
  LedgerChannel,
  SamplingRound,
  SamplingSample,
} from '../data/geoSeed.ts';
import { downloadTextFile, escapeCsvCell, formatDateTime } from '../lib/format.ts';
import { Check, Download, Pause, Play, Plus, RefreshCw, Upload } from 'lucide-react';

/* ==================== 1. 项目与品牌事实库 ==================== */
export const DesktopProjectsView: React.FC<{
  project: GeoProject;
  projects: GeoProject[];
  onSelectProject: (id: string) => void;
  onUpdateProject: (updated: GeoProject) => void;
  onAddProject: (p: GeoProject) => void;
  onNotify: (msg: string) => void;
}> = ({ project, projects, onSelectProject, onUpdateProject, onAddProject, onNotify }) => {
  const [factTitle, setFactTitle] = useState('');
  const [factCat, setFactCat] = useState<'参数' | '定价' | '定位' | '对比口径' | 'FAQ' | '信源'>('参数');
  const [factContent, setFactContent] = useState('');
  const [factUrl, setFactUrl] = useState('https://');
  const [newProjName, setNewProjName] = useState('');
  const [newBrand, setNewBrand] = useState('');

  const handleAddFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!factTitle.trim() || !factContent.trim()) return;
    const nextFact = {
      id: `fact_${Date.now()}`,
      category: factCat,
      title: factTitle.trim(),
      content: factContent.trim(),
      source_url: factUrl.trim() || 'https://cloudpeak.cn',
      version: 1,
      updated_at: new Date().toISOString(),
    };
    onUpdateProject({ ...project, facts: [nextFact, ...project.facts] });
    setFactTitle('');
    setFactContent('');
    onNotify('已新增品牌事实条目（v1），已作为资产生成唯一事实来源');
  };

  const handleCreateProject = () => {
    if (!newProjName.trim() || !newBrand.trim()) return;
    const created: GeoProject = {
      id: `proj_${Date.now()}`,
      name: newProjName.trim(),
      brand_name: newBrand.trim(),
      aliases: [],
      excluded_terms: [],
      competitors: [],
      owned_domains: [],
      market: 'CN',
      default_repeats: 3,
      budget_limit_yuan: 30,
      facts: [],
      created_at: new Date().toISOString(),
    };
    onAddProject(created);
    onSelectProject(created.id);
    setNewProjName('');
    setNewBrand('');
    onNotify(`已创建新项目：${created.name}（离线可用，仅存本地 SQLite）`);
  };

  const handleExportArchive = () => {
    const archive = {
      schema_version: '1.0.0',
      exported_at: new Date().toISOString(),
      credentials_included: false,
      project,
    };
    downloadTextFile(
      `geoface-archive-${project.id}.json`,
      JSON.stringify(archive, null, 2),
      'application/json'
    );
    onNotify('已导出脱敏项目归档包（严格不含任何 API Key 或 Cookie）');
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">本地项目列表</h3>
            <button
              type="button"
              onClick={handleExportArchive}
              className="text-xs text-blue-700 hover:underline flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              导出归档
            </button>
          </div>
          <div className="space-y-2">
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectProject(p.id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  p.id === project.id
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-medium text-slate-900">{p.name}</div>
                <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {p.brand_name} · {p.market} · 事实 {p.facts.length} 条 · 重复 {p.default_repeats} 次
                </div>
              </button>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-medium text-slate-700">快速新建项目</div>
            <input
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="项目名称"
              className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
            />
            <input
              value={newBrand}
              onChange={(e) => setNewBrand(e.target.value)}
              placeholder="目标品牌名"
              className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={handleCreateProject}
              className="w-full h-9 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800"
            >
              新建本地项目
            </button>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">品牌识别口径与预算熔断</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-slate-500 mb-1">品牌名与别名</div>
                <div className="text-slate-900 font-medium">
                  {project.brand_name}
                  {project.aliases.length > 0 && ` / ${project.aliases.join('、')}`}
                </div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">排除词（命中不计提及）</div>
                <div className="text-slate-900">{project.excluded_terms.join('、') || '无'}</div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">自有域名</div>
                <div className="font-mono text-slate-900">{project.owned_domains.join(', ') || '未登记'}</div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">BYOK 单轮预算熔断上限</div>
                <div className="font-mono tabular-nums text-slate-900">¥{project.budget_limit_yuan.toFixed(2)}（与平台余额分离）</div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">品牌事实库（版本化，唯一事实来源）</h3>
            <form onSubmit={handleAddFact} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-5">
              <select
                value={factCat}
                onChange={(e) => setFactCat(e.target.value as any)}
                className="sm:col-span-2 h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {['参数', '定价', '定位', '对比口径', 'FAQ', '信源'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                value={factTitle}
                onChange={(e) => setFactTitle(e.target.value)}
                placeholder="事实标题"
                className="sm:col-span-4 h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
              <input
                value={factUrl}
                onChange={(e) => setFactUrl(e.target.value)}
                placeholder="信源 URL (https://...)"
                className="sm:col-span-4 h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 h-9 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                录入
              </button>
              <input
                value={factContent}
                onChange={(e) => setFactContent(e.target.value)}
                placeholder="准确事实内容（含参数数值、单位与版本口径）"
                className="sm:col-span-12 h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </form>

            <div className="divide-y divide-slate-100">
              {project.facts.map((f) => (
                <div key={f.id} className="py-3 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900">
                      {f.title}
                      <span className="font-normal text-slate-400 ml-2">
                        {f.category} · v{f.version}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {formatDateTime(f.updated_at)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{f.content}</p>
                  <div className="text-[11px] font-mono text-blue-700 truncate">{f.source_url}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== 2. 题库与扩词 ==================== */
export const DesktopQuestionsView: React.FC<{
  project: GeoProject;
  questions: GeoQuestion[];
  candidates: KeywordCandidate[];
  onAddQuestions: (items: GeoQuestion[]) => void;
  onToggleQuestion: (id: string) => void;
  onAcceptCandidates: (ids: string[]) => void;
  onNotify: (msg: string) => void;
}> = ({ project, questions, candidates, onAddQuestions, onToggleQuestion, onAcceptCandidates, onNotify }) => {
  const [newText, setNewText] = useState('');
  const [newIntent, setNewIntent] = useState<'buyer' | 'educate' | 'probe'>('buyer');
  const [newMarket, setNewMarket] = useState<'CN' | 'GLOBAL'>('CN');
  const [selectedCand, setSelectedCand] = useState<string[]>([]);

  const projQuestions = questions.filter((q) => q.project_id === project.id);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    onAddQuestions([
      {
        id: `q_${Date.now()}`,
        project_id: project.id,
        text: newText.trim(),
        category: '手工录入',
        intent: newIntent,
        market: newMarket,
        competitors: project.competitors.map((c) => c.name),
        enabled: true,
        version: 1,
      },
    ]);
    setNewText('');
    onNotify('问题已加入当前项目题库（修改题干将视为新版本）');
  };

  const handleExportCsv = () => {
    const header = ['id', 'text', 'category', 'intent', 'market', 'enabled', 'version'].join(',');
    const rows = projQuestions.map((q) =>
      [q.id, q.text, q.category, q.intent, q.market, q.enabled, q.version].map(escapeCsvCell).join(',')
    );
    downloadTextFile(`questions-${project.id}.csv`, [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
    onNotify('已导出题库 CSV');
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const imported: GeoQuestion[] = lines.slice(0, 50).map((line, idx) => ({
        id: `q_imp_${Date.now()}_${idx}`,
        project_id: project.id,
        text: line.split(',')[0].replace(/^"|"$/g, ''),
        category: 'CSV 导入',
        intent: 'buyer',
        market: 'CN',
        competitors: [],
        enabled: true,
        version: 1,
      }));
      onAddQuestions(imported);
      onNotify(`成功从 CSV 导入 ${imported.length} 道题目`);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold text-slate-900">题库管理（共 {projQuestions.length} 题）</h3>
          <div className="flex items-center gap-2">
            <label className="h-8 px-3 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              导入 CSV
              <input type="file" accept=".csv,.txt" className="hidden" onChange={handleCsvUpload} />
            </label>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-8 px-3 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              导出 CSV
            </button>
          </div>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mb-5">
          <input
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="输入目标用户会向 AI 搜索引擎提出的问题..."
            className="md:col-span-6 h-9 px-3 text-xs border border-slate-300 rounded-lg"
          />
          <select
            value={newIntent}
            onChange={(e) => setNewIntent(e.target.value as any)}
            className="md:col-span-2 h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="buyer">buyer（选型采购）</option>
            <option value="educate">educate（概念科普）</option>
            <option value="probe">probe（品牌口碑）</option>
          </select>
          <select
            value={newMarket}
            onChange={(e) => setNewMarket(e.target.value as any)}
            className="md:col-span-2 h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="CN">CN 中文市场</option>
            <option value="GLOBAL">GLOBAL 海外市场</option>
          </select>
          <button
            type="submit"
            className="md:col-span-2 h-9 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800"
          >
            加入题库
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-2.5 px-3 font-medium">启用</th>
                <th className="py-2.5 px-3 font-medium">问题文本</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">分类 / 意图</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">市场</th>
                <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">版本</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projQuestions.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3">
                    <input
                      type="checkbox"
                      checked={q.enabled}
                      onChange={() => onToggleQuestion(q.id)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-slate-800">{q.text}</td>
                  <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                    {q.category} · {q.intent}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 font-mono whitespace-nowrap">{q.market}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">v{q.version}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Keyword expansion candidates */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">扩词候选审核（须人工勾选后入库）</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">来源于公开搜索下拉建议；源不可用时不影响其他模块</p>
          </div>
          <button
            type="button"
            disabled={selectedCand.length === 0}
            onClick={() => {
              onAcceptCandidates(selectedCand);
              setSelectedCand([]);
            }}
            className="h-8 px-3 bg-slate-900 text-white text-xs font-medium rounded-lg disabled:opacity-40 whitespace-nowrap"
          >
            勾选入库（{selectedCand.length}）
          </button>
        </div>
        {candidates.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">候选词已全部审核完成</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {candidates.map((c) => {
              const checked = selectedCand.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer text-xs transition-colors ${
                    checked ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedCand((prev) =>
                        prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                      )
                    }
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <div>
                    <div className="text-slate-900 font-medium">{c.text}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {c.source} · {c.intent} · {c.market}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== 3. 采样中心（双账本 + BYOK + 失败注入 + 人工导入） ==================== */
export const DesktopSamplingView: React.FC<{
  project: GeoProject;
  questions: GeoQuestion[];
  engines: ByokEngineConfig[];
  rounds: SamplingRound[];
  onRunSampling: (payload: {
    ledger: LedgerChannel;
    engineIds: string[];
    repeats: number;
    simulateFailure: boolean;
  }) => void;
  onManualImport: (item: {
    engineId: string;
    questionId: string;
    responseText: string;
    citationUrl: string;
    loggedIn: boolean;
    webEnabled: boolean;
  }) => void;
}> = ({ project, questions, engines, rounds, onRunSampling, onManualImport }) => {
  const [selectedEngines, setSelectedEngines] = useState<string[]>(['deepseek', 'qwen']);
  const [repeats, setRepeats] = useState(project.default_repeats);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);

  // Manual web import
  const [manEngine, setManEngine] = useState('deepseek');
  const [manQuestion, setManQuestion] = useState(questions.find((q) => q.project_id === project.id)?.id || '');
  const [manText, setManText] = useState('');
  const [manUrl, setManUrl] = useState('https://cloudpeak.cn/pricing');
  const [manLoggedIn, setManLoggedIn] = useState(true);
  const [manWebEnabled, setManWebEnabled] = useState(true);

  const enabledQuestions = questions.filter((q) => q.project_id === project.id && q.enabled);
  const totalRequests = enabledQuestions.length * selectedEngines.length * repeats;
  const estCost = selectedEngines.reduce((sum, id) => {
    const e = engines.find((x) => x.id === id);
    return sum + (e ? (e.input_price_per_1k * 1.5 + e.search_price_per_call) * enabledQuestions.length * repeats : 0);
  }, 0);
  const overBudget = estCost > project.budget_limit_yuan;

  const startBatch = () => {
    if (selectedEngines.length === 0 || enabledQuestions.length === 0 || running) return;
    setRunning(true);
    setProgress(15);
    setTimeout(() => setProgress(55), 350);
    setTimeout(() => setProgress(90), 700);
    setTimeout(() => {
      onRunSampling({ ledger: 'api', engineIds: selectedEngines, repeats, simulateFailure });
      setProgress(100);
      setRunning(false);
    }, 1000);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manText.trim() || !manQuestion) return;
    onManualImport({
      engineId: manEngine,
      questionId: manQuestion,
      responseText: manText.trim(),
      citationUrl: manUrl.trim(),
      loggedIn: manLoggedIn,
      webEnabled: manWebEnabled,
    });
    setManText('');
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* API Batch Sampling */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">API 账本批量采样（BYOK 本地直连）</h3>
            <p className="text-xs text-slate-500 mt-1">
              采样费用由用户与引擎服务商直接结算，不扣平台余额；幂等键确保断线续跑无重复。
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {engines.slice(0, 6).map((eng) => {
              const active = selectedEngines.includes(eng.id);
              return (
                <label
                  key={eng.id}
                  className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                    active ? 'border-blue-600 bg-blue-50/40 text-slate-900' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() =>
                      setSelectedEngines((prev) =>
                        prev.includes(eng.id) ? prev.filter((x) => x !== eng.id) : [...prev, eng.id]
                      )
                    }
                    className="rounded border-slate-300"
                  />
                  <span className="truncate">{eng.name}</span>
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-600 mb-1">每题每引擎重复次数（1–10）</label>
              <input
                type="number"
                min={1}
                max={10}
                value={repeats}
                onChange={(e) => setRepeats(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                className="w-full h-9 px-3 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => setSimulateFailure(e.target.checked)}
                  className="rounded border-slate-300"
                />
                注入模拟超时 / 429 / 5xx 异常样本
              </label>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
            <div>
              预计任务数：<strong className="font-mono text-slate-900">{totalRequests}</strong> 条
              <span className="text-slate-300 mx-2">|</span>
              预估 BYOK 费用：<strong className={`font-mono ${overBudget ? 'text-red-700' : 'text-slate-900'}`}>¥{estCost.toFixed(2)}</strong>
              <span className="text-slate-400 ml-1">（熔断上限 ¥{project.budget_limit_yuan.toFixed(2)}）</span>
            </div>
            <div className="flex items-center gap-2">
              {running ? (
                <button
                  type="button"
                  onClick={() => setRunning(false)}
                  className="h-8 px-3 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 flex items-center gap-1"
                >
                  <Pause className="w-3.5 h-3.5" /> 暂停
                </button>
              ) : (
                <button
                  type="button"
                  disabled={overBudget || totalRequests === 0}
                  onClick={startBatch}
                  className="h-8 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white rounded-lg text-xs font-medium flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> 启动采样轮次
                </button>
              )}
            </div>
          </div>

          {progress > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                <span>{running ? 'Worker 线程执行中（不阻塞 UI）...' : '本轮采样任务已落库（无重复幂等键）'}</span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-700 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Manual Web Import */}
        <form onSubmit={handleManualSubmit} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">人工粘贴网页样本（独立网页账本）</h3>
            <p className="text-[11px] text-slate-500 mt-1">录入样本仅写入“网页账本”，永不与 API 账本混算得分。</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={manEngine}
              onChange={(e) => setManEngine(e.target.value)}
              className="h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="deepseek">DeepSeek 网页版</option>
              <option value="qwen">通义千问 网页版</option>
              <option value="doubao">豆包 网页版</option>
            </select>
            <select
              value={manQuestion}
              onChange={(e) => setManQuestion(e.target.value)}
              className="h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {questions.filter((q) => q.project_id === project.id).map((q) => (
                <option key={q.id} value={q.id}>{q.text.slice(0, 22)}...</option>
              ))}
            </select>
          </div>
          <textarea
            rows={4}
            value={manText}
            onChange={(e) => setManText(e.target.value)}
            placeholder="粘贴网页版引擎的完整回答正文..."
            className="w-full p-2.5 text-xs border border-slate-300 rounded-lg resize-none"
          />
          <input
            value={manUrl}
            onChange={(e) => setManUrl(e.target.value)}
            placeholder="引用链接（选填，https://...）"
            className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
          />
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={manLoggedIn} onChange={(e) => setManLoggedIn(e.target.checked)} />
              已登录账号
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={manWebEnabled} onChange={(e) => setManWebEnabled(e.target.checked)} />
              已开启联网搜索
            </label>
          </div>
          <button
            type="submit"
            className="w-full h-9 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800"
          >
            导入网页账本
          </button>
        </form>
      </div>

      {/* Round history */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">历史采样轮次快照</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-4 font-medium">轮次名称</th>
                <th className="py-2.5 px-3 font-medium">账本</th>
                <th className="py-2.5 px-3 font-medium">引擎</th>
                <th className="py-2.5 px-3 font-medium text-right">题数 × 重复</th>
                <th className="py-2.5 px-4 font-medium">备注 / 模型变更</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rounds.filter((r) => r.project_id === project.id).map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-4 font-medium text-slate-900">{r.name}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{r.channel_ledger.toUpperCase()}</td>
                  <td className="py-2.5 px-3 text-slate-600">{r.engines.join(', ')}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {r.question_count} × {r.repeats}
                  </td>
                  <td className="py-2.5 px-4 text-amber-700">{r.model_changed_note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ==================== 4. 样本列表与双栏人工纠偏台 ==================== */
export const DesktopSamplesView: React.FC<{
  project: GeoProject;
  samples: SamplingSample[];
  onSaveOverride: (
    sampleId: string,
    payload: { mentioned: boolean; rank: number | null; suspected_negative: boolean; reason: string }
  ) => void;
}> = ({ project, samples, onSaveOverride }) => {
  const [ledgerFilter, setLedgerFilter] = useState<'all' | LedgerChannel>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string>('');

  const list = useMemo(() => {
    return samples
      .filter((s) => s.project_id === project.id)
      .filter((s) => ledgerFilter === 'all' || s.channel_ledger === ledgerFilter)
      .filter((s) => statusFilter === 'all' || s.status === statusFilter);
  }, [samples, project.id, ledgerFilter, statusFilter]);

  const activeSample = list.find((s) => s.id === selectedId) || list[0] || null;

  const [mentioned, setMentioned] = useState<boolean>(false);
  const [rank, setRank] = useState<string>('');
  const [neg, setNeg] = useState<boolean>(false);
  const [reason, setReason] = useState<string>('');

  React.useEffect(() => {
    if (!activeSample) return;
    setMentioned(getEffectiveMention(activeSample));
    const r = getEffectiveRank(activeSample);
    setRank(r === null ? '' : String(r));
    setNeg(getEffectiveNegative(activeSample));
    setReason(activeSample.override?.reason || '');
  }, [activeSample?.id]);

  const handleSave = (nextAfter = false) => {
    if (!activeSample || !reason.trim()) return;
    onSaveOverride(activeSample.id, {
      mentioned,
      rank: mentioned && rank ? Number(rank) : null,
      suspected_negative: neg,
      reason: reason.trim(),
    });
    if (nextAfter) {
      const idx = list.findIndex((s) => s.id === activeSample.id);
      if (idx >= 0 && idx < list.length - 1) {
        setSelectedId(list[idx + 1].id);
      }
    }
  };

  return (
    <div className="space-y-4 animate-panel-in">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['all', 'api', 'web'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setLedgerFilter(k)}
              className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                ledgerFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {k === 'all' ? '全部账本' : k === 'api' ? 'API' : '网页'}
            </button>
          ))}
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">全部状态</option>
          <option value="completed">completed</option>
          <option value="partial">partial</option>
          <option value="failed">failed</option>
        </select>
        <span className="text-xs text-slate-500 tabular-nums">共 {list.length} 条样本（原始响应只读）</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Sample list */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[600px] flex flex-col">
          <div className="overflow-y-auto divide-y divide-slate-100">
            {list.map((s) => {
              const effM = getEffectiveMention(s);
              const isActive = activeSample?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
                    <span>
                      {s.id} · {s.channel_ledger.toUpperCase()} · {s.engine_name}
                    </span>
                    <span
                      className={
                        s.status === 'failed'
                          ? 'text-red-600 font-semibold'
                          : s.status === 'partial'
                            ? 'text-amber-600 font-semibold'
                            : 'text-emerald-700'
                      }
                    >
                      {s.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-800 truncate">{s.question_text}</div>
                  <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {s.status === 'failed' ? s.error_reason : effM ? `已提及 · 顺位 ${getEffectiveRank(s) ?? '—'}` : '未提及'}
                    {s.override && <span className="text-blue-700 font-medium ml-2">已人工纠偏</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dual-pane inspector + override form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
          {!activeSample ? (
            <div className="text-sm text-slate-400 py-16 text-center">请选择左侧样本进行查看或纠偏</div>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-3">
                <div className="text-[11px] font-mono text-slate-400 mb-1">
                  {activeSample.id} · {activeSample.round_name} · {activeSample.model_version} · 第 {activeSample.repeat_index} 次
                </div>
                <h3 className="text-sm font-semibold text-slate-900">{activeSample.question_text}</h3>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-600 mb-1.5">回答原文（只读存证）</div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 leading-relaxed min-h-[100px]">
                  {activeSample.status === 'failed' ? (
                    <span className="text-red-700">请求失败：{activeSample.error_reason}</span>
                  ) : (
                    activeSample.response_text
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-600 mb-1.5">引用列表（{activeSample.citations.length}）</div>
                {activeSample.citations.length === 0 ? (
                  <div className="text-xs text-slate-400">无引用返回</div>
                ) : (
                  <div className="space-y-1.5">
                    {activeSample.citations.map((c, i) => (
                      <div key={i} className="text-xs flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                        <span className="font-mono text-blue-700 truncate">{c.url}</span>
                        <span className="text-[11px] text-slate-500 whitespace-nowrap">
                          {c.category === 'owned' ? '自有域名' : c.category === 'authority' ? '权威/评测' : '其他'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Override controls */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-slate-900">人工纠偏（保存后即时重算全部指标）</div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-500 mb-1">是否提及</label>
                    <select
                      value={mentioned ? 'yes' : 'no'}
                      onChange={(e) => setMentioned(e.target.value === 'yes')}
                      className="w-full h-9 px-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="yes">是</option>
                      <option value="no">否</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">首次出现顺位</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      disabled={!mentioned}
                      value={rank}
                      onChange={(e) => setRank(e.target.value)}
                      placeholder="1–20"
                      className="w-full h-9 px-2.5 font-mono border border-slate-300 rounded-lg disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">疑似负面</label>
                    <select
                      value={neg ? 'yes' : 'no'}
                      onChange={(e) => setNeg(e.target.value === 'yes')}
                      className="w-full h-9 px-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="no">否</option>
                      <option value="yes">是（需复核）</option>
                    </select>
                  </div>
                </div>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="必填：纠偏原因（例如：别名简称漏匹配 / 社区引用为旧固件误报）"
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!reason.trim() || activeSample.status === 'failed'}
                    onClick={() => handleSave(false)}
                    className="h-9 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-medium rounded-lg flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" /> 保存并重算
                  </button>
                  <button
                    type="button"
                    disabled={!reason.trim() || activeSample.status === 'failed'}
                    onClick={() => handleSave(true)}
                    className="h-9 px-4 border border-slate-300 hover:bg-slate-50 disabled:opacity-40 text-slate-800 text-xs font-medium rounded-lg flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> 保存并跳至下一条
                  </button>
                </div>

                {activeSample.override_history.length > 0 && (
                  <div className="text-[11px] text-slate-500 pt-2 space-y-1">
                    <div className="font-medium text-slate-600">纠偏审计留痕：</div>
                    {activeSample.override_history.map((h, idx) => (
                      <div key={idx} className="font-mono tabular-nums">
                        {formatDateTime(h.at)} · 提及 {String(h.old_mentioned)}→{String(h.new_mentioned)} · 顺位 {h.old_rank ?? '—'}→{h.new_rank ?? '—'} · {h.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

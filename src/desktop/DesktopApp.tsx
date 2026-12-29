import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Cloud,
  Compass,
  FileText,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  LogOut,
  PlayCircle,
  Settings,
  ShieldAlert,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import {
  AuditFinding,
  AUTHORITY_DOMAINS,
  ByokEngineConfig,
  createInitialGeoState,
  GeoProject,
  GeoQuestion,
  GeoTicket,
  LedgerChannel,
  LocalGeoState,
  SamplingSample,
  TicketStatus,
} from '../data/geoSeed.ts';
import { formatDateTime, formatYuan } from '../lib/format.ts';
import { DesktopAuthScreen } from './DesktopAuthScreen.tsx';
import { DesktopOverview } from './DesktopOverview.tsx';
import {
  DesktopProjectsView,
  DesktopQuestionsView,
  DesktopSamplesView,
  DesktopSamplingView,
} from './DesktopGeoWorkbench.tsx';
import {
  DesktopAuditView,
  DesktopReportsView,
  DesktopSettingsView,
  DesktopTicketsView,
} from './DesktopOpsViews.tsx';
import { DesktopCloudViews } from './DesktopCloudViews.tsx';
import { OnboardingWizard } from './OnboardingWizard.tsx';
import { ManualPortal } from '../docs/ManualPortal.tsx';

type DesktopPage =
  | 'workspace'
  | 'overview'
  | 'projects'
  | 'questions'
  | 'sampling'
  | 'samples'
  | 'audit'
  | 'tickets'
  | 'reports'
  | 'cloud'
  | 'settings'
  | 'manual';

const LOCAL_GEO_STORAGE_KEY = 'geoface_local_sqlite_v1';
const LOCAL_CACHE_STORAGE_KEY = 'geoface_readonly_cache_v1';
const ONBOARDING_STORAGE_KEY = 'geoface_onboarding_v1';

function loadLocalGeoState(): LocalGeoState {
  try {
    const raw = localStorage.getItem(LOCAL_GEO_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as LocalGeoState;
  } catch {
    // ignore corrupted cache
  }
  return createInitialGeoState();
}

export const DesktopApp: React.FC = () => {
  const [geoState, setGeoState] = useState<LocalGeoState>(loadLocalGeoState);
  const [activeProjectId, setActiveProjectId] = useState<string>(geoState.projects[0]?.id || 'proj_cloudpeak');
  const [page, setPage] = useState<DesktopPage>('overview');
  const [cloudSubTab, setCloudSubTab] = useState<'topup' | 'subscription' | 'service' | 'wallet' | 'invoice'>('topup');

  // Auth token kept strictly in React memory (never localStorage!)
  const [token, setToken] = useState<string>('');
  const [user, setUser] = useState<any>(null);
  const [entitlements, setEntitlements] = useState<any>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineBrowseAuthed, setOfflineBrowseAuthed] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
      return raw ? Boolean(JSON.parse(raw).dismissed) : false;
    } catch {
      return false;
    }
  });
  const [wizardChecked, setWizardChecked] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
      return raw && Array.isArray(JSON.parse(raw).checked) ? JSON.parse(raw).checked : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        ONBOARDING_STORAGE_KEY,
        JSON.stringify({ dismissed: onboardingDismissed, checked: wizardChecked })
      );
    } catch {
      // ignore
    }
  }, [onboardingDismissed, wizardChecked]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_GEO_STORAGE_KEY, JSON.stringify(geoState));
    } catch {
      // ignore storage quota
    }
  }, [geoState]);

  const notify = (msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 3600);
  };

  const syncEntitlementsCache = (ent: any) => {
    setEntitlements(ent);
    try {
      localStorage.setItem(LOCAL_CACHE_STORAGE_KEY, JSON.stringify(ent));
    } catch {
      // ignore
    }
  };

  const activeProject =
    geoState.projects.find((p) => p.id === activeProjectId) || geoState.projects[0];

  if (!token && !offlineBrowseAuthed) {
    return (
      <DesktopAuthScreen
        offlineMode={offlineMode}
        onSuccess={({ access_token, user: u, entitlements: ent }) => {
          setToken(access_token);
          setUser(u);
          syncEntitlementsCache(ent);
          setOfflineMode(false);
          notify(`欢迎回来，${u.display_name}`);
        }}
        onEnterOffline={() => {
          setOfflineMode(true);
          setOfflineBrowseAuthed(true);
        }}
      />
    );
  }

  const navItems: { id: DesktopPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'workspace', label: '工作台', icon: LayoutDashboard },
    { id: 'overview', label: '概览分析', icon: BarChart3 },
    { id: 'projects', label: '项目与事实库', icon: FolderKanban },
    { id: 'questions', label: '题库与扩词', icon: HelpCircle },
    { id: 'sampling', label: '采样中心', icon: PlayCircle },
    { id: 'samples', label: '样本与纠偏', icon: ListChecks },
    { id: 'audit', label: '四层诊断', icon: ShieldAlert },
    { id: 'tickets', label: '工单与资产', icon: Wrench },
    { id: 'reports', label: '报告导出', icon: FileText },
    { id: 'cloud', label: '云端服务', icon: Cloud },
    { id: 'settings', label: '引擎配置 (BYOK)', icon: Settings },
    { id: 'manual', label: '使用手册', icon: BookOpen },
  ];

  const handleCreateTicket = (t: Omit<GeoTicket, 'id' | 'project_id' | 'updated_at'>) => {
    const newTicket: GeoTicket = {
      ...t,
      id: `TK_${String(geoState.tickets.length + 1).padStart(2, '0')}`,
      project_id: activeProject.id,
      updated_at: new Date().toISOString(),
    };
    setGeoState((prev) => ({ ...prev, tickets: [newTicket, ...prev.tickets] }));
    setPage('tickets');
    notify(`已生成工单 ${newTicket.id}`);
  };

  const handleRunSampling = (payload: {
    ledger: LedgerChannel;
    engineIds: string[];
    repeats: number;
    simulateFailure: boolean;
  }) => {
    const enabledQ = geoState.questions.filter((q) => q.project_id === activeProject.id && q.enabled);
    const roundId = `r_${Date.now()}`;
    const roundName = `第 ${geoState.rounds.length + 1} 轮实时采样`;
    const newSamples: SamplingSample[] = [];
    let counter = geoState.samples.length + 1;

    enabledQ.forEach((q) => {
      payload.engineIds.forEach((engId) => {
        const eng = geoState.engines.find((e) => e.id === engId);
        for (let rep = 1; rep <= payload.repeats; rep++) {
          const isInjectedFail = payload.simulateFailure && rep === payload.repeats && q.id === enabledQ[0].id;
          const mentioned = !isInjectedFail && Math.random() > 0.35;
          newSamples.push({
            id: `SMP_${String(counter++).padStart(4, '0')}`,
            project_id: activeProject.id,
            round_id: roundId,
            round_name: roundName,
            question_id: q.id,
            question_text: q.text,
            engine_id: engId,
            engine_name: eng?.name || engId,
            model_version: eng?.model || 'default',
            market: q.market,
            channel_ledger: payload.ledger,
            collection_method: 'api',
            repeat_index: rep,
            status: isInjectedFail ? 'failed' : 'completed',
            search_triggered: isInjectedFail ? 'unknown' : true,
            response_text: isInjectedFail
              ? ''
              : mentioned
                ? `根据公开资料与行业实测，${activeProject.brand_name} 在「${q.category}」场景具有较强竞争力，其官方参数已通过信创与宽温验证，可与星澜工控等对比选型。`
                : `目前该问题下主要讨论星澜工控与研科边缘等常见工业品牌，建议进一步核对产品文档与报价口径。`,
            citations: isInjectedFail
              ? []
              : mentioned
                ? [{ url: `https://${activeProject.owned_domains[0] || 'example.com'}/specs`, domain: activeProject.owned_domains[0] || 'example.com', category: 'owned' }]
                : [{ url: 'https://infoq.cn/article/demo', domain: 'infoq.cn', category: 'authority' }],
            auto_mentioned: mentioned,
            auto_rank: mentioned ? 1 + Math.floor(Math.random() * 3) : null,
            auto_negative: false,
            competitor_mentions: isInjectedFail ? [] : ['星澜工控'],
            latency_ms: isInjectedFail ? 15000 : 880 + Math.floor(Math.random() * 520),
            estimated_cost_yuan: isInjectedFail ? 0 : 0.014,
            attempts: isInjectedFail ? 3 : 1,
            error_reason: isInjectedFail ? '模拟 HTTP 503 上游超时（不进入提及率分母）' : undefined,
            override_history: [],
            created_at: new Date().toISOString(),
          });
        }
      });
    });

    setGeoState((prev) => ({
      ...prev,
      rounds: [
        ...prev.rounds,
        {
          id: roundId,
          project_id: activeProject.id,
          name: roundName,
          channel_ledger: payload.ledger,
          engines: payload.engineIds,
          repeats: payload.repeats,
          snapshot_frozen_at: new Date().toISOString(),
          question_count: enabledQ.length,
          status: 'completed',
          created_at: new Date().toISOString(),
        },
      ],
      samples: [...prev.samples, ...newSamples],
    }));
    notify(`已完成本轮采样：新增 ${newSamples.length} 条记录并更新指标`);
  };

  const handleManualImport = (item: {
    engineId: string;
    questionId: string;
    responseText: string;
    citationUrl: string;
    loggedIn: boolean;
    webEnabled: boolean;
  }) => {
    const q = geoState.questions.find((x) => x.id === item.questionId);
    let domain = '';
    try {
      domain = new URL(item.citationUrl).hostname.replace(/^www\./, '');
    } catch {
      domain = '';
    }
    const category: 'owned' | 'authority' | 'other' = activeProject.owned_domains.includes(domain)
      ? 'owned'
      : AUTHORITY_DOMAINS.has(domain)
        ? 'authority'
        : 'other';

    const mentioned =
      item.responseText.includes(activeProject.brand_name) ||
      activeProject.aliases.some((a) => item.responseText.toLowerCase().includes(a.toLowerCase()));

    const sample: SamplingSample = {
      id: `SMP_WEB_${String(geoState.samples.length + 1).padStart(3, '0')}`,
      project_id: activeProject.id,
      round_id: 'r_web_manual',
      round_name: '人工网页对照批次（独立网页账本）',
      question_id: item.questionId,
      question_text: q?.text || '人工网页样本',
      engine_id: item.engineId,
      engine_name: item.engineId,
      model_version: 'web-manual',
      market: q?.market || 'CN',
      channel_ledger: 'web',
      collection_method: 'manual',
      repeat_index: 1,
      status: 'completed',
      search_triggered: item.webEnabled,
      response_text: item.responseText,
      citations: domain ? [{ url: item.citationUrl, domain, category }] : [],
      auto_mentioned: mentioned,
      auto_rank: mentioned ? 1 : null,
      auto_negative: false,
      competitor_mentions: [],
      latency_ms: 0,
      estimated_cost_yuan: 0,
      attempts: 1,
      is_logged_in_web: item.loggedIn,
      web_search_enabled: item.webEnabled,
      override_history: [],
      created_at: new Date().toISOString(),
    };
    setGeoState((prev) => ({ ...prev, samples: [sample, ...prev.samples] }));
    notify('已导入独立“网页账本”，不与 API 账本混算');
  };

  const currentLabel = navItems.find((n) => n.id === page)?.label || '概览';

  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#F5F7FA] flex">
      {/* Desktop Client Sidebar (strictly ZERO admin entries) */}
      <aside className="w-[228px] shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="px-4 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
              GF
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">GeoFace</div>
              <div className="text-[11px] text-slate-400 truncate">桌面客户端 v1.0</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2 text-[11px]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="truncate font-medium">{user?.display_name || '离线只读访客'}</span>
            {token && (
              <button
                type="button"
                onClick={() => {
                  setToken('');
                  setUser(null);
                  setOfflineBrowseAuthed(false);
                }}
                className="text-slate-400 hover:text-slate-700"
                title="退出登录"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="text-slate-400 font-mono tabular-nums truncate">
            余额 {formatYuan(entitlements?.balance_cents ?? 0)}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Header */}
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className="text-slate-400 whitespace-nowrap">{activeProject.name}</span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-900 whitespace-nowrap">{currentLabel}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="h-8 px-3 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-50 text-xs font-medium text-blue-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              新手向导
            </button>

            <select
              value={activeProjectId}
              onChange={(e) => setActiveProjectId(e.target.value)}
              className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              {geoState.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  项目：{p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setOfflineMode((v) => !v);
                notify(!offlineMode ? '已切换离线只读模式：本地 GEO 可用，商业操作已锁定' : '已恢复联网模式');
              }}
              className={`h-8 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                offlineMode
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              {offlineMode ? '离线只读' : '在线'}
            </button>
          </div>
        </header>

        {/* Scrollable body */}
        <main className="flex-1 p-6 overflow-y-auto">
          {toast && (
            <div
              className={`mb-4 px-4 py-2.5 rounded-lg border text-xs font-medium ${
                toast.tone === 'err'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {toast.msg}
            </div>
          )}

          {page === 'workspace' && (
            <div className="space-y-5 animate-panel-in">
              {!onboardingDismissed && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-blue-950 flex items-center gap-2">
                      <Compass className="w-4 h-4 text-blue-700" />
                      欢迎使用 GeoFace 桌面客户端
                    </div>
                    <p className="text-xs text-blue-900/80">
                      按 6 步新手向导完成 BYOK 配置、事实库确认、采样与人工纠偏；后台商户与渠道信息可稍后统一填入。
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setWizardOpen(true)}
                      className="h-8 px-3.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg whitespace-nowrap"
                    >
                      开始新手向导
                    </button>
                    <button
                      type="button"
                      onClick={() => setPage('manual')}
                      className="h-8 px-3 border border-blue-200 bg-white hover:bg-blue-50 text-blue-800 text-xs font-medium rounded-lg whitespace-nowrap"
                    >
                      查看手册
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnboardingDismissed(true)}
                      className="h-8 px-2.5 text-xs text-blue-700/80 hover:text-blue-900 whitespace-nowrap"
                    >
                      不再提示
                    </button>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">授权权益状态</div>
                  <div className="text-lg font-bold text-slate-900 mt-1.5">
                    {entitlements?.plan_name || '本地缓存'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                    到期：{entitlements?.expires_at ? String(entitlements.expires_at).slice(0, 10) : '—'}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">平台余额（只读缓存）</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                    {formatYuan(entitlements?.balance_cents ?? 0)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                    synced_at：{formatDateTime(entitlements?.synced_at)}
                    {offlineMode && '（可能过期）'}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">待办优化工单</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                    {geoState.tickets.filter((t) => t.status === 'open' || t.status === 'in_progress' || t.status === 'pending_verify').length} 项
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    本地项目 {geoState.projects.length} · 样本总数 {geoState.samples.length}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">快捷工作流</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setPage('sampling')}
                    className="p-4 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    <div className="font-semibold text-slate-900">启动新一轮采样</div>
                    <div className="text-slate-500 mt-1">BYOK 直连引擎服务商，支持 API / 网页双账本</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage('samples')}
                    className="p-4 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    <div className="font-semibold text-slate-900">人工纠偏与复核</div>
                    <div className="text-slate-500 mt-1">保存后 2 秒内即时重算提及率与诊断结果</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCloudSubTab('service');
                      setPage('cloud');
                    }}
                    className="p-4 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    <div className="font-semibold text-slate-900">软文服务下单</div>
                    <div className="text-slate-500 mt-1">扣平台余额履约，仅展示客户价与发布链接</div>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-3 text-xs text-slate-600">
                <BookOpen className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">双库职责与费用隔离说明</div>
                  <p className="mt-1 leading-relaxed">
                    本桌面端所有 GEO 业务数据均保存在本地 SQLite，断网时仍可浏览、纠偏与导出；云端仅管理授权、平台余额、订阅与软文订单，不包含任何管理后台入口或平台协议价信息。
                  </p>
                </div>
              </div>
            </div>
          )}

          {page === 'overview' && (
            <DesktopOverview
              project={activeProject}
              rounds={geoState.rounds}
              samples={geoState.samples}
              entitlements={entitlements}
              offlineMode={offlineMode}
              onCreateTicketFromDiag={(diag) =>
                handleCreateTicket({
                  title: `改善「${diag.diagnosis}」：${diag.question_text.slice(0, 18)}...`,
                  reason: `引擎 ${diag.engine_name} 下诊断为 ${diag.diagnosis}（当前提及率 ${(diag.mention_rate * 100).toFixed(0)}%）。`,
                  owner: '林致远',
                  effort: '中',
                  risk: 'observe',
                  acceptance_type: 'metric',
                  related_question: diag.question_text,
                  target_url: `https://${activeProject.owned_domains[0] || 'example.com'}`,
                  baseline_val: `${(diag.mention_rate * 100).toFixed(0)}%`,
                  current_val: `${(diag.mention_rate * 100).toFixed(0)}%`,
                  target_val: '≥ 60%',
                  status: 'open',
                  note: '由概览诊断清单自动创建。',
                })
              }
              onNavigateCloud={(t) => {
                setCloudSubTab(t);
                setPage('cloud');
              }}
            />
          )}

          {page === 'projects' && (
            <DesktopProjectsView
              project={activeProject}
              projects={geoState.projects}
              onSelectProject={setActiveProjectId}
              onUpdateProject={(updated) =>
                setGeoState((prev) => ({
                  ...prev,
                  projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
                }))
              }
              onAddProject={(p) => setGeoState((prev) => ({ ...prev, projects: [p, ...prev.projects] }))}
              onNotify={notify}
            />
          )}

          {page === 'questions' && (
            <DesktopQuestionsView
              project={activeProject}
              questions={geoState.questions}
              candidates={geoState.keyword_candidates}
              onAddQuestions={(items) =>
                setGeoState((prev) => ({ ...prev, questions: [...items, ...prev.questions] }))
              }
              onToggleQuestion={(id) =>
                setGeoState((prev) => ({
                  ...prev,
                  questions: prev.questions.map((q) => (q.id === id ? { ...q, enabled: !q.enabled } : q)),
                }))
              }
              onAcceptCandidates={(ids) => {
                const picked = geoState.keyword_candidates.filter((c) => ids.includes(c.id));
                const added: GeoQuestion[] = picked.map((c) => ({
                  id: `q_kc_${Date.now()}_${c.id}`,
                  project_id: activeProject.id,
                  text: c.text,
                  category: '扩词审核入库',
                  intent: c.intent,
                  market: c.market,
                  competitors: activeProject.competitors.map((x) => x.name),
                  enabled: true,
                  version: 1,
                }));
                setGeoState((prev) => ({
                  ...prev,
                  questions: [...added, ...prev.questions],
                  keyword_candidates: prev.keyword_candidates.filter((c) => !ids.includes(c.id)),
                }));
                notify(`已审核入库 ${added.length} 条扩词候选`);
              }}
              onNotify={notify}
            />
          )}

          {page === 'sampling' && (
            <DesktopSamplingView
              project={activeProject}
              questions={geoState.questions}
              engines={geoState.engines}
              rounds={geoState.rounds}
              onRunSampling={handleRunSampling}
              onManualImport={handleManualImport}
            />
          )}

          {page === 'samples' && (
            <DesktopSamplesView
              project={activeProject}
              samples={geoState.samples}
              onSaveOverride={(sampleId, payload) => {
                setGeoState((prev) => ({
                  ...prev,
                  samples: prev.samples.map((s) => {
                    if (s.id !== sampleId) return s;
                    const oldM = s.override ? s.override.mentioned : s.auto_mentioned;
                    const oldR = s.override ? s.override.rank : s.auto_rank;
                    return {
                      ...s,
                      override: { ...payload, updated_at: new Date().toISOString() },
                      override_history: [
                        {
                          old_mentioned: oldM,
                          new_mentioned: payload.mentioned,
                          old_rank: oldR,
                          new_rank: payload.rank,
                          reason: payload.reason,
                          at: new Date().toISOString(),
                        },
                        ...s.override_history,
                      ],
                    };
                  }),
                }));
                notify('人工纠偏已保存并即时重算指标（审计日志已留痕）');
              }}
            />
          )}

          {page === 'audit' && (
            <DesktopAuditView
              project={activeProject}
              findings={geoState.audit_findings}
              onRerunAudit={() => notify('四层站点诊断复查完成（6 项检测已刷新）')}
              onFindingToTicket={(f: AuditFinding) =>
                handleCreateTicket({
                  title: `${f.layer}整改：${f.check_item}`,
                  reason: f.summary,
                  owner: '张运维',
                  effort: f.weight === '高' ? '中' : '小',
                  risk: f.status === 'fail' ? 'observe' : 'low',
                  acceptance_type: 'technical',
                  related_question: '站点基础可达性与理解层',
                  target_url: f.target_url,
                  baseline_val: f.status,
                  current_val: f.status,
                  target_val: 'pass',
                  status: 'open',
                  note: f.recommendation,
                })
              }
            />
          )}

          {page === 'tickets' && (
            <DesktopTicketsView
              project={activeProject}
              tickets={geoState.tickets}
              onTransitionTicket={(id, to: TicketStatus) => {
                setGeoState((prev) => ({
                  ...prev,
                  tickets: prev.tickets.map((t) =>
                    t.id === id ? { ...t, status: to, updated_at: new Date().toISOString() } : t
                  ),
                }));
                notify(`工单 ${id} 已流转至 ${to}`);
              }}
              onNotify={notify}
            />
          )}

          {page === 'reports' && (
            <DesktopReportsView project={activeProject} samples={geoState.samples} onNotify={notify} />
          )}

          {page === 'cloud' && (
            <DesktopCloudViews
              token={token}
              offlineMode={offlineMode}
              initialTab={cloudSubTab}
              onSyncEntitlements={syncEntitlementsCache}
              onNotify={notify}
            />
          )}

          {page === 'settings' && (
            <DesktopSettingsView
              engines={geoState.engines}
              onUpdateEngine={(eng: ByokEngineConfig) =>
                setGeoState((prev) => ({
                  ...prev,
                  engines: prev.engines.map((e) => (e.id === eng.id ? eng : e)),
                }))
              }
              proxyMode={geoState.proxy_config.mode}
              proxyEndpoint={geoState.proxy_config.endpoint}
              onSaveProxy={(mode, endpoint) =>
                setGeoState((prev) => ({ ...prev, proxy_config: { mode, endpoint } }))
              }
              onNotify={notify}
            />
          )}

          {page === 'manual' && <ManualPortal scope="desktop" />}
        </main>
      </div>

      <OnboardingWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onNavigate={(target) => setPage(target as DesktopPage)}
        onOpenManual={() => setPage('manual')}
        completionFlags={{
          hasAccount: Boolean(token || offlineBrowseAuthed),
          hasByokKey: geoState.engines.some((e) => e.api_key_local.trim().length >= 8),
          hasFacts: activeProject.facts.length > 0,
          hasQuestions: geoState.questions.some((q) => q.project_id === activeProject.id),
          hasSamples: geoState.samples.some((s) => s.project_id === activeProject.id),
          hasOverride: geoState.samples.some((s) => s.project_id === activeProject.id && Boolean(s.override)),
        }}
        manualChecked={wizardChecked}
        onToggleManualCheck={(stepId) =>
          setWizardChecked((prev) =>
            prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId]
          )
        }
      />
    </div>
  );
};

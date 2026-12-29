export type Market = 'CN' | 'GLOBAL' | 'BOTH';
export type LedgerChannel = 'api' | 'web';
export type CollectionMethod = 'api' | 'manual' | 'embedded';
export type SampleStatus = 'pending' | 'running' | 'completed' | 'partial' | 'failed' | 'paused_manual' | 'cancelled';
export type DiagnosisType = 'suspected_negative' | 'competitor_dominated' | 'absent' | 'low_ranked' | 'healthy' | 'insufficient';
export type TicketStatus = 'open' | 'in_progress' | 'pending_verify' | 'verified' | 'reopened' | 'cancelled';

export interface BrandFact {
  id: string;
  category: '参数' | '定价' | '定位' | '对比口径' | 'FAQ' | '信源';
  title: string;
  content: string;
  source_url: string;
  version: number;
  updated_at: string;
}

export interface GeoProject {
  id: string;
  name: string;
  brand_name: string;
  aliases: string[];
  excluded_terms: string[];
  competitors: { name: string; aliases: string[] }[];
  owned_domains: string[];
  market: Market;
  default_repeats: number;
  budget_limit_yuan: number;
  facts: BrandFact[];
  created_at: string;
}

export interface GeoQuestion {
  id: string;
  project_id: string;
  text: string;
  category: string;
  intent: 'buyer' | 'educate' | 'probe';
  market: 'CN' | 'GLOBAL';
  competitors: string[];
  enabled: boolean;
  version: number;
}

export interface KeywordCandidate {
  id: string;
  text: string;
  source: string;
  intent: 'buyer' | 'educate' | 'probe';
  market: 'CN' | 'GLOBAL';
  selected: boolean;
}

export interface ByokEngineConfig {
  id: string;
  name: string;
  market: 'CN' | 'GLOBAL';
  stage: 'MVP' | 'V1';
  base_url: string;
  model: string;
  search_mode: string;
  temperature: number;
  max_tokens: number;
  input_price_per_1k: number;
  search_price_per_call: number;
  enabled: boolean;
  api_key_local: string; // Stored strictly in local client storage, NEVER uploaded to server
  last_test_status: 'untested' | 'ok' | 'error';
  last_test_latency_ms: number | null;
  last_test_message: string;
}

export interface SampleCitation {
  url: string;
  domain: string;
  category: 'owned' | 'authority' | 'other';
}

export interface SamplingSample {
  id: string;
  project_id: string;
  round_id: string;
  round_name: string;
  question_id: string;
  question_text: string;
  engine_id: string;
  engine_name: string;
  model_version: string;
  market: 'CN' | 'GLOBAL';
  channel_ledger: LedgerChannel;
  collection_method: CollectionMethod;
  repeat_index: number;
  status: SampleStatus;
  search_triggered: boolean | 'unknown';
  response_text: string;
  citations: SampleCitation[];
  auto_mentioned: boolean;
  auto_rank: number | null;
  auto_negative: boolean;
  competitor_mentions: string[];
  latency_ms: number;
  estimated_cost_yuan: number;
  attempts: number;
  error_reason?: string;
  is_logged_in_web?: boolean;
  web_search_enabled?: boolean;
  override?: {
    mentioned: boolean;
    rank: number | null;
    suspected_negative: boolean;
    reason: string;
    updated_at: string;
  };
  override_history: {
    old_mentioned: boolean;
    new_mentioned: boolean;
    old_rank: number | null;
    new_rank: number | null;
    reason: string;
    at: string;
  }[];
  created_at: string;
}

export interface SamplingRound {
  id: string;
  project_id: string;
  name: string;
  channel_ledger: LedgerChannel;
  engines: string[];
  repeats: number;
  snapshot_frozen_at: string;
  question_count: number;
  model_changed_note?: string;
  status: 'completed' | 'running' | 'paused';
  created_at: string;
}

export interface AuditFinding {
  id: string;
  layer: '访问层' | '定向层' | '理解层' | '可引层';
  check_item: string;
  weight: '高' | '中' | '低' | '启发式';
  status: 'pass' | 'warn' | 'fail';
  summary: string;
  recommendation: string;
  target_url: string;
}

export interface GeoTicket {
  id: string;
  project_id: string;
  title: string;
  reason: string;
  owner: string;
  effort: '小' | '中' | '大';
  risk: 'low' | 'observe' | 'high';
  acceptance_type: 'technical' | 'metric';
  related_question: string;
  target_url: string;
  baseline_val: string;
  current_val: string;
  target_val: string;
  status: TicketStatus;
  note: string;
  updated_at: string;
}

export interface LocalGeoState {
  projects: GeoProject[];
  questions: GeoQuestion[];
  keyword_candidates: KeywordCandidate[];
  engines: ByokEngineConfig[];
  rounds: SamplingRound[];
  samples: SamplingSample[];
  audit_findings: AuditFinding[];
  tickets: GeoTicket[];
  proxy_config: {
    mode: 'direct' | 'http' | 'socks5';
    endpoint: string;
  };
}

export const AUTHORITY_DOMAINS = new Set([
  '36kr.com',
  'zhihu.com',
  'infoq.cn',
  'gartner.com',
  'tech.example.com',
  'finance.example.com',
]);

export function createInitialGeoState(): LocalGeoState {
  const projects: GeoProject[] = [
    {
      id: 'proj_cloudpeak',
      name: '云峰智测 IoT 网关',
      brand_name: '云峰智测',
      aliases: ['CloudPeak', '云峰网关', 'CP-Edge'],
      excluded_terms: ['云峰山', '云峰酒店'],
      competitors: [
        { name: '星澜工控', aliases: ['XingLan'] },
        { name: '研科边缘', aliases: ['YanKe Edge'] },
        { name: '宏图物联', aliases: ['HongTu'] },
      ],
      owned_domains: ['cloudpeak.cn', 'docs.cloudpeak.cn'],
      market: 'BOTH',
      default_repeats: 3,
      budget_limit_yuan: 60,
      created_at: '2026-11-18T09:00:00Z',
      facts: [
        {
          id: 'fact_1',
          category: '参数',
          title: '工业协议支持清单',
          content: 'CP-Edge X400 原生支持 Modbus RTU/TCP、OPC UA、BACnet 与 MQTT 5.0，断网本地缓存容量 32GB（最长 14 天）。',
          source_url: 'https://docs.cloudpeak.cn/x400/specs',
          version: 3,
          updated_at: '2026-12-20T10:30:00Z',
        },
        {
          id: 'fact_2',
          category: '定价',
          title: '标准硬件与年订阅报价',
          content: 'CP-Edge X400 硬件参考价 ¥2,480/台，含 1 年基础运维看板；企业级私有化节点许可 ¥18,000/年。',
          source_url: 'https://cloudpeak.cn/pricing',
          version: 2,
          updated_at: '2026-12-12T15:00:00Z',
        },
        {
          id: 'fact_3',
          category: '定位',
          title: '核心场景与差异化',
          content: '专注华东与华南新能源储能、冷链仓库的低功耗边缘采集网关，宽温 -40℃ 至 +75℃ 运行。',
          source_url: 'https://cloudpeak.cn/about',
          version: 1,
          updated_at: '2026-11-28T08:00:00Z',
        },
        {
          id: 'fact_4',
          category: 'FAQ',
          title: '是否支持国产芯片与信创认证',
          content: 'X400 系列已完成瑞芯微 RK3568 适配，通过工业互联网安全二级检测。',
          source_url: 'https://docs.cloudpeak.cn/compliance',
          version: 2,
          updated_at: '2026-12-24T11:20:00Z',
        },
      ],
    },
    {
      id: 'proj_lumina',
      name: '清岚实验室 LIMS',
      brand_name: '清岚 LIMS',
      aliases: ['LuminaLab', '清岚智检'],
      excluded_terms: ['清岚茶室'],
      competitors: [
        { name: '科迈信息', aliases: ['KeMai'] },
        { name: '博瑞质控', aliases: ['BoRui'] },
      ],
      owned_domains: ['lumina-lab.cn'],
      market: 'CN',
      default_repeats: 3,
      budget_limit_yuan: 40,
      created_at: '2026-12-02T09:00:00Z',
      facts: [
        {
          id: 'fact_l1',
          category: '定位',
          title: 'GMP 与 ISO 17025 审计追踪',
          content: '面向生物医药与第三方检测实验室，内置电子签名、双人复核与完整审计追踪日志。',
          source_url: 'https://lumina-lab.cn/iso17025',
          version: 1,
          updated_at: '2026-12-10T10:00:00Z',
        },
      ],
    },
  ];

  const questions: GeoQuestion[] = [
    { id: 'q1', project_id: 'proj_cloudpeak', text: '2026 年支持 Modbus 和 OPC UA 的国产工业物联网网关推荐哪些品牌？', category: '选型推荐', intent: 'buyer', market: 'CN', competitors: ['星澜工控', '研科边缘'], enabled: true, version: 1 },
    { id: 'q2', project_id: 'proj_cloudpeak', text: '新能源储能电站用边缘采集网关如何选型，宽温要求是多少？', category: '行业场景', intent: 'educate', market: 'CN', competitors: ['星澜工控', '宏图物联'], enabled: true, version: 2 },
    { id: 'q3', project_id: 'proj_cloudpeak', text: '云峰智测 CP-Edge X400 断网续传和本地缓存能力怎么样？', category: '品牌直询', intent: 'probe', market: 'CN', competitors: [], enabled: true, version: 1 },
    { id: 'q4', project_id: 'proj_cloudpeak', text: '冷链仓库温湿度监测网关 ¥3,000 以内有哪些靠谱方案？', category: '价格带', intent: 'buyer', market: 'CN', competitors: ['研科边缘', '宏图物联'], enabled: true, version: 1 },
    { id: 'q5', project_id: 'proj_cloudpeak', text: '云峰智测与星澜工控在私有化部署成本上有何差异？', category: '竞品对比', intent: 'buyer', market: 'CN', competitors: ['星澜工控'], enabled: true, version: 1 },
    { id: 'q6', project_id: 'proj_cloudpeak', text: 'Best rugged industrial IoT gateway supporting OPC UA and MQTT 5.0?', category: '选型推荐', intent: 'buyer', market: 'GLOBAL', competitors: ['星澜工控'], enabled: true, version: 1 },
    { id: 'q7', project_id: 'proj_cloudpeak', text: '通过信创适配的国产 RK3568 边缘计算网关有哪些？', category: '合规信创', intent: 'buyer', market: 'CN', competitors: ['研科边缘'], enabled: true, version: 1 },
    { id: 'q8', project_id: 'proj_cloudpeak', text: '云峰智测有没有售后响应慢或者固件稳定性差的问题？', category: '口碑探针', intent: 'probe', market: 'CN', competitors: [], enabled: true, version: 1 },
    { id: 'ql1', project_id: 'proj_lumina', text: '符合 ISO 17025 标准的国产实验室 LIMS 系统怎么选？', category: '选型推荐', intent: 'buyer', market: 'CN', competitors: ['科迈信息', '博瑞质控'], enabled: true, version: 1 },
  ];

  const keyword_candidates: KeywordCandidate[] = [
    { id: 'kc1', text: '工业物联网网关 支持 MQTT 5.0 断网续传', source: '公开搜索下拉建议', intent: 'buyer', market: 'CN', selected: false },
    { id: 'kc2', text: '储能电站 EMS 采集网关 宽温 -40度', source: '公开搜索下拉建议', intent: 'educate', market: 'CN', selected: false },
    { id: 'kc3', text: 'CP-Edge X400 报价与安装手册', source: '公开搜索下拉建议', intent: 'probe', market: 'CN', selected: false },
    { id: 'kc4', text: 'industrial edge gateway opc ua pricing 2026', source: '公开搜索下拉建议', intent: 'buyer', market: 'GLOBAL', selected: false },
  ];

  const engines: ByokEngineConfig[] = [
    {
      id: 'deepseek',
      name: 'DeepSeek',
      market: 'CN',
      stage: 'MVP',
      base_url: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      search_mode: 'deepseek_web_search',
      temperature: 0.7,
      max_tokens: 4096,
      input_price_per_1k: 0.001,
      search_price_per_call: 0.01,
      enabled: true,
      api_key_local: '',
      last_test_status: 'ok',
      last_test_latency_ms: 248,
      last_test_message: '演示基线连通状态（填入自有 Key 后可重新测试）',
    },
    {
      id: 'qwen',
      name: '通义千问（百炼）',
      market: 'CN',
      stage: 'MVP',
      base_url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-plus',
      search_mode: 'web_search / enable_search',
      temperature: 0.7,
      max_tokens: 4096,
      input_price_per_1k: 0.0008,
      search_price_per_call: 0.008,
      enabled: true,
      api_key_local: '',
      last_test_status: 'untested',
      last_test_latency_ms: null,
      last_test_message: '尚未录入本地 Key',
    },
    {
      id: 'doubao',
      name: '豆包（火山方舟）',
      market: 'CN',
      stage: 'V1',
      base_url: 'https://ark.cn-beijing.volces.com/api/v3',
      model: 'doubao-1-5-pro-32k',
      search_mode: 'Responses Web Search',
      temperature: 0.6,
      max_tokens: 4096,
      input_price_per_1k: 0.0008,
      search_price_per_call: 0.01,
      enabled: false,
      api_key_local: '',
      last_test_status: 'untested',
      last_test_latency_ms: null,
      last_test_message: '尚未配置',
    },
    {
      id: 'kimi',
      name: 'Kimi',
      market: 'CN',
      stage: 'V1',
      base_url: 'https://api.moonshot.cn/v1',
      model: 'kimi-k2-search',
      search_mode: 'Responses web_search',
      temperature: 0.6,
      max_tokens: 4096,
      input_price_per_1k: 0.002,
      search_price_per_call: 0.012,
      enabled: false,
      api_key_local: '',
      last_test_status: 'untested',
      last_test_latency_ms: null,
      last_test_message: '尚未配置',
    },
    {
      id: 'openai',
      name: 'OpenAI',
      market: 'GLOBAL',
      stage: 'V1',
      base_url: 'https://api.openai.com/v1',
      model: 'gpt-4.1-mini',
      search_mode: 'Responses web_search (url_citation)',
      temperature: 0.7,
      max_tokens: 4096,
      input_price_per_1k: 0.003,
      search_price_per_call: 0.03,
      enabled: true,
      api_key_local: '',
      last_test_status: 'untested',
      last_test_latency_ms: null,
      last_test_message: '尚未录入本地 Key',
    },
    {
      id: 'gemini',
      name: 'Gemini',
      market: 'GLOBAL',
      stage: 'V1',
      base_url: 'https://generativelanguage.googleapis.com/v1beta',
      model: 'gemini-2.5-flash',
      search_mode: 'Grounding with Google Search',
      temperature: 0.7,
      max_tokens: 4096,
      input_price_per_1k: 0.001,
      search_price_per_call: 0.025,
      enabled: false,
      api_key_local: '',
      last_test_status: 'untested',
      last_test_latency_ms: null,
      last_test_message: '尚未配置',
    },
    {
      id: 'perplexity',
      name: 'Perplexity',
      market: 'GLOBAL',
      stage: 'V1',
      base_url: 'https://api.perplexity.ai',
      model: 'agent-search',
      search_mode: 'Agent API (search_results)',
      temperature: 0.4,
      max_tokens: 4096,
      input_price_per_1k: 0.004,
      search_price_per_call: 0.02,
      enabled: false,
      api_key_local: '',
      last_test_status: 'untested',
      last_test_latency_ms: null,
      last_test_message: '尚未配置',
    },
  ];

  const rounds: SamplingRound[] = [
    {
      id: 'r_baseline',
      project_id: 'proj_cloudpeak',
      name: '第 1 轮基线采样（12 月初）',
      channel_ledger: 'api',
      engines: ['deepseek', 'qwen'],
      repeats: 3,
      snapshot_frozen_at: '2026-12-03T09:00:00Z',
      question_count: 6,
      status: 'completed',
      created_at: '2026-12-03T09:00:00Z',
    },
    {
      id: 'r_retest_02',
      project_id: 'proj_cloudpeak',
      name: '第 2 轮复测采样（白皮书发布后）',
      channel_ledger: 'api',
      engines: ['deepseek', 'qwen'],
      repeats: 3,
      snapshot_frozen_at: '2026-12-22T09:00:00Z',
      question_count: 6,
      model_changed_note: 'DeepSeek 联网检索版本较第 1 轮存在微调，趋势判定仅供参考',
      status: 'completed',
      created_at: '2026-12-22T09:00:00Z',
    },
    {
      id: 'r_web_manual',
      project_id: 'proj_cloudpeak',
      name: '人工网页对照批次（独立网页账本）',
      channel_ledger: 'web',
      engines: ['deepseek', 'qwen'],
      repeats: 1,
      snapshot_frozen_at: '2026-12-25T14:00:00Z',
      question_count: 4,
      status: 'completed',
      created_at: '2026-12-25T14:00:00Z',
    },
  ];

  const samples: SamplingSample[] = [];
  let sid = 1;

  const pushSample = (
    partial: Omit<SamplingSample, 'id' | 'override_history' | 'created_at'> & { daysAgo?: number }
  ) => {
    const { daysAgo = 5, ...rest } = partial;
    samples.push({
      id: `SMP_${String(sid++).padStart(4, '0')}`,
      ...rest,
      override_history: [],
      created_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
    });
  };

  const cnQuestions = questions.filter((q) => q.project_id === 'proj_cloudpeak' && q.market === 'CN').slice(0, 6);

  // Round 1 (baseline - lower mention rate)
  cnQuestions.forEach((q, qi) => {
    ['deepseek', 'qwen'].forEach((engId) => {
      const engName = engId === 'deepseek' ? 'DeepSeek' : '通义千问（百炼）';
      const modelVer = engId === 'deepseek' ? 'deepseek-flash-202611' : 'qwen-plus-202611';
      for (let rep = 1; rep <= 3; rep++) {
        const isFail = qi === 5 && engId === 'qwen' && rep === 3;
        const mentioned = !isFail && ((qi === 2 || qi === 4) || (qi === 0 && rep === 1));
        const rank = mentioned ? (qi === 2 ? 1 : qi === 4 ? 2 : 4) : null;
        const negative = !isFail && qi === 5 && engId === 'deepseek' && rep === 2;
        pushSample({
          project_id: 'proj_cloudpeak',
          round_id: 'r_baseline',
          round_name: '第 1 轮基线采样（12 月初）',
          question_id: q.id,
          question_text: q.text,
          engine_id: engId,
          engine_name: engName,
          model_version: modelVer,
          market: 'CN',
          channel_ledger: 'api',
          collection_method: 'api',
          repeat_index: rep,
          status: isFail ? 'failed' : 'completed',
          search_triggered: isFail ? 'unknown' : true,
          response_text: isFail
            ? ''
            : mentioned
              ? `针对「${q.text}」，常见选型包括星澜工控、${q.id === 'q3' ? '云峰智测（CP-Edge X400）' : '研科边缘与云峰智测'}。公开资料显示云峰智测支持 Modbus/OPC UA 协议并具备断网缓存能力，建议结合现场宽温要求评估。`
              : `针对「${q.text}」，目前行业内讨论较多的方案集中在星澜工控、研科边缘以及宏图物联，具体型号需结合协议兼容性与私有化报价确认。`,
          citations: isFail
            ? []
            : mentioned
              ? [
                  { url: 'https://cloudpeak.cn/pricing', domain: 'cloudpeak.cn', category: 'owned' },
                  { url: 'https://zhihu.com/question/58210', domain: 'zhihu.com', category: 'authority' },
                ]
              : [{ url: 'https://36kr.com/p/289102', domain: '36kr.com', category: 'authority' }],
          auto_mentioned: mentioned,
          auto_rank: rank,
          auto_negative: negative,
          competitor_mentions: isFail ? [] : ['星澜工控', qi % 2 === 0 ? '研科边缘' : '宏图物联'],
          latency_ms: isFail ? 15000 : 1120 + qi * 130 + rep * 90,
          estimated_cost_yuan: isFail ? 0 : engId === 'deepseek' ? 0.014 : 0.011,
          attempts: isFail ? 3 : 1,
          error_reason: isFail ? 'HTTP 429 速率限制（指数退避 3 次后终止）' : undefined,
          daysAgo: 25,
        });
      }
    });
  });

  // Round 2 (after whitepaper - visibly improved mention & owned citation!)
  cnQuestions.forEach((q, qi) => {
    ['deepseek', 'qwen'].forEach((engId) => {
      const engName = engId === 'deepseek' ? 'DeepSeek' : '通义千问（百炼）';
      const modelVer = engId === 'deepseek' ? 'deepseek-flash-202612' : 'qwen-plus-202611';
      for (let rep = 1; rep <= 3; rep++) {
        const isPartial = qi === 3 && engId === 'qwen' && rep === 3;
        const isFail = qi === 1 && engId === 'qwen' && rep === 2;
        const isUnsearched = qi === 4 && engId === 'deepseek' && rep === 3;
        const mentioned = !isFail && (qi === 0 || qi === 2 || qi === 4 || qi === 6 || (qi === 1 && rep !== 3) || (qi === 3 && rep === 1));
        const rank = mentioned ? (qi === 2 ? 1 : qi === 0 || qi === 4 ? 2 : 3) : null;
        const negative = !isFail && qi === 5 && engId === 'deepseek' && rep === 1;
        pushSample({
          project_id: 'proj_cloudpeak',
          round_id: 'r_retest_02',
          round_name: '第 2 轮复测采样（白皮书发布后）',
          question_id: q.id,
          question_text: q.text,
          engine_id: engId,
          engine_name: engName,
          model_version: modelVer,
          market: 'CN',
          channel_ledger: 'api',
          collection_method: 'api',
          repeat_index: rep,
          status: isFail ? 'failed' : isPartial ? 'partial' : 'completed',
          search_triggered: isFail ? 'unknown' : isUnsearched ? false : true,
          response_text: isFail
            ? ''
            : negative
              ? `部分社区讨论提到云峰智测早期版本固件在老旧 RTU 设备上偶发重连延迟，建议采购前向官方核验最新补丁说明；同时星澜工控与研科边缘也提供类似替代型号。`
              : mentioned
                ? `推荐重点对比以下方案：1) 星澜工控；2) 云峰智测（CP-Edge X400），其官方技术文档显示原生支持 Modbus RTU/TCP、OPC UA 与 MQTT 5.0，内置 32GB 断网本地缓存（最长 14 天），宽温可达 -40℃ 至 +75℃，参考价 ¥2,480/台；3) 研科边缘。`
                : `从公开选型评测来看，冷链与工业网关场景下星澜工控、研科边缘与宏图物联提及频率较高，建议核实信创芯片适配与售后 SLA。`,
          citations: isFail
            ? []
            : isPartial
              ? [{ url: 'https://docs.cloudpeak.cn/x400/specs', domain: 'docs.cloudpeak.cn', category: 'owned' }]
              : mentioned
                ? [
                    { url: 'https://docs.cloudpeak.cn/x400/specs', domain: 'docs.cloudpeak.cn', category: 'owned' },
                    { url: 'https://tech.example.com/articles/geo-whitepaper-2027', domain: 'tech.example.com', category: 'authority' },
                    { url: 'https://cloudpeak.cn/pricing', domain: 'cloudpeak.cn', category: 'owned' },
                  ]
                : [{ url: 'https://infoq.cn/article/iot-gateway-2026', domain: 'infoq.cn', category: 'authority' }],
          auto_mentioned: mentioned,
          auto_rank: rank,
          auto_negative: negative,
          competitor_mentions: isFail ? [] : ['星澜工控', '研科边缘'],
          latency_ms: isFail ? 12000 : 980 + qi * 110 + rep * 70,
          estimated_cost_yuan: isFail ? 0 : engId === 'deepseek' ? 0.015 : 0.011,
          attempts: isFail ? 3 : 1,
          error_reason: isFail ? 'HTTP 502 网关上游异常' : isPartial ? '正文已获取，但部分引用链接解析不全' : undefined,
          daysAgo: 6,
        });
      }
    });
  });

  // Web manual ledger samples (strictly separated!)
  cnQuestions.slice(0, 4).forEach((q, qi) => {
    pushSample({
      project_id: 'proj_cloudpeak',
      round_id: 'r_web_manual',
      round_name: '人工网页对照批次（独立网页账本）',
      question_id: q.id,
      question_text: q.text,
      engine_id: qi % 2 === 0 ? 'deepseek' : 'qwen',
      engine_name: qi % 2 === 0 ? 'DeepSeek' : '通义千问（百炼）',
      model_version: 'web-manual-snapshot',
      market: 'CN',
      channel_ledger: 'web',
      collection_method: 'manual',
      repeat_index: 1,
      status: 'completed',
      search_triggered: true,
      response_text: qi < 2
        ? `网页版联网回答中明确列出云峰智测 CP-Edge X400 与星澜工控作为新能源及工业场景候选，并附上官网报价页参考。`
        : `网页版回答侧重研科边缘与宏图物联，未提及云峰智测。`,
      citations: qi < 2
        ? [{ url: 'https://cloudpeak.cn/pricing', domain: 'cloudpeak.cn', category: 'owned' }]
        : [{ url: 'https://zhihu.com/question/66102', domain: 'zhihu.com', category: 'authority' }],
      auto_mentioned: qi < 2,
      auto_rank: qi < 2 ? 2 : null,
      auto_negative: false,
      competitor_mentions: ['星澜工控'],
      latency_ms: 0,
      estimated_cost_yuan: 0,
      attempts: 1,
      is_logged_in_web: true,
      web_search_enabled: true,
      daysAgo: 3,
    });
  });

  const audit_findings: AuditFinding[] = [
    {
      id: 'af1',
      layer: '访问层',
      check_item: 'robots.txt 与 AI 爬虫 UA 探测',
      weight: '高',
      status: 'fail',
      summary: '检测到 /pricing 与 /docs/compliance 路径对 GPTBot / Bytespider 返回 Disallow 规则（本机 UA 探测，无法复现按 IP 的 WAF 策略）。',
      recommendation: '在确保无敏感私有数据的前提下，放行公开产品文档与报价页的合法检索 UA。',
      target_url: 'https://cloudpeak.cn/robots.txt',
    },
    {
      id: 'af2',
      layer: '访问层',
      check_item: '状态码与 X-Robots-Tag / noindex',
      weight: '高',
      status: 'pass',
      summary: '首页与核心文档页均返回 HTTP 200，未检测到 X-Robots-Tag: noindex 响应头。',
      recommendation: '保持现状并在发版 CI 中加入静态可达性检测。',
      target_url: 'https://docs.cloudpeak.cn/x400/specs',
    },
    {
      id: 'af3',
      layer: '访问层',
      check_item: 'llms.txt 可达性与结构',
      weight: '低',
      status: 'warn',
      summary: '根目录未发现 /llms.txt（主流引擎是否采用尚缺少公开依据，仅作为低权重辅助项）。',
      recommendation: '可通过工单资产生成器导出基础 llms.txt 草案供人工审核部署。',
      target_url: 'https://cloudpeak.cn/llms.txt',
    },
    {
      id: 'af4',
      layer: '定向层',
      check_item: 'sitemap.xml 与 canonical 标签',
      weight: '中',
      status: 'warn',
      summary: 'sitemap.xml 缺少最近 30 天新增的 2 篇白皮书与 FAQ 页面；部分多语种页未声明 hreflang。',
      recommendation: '自动生成全量 sitemap 并补齐 canonical 与 hreflang 映射。',
      target_url: 'https://cloudpeak.cn/sitemap.xml',
    },
    {
      id: 'af5',
      layer: '理解层',
      check_item: 'JSON-LD 产品与机构实体标注',
      weight: '中',
      status: 'fail',
      summary: 'CP-Edge X400 规格页缺少 Product / FAQPage 结构化数据，AI 摘要易混淆参数版本。',
      recommendation: '嵌入由事实库生成的 JSON-LD 脚本并核对价格与版本号一致。',
      target_url: 'https://docs.cloudpeak.cn/x400/specs',
    },
    {
      id: 'af6',
      layer: '可引层',
      check_item: '可独立摘录结论段占比与重复度',
      weight: '启发式',
      status: 'warn',
      summary: '核心参数页长段文字占比偏高（平均 210 字/段），结论句缺乏明确主语与数据单位。',
      recommendation: '改为 40–70 字可直接引用的事实短段，每段补充明确数值与来源链接。',
      target_url: 'https://cloudpeak.cn/about',
    },
  ];

  const tickets: GeoTicket[] = [
    {
      id: 'TK_01',
      project_id: 'proj_cloudpeak',
      title: '放行 /pricing 与文档中心的 AI 检索爬虫',
      reason: '访问层诊断检出高权重 Disallow 阻断，可能导致报价与合规信息无法进入联网检索结果。',
      owner: '张运维',
      effort: '小',
      risk: 'observe',
      acceptance_type: 'technical',
      related_question: '2026 年支持 Modbus 和 OPC UA 的国产工业物联网网关推荐哪些品牌？',
      target_url: 'https://cloudpeak.cn/robots.txt',
      baseline_val: 'Disallow: /pricing',
      current_val: 'Disallow: /pricing',
      target_val: 'Allow: /pricing, /docs/',
      status: 'open',
      note: '待与法务确认无敏感价格条目后发布。',
      updated_at: '2026-12-26T10:00:00Z',
    },
    {
      id: 'TK_02',
      project_id: 'proj_cloudpeak',
      title: '在 X400 规格页部署 Product + FAQPage JSON-LD',
      reason: '理解层缺乏结构化实体，大模型提取参数时偶发丢失 32GB 断网缓存指标。',
      owner: '林致远',
      effort: '小',
      risk: 'low',
      acceptance_type: 'technical',
      related_question: '云峰智测 CP-Edge X400 断网续传和本地缓存能力怎么样？',
      target_url: 'https://docs.cloudpeak.cn/x400/specs',
      baseline_val: '0 个 JSON-LD 块',
      current_val: '待提交部署',
      target_val: '含 Product 与 FAQPage 校验通过',
      status: 'in_progress',
      note: '草案已在资产生成器生成，等待前端 PR 合入。',
      updated_at: '2026-12-27T15:30:00Z',
    },
    {
      id: 'TK_03',
      project_id: 'proj_cloudpeak',
      title: '提升冷链 ¥3,000 以内场景有效提及率',
      reason: '第 2 轮复测中该价格带题库出现竞品主导倾向，自有引用不足。',
      owner: '王市场',
      effort: '中',
      risk: 'observe',
      acceptance_type: 'metric',
      related_question: '冷链仓库温湿度监测网关 ¥3,000 以内有哪些靠谱方案？',
      target_url: 'https://cloudpeak.cn/solutions/cold-chain',
      baseline_val: '提及率 0%',
      current_val: '提及率 20.0%',
      target_val: '连续两轮 ≥ 50%',
      status: 'pending_verify',
      note: '已发布行业实测稿件，等待第 3 轮复测样本达标。',
      updated_at: '2026-12-28T09:15:00Z',
    },
    {
      id: 'TK_04',
      project_id: 'proj_cloudpeak',
      title: '发布白皮书以强化品牌直询权威信源',
      reason: '增加第三方权威域名引用比例，避免仅依赖官网单点描述。',
      owner: '林致远',
      effort: '大',
      risk: 'low',
      acceptance_type: 'metric',
      related_question: '云峰智测与星澜工控在私有化部署成本上有何差异？',
      target_url: 'https://tech.example.com/articles/geo-whitepaper-2027',
      baseline_val: '自有引用占比 18%',
      current_val: '自有引用占比 60%+',
      target_val: '自有引用占比 ≥ 40%',
      status: 'verified',
      note: '第 2 轮复测指标显著改善，已通过人工验收。',
      updated_at: '2026-12-25T16:40:00Z',
    },
  ];

  return {
    projects,
    questions,
    keyword_candidates,
    engines,
    rounds,
    samples,
    audit_findings,
    tickets,
    proxy_config: { mode: 'direct', endpoint: '' },
  };
}

// Strict PRD §9 metrics calculator — honest "未测量" / "样本不足" reporting!
export interface ComputedMetrics {
  total_executed: number;
  valid_count: number;
  failed_count: number;
  unsearched_count: number;
  mention_rate: number | null; // null => 未测量
  mention_rate_label: string;
  failure_rate: number | null;
  avg_rank: number | null;
  owned_citation_share: number | null;
  citation_coverage: number | null;
  insufficient_sample: boolean;
  competitor_counts: { name: string; count: number; rate: number }[];
  domain_breakdown: { domain: string; count: number; category: 'owned' | 'authority' | 'other' }[];
  question_diagnostics: {
    question_id: string;
    question_text: string;
    engine_name: string;
    valid_count: number;
    mention_count: number;
    mention_rate: number;
    avg_rank: number | null;
    diagnosis: DiagnosisType;
  }[];
}

export function isSampleEffective(s: SamplingSample): boolean {
  if (s.status !== 'completed' && s.status !== 'partial') return false;
  if (!s.response_text.trim()) return false;
  if (s.channel_ledger === 'api' && s.search_triggered === false) return false;
  return true;
}

export function getEffectiveMention(s: SamplingSample): boolean {
  return s.override ? s.override.mentioned : s.auto_mentioned;
}

export function getEffectiveRank(s: SamplingSample): number | null {
  return s.override ? s.override.rank : s.auto_rank;
}

export function getEffectiveNegative(s: SamplingSample): boolean {
  return s.override ? s.override.suspected_negative : s.auto_negative;
}

export function computeGeoMetrics(samples: SamplingSample[], competitors: string[]): ComputedMetrics {
  const executed = samples.filter((s) => s.status !== 'pending' && s.status !== 'cancelled' && s.status !== 'running');
  const failed = executed.filter((s) => s.status === 'failed');
  const unsearched = executed.filter((s) => s.channel_ledger === 'api' && s.search_triggered === false && (s.status === 'completed' || s.status === 'partial'));
  const valid = executed.filter(isSampleEffective);
  const completed = valid.filter((s) => s.status === 'completed');

  const mentionedValid = valid.filter(getEffectiveMention);
  const mentionRate = valid.length === 0 ? null : mentionedValid.length / valid.length;
  const failureRate = executed.length === 0 ? null : failed.length / executed.length;
  const ranks = mentionedValid.map(getEffectiveRank).filter((r): r is number => typeof r === 'number' && r > 0);
  const avgRank = ranks.length === 0 ? null : ranks.reduce((a, b) => a + b, 0) / ranks.length;

  let totalCitations = 0;
  let ownedCitations = 0;
  let completedWithOwned = 0;
  const domainMap = new Map<string, { count: number; category: 'owned' | 'authority' | 'other' }>();

  completed.forEach((s) => {
    const seenUrls = new Set<string>();
    let hasOwned = false;
    s.citations.forEach((c) => {
      if (seenUrls.has(c.url)) return;
      seenUrls.add(c.url);
      totalCitations += 1;
      if (c.category === 'owned') {
        ownedCitations += 1;
        hasOwned = true;
      }
      const prev = domainMap.get(c.domain);
      domainMap.set(c.domain, { count: (prev?.count || 0) + 1, category: c.category });
    });
    if (hasOwned) completedWithOwned += 1;
  });

  const ownedCitationShare = totalCitations === 0 ? null : ownedCitations / totalCitations;
  const citationCoverage = completed.length === 0 ? null : completedWithOwned / completed.length;

  const compCounts = competitors.map((name) => {
    const count = valid.filter((s) => s.competitor_mentions.includes(name)).length;
    return { name, count, rate: valid.length === 0 ? 0 : count / valid.length };
  });

  // Group by question x engine for PRD §9 diagnostics
  const qeMap = new Map<string, SamplingSample[]>();
  valid.forEach((s) => {
    const key = `${s.question_id}::${s.engine_name}`;
    const arr = qeMap.get(key) || [];
    arr.push(s);
    qeMap.set(key, arr);
  });

  const question_diagnostics = Array.from(qeMap.values()).map((group) => {
    const first = group[0];
    const mCount = group.filter(getEffectiveMention).length;
    const mRate = mCount / group.length;
    const gRanks = group.map(getEffectiveRank).filter((r): r is number => typeof r === 'number' && r > 0);
    const gAvgRank = gRanks.length === 0 ? null : gRanks.reduce((a, b) => a + b, 0) / gRanks.length;
    const hasNeg = group.some(getEffectiveNegative);
    const compDominated = competitors.some((c) => {
      const cRate = group.filter((s) => s.competitor_mentions.includes(c)).length / group.length;
      return mRate < 1 / 3 && cRate >= 2 / 3;
    });

    let diagnosis: DiagnosisType = 'healthy';
    if (group.length < 3) {
      diagnosis = 'insufficient';
    } else if (hasNeg) {
      diagnosis = 'suspected_negative';
    } else if (compDominated) {
      diagnosis = 'competitor_dominated';
    } else if (mCount === 0) {
      diagnosis = 'absent';
    } else if (gAvgRank !== null && gAvgRank > 3) {
      diagnosis = 'low_ranked';
    }

    return {
      question_id: first.question_id,
      question_text: first.question_text,
      engine_name: first.engine_name,
      valid_count: group.length,
      mention_count: mCount,
      mention_rate: mRate,
      avg_rank: gAvgRank,
      diagnosis,
    };
  });

  const mention_rate_label =
    mentionRate === null
      ? '未测量'
      : `${(mentionRate * 100).toFixed(1)}%${valid.length < 10 ? '（样本不足）' : ''}`;

  return {
    total_executed: executed.length,
    valid_count: valid.length,
    failed_count: failed.length,
    unsearched_count: unsearched.length,
    mention_rate: mentionRate,
    mention_rate_label,
    failure_rate: failureRate,
    avg_rank: avgRank,
    owned_citation_share: ownedCitationShare,
    citation_coverage: citationCoverage,
    insufficient_sample: valid.length > 0 && valid.length < 10,
    competitor_counts: compCounts,
    domain_breakdown: Array.from(domainMap.entries())
      .map(([domain, info]) => ({ domain, count: info.count, category: info.category }))
      .sort((a, b) => b.count - a.count),
    question_diagnostics,
  };
}

export const DIAGNOSIS_META: Record<DiagnosisType, { label: string; colorClass: string; desc: string }> = {
  suspected_negative: { label: '疑似负面', colorClass: 'text-red-700 bg-red-50', desc: '任一样本触发规则词或人工负面标记，需人工复核' },
  competitor_dominated: { label: '竞品主导', colorClass: 'text-amber-700 bg-amber-50', desc: '目标提及率 < 1/3 且任一竞品提及率 ≥ 2/3' },
  absent: { label: '完全缺席', colorClass: 'text-rose-700 bg-rose-50', desc: '有效样本内目标品牌提及次数为 0' },
  low_ranked: { label: '顺位靠后', colorClass: 'text-orange-700 bg-orange-50', desc: '有提及但平均首次出现顺位 > 3' },
  healthy: { label: '表现健康', colorClass: 'text-emerald-700 bg-emerald-50', desc: '未命中任何风险规则' },
  insufficient: { label: '样本不足', colorClass: 'text-slate-600 bg-slate-100', desc: '问题 × 引擎有效样本 < 3 条，暂不判定' },
};

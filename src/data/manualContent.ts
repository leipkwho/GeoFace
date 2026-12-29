export interface ManualSection {
  id: string;
  audience: 'desktop' | 'admin' | 'shared';
  chapter: string;
  title: string;
  summary: string;
  steps: { heading: string; body: string }[];
  tip?: string;
}

export const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'quickstart',
    audience: 'shared',
    chapter: '第一章 · 快速上手',
    title: '系统入口与职责边界',
    summary: 'GeoFace SaaS 由桌面客户端与独立云端管理后台两部分组成，两类入口严格隔离。',
    steps: [
      {
        heading: '桌面客户端（普通用户 / 品牌顾问）',
        body: '点击顶部「桌面客户端」进入。首次体验可直接点击「以预置演示顾问进入」，也可自行注册新邮箱账号。无网络时可点击「离线查看本地缓存」浏览和纠偏既有 GEO 数据。',
      },
      ...(import.meta.env.VITE_DESKTOP_ONLY === 'true'
        ? []
        : [
            {
              heading: '独立管理后台（唯一平台管理员）',
              body: '点击顶部「独立管理后台」进入。首次运行若未预设环境变量口令，界面会引导完成唯一管理员密码认领与 TOTP 双因子二维码绑定，认领完成后初始化入口自动锁定。',
            },
          ]),
      {
        heading: '费用与数据分离原则',
        body: '大模型采样费用由用户与引擎服务商直接结算（BYOK，Key 仅存本地）；平台余额仅用于 SaaS 订阅续费与软文发布服务。',
      },
    ],
    tip:
      import.meta.env.VITE_DESKTOP_ONLY === 'true'
        ? '您可通过顶部「新手向导」按步骤完成上手；平台级参数由管理员在云端后台统一维护。'
        : '后台参数（如 Goodimg Token、微信/支付宝商户信息、协议价表与默认试用天数）均可稍后统一在独立管理后台配置，不影响当前客户端上手体验。',
  },
  {
    id: 'desktop-byok',
    audience: 'desktop',
    chapter: '第二章 · 桌面客户端指南',
    title: '1. 配置引擎与大模型 Key（BYOK）',
    summary: '在「引擎配置 (BYOK)」页录入您自己的 API Key 与单价参数，用于采样费用预估与本地直连请求。',
    steps: [
      {
        heading: '选择启用引擎',
        body: 'MVP 推荐优先启用 DeepSeek 与通义千问（百炼）；如需监测海外引擎可按需开启 OpenAI、Gemini 或 Perplexity。',
      },
      {
        heading: '填写 Base URL、模型名与 API Key',
        body: '默认已预填常用地址与模型名。输入 Key 后点击眼睛图标可临时核对，Key 仅保存于本机客户端，永不上传至云端服务器。',
      },
      {
        heading: '录入单价并测试连接',
        body: '填写输入单价（¥/1K）与搜索单价（¥/次），点击「测试连接」确认状态可用后再发起大批量采样。',
      },
    ],
  },
  {
    id: 'desktop-project',
    audience: 'desktop',
    chapter: '第二章 · 桌面客户端指南',
    title: '2. 维护项目与品牌事实库',
    summary: '事实库是后续生成 llms.txt、JSON-LD 与 FAQ 草案的唯一事实来源，建议优先完善。',
    steps: [
      {
        heading: '创建或切换项目',
        body: '在「项目与事实库」左侧可新建本地项目，或通过顶部下拉框快速切换监测项目。点击「导出归档」可导出脱敏 JSON 包（不含任何 API Key）。',
      },
      {
        heading: '录入核心事实条目',
        body: '按参数、定价、定位、对比口径、FAQ、信源分类逐条录入准确内容与官方来源 URL，每条自动保留版本号与更新时间。',
      },
      {
        heading: '核对预算熔断上限',
        body: '项目中的 BYOK 单轮预算上限仅用于限制引擎直连采样费用，与云端平台余额互相独立。',
      },
    ],
  },
  {
    id: 'desktop-sampling',
    audience: 'desktop',
    chapter: '第二章 · 桌面客户端指南',
    title: '3. 题库扩词与双账本采样',
    summary: '通过「题库与扩词」维护监测问题，在「采样中心」分账执行 API 批量采样与网页人工导入。',
    steps: [
      {
        heading: '导入题目与审核扩词',
        body: '支持手工新增或上传 CSV 批量导入；底部的下拉扩词候选须人工勾选后才可入库，避免无效噪音词污染基线。',
      },
      {
        heading: '发起 API 账本采样',
        body: '选择目标引擎与每题重复次数（1–10 次），确认预计任务数与 BYOK 预估费用未超出熔断上限后点击「启动采样轮次」。可勾选「注入模拟异常样本」验证失败样本不进入提及率分母。',
      },
      {
        heading: '人工导入网页样本',
        body: '如需对照网页版或 App 回答，可在右侧表单粘贴正文并标注是否登录、是否开启联网。导入记录强制归入独立「网页账本」，绝不与 API 账本混算得分。',
      },
    ],
  },
  {
    id: 'desktop-override',
    audience: 'desktop',
    chapter: '第二章 · 桌面客户端指南',
    title: '4. 样本纠偏、指标与四层诊断',
    summary: '人工纠偏值优先级高于自动解析值，保存后即时重算全部指标并保留审计留痕。',
    steps: [
      {
        heading: '双栏纠偏操作',
        body: '在「样本与纠偏」左侧筛选并选中样本，右侧核对原文与引用列表后修改是否提及、首次出现顺位与疑似负面标记，填写纠偏原因后点击「保存并重算」。原始回答始终只读不可篡改。',
      },
      {
        heading: '查看诚实指标口径',
        body: '在「概览分析」切换 API / 网页账本查看 ECharts 趋势图、竞品对比柱状图与引用域名占比。当有效样本为 0 时显示「未测量」，少于 10 条时明确标注「样本不足」。',
      },
      {
        heading: '四层诊断与工单闭环',
        body: '前往「四层诊断」查看访问层、定向层、理解层与可引层检测项，点击「转为优化工单」即可在「工单与资产」中跟踪状态流转并一键复制 llms.txt、JSON-LD 或 FAQ 草案。',
      },
      {
        heading: '导出交付报告',
        body: '在「报告导出」勾选脱敏选项并选择账本口径，可一键下载 CSV 明细、Markdown 报告或可打印 HTML 报告。',
      },
    ],
  },
  {
    id: 'desktop-cloud',
    audience: 'desktop',
    chapter: '第二章 · 桌面客户端指南',
    title: '5. 平台余额、订阅、软文与发票',
    summary: '所有商业操作均需联网走云端权威账本；断网时切换「离线只读」仅展示上次同步缓存。',
    steps: [
      {
        heading: '余额充值与幂等回调演示',
        body: '在「云端服务 → 余额充值」选择档位（或 ¥1.00 实测）生成预下单，随后可点击「模拟支付回调到账」以及「重放回调测试幂等」验证余额不会双增。',
      },
      {
        heading: '手动续费订阅',
        body: '在「订阅续费」选择月/季/年套餐扣余额续费。若余额不足，云端会返回 40201 错误码并自动引导至充值页，不会写入无效订阅。',
      },
      {
        heading: '软文服务与开票/退款申请',
        body: '软文下单仅显示客户价并扣平台余额，完成后可在订单中查看回填的发布链接。电子发票仅支持基于已支付的充值单发起申请；如需原路退回已开票充值单，须等管理员完成发票红冲。',
      },
    ],
  },
  ...(import.meta.env.VITE_DESKTOP_ONLY === 'true'
    ? []
    : [
        {
          id: 'admin-setup',
          audience: 'admin' as const,
          chapter: '第三章 · 独立管理后台指南',
          title: '6. 后台初始化、多租户与渠道配置',
          summary: '平台运营参数可随时在管理后台统一录入与调整，实时生效并自动记入全局审计。',
          steps: [
            {
              heading: '首次安全认领与 TOTP 登录',
              body: '第一次访问「独立管理后台」时设置管理员邮箱与密码（≥8 位），保存弹出的二维码与 Base32 密钥。后续登录需同时输入密码与 6 位 TOTP 动态码。',
            },
            {
              heading: '切换独立租户数据库',
              body: '顶部右侧下拉框可在 geoface_tenant_001 与 geoface_tenant_002 等隔离库之间切换，分别查看各库的总余额、守恒差值（diff_cents=0）、营收与毛利。',
            },
            {
              heading: '统一配置 Goodimg 与全局参数',
              body: '在「Goodimg 渠道」录入平台级 Token（加密托管、掩码显示，留空保存不覆盖原值）并点击「测试连接 /api/v1/me」。在「系统配置」可随时调整默认试用天数、充值上下限、最低客户端版本与公告文案。',
            },
          ],
        },
        {
          id: 'admin-finance',
          audience: 'admin' as const,
          chapter: '第三章 · 独立管理后台指南',
          title: '7. 调账、发票红冲与退款审批',
          summary: '所有资金敏感操作均要求二次确认，并严格执行防差错硬约束。',
          steps: [
            {
              heading: '用户启停、强退与双重校验调账',
              body: '在「用户与余额」可搜索用户、强制下线（递增 token_version）或发起调账。调账时必须填写原因并输入 CONFIRM 二次确认，分录实时写入不可变账本。',
            },
            {
              heading: '电子发票开具与红冲',
              body: '在「发票处理」审核用户开票申请，填入真实电子发票号确认开具；后续如需原路退款，须在此填入红冲凭证号执行红冲。',
            },
            {
              heading: '退款审批硬拦截与人工处理队列',
              body: '在「退款管理」中，若充值单关联发票仍为 issued 且未红冲，系统会强制返回 40901 拦截；若勾选「模拟原路退款失败」，退款单将转入 manual_required 人工队列且绝不自动冲正。',
            },
            {
              heading: '软文交付与双价格毛利',
              body: '在「软文交付」查看每笔订单的客户价、协议价与自动核算的毛利，审核通过后回填合法 http/https 发布链接即可交付完成。',
            },
          ],
        },
      ]),
  {
    id: 'faq',
    audience: 'shared',
    chapter: '第四章 · 常见问题',
    title: '常见排查与验收核对',
    summary: '快速解答使用与演示过程中最常遇到的 4 个问题。',
    steps: [
      {
        heading: '为什么桌面端看不到协议价、利润和 Goodimg Token？',
        body: '这是产品的核心安全硬边界。服务端对用户接口做了严格白名单投影，协议价、毛利与平台 Token 仅在独立管理后台可见。',
      },
      {
        heading: '为什么点击「以预置演示顾问进入」无需输入密码？',
        body: '为避免源码中硬编码密码，预置演示账号采用安全的无口令演示会话接口登录；您也可以自行注册任意新邮箱并设置个人密码。',
      },
      {
        heading: '刷新页面后，本地项目和云端账本数据会丢失吗？',
        body: '不会。桌面端本地 GEO 数据持久化在浏览器本地存储，云端管理库与多租户账本持久化在服务端本地数据文件中，刷新或重启后依然保留。',
      },
      {
        heading: '需要把 API 文档和建表 SQL 给研发团队怎么办？',
        body: '点击顶部「API 文档」可一键导出 OpenAPI 3.1 JSON 与 Markdown 文档；点击「数据库设计」可一键下载全量 PostgreSQL 与 SQLite DDL 脚本。',
      },
    ],
  },
];

export function generateManualMarkdown(audience: 'all' | 'desktop' = 'all'): string {
  const list =
    audience === 'desktop'
      ? MANUAL_SECTIONS.filter((s) => s.audience === 'desktop' || s.id === 'faq' || s.id === 'quickstart')
      : MANUAL_SECTIONS;

  const lines: string[] = [
    audience === 'desktop' ? '# GeoFace 桌面客户端使用手册（v1.0）' : '# GeoFace SaaS 全平台操作手册（v1.0）',
    '',
    '> 适用于品牌 GEO 顾问与平台唯一管理员的日常实施、配置与验收操作指南。',
    '',
  ];

  list.forEach((sec) => {
    lines.push(`## ${sec.chapter} — ${sec.title}`, '', sec.summary, '');
    sec.steps.forEach((st, idx) => {
      lines.push(`### ${idx + 1}. ${st.heading}`, st.body, '');
    });
    if (sec.tip) {
      lines.push(`> 提示：${sec.tip}`, '');
    }
  });

  return lines.join('\n');
}

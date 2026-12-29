export interface ApiEndpointDoc {
  id: string;
  group: '健康与元数据' | '用户认证与设备' | '权益与钱包账本' | '充值与支付回调' | '订阅与套餐' | '软文与外部履约' | '发票与退款' | '管理后台接口';
  method: 'GET' | 'POST' | 'PUT';
  path: string;
  auth: '公开' | 'Bearer 用户令牌' | '官方回调验签' | '管理员会话 + TOTP';
  idempotent?: boolean;
  summary: string;
  description: string;
  headers?: { name: string; value: string; required: boolean; note: string }[];
  requestExample?: string;
  responseExample: string;
  tryable?: boolean;
  defaultTryPath?: string;
}

export const ERROR_CODES = [
  { code: 0, http: 200, name: 'OK', desc: '请求成功' },
  { code: 40001, http: 400, name: 'INVALID_PARAM', desc: '参数缺失、格式非法、金额非整数分或 published_url 非 http/https' },
  { code: 40101, http: 401, name: 'UNAUTHORIZED', desc: '未提供令牌或凭据/TOTP 校验失败' },
  { code: 40102, http: 401, name: 'TOKEN_EXPIRED', desc: '令牌失效、过期或被管理员强制下线（token_version 递增）' },
  { code: 40201, http: 402, name: 'INSUFFICIENT_BALANCE', desc: '平台余额不足，未写入订阅或软文订单，客户端引导充值' },
  { code: 40301, http: 403, name: 'FORBIDDEN', desc: '账号停用、越权访问管理接口或跨租户访问' },
  { code: 40901, http: 409, name: 'CONFLICT_OR_IDEMPOTENT', desc: '幂等冲突、设备指纹重领试用、或已开票未红冲拦截原路退款' },
  { code: 42901, http: 429, name: 'RATE_LIMITED', desc: '触发限流保护' },
  { code: 50001, http: 500, name: 'INTERNAL_ERROR', desc: '服务端内部异常（敏感信息已脱敏）' },
];

export const API_ENDPOINTS: ApiEndpointDoc[] = [
  {
    id: 'healthz',
    group: '健康与元数据',
    method: 'GET',
    path: '/healthz',
    auth: '公开',
    summary: '服务存活与多租户账本守恒探针',
    description: '返回云端服务健康状态与所有独立租户库账本守恒聚合状态，供 Nginx / 监控系统巡检。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { status: 'ok', service: 'geoface-saas-cloud', version: '1.0.0', tenants_online: 2, all_ledgers_balanced: true },
      request_id: 'req_a1b2c3d4e5f6',
    }, null, 2),
    tryable: true,
    defaultTryPath: '/healthz',
  },
  {
    id: 'client_meta',
    group: '健康与元数据',
    method: 'GET',
    path: '/v1/client/meta',
    auth: '公开',
    summary: '客户端启动元数据',
    description: '返回最低客户端版本、公告内容、默认试用天数与动态充值档位（单位：分）。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: {
        min_client_version: '1.0.0',
        announcement: 'GeoFace SaaS v1.0 正式运行',
        trial_days: 30,
        topup_tiers_cents: [200000, 500000, 1000000],
        topup_min_cents: 100,
        topup_max_cents: 5000000,
      },
      request_id: 'req_meta01',
    }, null, 2),
    tryable: true,
    defaultTryPath: '/v1/client/meta',
  },
  {
    id: 'auth_register',
    group: '用户认证与设备',
    method: 'POST',
    path: '/v1/auth/register',
    auth: '公开',
    summary: '注册新普通用户账号',
    description: '使用 scrypt 哈希口令并初始化 0 余额钱包账户；同时支持绑定首个桌面设备。',
    requestExample: JSON.stringify({
      account: 'advisor@example.com',
      password: 'your-strong-password',
      display_name: '品牌顾问',
      install_id: 'inst_win11_demo01',
      fingerprint_hash: '64位hex设备指纹哈希',
      client_version: '1.0.0',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { access_token: 'eyJ...', token_type: 'Bearer', expires_in: 43200 },
      request_id: 'req_reg01',
    }, null, 2),
  },
  {
    id: 'auth_login',
    group: '用户认证与设备',
    method: 'POST',
    path: '/v1/auth/login',
    auth: '公开',
    summary: '普通用户登录换取 Bearer 令牌',
    description: '签发 aud=user 独立受众令牌，与管理员会话严格隔离。',
    requestExample: JSON.stringify({
      account: 'advisor@example.com',
      password: 'your-strong-password',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { access_token: 'eyJ...', token_type: 'Bearer', expires_in: 43200 },
      request_id: 'req_login01',
    }, null, 2),
  },
  {
    id: 'auth_refresh',
    group: '用户认证与设备',
    method: 'POST',
    path: '/v1/auth/refresh',
    auth: 'Bearer 用户令牌',
    summary: '刷新用户访问令牌',
    description: '校验当前 token_version 未被强制下线后签发新令牌。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { access_token: 'eyJ...', token_type: 'Bearer', expires_in: 43200 },
      request_id: 'req_ref01',
    }, null, 2),
  },
  {
    id: 'device_register',
    group: '用户认证与设备',
    method: 'POST',
    path: '/v1/devices/register',
    auth: 'Bearer 用户令牌',
    summary: '上报与绑定桌面设备指纹',
    description: '单设备单用户约束；如设备已被其他账号绑定则返回 40901。',
    requestExample: JSON.stringify({
      install_id: 'inst_cp_win11_9a1f',
      fingerprint_hash: 'a1b2c3...',
      device_name: 'CP-WIN11-MAIN',
      os_info: 'Windows 11 Pro 24H2',
      client_version: '1.0.0',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { install_id: 'inst_cp_win11_9a1f', status: 'active' },
      request_id: 'req_dev01',
    }, null, 2),
  },
  {
    id: 'trial_activate',
    group: '用户认证与设备',
    method: 'POST',
    path: '/v1/trials/activate',
    auth: 'Bearer 用户令牌',
    summary: '激活免费试用或转人工审批',
    description: '通过 trial_grants.fingerprint_hash UNIQUE 防并发重领；换机场景自动进入 pending_review。',
    requestExample: JSON.stringify({
      fingerprint_hash: '64位hex新设备指纹',
      reason: '新设备首次绑定申请试用',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { days: 30, status: 'active', expires_at: '2027-01-28T10:00:00Z' },
      request_id: 'req_tri01',
    }, null, 2),
  },
  {
    id: 'entitlements',
    group: '权益与钱包账本',
    method: 'GET',
    path: '/v1/account/entitlements',
    auth: 'Bearer 用户令牌',
    summary: '获取授权权益与余额摘要（唯一真源）',
    description: '综合有效 subscriptions 与 trial_grants 判定授权状态；客户端仅作本地只读缓存展示。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: {
        entitlement_active: true,
        source: 'subscription',
        plan_name: '季套餐',
        expires_at: '2027-03-11T23:59:59Z',
        balance_cents: 458000,
        synced_at: '2026-12-29T10:00:00Z',
      },
      request_id: 'req_ent01',
    }, null, 2),
    tryable: true,
    defaultTryPath: '/v1/account/entitlements',
  },
  {
    id: 'wallet_get',
    group: '权益与钱包账本',
    method: 'GET',
    path: '/v1/wallet',
    auth: 'Bearer 用户令牌',
    summary: '查询平台钱包余额',
    description: '返回 BIGINT 分单位余额与乐观锁版本号，带 synced_at 时间戳。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { balance_cents: 458000, version: 4, synced_at: '2026-12-29T10:00:00Z' },
      request_id: 'req_wal01',
    }, null, 2),
    tryable: true,
    defaultTryPath: '/v1/wallet',
  },
  {
    id: 'wallet_ledger',
    group: '权益与钱包账本',
    method: 'GET',
    path: '/v1/wallet/ledger',
    auth: 'Bearer 用户令牌',
    summary: '查询本人不可变钱包账本流水',
    description: '支持 ?entry_type=topup|subscription_charge|service_charge|refund_credit|refund_debit|admin_adjust 过滤。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { items: [{ id: 1, entry_type: 'topup', amount_cents: 500000, balance_after_cents: 500000 }] },
      request_id: 'req_led01',
    }, null, 2),
    tryable: true,
    defaultTryPath: '/v1/wallet/ledger',
  },
  {
    id: 'topups_create',
    group: '充值与支付回调',
    method: 'POST',
    path: '/v1/topups',
    auth: 'Bearer 用户令牌',
    idempotent: true,
    summary: '发起微信 Native / 支付宝当面付充值预下单',
    description: '校验动态充值上下限，返回扫码支付链接 code_url，状态为 pending。',
    headers: [{ name: 'Idempotency-Key', value: 'tp:20261229:uuid', required: true, note: '防重复下单' }],
    requestExample: JSON.stringify({ channel: 'wechat', amount_cents: 200000 }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { order_no: 'TP20261229AB12CD', channel: 'wechat', amount_cents: 200000, status: 'pending', code_url: 'weixin://wxpay/bizpayurl?pr=TP20261229AB12CD' },
      request_id: 'req_tp01',
    }, null, 2),
  },
  {
    id: 'webhook_pay',
    group: '充值与支付回调',
    method: 'POST',
    path: '/v1/webhooks/:channel',
    auth: '官方回调验签',
    idempotent: true,
    summary: '微信/支付宝异步通知回调（幂等入账）',
    description: '按 (channel, notification_id) 幂等去重并核对金额；写入不可变账本 topup 分录。重放返回 idempotent_replayed=true，余额不双增。',
    requestExample: JSON.stringify({
      order_no: 'TP20261229AB12CD',
      provider_trade_no: 'WX420000999999',
      notification_id: 'notif_wx_001',
      amount_cents: 200000,
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { idempotent_replayed: false, order_no: 'TP20261229AB12CD', status: 'paid' },
      request_id: 'req_wh01',
    }, null, 2),
  },
  {
    id: 'sub_plans',
    group: '订阅与套餐',
    method: 'GET',
    path: '/v1/subscription-plans',
    auth: 'Bearer 用户令牌',
    summary: '获取当前在售订阅套餐报价',
    description: '返回月/季/年套餐价格（分）与有效天数。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { items: [{ code: 'sub_monthly', name: '月套餐', price_cents: 1000, duration_days: 30 }] },
      request_id: 'req_sp01',
    }, null, 2),
    tryable: true,
    defaultTryPath: '/v1/subscription-plans',
  },
  {
    id: 'sub_renew',
    group: '订阅与套餐',
    method: 'POST',
    path: '/v1/subscriptions/renew',
    auth: 'Bearer 用户令牌',
    idempotent: true,
    summary: '扣平台余额手动续费订阅',
    description: '同一事务内扣款、写账本、顺延有效期；余额不足返回 HTTP 402 / code 40201，不写订阅。',
    headers: [{ name: 'Idempotency-Key', value: 'sub:20261229:uuid', required: true, note: '必填幂等键' }],
    requestExample: JSON.stringify({ plan_code: 'sub_quarterly' }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { subscription: { sub_no: 'SUB20261229X1', plan_name: '季套餐', expires_at: '2027-06-09T23:59:59Z' } },
      request_id: 'req_sr01',
    }, null, 2),
  },
  {
    id: 'catalog',
    group: '软文与外部履约',
    method: 'GET',
    path: '/v1/catalog',
    auth: 'Bearer 用户令牌',
    summary: '获取软文服务 SKU 目录（严格仅返回客户价）',
    description: '响应投影层硬剥离 protocol_price_cents 与 gross_margin_cents。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { items: [{ sku: 'article_pkg_tech_media', media_name: '科技前沿主站', customer_price_cents: 68000 }] },
      request_id: 'req_cat01',
    }, null, 2),
    tryable: true,
    defaultTryPath: '/v1/catalog',
  },
  {
    id: 'purchases',
    group: '软文与外部履约',
    method: 'POST',
    path: '/v1/purchases',
    auth: 'Bearer 用户令牌',
    idempotent: true,
    summary: '软文下单（扣客户价，服务端快照协议价）',
    description: '仅向客户端返回 customer_price_cents 与订单状态；协议价与毛利仅管理端可见。',
    headers: [{ name: 'Idempotency-Key', value: 'svc:20261229:uuid', required: true, note: '必填幂等键' }],
    requestExample: JSON.stringify({
      sku: 'article_pkg_tech_media',
      title: '品牌 2027 技术白皮书发布',
      requirement_text: '附带官方参数信源链接。',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { order: { order_no: 'SVC20261229AA01', customer_price_cents: 68000, status: 'queued' } },
      request_id: 'req_pur01',
    }, null, 2),
  },
  {
    id: 'services_fulfill',
    group: '软文与外部履约',
    method: 'POST',
    path: '/v1/services/:no/fulfill-external',
    auth: 'Bearer 用户令牌',
    summary: '触发 Goodimg 云端代理提交',
    description: '由云端使用加密托管的平台 Goodimg Token 代理提交，客户端永不接触平台 Token。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { order_no: 'SVC20261229AA01', status: 'in_review', external_status: 'in_review' },
      request_id: 'req_ful01',
    }, null, 2),
  },
  {
    id: 'invoices_req',
    group: '发票与退款',
    method: 'POST',
    path: '/v1/invoices/request',
    auth: 'Bearer 用户令牌',
    summary: '基于已支付充值单申请电子发票',
    description: '仅对已支付未开票的充值单开放；不对订阅或软文重复开票。',
    requestExample: JSON.stringify({
      topup_order_no: 'TP20261210B204',
      title: '上海云峰智策信息咨询有限公司',
      tax_id: '91310115MA1K8899XX',
      email: 'finance@cloudpeak.cn',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { invoice_no: 'INV20261229002', status: 'requested' },
      request_id: 'req_inv01',
    }, null, 2),
  },
  {
    id: 'refunds_req',
    group: '发票与退款',
    method: 'POST',
    path: '/v1/refunds/request',
    auth: 'Bearer 用户令牌',
    summary: '提交服务退款或充值原路退款申请',
    description: '充值原路退款若关联发票已开具未红冲，管理端审批时将被强制拦截（40901）。',
    requestExample: JSON.stringify({
      refund_type: 'service_refund',
      ref_order_no: 'SVC20261225M03',
      amount_cents: 45000,
      reason: '稿件排期取消',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { refund_no: 'RF20261229001', status: 'pending' },
      request_id: 'req_rf01',
    }, null, 2),
  },
  {
    id: 'admin_login',
    group: '管理后台接口',
    method: 'POST',
    path: '/admin/api/auth/login',
    auth: '公开',
    summary: '唯一管理员口令 + TOTP MFA 登录',
    description: '验证管理员 scrypt 哈希口令与 RFC 6238 6 位动态验证码后签发 aud=admin 会话令牌。',
    requestExample: JSON.stringify({
      email: 'admin@geoface.local',
      password: '********',
      totp_code: '123456',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { access_token: 'eyJ...', email: 'admin@geoface.local', expires_in: 7200 },
      request_id: 'req_adm01',
    }, null, 2),
  },
  {
    id: 'admin_overview',
    group: '管理后台接口',
    method: 'GET',
    path: '/admin/api/overview',
    auth: '管理员会话 + TOTP',
    summary: '指定租户库运营总览与账本守恒校验',
    description: '通过 ?tenant_id=tenant_001|tenant_002 隔离读取对应独立租户库的营收、毛利与待办队列。',
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: {
        tenant_id: 'tenant_001',
        conservation: { total_balance_cents: 657000, total_ledger_sum_cents: 657000, diff_cents: 0, is_balanced: true },
        metrics: { total_margin_cents: 101500 },
      },
      request_id: 'req_adm02',
    }, null, 2),
  },
  {
    id: 'admin_adjust',
    group: '管理后台接口',
    method: 'POST',
    path: '/admin/api/users/:id/adjust-wallet',
    auth: '管理员会话 + TOTP',
    summary: '管理员二次确认调账（admin_adjust）',
    description: '必须提供调账原因与 confirm_text="CONFIRM"，写入不可变账本与全局/租户双份审计日志。',
    requestExample: JSON.stringify({ amount_cents: 1000, memo: '差错补偿', confirm_text: 'CONFIRM' }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { ledger_entry: { id: 10, entry_type: 'admin_adjust', amount_cents: 1000 } },
      request_id: 'req_adm03',
    }, null, 2),
  },
  {
    id: 'admin_refund_review',
    group: '管理后台接口',
    method: 'POST',
    path: '/admin/api/refunds/:id/review',
    auth: '管理员会话 + TOTP',
    summary: '退款审批（含红冲硬拦截与失败人工队列）',
    description: '若为充值原路退款且存在未红冲发票返回 40901；若商户退款失败则进入 manual_required 不自动冲正。',
    requestExample: JSON.stringify({ decision: 'approve', simulate_provider_failure: false, confirm_text: 'CONFIRM' }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { refund_no: 'RF20261224S01', status: 'approved', ledger_id: 11 },
      request_id: 'req_adm04',
    }, null, 2),
  },
  {
    id: 'admin_goodimg',
    group: '管理后台接口',
    method: 'PUT',
    path: '/admin/api/goodimg',
    auth: '管理员会话 + TOTP',
    summary: 'Goodimg 平台 Token 掩码加密配置与协议价表维护',
    description: 'Token 字段留空不覆盖原值；保存时使用 AES-256-GCM 绑定 AAD="goodimg" 加密落库。',
    requestExample: JSON.stringify({
      base_url: 'https://api.goodimg.example.com',
      enabled: true,
      token: '',
    }, null, 2),
    responseExample: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { token_mask: '••••••••a1b2', enabled: true },
      request_id: 'req_adm05',
    }, null, 2),
  },
];

export function generateOpenApiJson(): string {
  const paths: Record<string, Record<string, unknown>> = {};
  API_ENDPOINTS.forEach((ep) => {
    const oasPath = ep.path.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
    if (!paths[oasPath]) paths[oasPath] = {};
    paths[oasPath][ep.method.toLowerCase()] = {
      tags: [ep.group],
      summary: ep.summary,
      description: ep.description,
      security: ep.auth === '公开' ? [] : ep.auth.includes('管理员') ? [{ AdminBearerAuth: [] }] : [{ UserBearerAuth: [] }],
      parameters: ep.headers?.map((h) => ({
        name: h.name,
        in: 'header',
        required: h.required,
        description: h.note,
        schema: { type: 'string', example: h.value },
      })),
      responses: {
        '200': {
          description: '统一响应信封 { code, message, data, request_id }',
          content: { 'application/json': { example: JSON.parse(ep.responseExample) } },
        },
      },
    };
  });

  return JSON.stringify(
    {
      openapi: '3.1.0',
      info: {
        title: 'GeoFace SaaS Cloud API',
        version: '1.0.0',
        description: 'GeoFace SaaS 用户端 (/v1/*) 与唯一管理员后台 (/admin/api/*) 统一接口规范。GEO 业务数据位于桌面端本地 SQLite，不走云端 API。',
      },
      servers: [{ url: 'https://api.geoface.example.com', description: '生产环境（HTTPS）' }],
      components: {
        securitySchemes: {
          UserBearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          AdminBearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT + TOTP Session' },
        },
      },
      paths,
    },
    null,
    2
  );
}

export function generateApiMarkdown(): string {
  const lines: string[] = [
    '# GeoFace SaaS 云端 API 接口文档（v1.0）',
    '',
    '> 统一响应格式：`{"code":0,"message":"ok","data":{},"request_id":"req_xxx"}`',
    '> ',
    '> 安全边界：GEO 业务数据（项目/题库/采样/纠偏/诊断/工单）全部位于桌面端本地 SQLite，不走云端 API。',
    '',
    '## 错误码字典',
    '',
    '| code | HTTP | 名称 | 说明 |',
    '| :--- | :--- | :--- | :--- |',
    ...ERROR_CODES.map((e) => `| \`${e.code}\` | ${e.http} | ${e.name} | ${e.desc} |`),
    '',
    '## 接口清单',
    '',
  ];

  API_ENDPOINTS.forEach((ep) => {
    lines.push(`### ${ep.method} \`${ep.path}\` — ${ep.summary}`);
    lines.push(`- 分组：${ep.group} · 鉴权：${ep.auth}${ep.idempotent ? ' · 需幂等键' : ''}`);
    lines.push(`- 说明：${ep.description}`);
    if (ep.requestExample) {
      lines.push('', '请求示例：', '```json', ep.requestExample, '```');
    }
    lines.push('', '响应示例：', '```json', ep.responseExample, '```', '');
  });

  return lines.join('\n');
}

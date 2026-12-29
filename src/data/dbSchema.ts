export interface TableColumn {
  name: string;
  type: string;
  constraint: string;
  note: string;
}

export interface TableDesign {
  name: string;
  db: 'geoface_admin' | 'geoface_tenant' | 'local_geoface_sqlite' | 'local_cache_sqlite';
  title: string;
  purpose: string;
  keyConstraints: string;
  x: number;
  y: number;
  columns: TableColumn[];
  relations?: { to: string; label: string }[];
}

export const DB_TABLES: TableDesign[] = [
  // Cloud Admin DB
  {
    name: 'platform_admins',
    db: 'geoface_admin',
    title: '平台唯一管理员',
    purpose: '保存唯一管理员账号、Argon2id/scrypt 口令哈希与 TOTP MFA 密钥',
    keyConstraints: 'UNIQUE(email)，无子角色',
    x: 40,
    y: 40,
    columns: [
      { name: 'id', type: 'BIGSERIAL', constraint: 'PK', note: '主键' },
      { name: 'email', type: 'VARCHAR(120)', constraint: 'UNIQUE NOT NULL', note: '管理员邮箱' },
      { name: 'password_hash', type: 'TEXT', constraint: 'NOT NULL', note: 'Argon2id / scrypt 哈希' },
      { name: 'totp_secret_enc', type: 'TEXT', constraint: 'NOT NULL', note: '加密存储 TOTP 密钥' },
      { name: 'token_version', type: 'INT', constraint: 'DEFAULT 1', note: '会话撤销版本号' },
    ],
  },
  {
    name: 'tenant_registry',
    db: 'geoface_admin',
    title: '租户独立库注册表',
    purpose: '登记每个客户独立 PostgreSQL 数据库名称与加密连接引用',
    keyConstraints: '禁止共享库，按库隔离扩容',
    x: 310,
    y: 40,
    columns: [
      { name: 'tenant_id', type: 'VARCHAR(32)', constraint: 'PK', note: '租户唯一标识' },
      { name: 'db_name', type: 'VARCHAR(64)', constraint: 'UNIQUE NOT NULL', note: '独立库名如 geoface_tenant_001' },
      { name: 'dsn_ciphertext', type: 'TEXT', constraint: 'NOT NULL', note: '加密数据库连接串' },
      { name: 'status', type: 'VARCHAR(20)', constraint: 'NOT NULL', note: 'active / suspended' },
    ],
  },
  {
    name: 'external_channel_configs',
    db: 'geoface_admin',
    title: 'Goodimg 渠道与协议价',
    purpose: '加密托管平台级 Goodimg Token 与协议价表（永不下发客户端）',
    keyConstraints: 'AAD 绑定 channel_code',
    x: 580,
    y: 40,
    columns: [
      { name: 'channel_code', type: 'VARCHAR(32)', constraint: 'PK', note: 'goodimg' },
      { name: 'base_url', type: 'TEXT', constraint: 'NOT NULL', note: '渠道 API 地址' },
      { name: 'token_ciphertext', type: 'TEXT', constraint: 'NOT NULL', note: 'AES-256-GCM 密文' },
      { name: 'token_mask', type: 'VARCHAR(32)', constraint: 'NOT NULL', note: '掩码显示 ••••••••a1b2' },
      { name: 'protocol_prices_json', type: 'JSONB', constraint: 'NOT NULL', note: 'media_id+fields 协议价快照表' },
    ],
  },
  {
    name: 'global_audit_logs',
    db: 'geoface_admin',
    title: '全局跨租户审计日志',
    purpose: '只增不删记录管理员敏感操作、IP、目标与明细',
    keyConstraints: 'append-only 触发器禁止 UPDATE/DELETE',
    x: 310,
    y: 220,
    columns: [
      { name: 'id', type: 'BIGSERIAL', constraint: 'PK', note: '主键' },
      { name: 'tenant_id', type: 'VARCHAR(32)', constraint: 'NULL', note: '关联租户或全局' },
      { name: 'actor', type: 'VARCHAR(120)', constraint: 'NOT NULL', note: '操作人' },
      { name: 'action', type: 'VARCHAR(64)', constraint: 'NOT NULL', note: '动作标识' },
      { name: 'detail', type: 'TEXT', constraint: 'NOT NULL', note: '脱敏变更明细' },
      { name: 'created_at', type: 'TIMESTAMPTZ', constraint: 'DEFAULT NOW()', note: '记录时间' },
    ],
  },

  // Cloud Tenant DB
  {
    name: 'users',
    db: 'geoface_tenant',
    title: '租户用户账号',
    purpose: '存储客户账号、状态与强制下线版本号',
    keyConstraints: 'account UNIQUE',
    x: 40,
    y: 40,
    columns: [
      { name: 'id', type: 'BIGSERIAL', constraint: 'PK', note: '用户 ID' },
      { name: 'account', type: 'VARCHAR(120)', constraint: 'UNIQUE NOT NULL', note: '登录邮箱' },
      { name: 'password_hash', type: 'TEXT', constraint: 'NOT NULL', note: 'Argon2id 哈希' },
      { name: 'status', type: 'VARCHAR(16)', constraint: 'DEFAULT active', note: 'active / disabled' },
      { name: 'token_version', type: 'INT', constraint: 'DEFAULT 1', note: '强制下线版本' },
    ],
    relations: [
      { to: 'wallet_accounts', label: '1:1' },
      { to: 'devices', label: '1:N' },
      { to: 'service_orders', label: '1:N' },
    ],
  },
  {
    name: 'devices',
    db: 'geoface_tenant',
    title: '绑定桌面设备',
    purpose: '记录 install_id、设备指纹与处置状态',
    keyConstraints: 'install_id UNIQUE',
    x: 40,
    y: 230,
    columns: [
      { name: 'id', type: 'BIGSERIAL', constraint: 'PK', note: '主键' },
      { name: 'user_id', type: 'BIGINT', constraint: 'FK users(id)', note: '所属用户' },
      { name: 'install_id', type: 'VARCHAR(64)', constraint: 'UNIQUE NOT NULL', note: '客户端安装实例' },
      { name: 'fingerprint_hash', type: 'CHAR(64)', constraint: 'NOT NULL', note: 'SHA-256 指纹' },
      { name: 'status', type: 'VARCHAR(24)', constraint: 'NOT NULL', note: 'active/pending_review/banned/revoked' },
    ],
  },
  {
    name: 'trial_grants',
    db: 'geoface_tenant',
    title: '免费试用发放',
    purpose: '防止同设备指纹并发重复领取 30 天试用',
    keyConstraints: 'fingerprint_hash UNIQUE',
    x: 40,
    y: 410,
    columns: [
      { name: 'id', type: 'BIGSERIAL', constraint: 'PK', note: '主键' },
      { name: 'user_id', type: 'BIGINT', constraint: 'FK users(id)', note: '所属用户' },
      { name: 'fingerprint_hash', type: 'CHAR(64)', constraint: 'UNIQUE NOT NULL', note: '唯一防并发重领' },
      { name: 'days', type: 'INT', constraint: 'DEFAULT 30', note: '试用天数' },
      { name: 'status', type: 'VARCHAR(24)', constraint: 'NOT NULL', note: 'active/pending_review/rejected/expired' },
    ],
  },
  {
    name: 'wallet_accounts',
    db: 'geoface_tenant',
    title: '平台钱包账户',
    purpose: '余额权威快照表（金额一律 BIGINT 存分）',
    keyConstraints: 'CHECK (balance_cents >= 0)',
    x: 310,
    y: 40,
    columns: [
      { name: 'user_id', type: 'BIGINT', constraint: 'PK FK users(id)', note: '用户 ID' },
      { name: 'balance_cents', type: 'BIGINT', constraint: 'CHECK >= 0', note: '余额（分）' },
      { name: 'version', type: 'INT', constraint: 'DEFAULT 0', note: '乐观锁版本' },
      { name: 'updated_at', type: 'TIMESTAMPTZ', constraint: 'NOT NULL', note: '更新时间' },
    ],
    relations: [{ to: 'wallet_ledger', label: '1:N' }],
  },
  {
    name: 'wallet_ledger',
    db: 'geoface_tenant',
    title: '不可变资金账本',
    purpose: '全平台唯一资金账本，只增不删，严格守恒',
    keyConstraints: 'TRIGGER forbid_mutation; UNIQUE(idempotency_key)',
    x: 310,
    y: 230,
    columns: [
      { name: 'id', type: 'BIGSERIAL', constraint: 'PK', note: '账本流水号' },
      { name: 'user_id', type: 'BIGINT', constraint: 'FK users(id)', note: '用户 ID' },
      { name: 'entry_type', type: 'VARCHAR(32)', constraint: 'CHECK IN (6类)', note: 'topup/subscription_charge/...' },
      { name: 'amount_cents', type: 'BIGINT', constraint: 'CHECK <> 0', note: '变动金额（分）' },
      { name: 'balance_after_cents', type: 'BIGINT', constraint: 'CHECK >= 0', note: '变动后快照' },
      { name: 'idempotency_key', type: 'TEXT', constraint: 'UNIQUE NOT NULL', note: '唯一幂等键' },
    ],
    relations: [{ to: 'subscriptions', label: '1:1' }],
  },
  {
    name: 'topup_orders',
    db: 'geoface_tenant',
    title: '充值订单表',
    purpose: '记录微信/支付宝充值预下单与支付状态',
    keyConstraints: 'UNIQUE(provider_trade_no)',
    x: 580,
    y: 40,
    columns: [
      { name: 'order_no', type: 'VARCHAR(64)', constraint: 'PK', note: '充值单号' },
      { name: 'user_id', type: 'BIGINT', constraint: 'FK users(id)', note: '用户 ID' },
      { name: 'channel', type: 'VARCHAR(16)', constraint: 'wechat/alipay', note: '渠道' },
      { name: 'amount_cents', type: 'BIGINT', constraint: 'CHECK > 0', note: '金额（分）' },
      { name: 'status', type: 'VARCHAR(24)', constraint: 'NOT NULL', note: 'pending/paid/refunded' },
    ],
    relations: [{ to: 'invoices', label: '1:1' }],
  },
  {
    name: 'service_orders',
    db: 'geoface_tenant',
    title: '软文服务订单（双价格）',
    purpose: '记录客户价、协议价与利润快照（协议价/利润仅管理端可见）',
    keyConstraints: 'CHECK (published_url ~ ^https?://)',
    x: 580,
    y: 230,
    columns: [
      { name: 'order_no', type: 'VARCHAR(64)', constraint: 'PK', note: '软文订单号' },
      { name: 'user_id', type: 'BIGINT', constraint: 'FK users(id)', note: '用户 ID' },
      { name: 'customer_price_cents', type: 'BIGINT', constraint: 'NOT NULL', note: '客户价（双端可见）' },
      { name: 'protocol_price_cents', type: 'BIGINT', constraint: 'NOT NULL', note: '协议价（仅管理端）' },
      { name: 'gross_margin_cents', type: 'BIGINT', constraint: 'GENERATED', note: '毛利=客户价-协议价' },
      { name: 'published_url', type: 'TEXT', constraint: 'CHECK http/https', note: '回填发布链接' },
    ],
  },
  {
    name: 'invoices',
    db: 'geoface_tenant',
    title: '电子发票与红冲',
    purpose: '仅基于已支付充值单人工开具与红冲',
    keyConstraints: '未红冲拦截充值原路退款',
    x: 310,
    y: 430,
    columns: [
      { name: 'invoice_no', type: 'VARCHAR(64)', constraint: 'PK', note: '发票单号' },
      { name: 'topup_order_no', type: 'VARCHAR(64)', constraint: 'FK topup_orders', note: '关联充值单' },
      { name: 'status', type: 'VARCHAR(24)', constraint: 'NOT NULL', note: 'requested/issued/red_flushed/rejected' },
      { name: 'issued_ref', type: 'VARCHAR(64)', constraint: 'NULL', note: '电子发票号' },
      { name: 'red_flush_ref', type: 'VARCHAR(64)', constraint: 'NULL', note: '红冲凭证号' },
    ],
  },
  {
    name: 'refunds',
    db: 'geoface_tenant',
    title: '退款申请与人工队列',
    purpose: '区分服务退款与充值原路退款；原路失败转 manual_required',
    keyConstraints: '不自动冲正',
    x: 580,
    y: 430,
    columns: [
      { name: 'refund_no', type: 'VARCHAR(64)', constraint: 'PK', note: '退款单号' },
      { name: 'refund_type', type: 'VARCHAR(32)', constraint: 'NOT NULL', note: 'service_refund / topup_original_refund' },
      { name: 'amount_cents', type: 'BIGINT', constraint: 'CHECK > 0', note: '退款金额（分）' },
      { name: 'status', type: 'VARCHAR(24)', constraint: 'NOT NULL', note: 'pending/approved/manual_required/rejected' },
      { name: 'ledger_id', type: 'BIGINT', constraint: 'FK wallet_ledger', note: '关联扣/退账本号' },
    ],
  },
  {
    name: 'subscriptions',
    db: 'geoface_tenant',
    title: '订阅履约记录',
    purpose: '月/季/年套餐手动续费快照',
    keyConstraints: 'ledger_id 绑定扣款分录',
    x: 840,
    y: 120,
    columns: [
      { name: 'sub_no', type: 'VARCHAR(64)', constraint: 'PK', note: '订阅单号' },
      { name: 'user_id', type: 'BIGINT', constraint: 'FK users(id)', note: '用户 ID' },
      { name: 'plan_code', type: 'VARCHAR(32)', constraint: 'NOT NULL', note: 'sub_monthly/quarterly/yearly' },
      { name: 'expires_at', type: 'TIMESTAMPTZ', constraint: 'NOT NULL', note: '到期时间' },
      { name: 'ledger_id', type: 'BIGINT', constraint: 'FK wallet_ledger', note: '扣款账本号' },
    ],
  },

  // Local SQLite GEO DB
  {
    name: 'projects',
    db: 'local_geoface_sqlite',
    title: 'GEO 项目与品牌配置',
    purpose: '品牌名、别名、排除词、竞品与自有域名（离线可读写）',
    keyConstraints: '归档不含任何 API Key',
    x: 40,
    y: 40,
    columns: [
      { name: 'id', type: 'TEXT', constraint: 'PK', note: '项目 ID' },
      { name: 'brand_name', type: 'TEXT', constraint: 'NOT NULL', note: '目标品牌' },
      { name: 'owned_domains_json', type: 'TEXT', constraint: 'NOT NULL', note: '自有域名列表' },
      { name: 'market', type: 'TEXT', constraint: 'CN/GLOBAL/BOTH', note: '监测市场' },
      { name: 'budget_limit_cents', type: 'INTEGER', constraint: 'NOT NULL', note: 'BYOK 单轮预算熔断上限' },
    ],
    relations: [
      { to: 'brand_facts', label: '1:N' },
      { to: 'questions', label: '1:N' },
      { to: 'sampling_samples', label: '1:N' },
    ],
  },
  {
    name: 'brand_facts',
    db: 'local_geoface_sqlite',
    title: '品牌事实库（版本化）',
    purpose: '资产生成（llms.txt/JSON-LD/FAQ）的唯一事实来源',
    keyConstraints: '带版本号与更新时间',
    x: 310,
    y: 40,
    columns: [
      { name: 'id', type: 'TEXT', constraint: 'PK', note: '事实 ID' },
      { name: 'project_id', type: 'TEXT', constraint: 'FK projects', note: '所属项目' },
      { name: 'category', type: 'TEXT', constraint: 'NOT NULL', note: '参数/定价/定位/FAQ/信源' },
      { name: 'version', type: 'INTEGER', constraint: 'DEFAULT 1', note: '版本号' },
      { name: 'source_url', type: 'TEXT', constraint: 'NOT NULL', note: '信源 URL' },
    ],
  },
  {
    name: 'questions',
    db: 'local_geoface_sqlite',
    title: '题库与冻结快照',
    purpose: '按意图与市场管理；每轮开始冻结题库快照',
    keyConstraints: '改问题视为新版本',
    x: 580,
    y: 40,
    columns: [
      { name: 'id', type: 'TEXT', constraint: 'PK', note: '问题 ID' },
      { name: 'project_id', type: 'TEXT', constraint: 'FK projects', note: '所属项目' },
      { name: 'intent', type: 'TEXT', constraint: 'buyer/educate/probe', note: '搜索意图' },
      { name: 'market', type: 'TEXT', constraint: 'CN/GLOBAL', note: '目标市场' },
      { name: 'version', type: 'INTEGER', constraint: 'DEFAULT 1', note: '题目版本' },
    ],
  },
  {
    name: 'sampling_samples',
    db: 'local_geoface_sqlite',
    title: '采样样本主表（双账本）',
    purpose: '保存 API 与网页双账本采样记录；支持 10 万样本索引 <2s',
    keyConstraints: 'UNIQUE(project,round,question,engine,ledger,repeat)',
    x: 40,
    y: 250,
    columns: [
      { name: 'id', type: 'TEXT', constraint: 'PK', note: '样本 ID' },
      { name: 'channel_ledger', type: 'TEXT', constraint: 'api / web', note: '物理分账严禁混算' },
      { name: 'status', type: 'TEXT', constraint: 'NOT NULL', note: 'pending/running/completed/partial/failed' },
      { name: 'search_triggered', type: 'TEXT', constraint: 'true/false/unknown', note: 'API 是否联网' },
      { name: 'response_text', type: 'TEXT', constraint: 'READ ONLY', note: '原始回答（只读）' },
    ],
    relations: [{ to: 'overrides', label: '1:N' }],
  },
  {
    name: 'overrides',
    db: 'local_geoface_sqlite',
    title: '人工纠偏与审计表',
    purpose: '与自动解析值分离保存，记录旧值、新值、原因与时间',
    keyConstraints: '即时触发指标重算',
    x: 340,
    y: 250,
    columns: [
      { name: 'id', type: 'TEXT', constraint: 'PK', note: '纠偏记录 ID' },
      { name: 'sample_id', type: 'TEXT', constraint: 'FK sampling_samples', note: '样本 ID' },
      { name: 'mentioned', type: 'INTEGER', constraint: '0/1', note: '人工判定提及' },
      { name: 'rank_pos', type: 'INTEGER', constraint: 'NULL', note: '人工首次出现顺位' },
      { name: 'reason', type: 'TEXT', constraint: 'NOT NULL', note: '纠偏原因' },
    ],
  },
  {
    name: 'tickets',
    db: 'local_geoface_sqlite',
    title: 'GEO 优化工单',
    purpose: '支持技术类与指标类双验收标准流转',
    keyConstraints: '单轮波动不重开指标单',
    x: 610,
    y: 250,
    columns: [
      { name: 'id', type: 'TEXT', constraint: 'PK', note: '工单 ID' },
      { name: 'acceptance_type', type: 'TEXT', constraint: 'technical/metric', note: '验收类别' },
      { name: 'status', type: 'TEXT', constraint: 'NOT NULL', note: 'open/in_progress/pending_verify/verified' },
      { name: 'baseline_val', type: 'TEXT', constraint: 'NOT NULL', note: '基线值' },
      { name: 'target_val', type: 'TEXT', constraint: 'NOT NULL', note: '目标值' },
    ],
  },

  // Local Read-Only Cache
  {
    name: 'entitlement_cache',
    db: 'local_cache_sqlite',
    title: '商业权益与余额只读缓存',
    purpose: '离线展示余额、订阅与订单快照（严禁作为扣款依据）',
    keyConstraints: '必带 synced_at，离线标注可能过期',
    x: 40,
    y: 40,
    columns: [
      { name: 'cache_key', type: 'TEXT', constraint: 'PK', note: 'wallet / entitlements / orders' },
      { name: 'payload_json', type: 'TEXT', constraint: 'NOT NULL', note: '云端返回快照' },
      { name: 'synced_at', type: 'TEXT', constraint: 'NOT NULL', note: '最近同步时间' },
    ],
  },
];

export const PG_ADMIN_DDL = `-- GeoFace SaaS 平台管理库 DDL (PostgreSQL 14+)
-- Database: geoface_admin (严格与各租户库物理分离)

CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'append-only table % cannot be updated or deleted', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE platform_admins (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  totp_secret_enc TEXT NOT NULL,
  totp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  token_version INT NOT NULL DEFAULT 1,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tenant_registry (
  tenant_id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  db_name VARCHAR(64) NOT NULL UNIQUE,
  dsn_ciphertext TEXT NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('active','suspended')),
  plan_template VARCHAR(64) NOT NULL DEFAULT 'saas_standard',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE external_channel_configs (
  channel_code VARCHAR(32) PRIMARY KEY,
  channel_name VARCHAR(80) NOT NULL,
  base_url TEXT NOT NULL CHECK (base_url ~ '^https?://'),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  token_ciphertext TEXT NOT NULL,
  token_mask VARCHAR(32) NOT NULL,
  protocol_prices_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE global_configs (
  config_key VARCHAR(64) PRIMARY KEY,
  config_value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE global_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id VARCHAR(32),
  actor VARCHAR(120) NOT NULL,
  action VARCHAR(64) NOT NULL,
  target VARCHAR(128) NOT NULL,
  source_ip INET,
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_global_audit_immutable
BEFORE UPDATE OR DELETE ON global_audit_logs
FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
`;

export const PG_TENANT_DDL = `-- GeoFace SaaS 租户独立库 DDL (PostgreSQL 14+)
-- Database: geoface_tenant_001 (每个客户独立库，禁止共享库)

CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'immutable table % forbids UPDATE/DELETE', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  account VARCHAR(120) NOT NULL UNIQUE,
  display_name VARCHAR(80) NOT NULL,
  password_hash TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  token_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE devices (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  install_id VARCHAR(64) NOT NULL UNIQUE,
  fingerprint_hash CHAR(64) NOT NULL,
  device_name VARCHAR(80) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','pending_review','banned','revoked')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE trial_grants (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  fingerprint_hash CHAR(64) NOT NULL UNIQUE,
  days INT NOT NULL CHECK (days > 0),
  status VARCHAR(24) NOT NULL CHECK (status IN ('active','pending_review','rejected','expired')),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  reviewed_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wallet_accounts (
  user_id BIGINT PRIMARY KEY REFERENCES users(id),
  balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  version INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wallet_ledger (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  entry_type VARCHAR(32) NOT NULL CHECK (entry_type IN
    ('topup','subscription_charge','service_charge',
     'refund_credit','refund_debit','admin_adjust')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents <> 0),
  balance_before_cents BIGINT NOT NULL CHECK (balance_before_cents >= 0),
  balance_after_cents BIGINT NOT NULL CHECK (balance_after_cents >= 0),
  idempotency_key TEXT NOT NULL UNIQUE,
  ref_type VARCHAR(32),
  ref_no VARCHAR(128),
  memo TEXT,
  created_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_ledger_immutable
BEFORE UPDATE OR DELETE ON wallet_ledger
FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TABLE topup_orders (
  order_no VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  channel VARCHAR(16) NOT NULL CHECK (channel IN ('wechat','alipay')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  status VARCHAR(24) NOT NULL CHECK (status IN ('pending','paid','failed','refunded')),
  provider_trade_no VARCHAR(128) UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE TABLE payment_events (
  id BIGSERIAL PRIMARY KEY,
  channel VARCHAR(16) NOT NULL,
  notification_id VARCHAR(128) NOT NULL,
  order_no VARCHAR(64) NOT NULL REFERENCES topup_orders(order_no),
  amount_cents BIGINT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(channel, notification_id)
);

CREATE TABLE subscription_plans (
  code VARCHAR(32) PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  duration_days INT NOT NULL CHECK (duration_days > 0),
  price_cents BIGINT NOT NULL CHECK (price_cents > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE subscriptions (
  sub_no VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  plan_code VARCHAR(32) NOT NULL REFERENCES subscription_plans(code),
  price_cents BIGINT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  ledger_id BIGINT NOT NULL REFERENCES wallet_ledger(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE service_orders (
  order_no VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  sku VARCHAR(64) NOT NULL,
  media_id VARCHAR(64) NOT NULL,
  title VARCHAR(160) NOT NULL,
  customer_price_cents BIGINT NOT NULL CHECK (customer_price_cents > 0),
  protocol_price_cents BIGINT NOT NULL CHECK (protocol_price_cents >= 0),
  gross_margin_cents BIGINT GENERATED ALWAYS AS (customer_price_cents - protocol_price_cents) STORED,
  ledger_id BIGINT NOT NULL REFERENCES wallet_ledger(id),
  external_order_id VARCHAR(128),
  published_url TEXT CHECK (published_url IS NULL OR published_url ~ '^https?://'),
  status VARCHAR(24) NOT NULL CHECK (status IN
    ('draft','queued','in_review','published','rejected','refunded','cancelled')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE invoices (
  invoice_no VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  topup_order_no VARCHAR(64) NOT NULL REFERENCES topup_orders(order_no),
  amount_cents BIGINT NOT NULL,
  title VARCHAR(160) NOT NULL,
  tax_id VARCHAR(32) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('requested','issued','rejected','red_flushed')),
  issued_ref VARCHAR(64),
  red_flush_ref VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE refunds (
  refund_no VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  refund_type VARCHAR(32) NOT NULL CHECK (refund_type IN ('service_refund','topup_original_refund')),
  ref_order_no VARCHAR(64) NOT NULL,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('pending','approved','manual_required','rejected')),
  provider_refund_no VARCHAR(128),
  ledger_id BIGINT REFERENCES wallet_ledger(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor VARCHAR(120) NOT NULL,
  action VARCHAR(64) NOT NULL,
  target VARCHAR(128) NOT NULL,
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_tenant_audit_immutable
BEFORE UPDATE OR DELETE ON admin_audit_logs
FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
`;

export const SQLITE_LOCAL_DDL = `-- GeoFace 桌面端本地 SQLite 迁移脚本 (v1.0)
-- 业务库: %LOCALAPPDATA%\\GeoFace\\geoface.db
-- 只读缓存: %LOCALAPPDATA%\\GeoFace\\cache.db

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  excluded_terms_json TEXT NOT NULL DEFAULT '[]',
  competitors_json TEXT NOT NULL DEFAULT '[]',
  owned_domains_json TEXT NOT NULL DEFAULT '[]',
  market TEXT NOT NULL CHECK (market IN ('CN','GLOBAL','BOTH')),
  default_repeats INTEGER NOT NULL DEFAULT 3,
  budget_limit_cents INTEGER NOT NULL DEFAULT 6000,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS brand_facts (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  source_url TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  text TEXT NOT NULL,
  category TEXT NOT NULL,
  intent TEXT NOT NULL CHECK (intent IN ('buyer','educate','probe')),
  market TEXT NOT NULL CHECK (market IN ('CN','GLOBAL')),
  enabled INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS sampling_samples (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  round_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  engine_id TEXT NOT NULL,
  channel_ledger TEXT NOT NULL CHECK (channel_ledger IN ('api','web')),
  collection_method TEXT NOT NULL CHECK (collection_method IN ('api','manual','embedded')),
  repeat_index INTEGER NOT NULL,
  status TEXT NOT NULL,
  search_triggered TEXT NOT NULL,
  response_text TEXT NOT NULL,
  citations_json TEXT NOT NULL DEFAULT '[]',
  auto_mentioned INTEGER NOT NULL DEFAULT 0,
  auto_rank INTEGER,
  created_at TEXT NOT NULL,
  UNIQUE(project_id, round_id, question_id, engine_id, channel_ledger, repeat_index)
);

CREATE INDEX IF NOT EXISTS idx_samples_filter
ON sampling_samples(project_id, round_id, channel_ledger, engine_id, status);

CREATE TABLE IF NOT EXISTS overrides (
  id TEXT PRIMARY KEY,
  sample_id TEXT NOT NULL REFERENCES sampling_samples(id),
  mentioned INTEGER NOT NULL,
  rank_pos INTEGER,
  suspected_negative INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL,
  acceptance_type TEXT NOT NULL CHECK (acceptance_type IN ('technical','metric')),
  status TEXT NOT NULL,
  baseline_val TEXT NOT NULL,
  current_val TEXT NOT NULL,
  target_val TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 只读商业缓存表 (cache.db)
CREATE TABLE IF NOT EXISTS entitlement_cache (
  cache_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  synced_at TEXT NOT NULL
);
`;

export const CONSERVATION_SQL = `-- GeoFace 账本守恒校验 SQL（每日定时任务与管理后台实时巡检）

-- 1. 账户总额与账本流水净额差值：必须恒为 0
SELECT
  (SELECT COALESCE(SUM(balance_cents), 0) FROM wallet_accounts)
  - (SELECT COALESCE(SUM(amount_cents), 0) FROM wallet_ledger) AS diff_cents;

-- 2. 负余额账户数：必须恒为 0
SELECT COUNT(*) AS negative_accounts
FROM wallet_accounts
WHERE balance_cents < 0;

-- 3. 逐户余额快照完整性检查：发现异常立即告警
SELECT
  wa.user_id,
  wa.balance_cents AS account_balance,
  COALESCE(SUM(wl.amount_cents), 0) AS ledger_sum,
  wa.balance_cents - COALESCE(SUM(wl.amount_cents), 0) AS variance
FROM wallet_accounts wa
LEFT JOIN wallet_ledger wl ON wl.user_id = wa.user_id
GROUP BY wa.user_id, wa.balance_cents
HAVING wa.balance_cents <> COALESCE(SUM(wl.amount_cents), 0);

-- 4. 软文毛利核对 SQL（仅管理库/后台可见）
SELECT
  COUNT(*) AS order_count,
  SUM(customer_price_cents) / 100.0 AS customer_revenue_yuan,
  SUM(protocol_price_cents) / 100.0 AS protocol_cost_yuan,
  SUM(gross_margin_cents) / 100.0 AS total_margin_yuan
FROM service_orders
WHERE status IN ('queued','in_review','published');
`;

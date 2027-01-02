import fs from 'fs';
import path from 'path';
import {
  AdminDatabase,
  AuditLogRecord,
  EmailOtpConfig,
  LedgerEntryType,
  TenantDatabase,
  WalletLedgerRecord,
} from './types.ts';
import { sha256Hex } from './crypto.ts';

const DATA_DIR = path.resolve(process.env.GEOFACE_DATA_DIR || path.join(process.cwd(), '.data'));

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function safeDbPath(filename: string): string {
  const cleaned = filename.replace(/[^a-zA-Z0-9._-]/g, '');
  const resolved = path.resolve(DATA_DIR, cleaned);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database file path');
  }
  return resolved;
}

function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDataDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonOrNull<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

function isoDaysAgo(days: number, hourOffset = 10): string {
  const d = new Date(Date.now() - days * 86_400_000);
  d.setUTCHours(hourOffset, 15, 0, 0);
  return d.toISOString();
}

function isoDaysAhead(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(23, 59, 59, 0);
  return d.toISOString();
}

export function buildDefaultEmailOtpConfig(): EmailOtpConfig {
  return {
    enabled: true,
    auto_register: true,
    provider_name: '腾讯微信企业邮箱',
    smtp_host: 'smtp.exmail.qq.com',
    smtp_port: 465,
    smtp_secure: true,
    sender_email: 'noreply@sotik.cn',
    sender_name: 'GeoFace SaaS',
    smtp_auth_code_ciphertext: '',
    smtp_auth_code_mask: '',
    code_length: 6,
    ttl_seconds: 300,
    cooldown_seconds: 60,
    max_per_email_per_hour: 5,
    max_per_email_per_day: 10,
    max_per_ip_per_hour: 20,
    max_verify_attempts: 5,
    allowed_domains: [],
    subject_template: '【GeoFace】您的登录验证码',
    body_template: '您好，您的 GeoFace 登录验证码为：{{code}}，有效期 {{minutes}} 分钟。若非本人操作请忽略本邮件。',
    last_test_status: 'untested',
    last_test_message: '请在下方填入腾讯企业邮箱客户端专用授权码后点击“发送测试邮件”',
    last_test_at: null,
  };
}

function buildSeedAdminDb(): AdminDatabase {
  return {
    schema_version: '1.0.0',
    platform_admins: [],
    tenant_registry: [
      {
        tenant_id: 'tenant_001',
        name: '云峰智策顾问（演示租户）',
        db_name: 'geoface_tenant_001',
        status: 'active',
        plan_template: 'saas_standard',
        created_at: isoDaysAgo(42),
      },
      {
        tenant_id: 'tenant_002',
        name: '北辰品牌增长工作室',
        db_name: 'geoface_tenant_002',
        status: 'active',
        plan_template: 'saas_standard',
        created_at: isoDaysAgo(19),
      },
    ],
    external_channels: [
      {
        channel_code: 'goodimg',
        channel_name: 'Goodimg 软文履约通道',
        base_url: 'https://api.goodimg.example.com',
        enabled: true,
        token_ciphertext: '',
        token_mask: '',
        last_check_status: 'untested',
        last_check_message: '尚未配置平台级 Token，请在管理后台录入后测试连接',
        last_check_at: null,
        remote_member_id: null,
        remote_balance_cents: 865000,
        protocol_prices: [
          {
            id: 'pp_1',
            sku: 'article_pkg_tech_media',
            media_id: 'M_36KR_01',
            media_name: '科技前沿主站',
            fields_name: '正文含品牌词 + 权威信源外链',
            customer_price_cents: 68000,
            protocol_price_cents: 39000,
            description: '适合产品发布会、行业白皮书与 AI 权威引用建档',
            active: true,
          },
          {
            id: 'pp_2',
            sku: 'article_pkg_eval_matrix',
            media_id: 'M_ZH_EVAL_02',
            media_name: '垂直评测观察矩阵',
            fields_name: '横向评测稿件 + FAQ 结构化段落',
            customer_price_cents: 128000,
            protocol_price_cents: 76000,
            description: '围绕竞品对比词与采购意图题强化可摘录结论段',
            active: true,
          },
          {
            id: 'pp_3',
            sku: 'article_pkg_authority_news',
            media_id: 'M_FIN_NEWS_03',
            media_name: '财经商业资讯网',
            fields_name: '机构背书快讯 + 官网链接',
            customer_price_cents: 45000,
            protocol_price_cents: 24500,
            description: '高抓取频率收录媒体，缩短 AI 联网引擎索引周期',
            active: true,
          },
        ],
      },
    ],
    global_configs: {
      trial_days: 30,
      topup_tiers_cents: [200000, 500000, 1000000],
      topup_min_cents: 100,
      topup_max_cents: 5000000,
      min_client_version: '1.0.0',
      announcement: 'GeoFace SaaS v1.0 正式运行：采样直连引擎服务商（BYOK），平台余额仅用于订阅续费与软文服务。',
      invoice_provider_mode: 'manual_placeholder',
    },
    email_otp_config: buildDefaultEmailOtpConfig(),
    global_audit_logs: [
      {
        id: 1,
        tenant_id: null,
        actor: 'system',
        action: 'bootstrap.schema_initialized',
        target: 'geoface_admin',
        source_ip: '127.0.0.1',
        detail: '初始化管理库与两个独立租户库映射（tenant_001, tenant_002）',
        created_at: isoDaysAgo(42),
      },
      {
        id: 2,
        tenant_id: 'tenant_001',
        actor: 'system',
        action: 'channel.protocol_price_synced',
        target: 'goodimg',
        source_ip: '127.0.0.1',
        detail: '载入 3 项默认软文 SKU 客户价与协议价快照规则',
        created_at: isoDaysAgo(14),
      },
    ],
  };
}

function buildSeedTenant001(): TenantDatabase {
  const fp1 = sha256Hex('device:win11:cloudpeak-workstation-01');
  const fp2 = sha256Hex('device:macos:cloudpeak-mbp-02');
  return {
    schema_version: '1.0.0',
    tenant_id: 'tenant_001',
    db_name: 'geoface_tenant_001',
    users: [
      {
        id: 1,
        account: 'advisor@cloudpeak.cn',
        display_name: '林致远（GEO 顾问）',
        password_hash: '',
        status: 'active',
        token_version: 1,
        created_at: isoDaysAgo(40),
        last_login_at: isoDaysAgo(0, 8),
      },
      {
        id: 2,
        account: 'ops@lumina-bio.cn',
        display_name: '陈晓宁',
        password_hash: '',
        status: 'active',
        token_version: 1,
        created_at: isoDaysAgo(16),
        last_login_at: isoDaysAgo(2, 14),
      },
    ],
    devices: [
      {
        id: 1,
        user_id: 1,
        install_id: 'inst_cp_win11_9a1f',
        fingerprint_hash: fp1,
        device_name: 'CP-WIN11-MAIN',
        os_info: 'Windows 11 Pro 24H2',
        client_version: '1.0.0',
        status: 'active',
        created_at: isoDaysAgo(40),
        last_seen_at: isoDaysAgo(0, 8),
      },
      {
        id: 2,
        user_id: 2,
        install_id: 'inst_lb_mac_4c2b',
        fingerprint_hash: fp2,
        device_name: 'MBP-14-CHEN',
        os_info: 'macOS 15.2',
        client_version: '1.0.0',
        status: 'pending_review',
        created_at: isoDaysAgo(1),
        last_seen_at: isoDaysAgo(0, 6),
      },
    ],
    trial_grants: [
      {
        id: 1,
        user_id: 1,
        fingerprint_hash: fp1,
        days: 30,
        status: 'active',
        reason: '首次绑定设备自动激活 30 天免费试用',
        starts_at: isoDaysAgo(40),
        expires_at: isoDaysAgo(10),
        reviewed_by: 'system',
        reviewed_at: isoDaysAgo(40),
        created_at: isoDaysAgo(40),
      },
      {
        id: 2,
        user_id: 2,
        fingerprint_hash: fp2,
        days: 30,
        status: 'pending_review',
        reason: '换机申请：原设备已停用，请求人工核准试用期限',
        starts_at: null,
        expires_at: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: isoDaysAgo(1),
      },
    ],
    wallet_accounts: [
      {
        user_id: 1,
        balance_cents: 458000,
        version: 4,
        updated_at: isoDaysAgo(2, 16),
      },
      {
        user_id: 2,
        balance_cents: 199000,
        version: 2,
        updated_at: isoDaysAgo(6, 11),
      },
    ],
    wallet_ledger: [
      {
        id: 1,
        user_id: 1,
        entry_type: 'topup',
        amount_cents: 500000,
        balance_before_cents: 0,
        balance_after_cents: 500000,
        idempotency_key: 'topup:wechat:WX420000182901',
        ref_type: 'topup_order',
        ref_no: 'TP20261201A101',
        memo: '微信 Native 充值到账',
        created_by: 'webhook:wechat',
        created_at: isoDaysAgo(28, 9),
      },
      {
        id: 2,
        user_id: 1,
        entry_type: 'topup',
        amount_cents: 200000,
        balance_before_cents: 500000,
        balance_after_cents: 700000,
        idempotency_key: 'topup:alipay:ALI202612109921',
        ref_type: 'topup_order',
        ref_no: 'TP20261210B204',
        memo: '支付宝当面付充值到账',
        created_by: 'webhook:alipay',
        created_at: isoDaysAgo(18, 11),
      },
      {
        id: 3,
        user_id: 1,
        entry_type: 'subscription_charge',
        amount_cents: -2800,
        balance_before_cents: 700000,
        balance_after_cents: 697200,
        idempotency_key: 'sub:SUB20261210Q01',
        ref_type: 'subscription',
        ref_no: 'SUB20261210Q01',
        memo: '季套餐手动续费（90 天）',
        created_by: 'user:1',
        created_at: isoDaysAgo(18, 11),
      },
      {
        id: 4,
        user_id: 1,
        entry_type: 'service_charge',
        amount_cents: -68000,
        balance_before_cents: 697200,
        balance_after_cents: 629200,
        idempotency_key: 'svc:SVC20261215M01',
        ref_type: 'service_order',
        ref_no: 'SVC20261215M01',
        memo: '软文订单扣款：科技前沿主站',
        created_by: 'user:1',
        created_at: isoDaysAgo(13, 14),
      },
      {
        id: 5,
        user_id: 1,
        entry_type: 'service_charge',
        amount_cents: -128000,
        balance_before_cents: 629200,
        balance_after_cents: 501200,
        idempotency_key: 'svc:SVC20261221M02',
        ref_type: 'service_order',
        ref_no: 'SVC20261221M02',
        memo: '软文订单扣款：垂直评测观察矩阵',
        created_by: 'user:1',
        created_at: isoDaysAgo(7, 15),
      },
      {
        id: 6,
        user_id: 1,
        entry_type: 'service_charge',
        amount_cents: -45000,
        balance_before_cents: 501200,
        balance_after_cents: 456200,
        idempotency_key: 'svc:SVC20261225M03',
        ref_type: 'service_order',
        ref_no: 'SVC20261225M03',
        memo: '软文订单扣款：财经商业资讯网',
        created_by: 'user:1',
        created_at: isoDaysAgo(3, 10),
      },
      {
        id: 7,
        user_id: 1,
        entry_type: 'admin_adjust',
        amount_cents: 1800,
        balance_before_cents: 456200,
        balance_after_cents: 458000,
        idempotency_key: 'adj:1:welcome001',
        ref_type: 'admin_adjust',
        ref_no: 'ADJ20261226X1',
        memo: '补偿前期活动差额',
        created_by: 'admin',
        created_at: isoDaysAgo(2, 16),
      },
      {
        id: 8,
        user_id: 2,
        entry_type: 'topup',
        amount_cents: 200000,
        balance_before_cents: 0,
        balance_after_cents: 200000,
        idempotency_key: 'topup:wechat:WX420000991102',
        ref_type: 'topup_order',
        ref_no: 'TP20261220C308',
        memo: '微信 Native 充值到账',
        created_by: 'webhook:wechat',
        created_at: isoDaysAgo(8, 10),
      },
      {
        id: 9,
        user_id: 2,
        entry_type: 'subscription_charge',
        amount_cents: -1000,
        balance_before_cents: 200000,
        balance_after_cents: 199000,
        idempotency_key: 'sub:SUB20261222M02',
        ref_type: 'subscription',
        ref_no: 'SUB20261222M02',
        memo: '月套餐手动续费（30 天）',
        created_by: 'user:2',
        created_at: isoDaysAgo(6, 11),
      },
    ],
    topup_orders: [
      {
        id: 1,
        order_no: 'TP20261201A101',
        user_id: 1,
        channel: 'wechat',
        amount_cents: 500000,
        status: 'paid',
        provider_trade_no: 'WX420000182901',
        code_url: 'weixin://wxpay/bizpayurl?pr=TP20261201A101',
        idempotency_key: 'req_tp_001',
        created_at: isoDaysAgo(28, 9),
        paid_at: isoDaysAgo(28, 9),
      },
      {
        id: 2,
        order_no: 'TP20261210B204',
        user_id: 1,
        channel: 'alipay',
        amount_cents: 200000,
        status: 'paid',
        provider_trade_no: 'ALI202612109921',
        code_url: 'https://qr.alipay.com/TP20261210B204',
        idempotency_key: 'req_tp_002',
        created_at: isoDaysAgo(18, 11),
        paid_at: isoDaysAgo(18, 11),
      },
      {
        id: 3,
        order_no: 'TP20261220C308',
        user_id: 2,
        channel: 'wechat',
        amount_cents: 200000,
        status: 'paid',
        provider_trade_no: 'WX420000991102',
        code_url: 'weixin://wxpay/bizpayurl?pr=TP20261220C308',
        idempotency_key: 'req_tp_003',
        created_at: isoDaysAgo(8, 10),
        paid_at: isoDaysAgo(8, 10),
      },
    ],
    payment_events: [
      {
        id: 1,
        channel: 'wechat',
        notification_id: 'notif_wx_182901',
        order_no: 'TP20261201A101',
        amount_cents: 500000,
        verified: true,
        processed_at: isoDaysAgo(28, 9),
      },
      {
        id: 2,
        channel: 'alipay',
        notification_id: 'notif_ali_109921',
        order_no: 'TP20261210B204',
        amount_cents: 200000,
        verified: true,
        processed_at: isoDaysAgo(18, 11),
      },
      {
        id: 3,
        channel: 'wechat',
        notification_id: 'notif_wx_991102',
        order_no: 'TP20261220C308',
        amount_cents: 200000,
        verified: true,
        processed_at: isoDaysAgo(8, 10),
      },
    ],
    subscription_plans: [
      {
        code: 'sub_monthly',
        name: '月套餐',
        duration_days: 30,
        price_cents: 1000,
        description: '适合单品牌顾问按月灵活续费，含本地 GEO 引擎与云端账本同步',
        active: true,
      },
      {
        code: 'sub_quarterly',
        name: '季套餐',
        duration_days: 90,
        price_cents: 2800,
        description: '适合持续复测与多轮趋势对比周期，折合每月约 ¥9.33',
        active: true,
      },
      {
        code: 'sub_yearly',
        name: '年套餐',
        duration_days: 365,
        price_cents: 9900,
        description: '适合常年服务 1–10 个品牌的实施团队，全年连续授权',
        active: true,
      },
    ],
    subscriptions: [
      {
        id: 1,
        sub_no: 'SUB20261210Q01',
        user_id: 1,
        plan_code: 'sub_quarterly',
        plan_name: '季套餐',
        price_cents: 2800,
        duration_days: 90,
        starts_at: isoDaysAgo(18, 11),
        expires_at: isoDaysAhead(72),
        ledger_id: 3,
        status: 'active',
        created_at: isoDaysAgo(18, 11),
      },
      {
        id: 2,
        sub_no: 'SUB20261222M02',
        user_id: 2,
        plan_code: 'sub_monthly',
        plan_name: '月套餐',
        price_cents: 1000,
        duration_days: 30,
        starts_at: isoDaysAgo(6, 11),
        expires_at: isoDaysAhead(24),
        ledger_id: 9,
        status: 'active',
        created_at: isoDaysAgo(6, 11),
      },
    ],
    service_orders: [
      {
        id: 1,
        order_no: 'SVC20261215M01',
        user_id: 1,
        sku: 'article_pkg_tech_media',
        media_id: 'M_36KR_01',
        media_name: '科技前沿主站',
        title: '云峰智策发布 2027 企业级 AI 搜索可见性白皮书',
        requirement_text: '突出 GEO 四层站点诊断指标与官方数据来源链接，不夸大效果。',
        customer_price_cents: 68000,
        protocol_price_cents: 39000,
        gross_margin_cents: 29000,
        ledger_id: 4,
        external_order_id: 'GI_ORD_88201',
        external_status: 'published',
        published_url: 'https://tech.example.com/articles/geo-whitepaper-2027',
        reject_reason: null,
        status: 'published',
        idempotency_key: 'req_svc_001',
        created_at: isoDaysAgo(13, 14),
        updated_at: isoDaysAgo(11, 17),
      },
      {
        id: 2,
        order_no: 'SVC20261221M02',
        user_id: 1,
        sku: 'article_pkg_eval_matrix',
        media_id: 'M_ZH_EVAL_02',
        media_name: '垂直评测观察矩阵',
        title: '三大国产工业物联网网关实测对比与选型 FAQ',
        requirement_text: '附带对比参数表与 5 组可独立摘录结论段，正文不含外链跳转。',
        customer_price_cents: 128000,
        protocol_price_cents: 76000,
        gross_margin_cents: 52000,
        ledger_id: 5,
        external_order_id: 'GI_ORD_88394',
        external_status: 'in_review',
        published_url: null,
        reject_reason: null,
        status: 'in_review',
        idempotency_key: 'req_svc_002',
        created_at: isoDaysAgo(7, 15),
        updated_at: isoDaysAgo(2, 9),
      },
      {
        id: 3,
        order_no: 'SVC20261225M03',
        user_id: 1,
        sku: 'article_pkg_authority_news',
        media_id: 'M_FIN_NEWS_03',
        media_name: '财经商业资讯网',
        title: '华东新能源储能系统验收标准解读与案例盘点',
        requirement_text: '需引用公开行业协会标准编号。',
        customer_price_cents: 45000,
        protocol_price_cents: 24500,
        gross_margin_cents: 20500,
        ledger_id: 6,
        external_order_id: null,
        external_status: null,
        published_url: null,
        reject_reason: null,
        status: 'queued',
        idempotency_key: 'req_svc_003',
        created_at: isoDaysAgo(3, 10),
        updated_at: isoDaysAgo(3, 10),
      },
    ],
    invoices: [
      {
        id: 1,
        invoice_no: 'INV20261212001',
        user_id: 1,
        topup_order_no: 'TP20261201A101',
        amount_cents: 500000,
        title: '上海云峰智策信息咨询有限公司',
        tax_id: '91310115MA1K8899XX',
        email: 'finance@cloudpeak.cn',
        status: 'issued',
        issued_ref: 'DZFP-2026-3100192841',
        red_flush_ref: null,
        reject_reason: null,
        created_at: isoDaysAgo(16, 10),
        updated_at: isoDaysAgo(15, 14),
      },
    ],
    refunds: [
      {
        id: 1,
        refund_no: 'RF20261224S01',
        user_id: 1,
        refund_type: 'topup_original_refund',
        ref_order_no: 'TP20261201A101',
        amount_cents: 100000,
        reason: '项目排期调整申请部分原路退回（关联已开票充值单，需先红冲）',
        status: 'pending',
        provider_refund_no: null,
        failure_note: null,
        ledger_id: null,
        reviewed_by: null,
        created_at: isoDaysAgo(4, 15),
        updated_at: isoDaysAgo(4, 15),
      },
    ],
    admin_audit_logs: [
      {
        id: 1,
        tenant_id: 'tenant_001',
        actor: 'admin',
        action: 'wallet.admin_adjust',
        target: 'user:1',
        source_ip: '127.0.0.1',
        detail: '调整 +¥18.00，原因：补偿前期活动差额',
        created_at: isoDaysAgo(2, 16),
      },
      {
        id: 2,
        tenant_id: 'tenant_001',
        actor: 'admin',
        action: 'invoice.issued',
        target: 'INV20261212001',
        source_ip: '127.0.0.1',
        detail: '回填电子发票号 DZFP-2026-3100192841',
        created_at: isoDaysAgo(15, 14),
      },
    ],
  };
}

function buildSeedTenant002(): TenantDatabase {
  const fp = sha256Hex('device:win11:beichen-studio-01');
  return {
    schema_version: '1.0.0',
    tenant_id: 'tenant_002',
    db_name: 'geoface_tenant_002',
    users: [
      {
        id: 1,
        account: 'growth@beichen.io',
        display_name: '周明远（北辰工作室）',
        password_hash: '',
        status: 'active',
        token_version: 1,
        created_at: isoDaysAgo(19),
        last_login_at: isoDaysAgo(1, 13),
      },
    ],
    devices: [
      {
        id: 1,
        user_id: 1,
        install_id: 'inst_bc_win11_7f3a',
        fingerprint_hash: fp,
        device_name: 'BC-DESKTOP-01',
        os_info: 'Windows 11 Home',
        client_version: '1.0.0',
        status: 'active',
        created_at: isoDaysAgo(19),
        last_seen_at: isoDaysAgo(1, 13),
      },
    ],
    trial_grants: [
      {
        id: 1,
        user_id: 1,
        fingerprint_hash: fp,
        days: 30,
        status: 'active',
        reason: '新设备自动发放 30 天试用',
        starts_at: isoDaysAgo(19),
        expires_at: isoDaysAhead(11),
        reviewed_by: 'system',
        reviewed_at: isoDaysAgo(19),
        created_at: isoDaysAgo(19),
      },
    ],
    wallet_accounts: [
      {
        user_id: 1,
        balance_cents: 955000,
        version: 2,
        updated_at: isoDaysAgo(5, 11),
      },
    ],
    wallet_ledger: [
      {
        id: 1,
        user_id: 1,
        entry_type: 'topup',
        amount_cents: 1000000,
        balance_before_cents: 0,
        balance_after_cents: 1000000,
        idempotency_key: 'topup:alipay:ALI_BC_10000',
        ref_type: 'topup_order',
        ref_no: 'TP20261214BC01',
        memo: '支付宝当面付充值到账',
        created_by: 'webhook:alipay',
        created_at: isoDaysAgo(14, 10),
      },
      {
        id: 2,
        user_id: 1,
        entry_type: 'service_charge',
        amount_cents: -45000,
        balance_before_cents: 1000000,
        balance_after_cents: 955000,
        idempotency_key: 'svc:SVC20261223BC01',
        ref_type: 'service_order',
        ref_no: 'SVC20261223BC01',
        memo: '软文订单扣款：财经商业资讯网',
        created_by: 'user:1',
        created_at: isoDaysAgo(5, 11),
      },
    ],
    topup_orders: [
      {
        id: 1,
        order_no: 'TP20261214BC01',
        user_id: 1,
        channel: 'alipay',
        amount_cents: 1000000,
        status: 'paid',
        provider_trade_no: 'ALI_BC_10000',
        code_url: 'https://qr.alipay.com/TP20261214BC01',
        idempotency_key: 'req_bc_tp_1',
        created_at: isoDaysAgo(14, 10),
        paid_at: isoDaysAgo(14, 10),
      },
    ],
    payment_events: [
      {
        id: 1,
        channel: 'alipay',
        notification_id: 'notif_ali_bc_10000',
        order_no: 'TP20261214BC01',
        amount_cents: 1000000,
        verified: true,
        processed_at: isoDaysAgo(14, 10),
      },
    ],
    subscription_plans: [
      {
        code: 'sub_monthly',
        name: '月套餐',
        duration_days: 30,
        price_cents: 1000,
        description: '适合单品牌顾问按月灵活续费',
        active: true,
      },
      {
        code: 'sub_quarterly',
        name: '季套餐',
        duration_days: 90,
        price_cents: 2800,
        description: '适合持续复测与多轮趋势对比周期',
        active: true,
      },
      {
        code: 'sub_yearly',
        name: '年套餐',
        duration_days: 365,
        price_cents: 9900,
        description: '适合常年服务 1–10 个品牌的实施团队',
        active: true,
      },
    ],
    subscriptions: [],
    service_orders: [
      {
        id: 1,
        order_no: 'SVC20261223BC01',
        user_id: 1,
        sku: 'article_pkg_authority_news',
        media_id: 'M_FIN_NEWS_03',
        media_name: '财经商业资讯网',
        title: '北辰出海品牌北美站 GEO 可见性季度观察',
        requirement_text: '强调英文与中文双市场分开采样口径。',
        customer_price_cents: 45000,
        protocol_price_cents: 24500,
        gross_margin_cents: 20500,
        ledger_id: 2,
        external_order_id: 'GI_ORD_90112',
        external_status: 'published',
        published_url: 'https://finance.example.com/news/beichen-geo-q4',
        reject_reason: null,
        status: 'published',
        idempotency_key: 'req_bc_svc_1',
        created_at: isoDaysAgo(5, 11),
        updated_at: isoDaysAgo(3, 18),
      },
    ],
    invoices: [],
    refunds: [],
    admin_audit_logs: [
      {
        id: 1,
        tenant_id: 'tenant_002',
        actor: 'admin',
        action: 'service.published',
        target: 'SVC20261223BC01',
        source_ip: '127.0.0.1',
        detail: '回填发布链接 https://finance.example.com/news/beichen-geo-q4',
        created_at: isoDaysAgo(3, 18),
      },
    ],
  };
}

class MultiTenantStore {
  private writeLock: Promise<void> = Promise.resolve();
  private adminFile = safeDbPath('geoface_admin.json');

  constructor() {
    ensureDataDir();
    if (!readJsonOrNull<AdminDatabase>(this.adminFile)) {
      atomicWriteJson(this.adminFile, buildSeedAdminDb());
    }
    if (!readJsonOrNull<TenantDatabase>(this.tenantFile('tenant_001'))) {
      atomicWriteJson(this.tenantFile('tenant_001'), buildSeedTenant001());
    }
    if (!readJsonOrNull<TenantDatabase>(this.tenantFile('tenant_002'))) {
      atomicWriteJson(this.tenantFile('tenant_002'), buildSeedTenant002());
    }
  }

  private tenantFile(tenantId: string): string {
    if (!/^tenant_[0-9]{3}$/.test(tenantId)) {
      throw new Error('Invalid tenant_id');
    }
    return safeDbPath(`geoface_${tenantId}.json`);
  }

  async withLock<T>(fn: () => Promise<T> | T): Promise<T> {
    let release!: () => void;
    const prev = this.writeLock;
    this.writeLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  getAdminDb(): AdminDatabase {
    const db = readJsonOrNull<AdminDatabase>(this.adminFile) || buildSeedAdminDb();
    if (!db.email_otp_config) {
      db.email_otp_config = buildDefaultEmailOtpConfig();
    }
    return db;
  }

  saveAdminDb(db: AdminDatabase): void {
    atomicWriteJson(this.adminFile, db);
  }

  getTenantDb(tenantId: string): TenantDatabase {
    const file = this.tenantFile(tenantId);
    const db = readJsonOrNull<TenantDatabase>(file);
    if (!db) {
      throw new Error(`Tenant database ${tenantId} not found`);
    }
    return db;
  }

  saveTenantDb(db: TenantDatabase): void {
    atomicWriteJson(this.tenantFile(db.tenant_id), db);
  }

  appendGlobalAudit(
    db: AdminDatabase,
    entry: Omit<AuditLogRecord, 'id' | 'created_at'>
  ): AuditLogRecord {
    const nextId = db.global_audit_logs.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    const record: AuditLogRecord = {
      id: nextId,
      ...entry,
      created_at: new Date().toISOString(),
    };
    db.global_audit_logs.unshift(record);
    return record;
  }

  appendTenantAudit(
    db: TenantDatabase,
    entry: Omit<AuditLogRecord, 'id' | 'created_at'>
  ): AuditLogRecord {
    const nextId = db.admin_audit_logs.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    const record: AuditLogRecord = {
      id: nextId,
      ...entry,
      created_at: new Date().toISOString(),
    };
    db.admin_audit_logs.unshift(record);
    return record;
  }

  // Immutable append-only wallet ledger engine with conservation check
  appendLedgerEntry(
    db: TenantDatabase,
    params: {
      user_id: number;
      entry_type: LedgerEntryType;
      amount_cents: number;
      idempotency_key: string;
      ref_type: string;
      ref_no: string;
      memo: string;
      created_by: string;
    }
  ): { entry: WalletLedgerRecord; reused: boolean } {
    if (!Number.isInteger(params.amount_cents) || params.amount_cents === 0) {
      throw Object.assign(new Error('账本金额必须为非零整数分'), { code: 40001 });
    }
    const existing = db.wallet_ledger.find((r) => r.idempotency_key === params.idempotency_key);
    if (existing) {
      return { entry: existing, reused: true };
    }
    let account = db.wallet_accounts.find((a) => a.user_id === params.user_id);
    if (!account) {
      account = {
        user_id: params.user_id,
        balance_cents: 0,
        version: 0,
        updated_at: new Date().toISOString(),
      };
      db.wallet_accounts.push(account);
    }
    const before = account.balance_cents;
    const after = before + params.amount_cents;
    if (after < 0) {
      throw Object.assign(new Error('余额不足，无法完成扣款'), { code: 40201 });
    }
    const nextId = db.wallet_ledger.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    const now = new Date().toISOString();
    const entry: WalletLedgerRecord = {
      id: nextId,
      user_id: params.user_id,
      entry_type: params.entry_type,
      amount_cents: params.amount_cents,
      balance_before_cents: before,
      balance_after_cents: after,
      idempotency_key: params.idempotency_key,
      ref_type: params.ref_type,
      ref_no: params.ref_no,
      memo: params.memo,
      created_by: params.created_by,
      created_at: now,
    };
    db.wallet_ledger.push(entry);
    account.balance_cents = after;
    account.version += 1;
    account.updated_at = now;
    return { entry, reused: false };
  }

  computeConservation(db: TenantDatabase) {
    const accountSum = db.wallet_accounts.reduce((s, a) => s + a.balance_cents, 0);
    const ledgerSum = db.wallet_ledger.reduce((s, l) => s + l.amount_cents, 0);
    const negativeCount = db.wallet_accounts.filter((a) => a.balance_cents < 0).length;
    const diff = accountSum - ledgerSum;
    return {
      tenant_id: db.tenant_id,
      db_name: db.db_name,
      total_balance_cents: accountSum,
      total_ledger_sum_cents: ledgerSum,
      diff_cents: diff,
      negative_accounts: negativeCount,
      is_balanced: diff === 0 && negativeCount === 0,
    };
  }
}

export const store = new MultiTenantStore();

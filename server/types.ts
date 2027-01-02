export type LedgerEntryType =
  | 'topup'
  | 'subscription_charge'
  | 'service_charge'
  | 'refund_credit'
  | 'refund_debit'
  | 'admin_adjust';

export type DeviceStatus = 'active' | 'pending_review' | 'banned' | 'revoked';
export type TrialStatus = 'active' | 'pending_review' | 'rejected' | 'expired';
export type TopupStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type ServiceOrderStatus = 'draft' | 'queued' | 'in_review' | 'published' | 'rejected' | 'refunded' | 'cancelled';
export type InvoiceStatus = 'requested' | 'issued' | 'rejected' | 'red_flushed';
export type RefundType = 'service_refund' | 'topup_original_refund';
export type RefundStatus = 'pending' | 'approved' | 'manual_required' | 'rejected';

export interface PlatformAdminRecord {
  id: number;
  email: string;
  password_hash: string;
  totp_secret: string;
  totp_enabled: boolean;
  token_version: number;
  claimed_at: string;
}

export interface TenantRegistryRecord {
  tenant_id: string;
  name: string;
  db_name: string;
  status: 'active' | 'suspended';
  plan_template: string;
  created_at: string;
}

export interface ProtocolPriceItem {
  id: string;
  sku: string;
  media_id: string;
  media_name: string;
  fields_name: string;
  customer_price_cents: number;
  protocol_price_cents: number;
  description: string;
  active: boolean;
}

export interface ExternalChannelConfig {
  channel_code: 'goodimg';
  channel_name: string;
  base_url: string;
  enabled: boolean;
  token_ciphertext: string;
  token_mask: string;
  last_check_status: 'untested' | 'ok' | 'error';
  last_check_message: string;
  last_check_at: string | null;
  remote_member_id: string | null;
  remote_balance_cents: number;
  protocol_prices: ProtocolPriceItem[];
}

export interface GlobalConfigs {
  trial_days: number;
  topup_tiers_cents: number[];
  topup_min_cents: number;
  topup_max_cents: number;
  min_client_version: string;
  announcement: string;
  invoice_provider_mode: 'manual_placeholder' | 'api_reserved';
}

export interface EmailOtpConfig {
  enabled: boolean;
  auto_register: boolean;
  provider_name: string;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  sender_email: string;
  sender_name: string;
  smtp_auth_code_ciphertext: string;
  smtp_auth_code_mask: string;
  code_length: number;
  ttl_seconds: number;
  cooldown_seconds: number;
  max_per_email_per_hour: number;
  max_per_email_per_day: number;
  max_per_ip_per_hour: number;
  max_verify_attempts: number;
  allowed_domains: string[];
  subject_template: string;
  body_template: string;
  last_test_status: 'untested' | 'ok' | 'error';
  last_test_message: string;
  last_test_at: string | null;
}

export interface AuditLogRecord {
  id: number;
  tenant_id: string | null;
  actor: string;
  action: string;
  target: string;
  source_ip: string;
  detail: string;
  created_at: string;
}

export interface AdminDatabase {
  schema_version: string;
  platform_admins: PlatformAdminRecord[];
  tenant_registry: TenantRegistryRecord[];
  external_channels: ExternalChannelConfig[];
  global_configs: GlobalConfigs;
  email_otp_config?: EmailOtpConfig;
  global_audit_logs: AuditLogRecord[];
}

export interface UserRecord {
  id: number;
  account: string;
  display_name: string;
  password_hash: string;
  status: 'active' | 'disabled';
  token_version: number;
  created_at: string;
  last_login_at: string;
}

export interface DeviceRecord {
  id: number;
  user_id: number;
  install_id: string;
  fingerprint_hash: string;
  device_name: string;
  os_info: string;
  client_version: string;
  status: DeviceStatus;
  created_at: string;
  last_seen_at: string;
}

export interface TrialGrantRecord {
  id: number;
  user_id: number;
  fingerprint_hash: string;
  days: number;
  status: TrialStatus;
  reason: string;
  starts_at: string | null;
  expires_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface WalletAccountRecord {
  user_id: number;
  balance_cents: number;
  version: number;
  updated_at: string;
}

export interface WalletLedgerRecord {
  id: number;
  user_id: number;
  entry_type: LedgerEntryType;
  amount_cents: number;
  balance_before_cents: number;
  balance_after_cents: number;
  idempotency_key: string;
  ref_type: string;
  ref_no: string;
  memo: string;
  created_by: string;
  created_at: string;
}

export interface TopupOrderRecord {
  id: number;
  order_no: string;
  user_id: number;
  channel: 'wechat' | 'alipay';
  amount_cents: number;
  status: TopupStatus;
  provider_trade_no: string | null;
  code_url: string;
  idempotency_key: string;
  created_at: string;
  paid_at: string | null;
}

export interface PaymentEventRecord {
  id: number;
  channel: 'wechat' | 'alipay';
  notification_id: string;
  order_no: string;
  amount_cents: number;
  verified: boolean;
  processed_at: string;
}

export interface SubscriptionPlanRecord {
  code: 'sub_monthly' | 'sub_quarterly' | 'sub_yearly';
  name: string;
  duration_days: number;
  price_cents: number;
  description: string;
  active: boolean;
}

export interface SubscriptionRecord {
  id: number;
  sub_no: string;
  user_id: number;
  plan_code: string;
  plan_name: string;
  price_cents: number;
  duration_days: number;
  starts_at: string;
  expires_at: string;
  ledger_id: number;
  status: 'active' | 'expired';
  created_at: string;
}

export interface ServiceOrderRecord {
  id: number;
  order_no: string;
  user_id: number;
  sku: string;
  media_id: string;
  media_name: string;
  title: string;
  requirement_text: string;
  customer_price_cents: number;
  protocol_price_cents: number;
  gross_margin_cents: number;
  ledger_id: number;
  external_order_id: string | null;
  external_status: string | null;
  published_url: string | null;
  reject_reason: string | null;
  status: ServiceOrderStatus;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
}

export interface InvoiceRecord {
  id: number;
  invoice_no: string;
  user_id: number;
  topup_order_no: string;
  amount_cents: number;
  title: string;
  tax_id: string;
  email: string;
  status: InvoiceStatus;
  issued_ref: string | null;
  red_flush_ref: string | null;
  reject_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface RefundRecord {
  id: number;
  refund_no: string;
  user_id: number;
  refund_type: RefundType;
  ref_order_no: string;
  amount_cents: number;
  reason: string;
  status: RefundStatus;
  provider_refund_no: string | null;
  failure_note: string | null;
  ledger_id: number | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantDatabase {
  schema_version: string;
  tenant_id: string;
  db_name: string;
  users: UserRecord[];
  devices: DeviceRecord[];
  trial_grants: TrialGrantRecord[];
  wallet_accounts: WalletAccountRecord[];
  wallet_ledger: WalletLedgerRecord[];
  topup_orders: TopupOrderRecord[];
  payment_events: PaymentEventRecord[];
  subscription_plans: SubscriptionPlanRecord[];
  subscriptions: SubscriptionRecord[];
  service_orders: ServiceOrderRecord[];
  invoices: InvoiceRecord[];
  refunds: RefundRecord[];
  admin_audit_logs: AuditLogRecord[];
}

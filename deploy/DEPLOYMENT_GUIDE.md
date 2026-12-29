# GeoFace SaaS 部署指南（云服务器后台 + Tauri v2 Windows `.exe` 客户端）

> **安全提醒**：切勿在任何聊天或公开仓库中发送服务器 SSH 密码、私钥、管理员口令、支付商户私钥或 Goodimg Token。所有凭据均应只在您自己的云服务器上配置。

---

## 一、云服务器后台部署（Docker + Nginx HTTPS）

### 1. 服务器前置准备
- 推荐环境：Ubuntu 22.04 / 24.04（2核 4G 以上）
- 已安装 **Docker Engine** 与 **Docker Compose 插件**
- 云防火墙仅放行 **22**（建议改为限定 IP 的 SSH）、**80**、**443**；**不要**对外暴露 `3000` 端口。
- 将您的域名解析到云服务器公网 IP，并申请 TLS 证书（例如 Let's Encrypt / Certbot），将证书与私钥放置到：
  - `deploy/ssl/fullchain.pem`
  - `deploy/ssl/privkey.pem`

### 2. 配置生产环境变量
在服务器上进入项目目录后执行：

```bash
cp deploy/.env.production.example deploy/.env.production
openssl rand -hex 32   # 复制输出填入 GEOFACE_SESSION_SECRET
openssl rand -hex 32   # 另生成一次填入 GEOFACE_MASTER_KEY
```

编辑 `deploy/.env.production`，填写：
- `GEOFACE_ADMIN_EMAIL`：您的管理员邮箱
- `GEOFACE_ADMIN_PASSWORD`：高强度管理员登录口令（≥ 16 位）
- `GEOFACE_SESSION_SECRET` / `GEOFACE_MASTER_KEY`：上述生成的 64 位十六进制密钥（上线后请妥善备份，切勿随意更换，否则已有加密字段与登录态会失效）
- `GEOFACE_ALLOWED_ORIGINS`：保持默认 `http://tauri.localhost,https://tauri.localhost,tauri://localhost`（如您有独立 Web 域名可一并追加，严禁填 `*`）

### 3. 一键启动与健康校验

```bash
chmod +x deploy/deploy.sh
./deploy/deploy.sh
```

看到 `all_ledgers_balanced: true` 即表示后端与不可变账本已正常启动。建议在 `deploy/nginx.conf` 中取消 `/admin/api/` 下的 `allow` / `deny` 注释，将管理后台接口限制为办公网/VPN IP 访问。

### 4. 登录后台补充业务参数
打开 `https://您的域名` 进入 **独立管理后台**，完成管理员登录与 TOTP 二次验证后，在后台统一填入：
- Goodimg 渠道 Token 与协议价/客户价目录
- 微信 Native / 支付宝商户支付参数与回调校验密钥
- 试用天数、充值档位、最低客户端版本与公告

---

## 二、打包 Windows 桌面端安装包（Tauri v2 `.exe`）

本仓库已提供隔离入口（`desktop.html` + `src/desktop-main.tsx` + `vite.desktop.config.ts`）：
- **严格隔离**：仅打包桌面客户端，**不会**把管理后台、协议价、利润统计、API/数据库内部文档打包进 `.exe`。
- **最小权限**：`src-tauri/capabilities/default.json` 仅放行基础窗口能力，不开放文件系统或 Shell 执行权限。
- **系统凭据保险箱**：`src-tauri/src/main.rs` 内置 `save_byok_secret` / `load_byok_secret` / `delete_byok_secret` 命令，可将用户自己的 **BYOK API Key** 加密存入 **Windows 凭据管理器**。

### 使用 GitHub Actions 云端自动打包（推荐，免装本地 Rust）
1. 将本项目推送到您的 **私有 GitHub 仓库**。
2. 在 GitHub 仓库打开 **Actions → Build Windows Desktop Installer (.exe) → Run workflow**。
3. 在 `api_base_url` 输入框填写您的云服务器 HTTPS 地址（例如 `https://api.example.com`）。
4. 等待约 5–10 分钟构建完成，在 **Artifacts** 中下载 `GeoFace-Windows-Installer`，解压即可获得 Windows NSIS `.exe` 安装包。

### 可选增强
- **自定义图标**：将 512×512 PNG 图标放到 `src-tauri/icons/app-icon.png` 后运行 `npx @tauri-apps/cli@2 icon src-tauri/icons/app-icon.png`。
- **Windows 代码签名**：公开分发前建议购置 EV/OV 代码签名证书，在打包机或 CI Secret 中签名 `.exe`，防止篡改并消除 Windows SmartScreen 未知发布者提示。
- **备份数据卷**：定期备份 Docker 卷 `geoface_data`（`/data` 目录下的租户与管理库文件），后续如需迁往 PostgreSQL 可参考仓库内数据库设计文档的 15 张表 DDL。

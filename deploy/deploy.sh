#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="deploy/.env.production"

if [ ! -f "$ENV_FILE" ]; then
  echo "缺少 $ENV_FILE，请先执行: cp deploy/.env.production.example deploy/.env.production 并填写真实配置。"
  exit 1
fi

for key in GEOFACE_ADMIN_PASSWORD GEOFACE_SESSION_SECRET GEOFACE_MASTER_KEY; do
  val="$(grep -E "^${key}=" "$ENV_FILE" | head -n1 | cut -d'=' -f2- || true)"
  if [ -z "$val" ]; then
    echo "错误：$ENV_FILE 中的 $key 不能为空。"
    exit 1
  fi
done

if [ ! -f "deploy/ssl/fullchain.pem" ] || [ ! -f "deploy/ssl/privkey.pem" ]; then
  echo "错误：缺少 HTTPS 证书文件 deploy/ssl/fullchain.pem 或 deploy/ssl/privkey.pem。"
  exit 1
fi

docker compose up -d --build
echo "正在检查服务健康状态..."
sleep 5
docker compose exec -T geoface-app wget -qO- http://127.0.0.1:3000/healthz
echo ""
echo "部署完成。"

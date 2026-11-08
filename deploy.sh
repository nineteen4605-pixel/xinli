#!/bin/bash
set -euo pipefail

SERVICE_NAME="xl-backend"
PORT="${PORT:-3000}"
HOST="${HOST:-127.0.0.1}"
BASE_URL="http://${HOST}:${PORT}"

echo "=================================================="
echo "🚀 开始安全部署心语守护系统 (生产环境 Fail-Closed 标准 18 步发布流程)..."
echo "=================================================="

# ----------------------------------------------------
# Step 1: 检查项目根目录 .env
# ----------------------------------------------------
echo "▶️ [Step 1/18] Check production .env file..."
if [ ! -f ".env" ]; then
  echo "❌ [FATAL] Production .env missing"
  exit 1
fi
echo "✅ 根目录 .env 存在，继续执行。"

# ----------------------------------------------------
# Step 2: 安全加载 DATABASE_URL / JWT_SECRET
# ----------------------------------------------------
echo "▶️ [Step 2/18] Safe loading DATABASE_URL and JWT_SECRET from .env..."
set -a
source .env
set +a

if [ -z "${DATABASE_URL:-}" ]; then
  echo "❌ [FATAL] DATABASE_URL is missing or empty in .env"
  exit 1
fi

if [ -z "${JWT_SECRET:-}" ]; then
  echo "❌ [FATAL] JWT_SECRET is missing or empty in .env"
  exit 1
fi

# Node URL parser 严格语法与结构校验 (protocol, hostname, username, database path)
node -e '
  try {
    const rawUrl = process.env.DATABASE_URL;
    const u = new URL(rawUrl);
    if (u.protocol !== "mysql:") {
      console.error("[FATAL] DATABASE_URL protocol must be mysql:, got:", u.protocol);
      process.exit(1);
    }
    if (!u.hostname) {
      console.error("[FATAL] DATABASE_URL hostname is missing");
      process.exit(1);
    }
    if (!u.username) {
      console.error("[FATAL] DATABASE_URL username is missing");
      process.exit(1);
    }
    const dbName = u.pathname.replace(/^\//, "");
    if (!dbName) {
      console.error("[FATAL] DATABASE_URL database path is missing");
      process.exit(1);
    }
  } catch (e) {
    console.error("[FATAL] Failed to parse DATABASE_URL with Node URL parser:", e.message);
    process.exit(1);
  }
' || {
  echo "❌ [FATAL] DATABASE_URL validation failed (Fail-Closed)!"
  exit 1
}

export NODE_ENV="production"
echo "✅ 环境变量加载并通过严格结构校验 (DATABASE_URL 为有效 mysql: 且包含 host/user/db，JWT_SECRET 非空)"

# ----------------------------------------------------
# Step 3: npm ci
# ----------------------------------------------------
echo "▶️ [Step 3/18] Running npm ci (保证依赖绝对确定性)..."
npm ci
echo "✅ npm ci 完成。"

# ----------------------------------------------------
# Step 4: Prisma 5.22.0 硬校验
# ----------------------------------------------------
echo "▶️ [Step 4/18] Validating Prisma version (5.22.0 strict check)..."
PRISMA_BIN="./node_modules/.bin/prisma"
if [ ! -x "$PRISMA_BIN" ]; then
  echo "❌ [FATAL] 本地 Prisma 二进制不存在或无执行权限: $PRISMA_BIN"
  exit 1
fi

PRISMA_V_OUT=$("$PRISMA_BIN" -v)
echo "$PRISMA_V_OUT"

if ! echo "$PRISMA_V_OUT" | grep -q "prisma.*5\.22\.0"; then
  echo "❌ [FATAL] Prisma CLI version is not 5.22.0"
  exit 1
fi

if ! echo "$PRISMA_V_OUT" | grep -q "@prisma/client.*5\.22\.0"; then
  echo "❌ [FATAL] @prisma/client version is not 5.22.0"
  exit 1
fi
echo "✅ Prisma CLI 及 Client 5.22.0 硬校验通过！"

# ----------------------------------------------------
# Step 5: node scripts/check-migration-coverage.cjs
# ----------------------------------------------------
echo "▶️ [Step 5/18] Running check-migration-coverage.cjs..."
node scripts/check-migration-coverage.cjs || {
  echo "❌ [FATAL] check-migration-coverage.cjs 校验失败！"
  exit 1
}
echo "✅ 迁移覆盖度审计通过！"

# ----------------------------------------------------
# Step 6: ./node_modules/.bin/prisma generate
# ----------------------------------------------------
echo "▶️ [Step 6/18] ./node_modules/.bin/prisma generate..."
./node_modules/.bin/prisma generate || {
  echo "❌ [FATAL] ./node_modules/.bin/prisma generate 失败！"
  exit 1
}
echo "✅ Prisma Client 代码生成完成。"

# ----------------------------------------------------
# Step 7: ./node_modules/.bin/prisma validate
# ----------------------------------------------------
echo "▶️ [Step 7/18] ./node_modules/.bin/prisma validate..."
./node_modules/.bin/prisma validate || {
  echo "❌ [FATAL] ./node_modules/.bin/prisma validate 失败！"
  exit 1
}
echo "✅ Prisma Schema 验证通过。"

# ----------------------------------------------------
# Step 8: npm run lint
# ----------------------------------------------------
echo "▶️ [Step 8/18] Running npm run lint (代码风格与类型检查)..."
npm run lint || {
  echo "❌ [FATAL] npm run lint 失败！"
  exit 1
}
echo "✅ 代码规范与类型检查通过！"

# ----------------------------------------------------
# Step 9: npm run build
# ----------------------------------------------------
echo "▶️ [Step 9/18] Running npm run build (构建生产制品)..."
npm run build || {
  echo "❌ [FATAL] npm run build 失败！"
  exit 1
}
echo "✅ 生产构建完成。"

# ----------------------------------------------------
# Step 10: 确认 dist/server.cjs 和 dist/index.html 存在且非空
# ----------------------------------------------------
echo "▶️ [Step 10/18] Verifying build artifacts..."
if [ ! -s "dist/server.cjs" ] || [ ! -s "dist/index.html" ]; then
  echo "❌ [FATAL] Build artifacts missing or empty (dist/server.cjs or dist/index.html)"
  exit 1
fi
echo "✅ 产物完整性确认 (dist/server.cjs 与 dist/index.html 存在且非空)。"

# ----------------------------------------------------
# Step 11: 真实生产数据库备份 (使用当前真实 DATABASE_URL 解析，完整数据导出)
# ----------------------------------------------------
echo "▶️ [Step 11/18] Real database backup (mysqldump with data)..."
mkdir -p backups
BACKUP_TIMESTAMP=$(date +%Y%m%d%H%M%S)
BACKUP_FILE="backups/db_backup_${BACKUP_TIMESTAMP}.sql"

DB_CONFIG_JSON=$(node -e '
  try {
    const u = new URL(process.env.DATABASE_URL);
    if (!u.hostname) {
      console.error("Hostname missing in DATABASE_URL");
      process.exit(1);
    }
    if (!u.username) {
      console.error("Username missing in DATABASE_URL");
      process.exit(1);
    }
    const host = u.hostname;
    const port = u.port || "3306";
    const user = decodeURIComponent(u.username);
    const password = decodeURIComponent(u.password || "");
    const database = u.pathname.replace(/^\//, "");
    if (!database) {
      console.error("Database name missing in DATABASE_URL");
      process.exit(1);
    }
    console.log(JSON.stringify({ host, port, user, password, database }));
  } catch (e) {
    console.error("Failed to parse DATABASE_URL:", e.message);
    process.exit(1);
  }
') || {
  echo "❌ [FATAL] 解析 DATABASE_URL 失败！"
  exit 1
}

DB_HOST=$(echo "$DB_CONFIG_JSON" | node -e 'console.log(JSON.parse(fs.readFileSync(0, "utf-8")).host)')
DB_PORT=$(echo "$DB_CONFIG_JSON" | node -e 'console.log(JSON.parse(fs.readFileSync(0, "utf-8")).port)')
DB_USER=$(echo "$DB_CONFIG_JSON" | node -e 'console.log(JSON.parse(fs.readFileSync(0, "utf-8")).user)')
DB_PASS=$(echo "$DB_CONFIG_JSON" | node -e 'console.log(JSON.parse(fs.readFileSync(0, "utf-8")).password)')
DB_NAME=$(echo "$DB_CONFIG_JSON" | node -e 'console.log(JSON.parse(fs.readFileSync(0, "utf-8")).database)')

if ! command -v mysqldump &> /dev/null; then
  echo "❌ [FATAL] mysqldump 工具未安装，生产数据库备份前置校验失败！"
  exit 1
fi

MYSQL_PWD="$DB_PASS" mysqldump \
  -h "$DB_HOST" \
  -P "$DB_PORT" \
  -u "$DB_USER" \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  "$DB_NAME" > "$BACKUP_FILE" || {
  echo "❌ [FATAL] mysqldump 执行失败！终止后续部署流程以保护数据库安全！"
  exit 1
}

if [ ! -f "$BACKUP_FILE" ] || [ ! -s "$BACKUP_FILE" ]; then
  echo "❌ [FATAL] Database backup failed: file is missing or empty"
  exit 1
fi
BACKUP_SIZE=$(stat -c%s "$BACKUP_FILE" 2>/dev/null || wc -c < "$BACKUP_FILE")
echo "✅ 真实生产数据库备份成功: ${BACKUP_FILE} (${BACKUP_SIZE} bytes)"

# ----------------------------------------------------
# Step 12: ./node_modules/.bin/prisma migrate deploy
# ----------------------------------------------------
echo "▶️ [Step 12/18] ./node_modules/.bin/prisma migrate deploy..."
./node_modules/.bin/prisma migrate deploy || {
  echo "❌ [FATAL] ./node_modules/.bin/prisma migrate deploy 失败！Fail-Closed 立即终止发布！"
  exit 1
}
echo "✅ 增量迁移部署成功！"

# ----------------------------------------------------
# Step 13: ./node_modules/.bin/prisma migrate status
# ----------------------------------------------------
echo "▶️ [Step 13/18] ./node_modules/.bin/prisma migrate status..."
MIG_STATUS_OUT=$(./node_modules/.bin/prisma migrate status) || {
  echo "❌ [FATAL] 数据库迁移状态异常！存在未应用或失败迁移！"
  exit 1
}
echo "$MIG_STATUS_OUT"
if echo "$MIG_STATUS_OUT" | grep -qi "failed"; then
  echo "❌ [FATAL] 检测到失败的迁移记录！"
  exit 1
fi
echo "✅ 数据库迁移状态一致性校验完成。"

# ----------------------------------------------------
# Step 14: PM2 安全 reload/start
# ----------------------------------------------------
echo "▶️ [Step 14/18] PM2 safe reload or start (${SERVICE_NAME})..."
mkdir -p logs

PORT_PID=""
if command -v lsof &>/dev/null; then
  PORT_PID=$(lsof -ti :3000 2>/dev/null | head -n1 || true)
elif command -v ss &>/dev/null; then
  PORT_PID=$(ss -lptn 'sport = :3000' 2>/dev/null | grep -oP 'pid=\K\d+' | head -n1 || true)
elif command -v netstat &>/dev/null; then
  PORT_PID=$(netstat -tlpn 2>/dev/null | grep ':3000 ' | awk '{print $7}' | cut -d/ -f1 | head -n1 || true)
fi

if [ -z "$PORT_PID" ]; then
  echo "ℹ️ 3000 端口当前空闲，启动 PM2 服务 ${SERVICE_NAME}..."
  pm2 start ecosystem.config.cjs
else
  PM2_PID=$(pm2 pid "$SERVICE_NAME" 2>/dev/null || echo "")
  if [ -n "$PM2_PID" ] && [ "$PORT_PID" = "$PM2_PID" ]; then
    echo "ℹ️ 3000 端口由当前 PM2 服务 ${SERVICE_NAME} (PID: ${PORT_PID}) 占用，执行平滑重载..."
    pm2 reload ecosystem.config.cjs
  else
    CONFLICT_CMD=$(ps -p "$PORT_PID" -o args= 2>/dev/null || cat /proc/"$PORT_PID"/cmdline 2>/dev/null || echo "unknown")
    echo "❌ [FATAL] 3000 端口被非 ${SERVICE_NAME} 进程占用 (PID: ${PORT_PID}, Command: ${CONFLICT_CMD})！禁止强制终止外部进程，请运维人员排查后重试！"
    exit 1
  fi
fi
echo "✅ PM2 服务启动/重载成功。"

# ----------------------------------------------------
# Step 15: /health/readiness
# ----------------------------------------------------
echo "▶️ [Step 15/18] Checking /health/readiness..."
READINESS_URL="${BASE_URL}/health/readiness"
MAX_RETRIES=20
RETRY_COUNT=0
IS_READY=0

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
  sleep 1
  RETRY_COUNT=$((RETRY_COUNT + 1))
  HTTP_CODE=$(curl -s -o /tmp/health_readiness.json -w "%{http_code}" "$READINESS_URL" || true)
  if [ "$HTTP_CODE" = "200" ]; then
    IS_READY=1
    break
  fi
  echo "⏳ 等待服务就绪响应... ($RETRY_COUNT/$MAX_RETRIES) [HTTP: $HTTP_CODE]"
done

if [ $IS_READY -ne 1 ]; then
  echo "❌ [FATAL] 等待服务就绪超时！"
  pm2 logs "${SERVICE_NAME}" --lines 30 --nostream || true
  exit 1
fi
READINESS_RES=$(curl -fsS "$READINESS_URL")
echo "✅ Readiness 探针检查通过: ${READINESS_RES}"

# ----------------------------------------------------
# Step 16: /health/liveliness
# ----------------------------------------------------
echo "▶️ [Step 16/18] Checking /health/liveliness..."
LIVELINESS_URL="${BASE_URL}/health/liveliness"
LIVELINESS_RES=$(curl -fsS "$LIVELINESS_URL")
echo "✅ Liveliness 探针检查通过: ${LIVELINESS_RES}"

# ----------------------------------------------------
# Step 17: /api/health
# ----------------------------------------------------
echo "▶️ [Step 17/18] Checking /api/health..."
HEALTH_URL="${BASE_URL}/api/health"
HEALTH_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$HEALTH_URL" || true)
if [ "$HEALTH_CODE" != "200" ]; then
  echo "❌ [FATAL] 冒烟测试失败：GET /api/health 返回 HTTP ${HEALTH_CODE}"
  exit 1
fi
echo "✅ API 冒烟测试通过！"

# ----------------------------------------------------
# Step 18: pm2 save
# ----------------------------------------------------
echo "▶️ [Step 18/18] Saving PM2 process state..."
pm2 save
echo "✅ pm2 save 完成！"

echo "=================================================="
echo "🎉 生产部署成功！(Zero-Defect Production Deployed Successfully)"
echo "服务名称: ${SERVICE_NAME}"
echo "环境模式: ${NODE_ENV}"
echo "发布阶段: Stage 3.3.2 生产最终收口"
echo "=================================================="
exit 0

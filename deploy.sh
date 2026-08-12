#!/bin/bash
# 宝塔面板环境部署与自愈脚本
# Description: 自动清理占用并重启 PM2 环境

echo "开始部署心语守护系统..."

# 清除占用 3000 端口的进程 (宝塔上如果遇到卡死)
PORT=3000
PID=$(lsof -t -i:$PORT)
if [ ! -z "$PID" ]; then
  echo "发现端口 $PORT 被 PID: $PID 占用，正在杀死进程..."
  kill -9 $PID
fi

# 清理 dev 锁
echo "清理缓存和锁文件..."
rm -rf .next/dev/lock
rm -rf dist

# 安装最新依赖
echo "安装依赖..."
npm install --production=false

# 构建前端与后端
echo "编译系统..."
npm run build

# 同步数据库 (此处针对 AliCloud PostgreSQL 预留命令)
echo "同步数据库结构..."
npx prisma db push

# 重启 PM2 进程
echo "启动 PM2 守护进程..."
if ! command -v pm2 &> /dev/null
then
    echo "未检测到 PM2，正在全局安装 PM2..."
    npm install -g pm2
fi

pm2 reload ecosystem.config.js || pm2 start ecosystem.config.js

echo "部署成功，系统已启动并在 PM2 中守护！"

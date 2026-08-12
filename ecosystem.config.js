/**
 * Ecosystem file for PM2 deployment
 * User request: "生成一份 ecosystem.config.js，让系统支持通过 PM2 进行守护运行，实现宕机自动重启"
 */
module.exports = {
  apps: [
    {
      name: "psych-system",
      script: "npm",
      args: "start",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      error_file: "./logs/err.log",
      out_file: "./logs/out.log",
      log_date_format: "YYYY-MM-DD HH:mm Z",
    },
  ],
};

/**
 * Ecosystem file for PM2 deployment
 * Uses CommonJS (.cjs) extension to guarantee compatibility with "type": "module" in package.json
 */
module.exports = {
  apps: [
    {
      name: "xl-backend",
      script: "dist/server.cjs",
      cwd: "./",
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
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
    },
  ],
};

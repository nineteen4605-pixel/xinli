/**
 * scripts/bootstrap-fresh-db.cjs
 *
 * 全新空数据库一键初始化脚本 (Fail-Closed)
 * 流程：
 * 1. 检查数据库是否为空（若已存在任何业务表，立即中止，防止覆盖破坏生产数据）
 * 2. 执行 prisma/baseline/20260923_current_schema.sql 一次性建全全部生产数据表与索引
 * 3. 在 _prisma_migrations 表写入 0-11 全部迁移的 resolve 记录（使用真实文件 SHA256）
 * 4. 调用 prisma/seed.ts 注入基础账号与年级配置
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');
require('dotenv').config();

const BASELINE_SQL_PATH = path.resolve(__dirname, '../prisma/baseline/20260923_current_schema.sql');
const MIGRATIONS_DIR = path.resolve(__dirname, '../prisma/migrations');

async function bootstrap() {
  console.log('====================================================');
  console.log('🚀 [Fresh DB Bootstrap] 启动全新数据库一键部署与初始化');
  console.log('====================================================\n');

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('❌ [FATAL] 未找到环境变量 DATABASE_URL！');
    process.exit(1);
  }

  if (!fs.existsSync(BASELINE_SQL_PATH)) {
    console.error(`❌ [FATAL] 未找到 Baseline SQL 文件: ${BASELINE_SQL_PATH}`);
    process.exit(1);
  }

  // 解析 MySQL URL
  const mysql = require('mysql2/promise');
  let connection;
  try {
    connection = await mysql.createConnection(databaseUrl);
  } catch (err) {
    console.error('❌ [FATAL] 无法连接到目标 MySQL 数据库:', err.message);
    process.exit(1);
  }

  try {
    // 1. 检查数据库是否非空 (Fail-Closed)
    console.log('[1/4] 检查目标数据库是否为空...');
    const [tables] = await connection.query('SHOW TABLES');
    if (tables.length > 0) {
      console.error(`❌ [FAIL-CLOSED] 目标数据库非空！已存在 ${tables.length} 张表，严禁覆盖现有数据库！`);
      process.exit(1);
    }
    console.log('      目标数据库为空，安全检查通过。');

    // 2. 执行 Baseline 建表 SQL
    console.log('[2/4] 执行全新 Baseline 建表 SQL...');
    const baselineSql = fs.readFileSync(BASELINE_SQL_PATH, 'utf-8');
    
    // 按分号与换行拆分 SQL 语句
    const statements = baselineSql
      .split(/;\s*$/m)
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    for (const stmt of statements) {
      if (stmt) {
        await connection.query(stmt);
      }
    }
    console.log(`      成功执行 ${statements.length} 条建表及约束语句。`);

    // 3. 创建并写入 _prisma_migrations 记录
    console.log('[3/4] 初始化 Prisma 迁移日志表 (_prisma_migrations)...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`_prisma_migrations\` (
        \`id\` VARCHAR(36) PRIMARY KEY,
        \`checksum\` VARCHAR(64) NOT NULL,
        \`finished_at\` DATETIME(3),
        \`migration_name\` VARCHAR(255) NOT NULL,
        \`logs\` TEXT,
        \`rolled_back_at\` DATETIME(3),
        \`started_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`applied_steps_count\` INTEGER UNSIGNED NOT NULL DEFAULT 0
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    `);

    const migrationDirs = fs.readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .sort();

    for (const dirName of migrationDirs) {
      const sqlFile = path.join(MIGRATIONS_DIR, dirName, 'migration.sql');
      if (fs.existsSync(sqlFile)) {
        const content = fs.readFileSync(sqlFile);
        const checksum = crypto.createHash('sha256').update(content).digest('hex');
        const id = crypto.randomUUID();
        const now = new Date();

        await connection.query(`
          INSERT INTO \`_prisma_migrations\` 
          (\`id\`, \`checksum\`, \`finished_at\`, \`migration_name\`, \`logs\`, \`rolled_back_at\`, \`started_at\`, \`applied_steps_count\`)
          VALUES (?, ?, ?, ?, NULL, NULL, ?, 1)
        `, [id, checksum, now, dirName, now]);

        console.log(`      ✅ 已记录迁移 [${dirName}] (SHA256: ${checksum.slice(0, 12)}...)`);
      }
    }

    // 4. 执行 Seed 注入基础数据
    console.log('[4/4] 注入基础初始数据 (Seed)...');
    execSync('npx tsx prisma/seed.ts', { stdio: 'inherit' });

    console.log('\n====================================================');
    console.log('✅ [SUCCESS] 全新数据库初始化完毕！系统已就绪。');
    console.log('====================================================\n');
  } catch (err) {
    console.error('❌ [FATAL] 初始化过程中出现致命错误:', err);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

if (require.main === module) {
  bootstrap();
}

module.exports = { bootstrap };

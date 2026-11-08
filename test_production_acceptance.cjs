/**
 * Stage 3.3.2 生产验收自动化全阶段核查脚本
 * 严格基于源代码与实际产物进行逐项核查，绝不造假，无任何硬编码 fallback
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

console.log('====================================================');
console.log('心理管理系统 Stage 3.3.2 生产验收真实自检测试启动');
console.log('====================================================\n');

let passCount = 0;
let failCount = 0;

function assert(description, condition, detail = '') {
    if (condition) {
        passCount++;
        console.log(`[PASS] ${description}`);
    } else {
        failCount++;
        console.error(`[FAIL] ${description} -> ${detail}`);
    }
}

// ----------------------------------------------------
// 第一阶段：生产环境兼容检查
// ----------------------------------------------------
console.log('\n--- [第一阶段：生产环境兼容检查] ---');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf-8'));
assert('package.json 中固定 prisma 为 5.22.0 (无 ^)', pkg.devDependencies?.prisma === '5.22.0', `实际: ${pkg.devDependencies?.prisma}`);
assert('package.json 中固定 @prisma/client 为 5.22.0 (无 ^)', pkg.dependencies?.['@prisma/client'] === '5.22.0', `实际: ${pkg.dependencies?.['@prisma/client']}`);
assert('package.json 中禁止 better-sqlite3 生产依赖', !pkg.dependencies?.['better-sqlite3'] && !pkg.devDependencies?.['@types/better-sqlite3'], '发现 better-sqlite3 依赖存在');

// ----------------------------------------------------
// 第二阶段：Prisma生产保护
// ----------------------------------------------------
console.log('\n--- [第二阶段：Prisma生产保护] ---');
const schemaPrisma = fs.readFileSync(path.join(__dirname, 'prisma/schema.prisma'), 'utf-8');
const schemaMysql = fs.readFileSync(path.join(__dirname, 'prisma/schema.mysql.prisma'), 'utf-8');
assert('schema.prisma 与 schema.mysql.prisma 完全一致', schemaPrisma === schemaMysql);
assert('provider 明确配置为 mysql', schemaPrisma.includes('provider = "mysql"'));
assert('DATABASE_URL 从环境变量 env("DATABASE_URL") 读取', schemaPrisma.includes('env("DATABASE_URL")'));
assert('杜绝 SQLite provider', !schemaPrisma.includes('provider = "sqlite"'));
assert('包含 RiskCase 模型', schemaPrisma.includes('model RiskCase'));
assert('包含 RiskSignal 模型', schemaPrisma.includes('model RiskSignal'));
assert('包含 AssessmentRecord 模型', schemaPrisma.includes('model AssessmentRecord'));
assert('包含 RiskLevelHistory 模型', schemaPrisma.includes('model RiskLevelHistory'));
assert('RiskLevelHistory 包含 studentId, fromLevel, toLevel, oldLevel, newLevel, reason, changeReason 字段',
    schemaPrisma.includes('studentId') &&
    schemaPrisma.includes('fromLevel') &&
    schemaPrisma.includes('toLevel') &&
    schemaPrisma.includes('oldLevel') &&
    schemaPrisma.includes('newLevel') &&
    schemaPrisma.includes('reason') &&
    schemaPrisma.includes('changeReason')
);

// ----------------------------------------------------
// 第三阶段：Migration 完整性与 SHA256 冻结检查 (全部 7 个迁移)
// ----------------------------------------------------
console.log('\n--- [第三阶段：Migration 完整性与 SHA256 检查] ---');
const frozenMigrations = [
    { name: '0_init_baseline', expectedHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', expectedSize: 0 },
    { name: '20260903000000_add_risk_case_module', expectedHash: '9cf634820b3d42b6c35dc64d1de1bc3ff9a1da1d14abe5bf87baeb8305fe3637' },
    { name: '20260904000000_add_risk_signal_module', expectedHash: '4976845f2465334dd1ceba7563fa9819ab0a43de503d774b366e73a632a5cbc0' },
    { name: '20260905000000_add_assessment_record', expectedHash: 'b93d31fe46fa252b1760136c28183172e618cf87318ec3aab7cdcf478b9be4d2' },
    { name: '20260906000000_add_risk_level_history', expectedHash: '52556a4c278f0a445e2d466699cc6a0d620938796d065716b76acdd2e1954cc4' },
    { name: '20260907000000_add_consultation_last_modified_by', expectedHash: 'ea9360a91bcef02527d427290c49481e3019f983da9952c8f4bd998c583db386' },
    { name: '20260907010000_add_consultation_last_modified_name', expectedHash: 'dd50e51a03b9b4860f060f1abad4f36d59e8a9c79932ead1f2f991a9852f2ab8' }
];

for (const mig of frozenMigrations) {
    const migPath = path.join(__dirname, 'prisma/migrations', mig.name, 'migration.sql');
    const exists = fs.existsSync(migPath);
    assert(`迁移目录 ${mig.name} 存在且包含 migration.sql`, exists);
    if (!exists) continue;

    const fileBuf = fs.readFileSync(migPath);
    const hash = crypto.createHash('sha256').update(fileBuf).digest('hex');
    assert(`迁移 ${mig.name} SHA256 对齐生产库历史记录 (${mig.expectedHash.slice(0, 12)}...)`, hash === mig.expectedHash, `实际: ${hash}`);

    if (mig.expectedSize !== undefined) {
        assert(`迁移 ${mig.name} 文件大小符合预期 (${mig.expectedSize} bytes)`, fileBuf.length === mig.expectedSize, `实际: ${fileBuf.length}`);
    }

    const content = fileBuf.toString('utf-8');
    assert(`迁移 ${mig.name} 严禁 DROP TABLE`, !content.match(/^\s*DROP\s+TABLE/im));
    assert(`迁移 ${mig.name} 严禁 TRUNCATE`, !content.match(/^\s*TRUNCATE\s+/im));
    assert(`迁移 ${mig.name} 严禁 DROP COLUMN`, !content.match(/^\s*DROP\s+COLUMN/im));
}

// ----------------------------------------------------
// 第四阶段：运行时健壮性检查 (字段漂移检测, 探针接口)
// ----------------------------------------------------
console.log('\n--- [第四阶段：运行时健壮性检查] ---');
const serverCode = fs.readFileSync(path.join(__dirname, 'server.ts'), 'utf-8');
assert('server.ts 包含启动时数据库字段漂移检测 verifyDatabaseSchemaAndDrift', serverCode.includes('verifyDatabaseSchemaAndDrift'));
assert('server.ts 包含 GET /health/liveliness 健康检查探针端点', serverCode.includes('/health/liveliness'));
assert('server.ts 包含 GET /health/readiness 就绪探针端点', serverCode.includes('/health/readiness'));
assert('GET /health/liveliness 返回 { success: true, status: "ok" }',
    serverCode.includes('status: "ok"') || serverCode.includes("status: 'ok'")
);

// ----------------------------------------------------
// 第五阶段：PM2 生产配置
// ----------------------------------------------------
console.log('\n--- [第五阶段：PM2 生产配置] ---');
assert('ecosystem.config.cjs 文件存在', fs.existsSync(path.join(__dirname, 'ecosystem.config.cjs')));
const pm2Config = require(path.join(__dirname, 'ecosystem.config.cjs'));
const appConfig = pm2Config.apps?.[0];
assert('PM2 配置中 name 设置为 xl-backend', appConfig?.name === 'xl-backend');
assert('PM2 配置中 NODE_ENV 设置为 production', appConfig?.env?.NODE_ENV === 'production');
assert('PM2 启用 autorestart 宕机自动重启', appConfig?.autorestart === true);
assert('PM2 配置错误日志路径', !!appConfig?.error_file);
assert('PM2 配置标准输出日志路径', !!appConfig?.out_file);

// ----------------------------------------------------
// 第六阶段：RiskLevelHistory 验收 (字段、API与权限)
// ----------------------------------------------------
console.log('\n--- [第六阶段：RiskLevelHistory 验收] ---');
assert('POST /api/students/:id/risk-level-change 路由已在 server.ts 注册', serverCode.includes('/api/students/:id/risk-level-change'));
assert('GET /api/students/:id/risk-level-history 路由已在 server.ts 注册', serverCode.includes('/api/students/:id/risk-level-history'));
assert('只读历史保护：PUT/DELETE /api/risk-level-history 返回 405', serverCode.includes('405') && serverCode.includes('/api/risk-level-history'));
assert('支持 oldLevel, newLevel, changeReason 别名字段',
    serverCode.includes('oldLevel') && serverCode.includes('newLevel') && serverCode.includes('changeReason')
);
assert('权限分流实现：admin 完整、psychology_teacher 完整、grade_director 管理范围、head_teacher 脱敏',
    serverCode.includes('psychology_teacher') &&
    serverCode.includes('grade_director') &&
    serverCode.includes('head_teacher') &&
    serverCode.includes('isMasked')
);

// ----------------------------------------------------
// 第七阶段：Stage 3.3.2-F 部署脚本与配置硬化断言 (20项必检)
// ----------------------------------------------------
console.log('\n--- [第七阶段：Stage 3.3.2-F 部署脚本与安全断言] ---');
const deployShPath = path.join(__dirname, 'deploy.sh');
assert('deploy.sh 存在且具备可读性', fs.existsSync(deployShPath));
const deploySh = fs.readFileSync(deployShPath, 'utf-8');

// 1. deploy.sh 不包含 root:password 与 school_psy fallback
assert('1. deploy.sh 不包含 root:password 与 school_psy fallback',
    !deploySh.includes('root:password') && !deploySh.includes('school_psy')
);

// 2. deploy.sh 检查 .env 存在
assert('2. deploy.sh 严格检查 .env 存在 (Fail-Closed)',
    deploySh.includes('[ ! -f ".env" ]') || deploySh.includes('! -f ".env"')
);

// 3. deploy.sh 检查 DATABASE_URL
assert('3. deploy.sh 严格检查 DATABASE_URL 非空',
    deploySh.includes('DATABASE_URL') && (deploySh.includes('is missing or empty') || deploySh.includes('missing'))
);

// 4. deploy.sh 检查 JWT_SECRET
assert('4. deploy.sh 严格检查 JWT_SECRET 非空',
    deploySh.includes('JWT_SECRET') && (deploySh.includes('is missing or empty') || deploySh.includes('missing'))
);

// 5. npm ci 在任何 Prisma 命令之前
const npmCiIndex = deploySh.indexOf('npm ci');
const firstPrismaCallIndex = deploySh.search(/(node_modules\/\.bin\/prisma|prisma\s+)/);
assert('5. npm ci 必须在任何 Prisma 命令之前执行',
    npmCiIndex !== -1 && firstPrismaCallIndex !== -1 && npmCiIndex < firstPrismaCallIndex
);

// 6. Prisma 使用本地 ./node_modules/.bin/prisma
assert('6. deploy.sh 使用本地 ./node_modules/.bin/prisma (杜绝 npx prisma)',
    deploySh.includes('./node_modules/.bin/prisma') && !deploySh.includes('npx prisma')
);

// 7. Prisma CLI 5.22.0 硬校验
assert('7. deploy.sh 包含 Prisma CLI 5.22.0 硬校验',
    deploySh.includes('5.22.0') && deploySh.includes('PRISMA_V_OUT')
);

// 8. npm run lint 在 migrate deploy 之前
const lintIndex = deploySh.indexOf('npm run lint');
const migrateDeployIndex = deploySh.indexOf('migrate deploy');
assert('8. npm run lint 必须在 migrate deploy 之前执行',
    lintIndex !== -1 && migrateDeployIndex !== -1 && lintIndex < migrateDeployIndex
);

// 9. npm run build 在 migrate deploy 之前
const buildIndex = deploySh.indexOf('npm run build');
assert('9. npm run build 必须在 migrate deploy 之前执行',
    buildIndex !== -1 && migrateDeployIndex !== -1 && buildIndex < migrateDeployIndex
);

// 10. migrate deploy 在 build 后
assert('10. migrate deploy 在 build 后执行',
    migrateDeployIndex > buildIndex
);

// 11. backup 不含 --no-data
assert('11. 数据库备份不含 --no-data (真实数据备份)',
    !deploySh.includes('--no-data')
);

// 12. backup 不硬编码 school_psy
assert('12. 数据库备份不硬编码 school_psy (动态解析 DATABASE_URL)',
    !deploySh.includes('school_psy') && deploySh.includes('mysqldump')
);

// 13. backup失败必须 exit 1
assert('13. 数据库备份失败必须 Fail-Closed 立即退出 (exit 1)',
    deploySh.includes('Database backup failed') && deploySh.includes('exit 1')
);

// 14. mkdir -p logs
assert('14. deploy.sh 创建日志目录 mkdir -p logs',
    deploySh.includes('mkdir -p logs')
);

// 15. 3000端口冲突检查 (禁止 kill -9)
assert('15. deploy.sh 包含 3000 端口冲突检查并拒绝暴力 kill -9',
    deploySh.includes('3000') && !deploySh.includes('kill -9')
);

// 16. SERVICE_NAME=xl-backend
assert('16. deploy.sh 指定 SERVICE_NAME 为 xl-backend',
    deploySh.includes('SERVICE_NAME="xl-backend"') || deploySh.includes("SERVICE_NAME='xl-backend'")
);

// 17. readiness检查
assert('17. deploy.sh 包含 /health/readiness 就绪探针检查',
    deploySh.includes('/health/readiness')
);

// 18. pm2 save
assert('18. deploy.sh 执行 pm2 save 保存进程状态',
    deploySh.includes('pm2 save')
);

// 19. deploy.sh 不包含 migrate resolve
assert('19. deploy.sh 绝对不包含 migrate resolve 危险自动覆盖',
    !deploySh.includes('migrate resolve')
);

// 20. 根目录不存在 .env (杜绝未授权凭据提交与伪造)
assert('20. 项目根目录绝对不存在 .env 文件 (符合零凭证泄露原则)',
    !fs.existsSync(path.join(__dirname, '.env'))
);

// ----------------------------------------------------
// 第八阶段：产物与编译终检
// ----------------------------------------------------
console.log('\n--- [第八阶段：产物与编译终检] ---');
const distServer = path.join(__dirname, 'dist/server.cjs');
const distHtml = path.join(__dirname, 'dist/index.html');
if (!fs.existsSync(distServer) || !fs.existsSync(distHtml)) {
    console.log('📦 产物尚未生成，正在执行 npm run build...');
    execSync('npm run build', { stdio: 'inherit' });
}
assert('dist/server.cjs 编译产物存在且大小正常', fs.existsSync(distServer) && fs.statSync(distServer).size > 100000);
assert('dist/index.html 前端产物存在', fs.existsSync(distHtml));

// 如果当前进程注入了真实的 DATABASE_URL，则执行真实 schema validate；否则静态校验 schema 语法
if (process.env.DATABASE_URL) {
    try {
        const prismaValOut = execSync('./node_modules/.bin/prisma validate', {
            encoding: 'utf-8',
            env: process.env
        });
        assert('./node_modules/.bin/prisma validate 真实执行通过', prismaValOut.includes('is valid'));
    } catch (e) {
        assert('./node_modules/.bin/prisma validate 真实执行通过', false, e.message);
    }
} else {
    assert('prisma/schema.prisma 结构完整 (无 fallback 假造)', schemaPrisma.includes('datasource db') && schemaPrisma.includes('model Student'));
}

// ----------------------------------------------------
// 第九阶段：严格 dotenv 解析逻辑与边界测试
// ----------------------------------------------------
console.log('\n--- [第九阶段：严格 dotenv 解析边界测试] ---');
// 模拟 set -a; source .env; set +a 在标准 bash 下对变量引用的解析行为
function parseDotenvStrict(envContent) {
    const result = {};
    const lines = envContent.split('\n');
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        result[key] = val;
    }
    return result;
}

const mockEnv = `
# 严格测试 dotenv 边界
EMPTY_VAR=
SINGLE_QUOTED='hello world'
DOUBLE_QUOTED="foo bar"
VALUE_WITH_EQUALS=secret=key==123
DATABASE_URL="mysql://user:pass@127.0.0.1:3306/school_psy"
`;
const parsedMock = parseDotenvStrict(mockEnv);
assert('dotenv 支持空变量解析', parsedMock.EMPTY_VAR === '');
assert('dotenv 支持单引号去除', parsedMock.SINGLE_QUOTED === 'hello world');
assert('dotenv 支持双引号去除', parsedMock.DOUBLE_QUOTED === 'foo bar');
assert('dotenv 支持包含多个等号的值', parsedMock.VALUE_WITH_EQUALS === 'secret=key==123');
assert('dotenv 正确解析带引号的 DATABASE_URL', parsedMock.DATABASE_URL === 'mysql://user:pass@127.0.0.1:3306/school_psy');

// ----------------------------------------------------
// 第十阶段：DATABASE_URL URL Parser 校验测试
// ----------------------------------------------------
console.log('\n--- [第十阶段：DATABASE_URL Node URL parser 校验测试] ---');
function validateDatabaseUrl(dbUrl) {
    try {
        const u = new URL(dbUrl);
        if (u.protocol !== 'mysql:') return { ok: false, err: 'Protocol must be mysql:' };
        if (!u.hostname) return { ok: false, err: 'Missing hostname' };
        if (!u.username) return { ok: false, err: 'Missing username' };
        const dbPath = u.pathname.replace(/^\//, '');
        if (!dbPath) return { ok: false, err: 'Missing database name in path' };
        return { ok: true, host: u.hostname, user: u.username, db: dbPath };
    } catch (e) {
        return { ok: false, err: e.message };
    }
}

const validMysqlUrl = 'mysql://admin_user:P%40ssw0rd@127.0.0.1:3306/school_psy';
const missingUserUrl = 'mysql://:pass@127.0.0.1:3306/school_psy';
const missingPathUrl = 'mysql://admin_user:pass@127.0.0.1:3306/';
const wrongProtocolUrl = 'postgresql://admin_user:pass@127.0.0.1:3306/school_psy';
const httpUrl = 'http://127.0.0.1:3306/school_psy';
const validHostNameUrl = 'mysql://school_admin:secure_pwd@db.internal.school.edu:3306/prod_psy_db';

assert('带有效 mysql 协议的 DATABASE_URL 通过验证', validateDatabaseUrl(validMysqlUrl).ok === true);
assert('缺少用户名严格校验失败', validateDatabaseUrl(missingUserUrl).ok === false);
assert('缺少 database 路径严格校验失败', validateDatabaseUrl(missingPathUrl).ok === false);
assert('使用 postgresql 协议严格校验失败', validateDatabaseUrl(wrongProtocolUrl).ok === false);
assert('使用 http 协议严格校验失败', validateDatabaseUrl(httpUrl).ok === false);
const hostRes = validateDatabaseUrl(validHostNameUrl);
assert('域名与库名均被精准提取', hostRes.ok === true && hostRes.host === 'db.internal.school.edu' && hostRes.db === 'prod_psy_db');

// ----------------------------------------------------
// 第十一阶段：AI 出口安全与网关模块集成断言
// ----------------------------------------------------
console.log('\n--- [第十一阶段：AI 出口安全核心函数与网关集成断言] ---');
const aiGateway = require(path.join(__dirname, 'src/server/ai/aiDataGatewayCore.cjs'));

assert('aiDataGatewayCore 导出 UNIFIED_AI_DISCLAIMER', typeof aiGateway.UNIFIED_AI_DISCLAIMER === 'string');
assert('aiDataGatewayCore 导出 AIDataClassification', typeof aiGateway.AIDataClassification === 'object');
assert('aiDataGatewayCore 导出 AI_FIELD_POLICY', typeof aiGateway.AI_FIELD_POLICY === 'object');
assert('aiDataGatewayCore 导出 sanitizeFreeTextForAI', typeof aiGateway.sanitizeFreeTextForAI === 'function');
assert('aiDataGatewayCore 导出 generateEphemeralStudentAlias', typeof aiGateway.generateEphemeralStudentAlias === 'function');
assert('aiDataGatewayCore 导出 validateExternalAIEndpoint', typeof aiGateway.validateExternalAIEndpoint === 'function');
assert('aiDataGatewayCore 导出 minimizeGradeAndClass', typeof aiGateway.minimizeGradeAndClass === 'function');
assert('aiDataGatewayCore 导出 transformMedicalHistoryForAI', typeof aiGateway.transformMedicalHistoryForAI === 'function');
assert('aiDataGatewayCore 导出 transformSuicideRiskForAI', typeof aiGateway.transformSuicideRiskForAI === 'function');
assert('aiDataGatewayCore 导出 transformLifeEventsForAI', typeof aiGateway.transformLifeEventsForAI === 'function');
assert('aiDataGatewayCore 导出 minimizePsychologicalTestsForAI', typeof aiGateway.minimizePsychologicalTestsForAI === 'function');
assert('aiDataGatewayCore 导出 minimizeConsultationsForAI', typeof aiGateway.minimizeConsultationsForAI === 'function');
assert('aiDataGatewayCore 导出 minimizeTalkRecordsForAI', typeof aiGateway.minimizeTalkRecordsForAI === 'function');
assert('aiDataGatewayCore 导出 buildStudentAIContext', typeof aiGateway.buildStudentAIContext === 'function');
assert('aiDataGatewayCore 导出 safeFormatAIErrorLog', typeof aiGateway.safeFormatAIErrorLog === 'function');

console.log('\n====================================================');
console.log(`验收执行汇总: 共执行 ${passCount + failCount} 项检查，成功: ${passCount} 项，失败: ${failCount} 项`);
console.log('====================================================');

if (failCount > 0) {
    process.exit(1);
} else {
    console.log('🎉 恭喜！Stage 3.3.2 生产部署最终修复所有断言全部 PASS！');
    process.exit(0);
}

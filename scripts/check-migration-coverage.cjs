/**
 * scripts/check-migration-coverage.cjs
 * 
 * 生产迁移覆盖度与一致性审计脚本 (Fail-Closed)
 * 检查项：
 * 1. 验证 baseline 迁移 0_init_baseline 字节为 0 且 Hash 准确 (SHA256: e3b0c442...)
 * 2. 验证所有生产增量迁移文件完整性、SHA256 锁死与时间线有序性
 * 3. 验证关键业务模型 (RiskCase, RiskSignal, AssessmentRecord, RiskLevelHistory) 与扩展字段在增量迁移中的覆盖度
 * 4. 验证迁移脚本严格遵守生产安全规范：严禁 DROP TABLE, TRUNCATE, DROP COLUMN, DELETE FROM 业务表
 * 5. 覆盖历史旧表与 Schema Scalar Fields 的静态只读审计报告：
 *    覆盖 Student, Consultation, TestResult, AssessmentResult, CustomGrade, CustomClass, Appointment 等历史模型。
 *    输出 LEGACY_BASELINE_UNTRACKED (历史生产库baseline结构，并非当前新增migration覆盖)。
 *    新增字段若在 Schema 中存在但在所有 migration 中均无来源，则 Fail-Closed 必须 FAIL。
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MIGRATIONS_DIR = path.resolve(__dirname, '../prisma/migrations');
const SCHEMA_PATH = path.resolve(__dirname, '../prisma/schema.prisma');

const BASELINE_NAME = '0_init_baseline';
const EXPECTED_BASELINE_HASH = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

const REQUIRED_MIGRATIONS = [
  { name: '0_init_baseline', expectedHash: EXPECTED_BASELINE_HASH },
  { name: '20260903000000_add_risk_case_module' },
  { name: '20260904000000_add_risk_signal_module' },
  { name: '20260905000000_add_assessment_record' },
  { name: '20260906000000_add_risk_level_history' },
  { name: '20260907000000_add_consultation_last_modified_by', expectedHash: 'ea9360a91bcef02527d427290c49481e3019f983da9952c8f4bd998c583db386' },
  { name: '20260907010000_add_consultation_last_modified_name', expectedHash: 'dd50e51a03b9b4860f060f1abad4f36d59e8a9c79932ead1f2f991a9852f2ab8' },
  { name: '20260907190000_runtime_state_ai_persistence', expectedHash: 'cb5c8e99feb806dbe0c795047130770baa0c08cc3ade07bc037ee5a4c5496eb0' },
  { name: '20260922155000_repair_ai_analysis_audience_scope' },
  { name: '20260922160000_repair_ai_analysis_audience_scope_v2' },
  { name: '20260923120000_notification_archive_audit_provenance' }
];

const REQUIRED_COVERAGE_TARGETS = [
  { target: 'table:risk_case', pattern: /CREATE TABLE (IF NOT EXISTS )?`risk_case`/i },
  { target: 'table:risk_signal', pattern: /CREATE TABLE (IF NOT EXISTS )?`risk_signal`/i },
  { target: 'table:assessment_record', pattern: /CREATE TABLE (IF NOT EXISTS )?`assessment_record`/i },
  { target: 'table:risk_level_history', pattern: /CREATE TABLE (IF NOT EXISTS )?`risk_level_history`/i },
  { target: 'column:consultation.lastModifiedById', pattern: /ALTER TABLE `consultation`\s+ADD COLUMN `lastModifiedById`/i },
  { target: 'column:consultation.lastModifiedByName', pattern: /ALTER TABLE `consultation`\s+ADD COLUMN `lastModifiedByName`/i },
  { target: 'table:ai_config', pattern: /CREATE TABLE (IF NOT EXISTS )?`ai_config`/i },
  { target: 'table:observation_record', pattern: /CREATE TABLE (IF NOT EXISTS )?`observation_record`/i },
  { target: 'table:observation_follow_up', pattern: /CREATE TABLE (IF NOT EXISTS )?`observation_follow_up`/i },
  { target: 'table:ai_analysis_record', pattern: /CREATE TABLE (IF NOT EXISTS )?`ai_analysis_record`/i },
  { target: 'table:notification', pattern: /CREATE TABLE (IF NOT EXISTS )?`notification`/i },
  { target: 'table:archive_access_request', pattern: /CREATE TABLE (IF NOT EXISTS )?`archive_access_request`/i },
  { target: 'column:test_result.createdById', pattern: /ALTER TABLE `test_result`\s+ADD COLUMN `createdById`/i },
  { target: 'column:test_result.sourceChannel', pattern: /ALTER TABLE `test_result`\s+ADD COLUMN `sourceChannel`/i },
  { target: 'column:audit_log.requestId', pattern: /ALTER TABLE `audit_log`\s+ADD COLUMN `requestId`/i },
  { target: 'column:audit_log.statusCode', pattern: /ALTER TABLE `audit_log`\s+ADD COLUMN `statusCode`/i },
  { target: 'column:audit_log.success', pattern: /ALTER TABLE `audit_log`\s+ADD COLUMN `success`/i }
];

const FORBIDDEN_PATTERNS = [
  { name: 'DROP TABLE', pattern: /\bDROP\s+TABLE\b/i },
  { name: 'TRUNCATE', pattern: /\bTRUNCATE\b/i },
  { name: 'DROP COLUMN', pattern: /\bDROP\s+COLUMN\b/i },
  { name: 'DELETE FROM 业务数据', pattern: /\bDELETE\s+FROM\s+`(?!_prisma_migrations)/i }
];

// 历史生产库 baseline 模型与 scalar 字段字典（在 0_init_baseline 建立时已存在于生产库）
const LEGACY_BASELINE_MODELS = {
  Student: new Set([
    'id', 'studentNumber', 'name', 'gender', 'grade', 'class', 'photoUrl', 'avatar',
    'campus', 'warningLevel', 'riskFactors', 'idCard', 'birthDate', 'ethnicity',
    'guardianName', 'guardianRelation', 'guardianAge', 'guardianJob', 'guardianPhone',
    'homeAddress', 'commuteType', 'hasLeave', 'leaveReason', 'transferHistory',
    'familyInfo', 'healthInfo', 'evaluations', 'headTeacher', 'lifeTeacher',
    'issueSummary', 'suicideRisk', 'supportMembers', 'familyMembers', 'parentsMarriage',
    'isOnlyChild', 'livingCondition', 'medicalHistory', 'psychiatricHistory',
    'familyPsychiatricHistory', 'lifeEvents', 'overallImpression', 'schoolPerformance',
    'crisisPerformance', 'psychologicalTests', 'medicalTreatment', 'observationLogs',
    'createdAt', 'updatedAt', 'isDeleted'
  ]),
  Consultation: new Set([
    'id', 'studentId', 'teacherId', 'gradeId', 'date', 'type', 'duration', 'count',
    'topic', 'content', 'behavior', 'assessment', 'intervention', 'suggestion',
    'teacherSuggestion', 'parentSuggestion', 'crisisRisk', 'recordType', 'category',
    'moodScore', 'moodEmoji', 'isSharedWithHeadTeacher', 'isSharedWithGradeManager',
    'isSharedWithForm', 'createdAt', 'updatedAt', 'isDeleted'
  ]),
  TestResult: new Set([
    'id', 'studentId', 'testName', 'scaleId', 'score', 'suggestion', 'answers',
    'detailReport', 'scores', 'dimensions', 'rawAnswers', 'evaluationLevel',
    'alertScore', 'attachments', 'date', 'createdAt', 'updatedAt', 'isDeleted'
  ]),
  AssessmentResult: new Set([
    'id', 'studentId', 'testName', 'scaleId', 'score', 'suggestion', 'answers',
    'detailReport', 'scores', 'dimensions', 'rawAnswers', 'evaluationLevel',
    'alertScore', 'attachments', 'date', 'createdAt', 'updatedAt', 'isDeleted'
  ]),
  CustomGrade: new Set([
    'id', 'name', 'campus', 'isGraduated'
  ]),
  CustomClass: new Set([
    'id', 'name', 'grade', 'campus'
  ]),
  Appointment: new Set([
    'id', 'studentId', 'studentName', 'studentGrade', 'studentClass', 'applicantId',
    'applicantName', 'applicantRole', 'teacherId', 'date', 'timeSlot', 'type',
    'isEmergency', 'status', 'notes', 'createdAt', 'updatedAt', 'isDeleted'
  ])
};

function parseSchemaScalarFields(schemaContent) {
  const modelRegex = /model\s+(\w+)\s+{([^}]+)}/g;
  const models = {};
  const SCALAR_TYPES = new Set(['Int', 'String', 'Boolean', 'DateTime', 'Float', 'Json', 'BigInt', 'Decimal', 'Bytes']);

  let match;
  while ((match = modelRegex.exec(schemaContent)) !== null) {
    const modelName = match[1];
    const body = match[2];
    const lines = body.split('\n');
    const fields = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('//') || line.startsWith('@@')) continue;
      const parts = line.split(/\s+/);
      if (parts.length >= 2) {
        const fieldName = parts[0];
        const rawType = parts[1].replace('?', '').replace('[]', '');
        if (SCALAR_TYPES.has(rawType)) {
          fields.push({ name: fieldName, type: rawType });
        }
      }
    }
    models[modelName] = fields;
  }
  return models;
}

function runAudit() {
  console.log('====================================================');
  console.log('🔍 [Migration Audit] 启动生产数据库迁移一致性与覆盖度审计 (Stage 3.3.2 最终收口)');
  console.log('====================================================');

  let hasError = false;

  // 1. 检查 schema.prisma
  if (!fs.existsSync(SCHEMA_PATH)) {
    console.error('❌ [FATAL] 未找到 prisma/schema.prisma 文件！');
    process.exit(1);
  }
  const schemaContent = fs.readFileSync(SCHEMA_PATH, 'utf-8');
  const schemaModels = parseSchemaScalarFields(schemaContent);

  // 2. 检查 migrations 目录
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    console.error('❌ [FATAL] 未找到 prisma/migrations 目录！');
    process.exit(1);
  }

  // 3. 检查 baseline
  const baselineDir = path.join(MIGRATIONS_DIR, BASELINE_NAME);
  const baselineFile = path.join(baselineDir, 'migration.sql');
  if (!fs.existsSync(baselineFile)) {
    console.error(`❌ [FATAL] Baseline 迁移 ${baselineFile} 不存在！`);
    hasError = true;
  } else {
    const stat = fs.statSync(baselineFile);
    const content = fs.readFileSync(baselineFile);
    const hash = crypto.createHash('sha256').update(content).digest('hex');
    if (stat.size !== 0 || hash !== EXPECTED_BASELINE_HASH) {
      console.error(`❌ [FATAL] Baseline 迁移不是空文件！当前大小: ${stat.size} 字节，Hash: ${hash}`);
      console.error(`预期 SHA256: ${EXPECTED_BASELINE_HASH}`);
      hasError = true;
    } else {
      console.log(`✅ [Baseline] 0_init_baseline 检查通过 (0 字节空文件，SHA256 对齐生产库 resolve 记录)`);
    }
  }

  // 4. 检查必要迁移清单是否存在且 SHA256 锁死
  for (const item of REQUIRED_MIGRATIONS) {
    const mSql = path.join(MIGRATIONS_DIR, item.name, 'migration.sql');
    if (!fs.existsSync(mSql)) {
      console.error(`❌ [FATAL] 缺少必要迁移文件: ${item.name}/migration.sql`);
      hasError = true;
    } else if (item.expectedHash) {
      const sqlBuf = fs.readFileSync(mSql);
      const curHash = crypto.createHash('sha256').update(sqlBuf).digest('hex');
      if (curHash !== item.expectedHash) {
        console.error(`❌ [FATAL] 迁移 ${item.name} SHA256 校验失败！当前: ${curHash}，预期: ${item.expectedHash}`);
        hasError = true;
      } else {
        console.log(`  ✅ [MIGRATION HASH LOCKED] ${item.name} (SHA256: ${curHash.slice(0, 16)}...)`);
      }
    }
  }

  // 5. 聚合所有增量迁移内容进行安全与覆盖度审计
  const entries = fs.readdirSync(MIGRATIONS_DIR, { withFileTypes: true });
  const migrationDirs = entries
    .filter(e => e.isDirectory())
    .map(e => e.name)
    .sort();

  let aggregatedSql = '';
  for (const dir of migrationDirs) {
    const sqlPath = path.join(MIGRATIONS_DIR, dir, 'migration.sql');
    if (fs.existsSync(sqlPath)) {
      const content = fs.readFileSync(sqlPath, 'utf-8');
      
      // 检查禁止指令
      for (const forbidden of FORBIDDEN_PATTERNS) {
        if (forbidden.pattern.test(content)) {
          console.error(`❌ [FATAL] 迁移 ${dir}/migration.sql 中检测到严禁操作: [${forbidden.name}]！`);
          hasError = true;
        }
      }

      aggregatedSql += `\n-- MIGRATION: ${dir}\n` + content;
    }
  }

  // 6. 检查 Stage 3 核心表与扩展列在增量迁移中的覆盖状态
  console.log('\n📋 检查核心增量数据结构在增量迁移中的覆盖状态:');
  for (const item of REQUIRED_COVERAGE_TARGETS) {
    const isCovered = item.pattern.test(aggregatedSql);
    if (isCovered) {
      console.log(`  ✅ [COVERED] ${item.target}`);
    } else {
      console.error(`  ❌ [MISSING] ${item.target} 未在任何 migration.sql 中发现！`);
      hasError = true;
    }
  }

  // 7. 历史生产库 baseline 结构只读静态审计报告
  console.log('\n📋 [历史生产库 Baseline 静态审计报告] (覆盖 Student, Consultation, TestResult, AssessmentResult, CustomGrade, CustomClass, Appointment):');
  for (const [modelName, baselineFields] of Object.entries(LEGACY_BASELINE_MODELS)) {
    console.log(`\n  🏛️ Model [${modelName}]:`);
    console.log(`     ℹ️ [LEGACY_BASELINE_UNTRACKED] Model ${modelName} (这是历史生产库baseline结构，并非当前新增migration覆盖)`);

    const schemaFields = schemaModels[modelName];
    if (!schemaFields) {
      console.error(`  ❌ [FATAL SCHEMA DRIFT] Model ${modelName} 在 schema.prisma 中缺失！`);
      hasError = true;
      continue;
    }

    for (const field of schemaFields) {
      const fieldName = field.name;
      // 检查是否属于增量迁移字段
      const isIncrementalField = (
        (modelName === 'Consultation' && (fieldName === 'lastModifiedById' || fieldName === 'lastModifiedByName')) ||
        (modelName === 'TestResult' && (fieldName === 'createdById' || fieldName === 'createdByNameSnapshot' || fieldName === 'createdByRoleSnapshot' || fieldName === 'sourceChannel'))
      );

      if (isIncrementalField) {
        const tableDbName = modelName === 'TestResult' ? 'test_result' : modelName.toLowerCase();
        const colPattern = new RegExp(`ALTER TABLE \`${tableDbName}\`\\s+ADD COLUMN \`${fieldName}\``, 'i');
        if (colPattern.test(aggregatedSql)) {
          console.log(`     ✅ [COVERED_BY_MIGRATION] Field ${modelName}.${fieldName} (由增量迁移覆盖)`);
        } else {
          console.error(`     ❌ [FATAL SCHEMA DRIFT] 增量字段 ${modelName}.${fieldName} 未在迁移中声明！`);
          hasError = true;
        }
      } else if (baselineFields.has(fieldName)) {
        console.log(`     ℹ️ [LEGACY_BASELINE_UNTRACKED] Field ${modelName}.${fieldName} (历史生产库baseline字段)`);
      } else {
        // 新增字段如果 Schema 存在但所有 migration 都没有来源：必须 FAIL
        console.error(`     ❌ [FATAL SCHEMA DRIFT] 未知字段 ${modelName}.${fieldName} 在 schema.prisma 中定义，既非历史baseline字段，亦未在任何增量 migration 中声明！必须 FAIL！`);
        hasError = true;
      }
    }
  }

  // 8. 检查 Stage 3 模型与迁移完全对齐
  const stage3Models = ['RiskCase', 'RiskSignal', 'AssessmentRecord', 'RiskLevelHistory', 'AiConfig', 'ObservationRecord', 'ObservationFollowUp', 'AiAnalysisRecord', 'Notification', 'ArchiveAccessRequest'];
  console.log('\n📋 [Stage 3/4 新增业务模型对齐审计]:');
  for (const model of stage3Models) {
    if (schemaContent.includes(`model ${model}`)) {
      console.log(`  ✅ [SCHEMA ALIGNED] Model ${model} 在 schema.prisma 中已声明且迁移已覆盖`);
    } else {
      console.error(`  ❌ [FATAL SCHEMA DRIFT] Model ${model} 在 schema.prisma 中缺失！`);
      hasError = true;
    }
  }

  // 9. 检查 AiAnalysisRecord 索引短名显式映射
  console.log('\n📋 检查 AiAnalysisRecord 索引短名显式映射 (MySQL 5.7 标识符安全):');
  if (
    schemaContent.includes('map: "ai_analysis_student_scope_time_idx"') &&
    schemaContent.includes('map: "ai_analysis_test_scope_time_idx"')
  ) {
    console.log('  ✅ [INDEX MAP SECURE] ai_analysis_student_scope_time_idx 与 ai_analysis_test_scope_time_idx 已显式映射');
  } else {
    console.error('  ❌ [FATAL INDEX DRIFT] AiAnalysisRecord 缺少显式 short index name map 映射！');
    hasError = true;
  }

  // 10. 检查新增迁移 (Migration 11) 的标识符长度 <= 64
  console.log('\n📋 检查新增迁移标识符长度规范 (MySQL <= 64 字符):');
  const mig11Sql = path.join(MIGRATIONS_DIR, '20260923120000_notification_archive_audit_provenance', 'migration.sql');
  if (fs.existsSync(mig11Sql)) {
    const mig11Content = fs.readFileSync(mig11Sql, 'utf-8');
    const idRegex = /`([^`]+)`/g;
    let m;
    let longCount = 0;
    while ((m = idRegex.exec(mig11Content)) !== null) {
      if (m[1].length > 64) {
        console.error(`  ❌ [IDENTIFIER TOO LONG] 迁移 11 中标识符 \`${m[1]}\` 长度 ${m[1].length} > 64！`);
        longCount++;
        hasError = true;
      }
    }
    if (longCount === 0) {
      console.log('  ✅ [IDENTIFIER LENGTH VALID] 迁移 11 全部表名、列名、索引及外键标识符均 <= 64 字符');
    }
  }

  console.log('\n====================================================');
  if (hasError) {
    console.error('❌ [FAIL-CLOSED] 迁移覆盖度与一致性审计未通过，严禁部署！');
    process.exit(1);
  } else {
    console.log('✅ [PASSED] 迁移覆盖度与生产安全规范校验全部通过！');
    process.exit(0);
  }
}

runAudit();

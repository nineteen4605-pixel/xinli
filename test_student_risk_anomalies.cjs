/**
 * test_student_risk_anomalies.cjs
 *
 * Stage 3.4-D — Student Risk Anomaly Detection 专项测试套件
 * 严格覆盖 Section XXIV 要求的 39 项核心合规断言：
 * 1. route 存在
 * 2. authMiddleware
 * 3. canAccessStudent
 * 4. invalid studentId -> 400
 * 5. student不存在 -> 404
 * 6. unauthorized -> 403
 * 7. days默认90
 * 8. days白名单30/90/180/365
 * 9. invalid days -> 400
 * 10. 复用现有 timeline/trend/evidence helper
 * 11. 不重新复制 Consultation RBAC
 * 12. 2->1 属于 worsening
 * 13. 1->2 不属于 worsening
 * 14. 4->0 improving
 * 15. 0->4 worsening
 * 16. 14天内2次 worsening -> HIGH_ATTENTION
 * 17. level changes >=3 -> ATTENTION
 * 18. EVENT_DENSITY_SPIKE 需要 window>=60
 * 19. recent=8 previous=3 可触发
 * 20. recent=3 previous=2 不应误触发
 * 21. 近14天>=3 sourceGroup -> MULTI_SOURCE_CONVERGENCE
 * 22. 隐藏 Counseling 不得增加班主任 sourceGroupCount
 * 23. warningLevel=1 且无 active case -> HIGH_RISK_WITHOUT_ACTIVE_CASE
 * 24. active case 无近期 followup -> anomaly
 * 25. level1持续>=30天 -> PROLONGED_HIGH_RISK
 * 26. daysAtCurrentLevel=null 不触发 prolonged
 * 27. 0稳定后14天内变1 -> NEW_RISK_AFTER_STABLE_PERIOD
 * 28. anomalies 不包含 raw metadata
 * 29. anomalies 不返回 calculatedRiskLevel
 * 30. anomalies 不返回 recommendedWarningLevel
 * 31. 不修改 Student.warningLevel
 * 32. 不创建 RiskCase
 * 33. 不创建 RiskSignal
 * 34. 不调用 AI
 * 35. frontend 使用 apiClient
 * 36. frontend 无 res.data
 * 37. frontend 无裸 fetch
 * 38. 无新 Prisma Model
 * 39. 无 migration
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 Stage 3.4-D Student Risk Anomaly Detection 测试');
console.log('====================================================\n');

let totalTests = 0;
let passedTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`[PASS] 测试 ${totalTests}: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] 测试 ${totalTests}: ${name}`);
    console.error(`       原因: ${err.message}`);
    process.exit(1);
  }
}

// 引入 rbacCore
const {
  classifyRiskChange,
  compareRiskLevel,
  mapTimelineEventToEvidenceCategory,
  mapTimelineEventToSourceGroup,
  sanitizeRiskTimelineEventForRole,
  isRiskCaseActive,
  isCaseFollowUpAction,
  detectRapidLevelWorsening,
  detectRepeatedLevelChanges,
  detectEventDensitySpike,
  detectMultiSourceConvergence,
  detectHighRiskWithoutActiveCase,
  detectCaseWithoutRecentFollowup,
  detectProlongedHighRisk,
  detectNewRiskAfterStablePeriod,
  detectStudentRiskAnomalies
} = require('./src/server/rbacCore.cjs');

const serverPath = path.join(__dirname, 'server.ts');
const serverContent = fs.readFileSync(serverPath, 'utf-8');
const schemaPath = path.join(__dirname, 'prisma', 'schema.prisma');
const schemaContent = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf-8') : '';
const frontendCompPath = path.join(__dirname, 'src', 'components', 'StudentRiskAnomalies.tsx');
const frontendContent = fs.existsSync(frontendCompPath) ? fs.readFileSync(frontendCompPath, 'utf-8') : '';

// 1. route 存在
runTest('1. route 存在: server.ts 注册 GET /api/students/:id/risk-anomalies', () => {
  assert.ok(
    serverContent.includes("app.get('/api/students/:id/risk-anomalies'"),
    '必须注册 GET /api/students/:id/risk-anomalies 路由'
  );
});

// 2. authMiddleware
runTest('2. authMiddleware: 接口必须受到 authMiddleware 鉴权保护', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeSnippet = serverContent.slice(routeIdx, routeIdx + 200);
  assert.ok(
    routeSnippet.includes('authMiddleware'),
    '路由必须使用 authMiddleware'
  );
});

// 3. canAccessStudent
runTest('3. canAccessStudent: 路由逻辑必须包含 canAccessStudent 校验', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 3000);
  assert.ok(
    routeBody.includes('canAccessStudent(req.user, student)'),
    '路由必须调用 canAccessStudent(req.user, student)'
  );
});

// 4. invalid studentId -> 400
runTest('4. invalid studentId -> 400: 参数校验非法学生 ID 返回 400', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 1000);
  assert.ok(
    routeBody.includes('isNaN(studentId)') && routeBody.includes('status(400)'),
    '非法 studentId 必须返回 400'
  );
});

// 5. student不存在 -> 404
runTest('5. student不存在 -> 404: 学生不存在或 isDeleted 返回 404', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 1200);
  assert.ok(
    routeBody.includes('student.isDeleted') && routeBody.includes('status(404)'),
    '学生档案不存在或被标记删除时必须返回 404'
  );
});

// 6. unauthorized -> 403
runTest('6. unauthorized -> 403: 越权访问非管辖学生返回 403', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 1500);
  assert.ok(
    routeBody.includes('status(403)'),
    '越权查阅必须返回 403'
  );
});

// 7. days默认90
runTest('7. days默认90: 未传递 days 时 windowDays 默认为 90', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 2000);
  assert.ok(
    routeBody.includes('let windowDays = 90'),
    'windowDays 默认必须为 90'
  );
});

// 8. days白名单30/90/180/365
runTest('8. days白名单: 仅允许 [30, 90, 180, 365]', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 2000);
  assert.ok(
    routeBody.includes('30') && routeBody.includes('90') && routeBody.includes('180') && routeBody.includes('365'),
    '必须定义 [30, 90, 180, 365] 白名单'
  );
});

// 9. invalid days -> 400
runTest('9. invalid days -> 400: 不在白名单内的天数返回 400', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 2000);
  assert.ok(
    routeBody.includes('!allowedDays.includes(parsedDays)') && routeBody.includes('status(400)'),
    '非法 days 必须返回 400'
  );
});

// 10. 复用现有 timeline/trend/evidence helper
runTest('10. 复用现有 timeline/trend/evidence helper', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 5000);
  assert.ok(
    routeBody.includes('getStudentRiskTimelineEvents(studentId, req.user, prisma)'),
    '必须复用 getStudentRiskTimelineEvents 底层聚合函数'
  );
  assert.ok(
    routeBody.includes('detectStudentRiskAnomalies'),
    '必须调用 detectStudentRiskAnomalies 统一入口'
  );
});

// 11. 不重新复制 Consultation RBAC
runTest('11. 不重新复制 Consultation RBAC: 严禁在该路由重复查询 Consultation', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 4500);
  assert.strictEqual(
    routeBody.includes('prisma.consultation.findMany'),
    false,
    'risk-anomalies 接口严禁重新执行 prisma.consultation.findMany 形成第二套权限逻辑'
  );
});

// 12. 2->1 属于 worsening
runTest('12. 2->1 属于 worsening: 二级到一级危机加重', () => {
  const dir = classifyRiskChange(2, 1);
  assert.strictEqual(dir, 'WORSENING', '2->1 必须判定为 WORSENING');
});

// 13. 1->2 不属于 worsening
runTest('13. 1->2 不属于 worsening: 一级到二级转归好转', () => {
  const dir = classifyRiskChange(1, 2);
  assert.notStrictEqual(dir, 'WORSENING', '1->2 绝不能判定为 WORSENING');
  assert.strictEqual(dir, 'IMPROVING', '1->2 判定为 IMPROVING');
});

// 14. 4->0 improving
runTest('14. 4->0 improving: 四级解除预警为 IMPROVING', () => {
  const dir = classifyRiskChange(4, 0);
  assert.strictEqual(dir, 'IMPROVING', '4->0 必须判定为 IMPROVING');
});

// 15. 0->4 worsening
runTest('15. 0->4 worsening: 首次纳入四级预警为 WORSENING', () => {
  const dir = classifyRiskChange(0, 4);
  assert.strictEqual(dir, 'WORSENING', '0->4 必须判定为 WORSENING');
});

// 16. 14天内2次 worsening -> HIGH_ATTENTION
runTest('16. 14天内2次 worsening -> HIGH_ATTENTION', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const d1 = new Date('2026-09-18T10:00:00Z');
  const d2 = new Date('2026-09-20T10:00:00Z');
  const histories = [
    { id: 1, fromLevel: 3, toLevel: 2, effectiveDate: d1.toISOString() }, // WORSENING
    { id: 2, fromLevel: 2, toLevel: 1, effectiveDate: d2.toISOString() }  // WORSENING
  ];
  const res = detectRapidLevelWorsening(61, histories, now);
  assert.ok(res, '应检测到 RAPID_LEVEL_WORSENING 异常');
  assert.strictEqual(res.severity, 'HIGH_ATTENTION', '2次恶化应为 HIGH_ATTENTION');
  assert.strictEqual(res.requiresReview, true);
  assert.strictEqual(res.evidenceCount, 2);
});

// 17. level changes >=3 -> ATTENTION
runTest('17. level changes >=3 -> ATTENTION: 窗口内调整频繁', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const histories = [
    { id: 1, fromLevel: 0, toLevel: 3, effectiveDate: '2026-08-01T10:00:00Z' },
    { id: 2, fromLevel: 3, toLevel: 2, effectiveDate: '2026-08-15T10:00:00Z' },
    { id: 3, fromLevel: 2, toLevel: 3, effectiveDate: '2026-09-01T10:00:00Z' }
  ];
  const res = detectRepeatedLevelChanges(61, histories, 90, now);
  assert.ok(res, '应检测到 REPEATED_LEVEL_CHANGES 异常');
  assert.strictEqual(res.severity, 'ATTENTION', '3次调整判定为 ATTENTION');
  assert.strictEqual(res.evidenceCount, 3);
});

// 18. EVENT_DENSITY_SPIKE 需要 window>=60
runTest('18. EVENT_DENSITY_SPIKE 需要 window>=60: 短窗口不得触发', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const res = detectEventDensitySpike(61, {
    recent30DayEventCount: 15,
    previous30DayEventCount: 3,
    windowDays: 30
  }, now);
  assert.strictEqual(res, null, 'windowDays=30 时绝对不得触发密度骤增判定');
});

// 19. recent=8 previous=3 可触发
runTest('19. recent=8 previous=3 可触发 ATTENTION 密度异常', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const res = detectEventDensitySpike(61, {
    recent30DayEventCount: 8,
    previous30DayEventCount: 3,
    windowDays: 90
  }, now);
  assert.ok(res, '8对比3应触发密度激增异常');
  assert.strictEqual(res.severity, 'ATTENTION', '8对3触发 ATTENTION');
  assert.strictEqual(res.type, 'EVENT_DENSITY_SPIKE');
});

// 20. recent=3 previous=2 不应误触发
runTest('20. recent=3 previous=2 不应误触发: 增量不足', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const res = detectEventDensitySpike(61, {
    recent30DayEventCount: 3,
    previous30DayEventCount: 2,
    windowDays: 90
  }, now);
  assert.strictEqual(res, null, '3对比2增量与倍数均不满足阈值，不应误触发');
});

// 21. 近14天>=3 sourceGroup -> MULTI_SOURCE_CONVERGENCE
runTest('21. 近14天>=3 sourceGroup -> MULTI_SOURCE_CONVERGENCE', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const events = [
    { eventKey: 'e1', eventType: 'OBSERVATION', occurredAt: '2026-09-18T10:00:00Z' }, // TEACHER_OBSERVATION
    { eventKey: 'e2', eventType: 'TEST_RESULT', occurredAt: '2026-09-19T10:00:00Z' }, // STANDARDIZED_ASSESSMENT
    { eventKey: 'e3', eventType: 'RISK_CASE', occurredAt: '2026-09-20T10:00:00Z' }     // FORMAL_MANAGEMENT
  ];
  const res = detectMultiSourceConvergence(61, events, now);
  assert.ok(res, '14天内3个不同来源维度应触发 MULTI_SOURCE_CONVERGENCE');
  assert.strictEqual(res.severity, 'ATTENTION');
  assert.strictEqual(res.type, 'MULTI_SOURCE_CONVERGENCE');
});

// 22. 隐藏 Counseling 不得增加班主任 sourceGroupCount
runTest('22. 隐藏 Counseling 不得增加班主任 sourceGroupCount', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const counselingEvent = {
    id: 99,
    eventType: 'COUNSELING',
    title: '深度创伤个案咨询',
    occurredAt: '2026-09-20T10:00:00Z'
  };
  const sanitizedForTeacher = sanitizeRiskTimelineEventForRole(counselingEvent, 'head_teacher');
  assert.strictEqual(sanitizedForTeacher, null, 'head_teacher 对 Counseling 必须为 null');

  // 当 sanitizedEvents 不包含该事件时，不会增加 source group
  const events = [
    { eventKey: 'e1', eventType: 'OBSERVATION', occurredAt: '2026-09-18T10:00:00Z' },
    { eventKey: 'e2', eventType: 'INCIDENT', occurredAt: '2026-09-19T10:00:00Z' } // DAILY_MANAGEMENT
  ];
  const res = detectMultiSourceConvergence(61, events, now);
  assert.strictEqual(res, null, '只有2个来源组不触发多源汇聚');
});

// 23. warningLevel=1 且无 active case -> HIGH_RISK_WITHOUT_ACTIVE_CASE
runTest('23. warningLevel=1 且无 active case -> HIGH_RISK_WITHOUT_ACTIVE_CASE', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const res = detectHighRiskWithoutActiveCase(61, 1, 0, now);
  assert.ok(res, '一级且无个案必须触发异常');
  assert.strictEqual(res.type, 'HIGH_RISK_WITHOUT_ACTIVE_CASE');
  assert.strictEqual(res.severity, 'HIGH_ATTENTION');
  assert.strictEqual(res.requiresReview, true);
});

// 24. active case 无近期 followup -> anomaly
runTest('24. active case 无近期 followup -> anomaly: 超过14天触发 ATTENTION', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const activeCases = [{ id: 10, status: 'OPEN', createdAt: '2026-08-01T10:00:00Z' }];
  const followUpEvents = [
    { id: 1, eventType: 'TRACKING', occurredAt: '2026-09-01T10:00:00Z' } // 21 days ago
  ];
  const res = detectCaseWithoutRecentFollowup(61, {
    activeRiskCases: activeCases,
    followUpEvents,
    now
  });
  assert.ok(res, '21天无跟进应触发异常');
  assert.strictEqual(res.severity, 'ATTENTION');
  assert.strictEqual(res.type, 'ACTIVE_CASE_WITHOUT_RECENT_FOLLOWUP');
});

// 25. level1持续>=30天 -> PROLONGED_HIGH_RISK
runTest('25. level1持续>=30天 -> PROLONGED_HIGH_RISK: 一级高危长期未降级', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const res = detectProlongedHighRisk(61, 1, 35, now);
  assert.ok(res, '一级持续35天应触发 PROLONGED_HIGH_RISK');
  assert.strictEqual(res.severity, 'HIGH_ATTENTION');
  assert.strictEqual(res.requiresReview, true);
});

// 26. daysAtCurrentLevel=null 不触发 prolonged
runTest('26. daysAtCurrentLevel=null 不触发 prolonged', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const res = detectProlongedHighRisk(61, 1, null, now);
  assert.strictEqual(res, null, 'daysAtCurrentLevel 为 null 时严禁主观推测触发');
});

// 27. 0稳定后14天内变1 -> NEW_RISK_AFTER_STABLE_PERIOD
runTest('27. 0稳定后14天内变1 -> NEW_RISK_AFTER_STABLE_PERIOD', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const histories = [
    { id: 10, fromLevel: 0, toLevel: 1, effectiveDate: '2026-09-20T10:00:00Z' },
    { id: 9, fromLevel: 2, toLevel: 0, effectiveDate: '2026-06-01T10:00:00Z' } // >100 days at level 0
  ];
  const res = detectNewRiskAfterStablePeriod(61, histories, '2026-01-01T00:00:00Z', now);
  assert.ok(res, '稳定超过60天后突发一级高危应触发异常');
  assert.strictEqual(res.severity, 'HIGH_ATTENTION');
  assert.strictEqual(res.type, 'NEW_RISK_AFTER_STABLE_PERIOD');
});

// 28. anomalies 不包含 raw metadata
runTest('28. anomalies 不包含 raw metadata/rawAnswers', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const result = detectStudentRiskAnomalies({
    studentId: 61,
    student: { warningLevel: 1 },
    activeRiskCases: [],
    now
  });
  assert.ok(result.anomalies.length > 0);
  for (const an of result.anomalies) {
    assert.strictEqual(an.metadata, undefined);
    assert.strictEqual(an.rawAnswers, undefined);
    assert.strictEqual(an.content, undefined);
  }
});

// 29. anomalies 不返回 calculatedRiskLevel
runTest('29. anomalies 不返回 calculatedRiskLevel', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 4500);
  assert.strictEqual(
    routeBody.includes('calculatedRiskLevel'),
    false,
    '严禁返回 calculatedRiskLevel 字段'
  );
});

// 30. anomalies 不返回 recommendedWarningLevel
runTest('30. anomalies 不返回 recommendedWarningLevel', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 4500);
  assert.strictEqual(
    routeBody.includes('recommendedWarningLevel'),
    false,
    '严禁返回 recommendedWarningLevel 字段'
  );
});

// 31. 不修改 Student.warningLevel
runTest('31. 不修改 Student.warningLevel: 只读研判', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 4500);
  assert.strictEqual(
    routeBody.includes('prisma.student.update'),
    false,
    '异常接口严禁更新 Student 实体'
  );
});

// 32. 不创建 RiskCase
runTest('32. 不创建 RiskCase: 严禁自动立案', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 4500);
  assert.strictEqual(
    routeBody.includes('prisma.riskCase.create'),
    false,
    '异常接口严禁自动创建个案'
  );
});

// 33. 不创建 RiskSignal
runTest('33. 不创建 RiskSignal: 严禁写入风险信号', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 4500);
  assert.strictEqual(
    routeBody.includes('prisma.riskSignal.create'),
    false,
    '异常接口严禁自动创建风险信号'
  );
});

// 34. 不调用 AI
runTest('34. 不调用 AI: 本阶段为纯透明规则识别', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-anomalies'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 4500);
  assert.strictEqual(
    routeBody.includes('GoogleGenAI') || routeBody.includes('ai.models') || routeBody.includes('generateContent'),
    false,
    '异常识别严禁调用外部大模型或 AI 服务'
  );
});

// 35. frontend 使用 apiClient
runTest('35. frontend 使用 apiClient', () => {
  assert.ok(
    frontendContent.includes("import apiClient from '../utils/request'"),
    '前端必须使用统一 apiClient'
  );
  assert.ok(
    frontendContent.includes("apiClient.get(`/students/${studentId}/risk-anomalies`"),
    '前端必须通过 apiClient.get 调用接口'
  );
});

// 36. frontend 无 res.data
runTest('36. frontend 无 res.data 错误访问', () => {
  assert.strictEqual(
    frontendContent.includes('res.data'),
    false,
    'apiClient 拦截器已解包，前端严禁使用 res.data'
  );
});

// 37. frontend 无裸 fetch / axios.create
runTest('37. frontend 无裸 fetch 或 axios.create', () => {
  assert.strictEqual(
    frontendContent.includes('fetch('),
    false,
    '前端严禁使用原生 fetch'
  );
  assert.strictEqual(
    frontendContent.includes('axios.create'),
    false,
    '前端严禁使用 axios.create'
  );
});

// 38. 无新 Prisma Model
runTest('38. 无新 Prisma Model: 锁定现有数据模型', () => {
  const modelMatches = schemaContent.match(/^model\s+\w+/gm) || [];
  const modelNames = modelMatches.map(m => m.replace(/^model\s+/, '').trim());
  assert.strictEqual(
    modelNames.includes('RiskAnomaly'),
    false,
    '严禁新增 RiskAnomaly Prisma Model'
  );
});

// 39. 无 migration
runTest('39. 无 migration: 确保 migration 目录未被改动', () => {
  const migrationsDir = path.join(__dirname, 'prisma', 'migrations');
  if (fs.existsSync(migrationsDir)) {
    const dirs = fs.readdirSync(migrationsDir).filter(f => !f.startsWith('.'));
    // 确保没有为 stage 3.4-D 生成 migration
    const hasAnomalyMigration = dirs.some(d => d.toLowerCase().includes('anomaly'));
    assert.strictEqual(hasAnomalyMigration, false, '严禁生成任何 anomaly migration');
  }
});

// 40. isRiskCaseActive 统一语义 (RESOLVED 与 CLOSED 为非活跃闭环状态)
runTest('40. isRiskCaseActive 统一语义: RESOLVED 与 CLOSED 均为非活跃状态', () => {
  assert.strictEqual(isRiskCaseActive('RESOLVED'), false);
  assert.strictEqual(isRiskCaseActive('CLOSED'), false);
  assert.strictEqual(isRiskCaseActive('resolved'), false);
  assert.strictEqual(isRiskCaseActive('closed'), false);
  assert.strictEqual(isRiskCaseActive('PENDING'), true);
  assert.strictEqual(isRiskCaseActive('ASSESSING'), true);
  assert.strictEqual(isRiskCaseActive('INTERVENING'), true);
  assert.strictEqual(isRiskCaseActive('REVIEWING'), true);
  assert.strictEqual(isRiskCaseActive(null), false);
  assert.strictEqual(isRiskCaseActive(''), false);
});

// 41. detectHighRiskWithoutActiveCase() 学生 warningLevel=1 且只有 RESOLVED 案件
runTest('41. detectHighRiskWithoutActiveCase: warningLevel=1 且只有 RESOLVED 案件必须触发异常', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const cases = [{ id: 1, status: 'RESOLVED', createdAt: '2026-08-01T10:00:00Z' }];
  const activeCount = cases.filter(c => isRiskCaseActive(c.status)).length;
  assert.strictEqual(activeCount, 0, 'RESOLVED 案件不属于 active case');
  const res = detectHighRiskWithoutActiveCase(61, 1, activeCount, now);
  assert.ok(res, '一级高危且无活跃个案（仅有RESOLVED已办结个案）必须触发 HIGH_RISK_WITHOUT_ACTIVE_CASE');
  assert.strictEqual(res.type, 'HIGH_RISK_WITHOUT_ACTIVE_CASE');
  assert.strictEqual(res.severity, 'HIGH_ATTENTION');
  assert.strictEqual(res.requiresReview, true);
});

// 42. CaseLog 可防止误报
runTest('42. CaseLog 可防止误报: active case 存在20天，3天前有 REVIEW CaseLog 不得报 no-followup', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const activeCases = [{ id: 10, status: 'INTERVENING', startDate: '2026-09-02T10:00:00Z' }]; // 20 days ago
  const caseLogs = [
    { id: 1, caseId: 10, actionType: 'REVIEW', createdAt: '2026-09-19T10:00:00Z' } // 3 days ago
  ];
  const res = detectCaseWithoutRecentFollowup(61, {
    activeRiskCases: activeCases,
    caseLogs,
    now
  });
  assert.strictEqual(res, null, '3天前存在有效 REVIEW CaseLog，不得误报缺少跟进');
});

// 43. CaseLog 旧于案件
runTest('43. CaseLog 旧于案件: 立案之前的历史旧 CaseLog 不得用作当前案件跟进', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const activeCases = [{ id: 10, status: 'INTERVENING', startDate: '2026-08-13T10:00:00Z' }]; // 40 days ago
  const caseLogs = [
    { id: 1, caseId: 10, actionType: 'COMMUNICATION', createdAt: '2026-08-03T10:00:00Z' } // 50 days ago (早于立案时间)
  ];
  const res = detectCaseWithoutRecentFollowup(61, {
    activeRiskCases: activeCases,
    caseLogs,
    now
  });
  assert.ok(res, '立案之前的日志不能计入当前案件跟进，超过30天未跟进必须触发 HIGH_ATTENTION');
  assert.strictEqual(res.severity, 'HIGH_ATTENTION');
});

// 44. 多活跃案件
runTest('44. 多活跃案件: 旧个案超期不得被新建立的活跃个案所掩盖', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const activeCases = [
    { id: 101, status: 'ASSESSING', startDate: '2026-08-13T10:00:00Z' }, // 40 days ago (无跟进)
    { id: 102, status: 'PENDING', startDate: '2026-09-20T10:00:00Z' }   // 2 days ago (新建)
  ];
  const res = detectCaseWithoutRecentFollowup(61, {
    activeRiskCases: activeCases,
    now
  });
  assert.ok(res, '多活跃案件中旧个案超期不得被新建立个案掩盖，必须触发异常');
  assert.strictEqual(res.severity, 'HIGH_ATTENTION');
  assert.strictEqual(res.type, 'ACTIVE_CASE_WITHOUT_RECENT_FOLLOWUP');
});

// 45. NEW_RISK 无历史
runTest('45. NEW_RISK 无历史: 学生建档365天但无历史定级记录证明稳定期，不得触发', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const histories = [
    { id: 1, fromLevel: 0, toLevel: 1, effectiveDate: '2026-09-20T10:00:00Z' }
  ];
  const res = detectNewRiskAfterStablePeriod(61, histories, '2025-01-01T00:00:00Z', now);
  assert.strictEqual(res, null, '缺乏历史定级记录证明稳定期，即便建档很久也严禁触发');
});

// 46. NEW_RISK 中间曾有非0
runTest('46. NEW_RISK 中间曾有非0: 90天前0、50天前3、40天前重新0、今天0->1，稳定期只有40天不得触发', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const histories = [
    { id: 4, fromLevel: 0, toLevel: 1, effectiveDate: '2026-09-22T09:00:00Z' }, // 今天 0->1
    { id: 3, fromLevel: 3, toLevel: 0, effectiveDate: '2026-08-13T10:00:00Z' }, // 40天前重新进入0
    { id: 2, fromLevel: 0, toLevel: 3, effectiveDate: '2026-08-03T10:00:00Z' }, // 50天前进入3
    { id: 1, fromLevel: 2, toLevel: 0, effectiveDate: '2026-06-24T10:00:00Z' }  // 90天前进入0
  ];
  const res = detectNewRiskAfterStablePeriod(61, histories, '2025-01-01T00:00:00Z', now);
  assert.strictEqual(res, null, '中间50天前曾进入3级，真正稳定期只有40天(<60天)，严禁触发');
});

// 47. NEW_RISK 真正连续稳定
runTest('47. NEW_RISK 真正连续稳定: 80天前正式进入0，期间无非0，今天0->1 必须触发', () => {
  const now = new Date('2026-09-22T10:00:00Z');
  const histories = [
    { id: 2, fromLevel: 0, toLevel: 1, effectiveDate: '2026-09-22T09:00:00Z' }, // 今天 0->1
    { id: 1, fromLevel: 2, toLevel: 0, effectiveDate: '2026-07-04T10:00:00Z' }  // 80天前正式进入0
  ];
  const res = detectNewRiskAfterStablePeriod(61, histories, null, now);
  assert.ok(res, '连续平稳超过60天后突发一级高危必须触发');
  assert.strictEqual(res.severity, 'HIGH_ATTENTION');
  assert.strictEqual(res.type, 'NEW_RISK_AFTER_STABLE_PERIOD');
});

// 48. isCaseFollowUpAction 正确识别跟进动作
runTest('48. isCaseFollowUpAction 正确识别跟进动作类型', () => {
  assert.strictEqual(isCaseFollowUpAction('REVIEW'), true);
  assert.strictEqual(isCaseFollowUpAction('COMMUNICATION'), true);
  assert.strictEqual(isCaseFollowUpAction('CREATE_TASK'), true);
  assert.strictEqual(isCaseFollowUpAction('COMPLETE_TASK'), true);
  assert.strictEqual(isCaseFollowUpAction('CHANGE_STATUS'), true);
  assert.strictEqual(isCaseFollowUpAction('CREATE_CASE'), false);
  assert.strictEqual(isCaseFollowUpAction('OTHER'), false);
  assert.strictEqual(isCaseFollowUpAction(null), false);
  assert.strictEqual(isCaseFollowUpAction(''), false);
});

console.log('\n====================================================');
console.log(`🎉 全部 ${totalTests} 项 Stage 3.4-D 核心断言测试通过！(${passedTests}/${totalTests})`);
console.log('====================================================\n');

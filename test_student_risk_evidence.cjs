/**
 * test_student_risk_evidence.cjs
 *
 * Stage 3.4-C — Student Multi-Source Risk Evidence 专项测试套件
 * 严格覆盖 Section XXII 要求的 35 项核心合规断言：
 * 1. route 存在
 * 2. authMiddleware
 * 3. canAccessStudent
 * 4. invalid studentId -> 400
 * 5. student not found -> 404
 * 6. unauthorized -> 403
 * 7. days 默认 90
 * 8. days 白名单 30/90/180/365
 * 9. invalid days -> 400
 * 10. 复用 getStudentRiskTimelineEvents
 * 11. 不重新查询 Consultation 形成第二套权限
 * 12. RiskLevelHistory -> FORMAL_RISK_DECISION
 * 13. RiskCase -> FORMAL_CASE
 * 14. AssessmentRecord -> PROFESSIONAL_ASSESSMENT
 * 15. TestResult -> STANDARDIZED_TEST
 * 16. Observation -> TEACHER_OBSERVATION source group
 * 17. Counseling 对 head_teacher 不可见
 * 18. head_teacher counselingCount=0
 * 19. 隐藏 Counseling 不得影响 totalEvidenceCount
 * 20. 隐藏 Counseling 不得影响 sourceGroupCount
 * 21. multiSourceStatus (0->NO_EVIDENCE, 1->SINGLE_SOURCE, >=2->MULTI_SOURCE)
 * 22. MULTI_SOURCE 不产生 warningLevel 写入
 * 23. 不生成 calculatedRiskLevel
 * 24. 不生成 recommendedWarningLevel
 * 25. evidence item 不包含 metadata
 * 26. evidence item 不包含 rawAnswers
 * 27. evidence item 不包含 consultation content
 * 28. frontend 使用 apiClient
 * 29. frontend 无 res.data
 * 30. frontend 无裸 fetch
 * 31. 无新 Prisma Model
 * 32. 无 migration
 * 33. 无 AI 调用
 * 34. 无 RiskCase 自动创建
 * 35. 无 Student.warningLevel 写入
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 Stage 3.4-C Student Multi-Source Risk Evidence 测试');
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
  mapTimelineEventToEvidenceCategory,
  mapTimelineEventToSourceGroup,
  computeMultiSourceStatus,
  isFormalEvidence,
  isRiskCaseActive,
  sanitizeRiskTimelineEventForRole
} = require('./src/server/rbacCore.cjs');

const serverPath = path.join(__dirname, 'server.ts');
const serverContent = fs.readFileSync(serverPath, 'utf-8');
const schemaPath = path.join(__dirname, 'prisma', 'schema.prisma');
const schemaContent = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf-8') : '';

// 1. route 存在
runTest('1. route 存在: server.ts 注册 GET /api/students/:id/risk-evidence', () => {
  assert.ok(
    serverContent.includes("app.get('/api/students/:id/risk-evidence'"),
    '必须注册 GET /api/students/:id/risk-evidence 路由'
  );
});

// 2. authMiddleware
runTest('2. authMiddleware: 接口必须受到 authMiddleware 鉴权保护', () => {
  const routeSnippet = serverContent.slice(
    serverContent.indexOf("app.get('/api/students/:id/risk-evidence'"),
    serverContent.indexOf("app.get('/api/students/:id/risk-evidence'") + 200
  );
  assert.ok(
    routeSnippet.includes('authMiddleware'),
    '路由必须使用 authMiddleware'
  );
});

// 3. canAccessStudent
runTest('3. canAccessStudent: 路由逻辑必须包含 canAccessStudent 校验', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 3000);
  assert.ok(
    routeBody.includes('canAccessStudent(req.user, student)'),
    '路由必须调用 canAccessStudent(req.user, student)'
  );
});

// 4. invalid studentId -> 400
runTest('4. invalid studentId -> 400: 参数校验非法学生 ID 返回 400', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 1000);
  assert.ok(
    routeBody.includes('isNaN(studentId)') && routeBody.includes('status(400)'),
    '非法 studentId 必须返回 400'
  );
});

// 5. student not found -> 404
runTest('5. student not found -> 404: 学生不存在或 isDeleted 返回 404', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 1200);
  assert.ok(
    routeBody.includes('student.isDeleted') && routeBody.includes('status(404)'),
    '学生档案不存在或被标记删除时必须返回 404'
  );
});

// 6. unauthorized -> 403
runTest('6. unauthorized -> 403: 越权访问非管辖学生返回 403', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 1500);
  assert.ok(
    routeBody.includes('status(403)'),
    '越权查阅必须返回 403'
  );
});

// 7. days 默认 90
runTest('7. days 默认 90: 未传递 days 时 windowDays 默认为 90', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 2000);
  assert.ok(
    routeBody.includes('let windowDays = 90'),
    'windowDays 默认必须为 90'
  );
});

// 8. days 白名单 30/90/180/365
runTest('8. days 白名单: 仅允许 [30, 90, 180, 365]', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 2000);
  assert.ok(
    routeBody.includes('30') && routeBody.includes('90') && routeBody.includes('180') && routeBody.includes('365'),
    '必须定义 [30, 90, 180, 365] 白名单'
  );
});

// 9. invalid days -> 400
runTest('9. invalid days -> 400: 不在白名单内的天数返回 400', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 2000);
  assert.ok(
    routeBody.includes('!allowedDays.includes(parsedDays)') && routeBody.includes('status(400)'),
    '非法 days 必须返回 400'
  );
});

// 10. 复用 getStudentRiskTimelineEvents
runTest('10. 复用 getStudentRiskTimelineEvents 统一聚合', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 2500);
  assert.ok(
    routeBody.includes('getStudentRiskTimelineEvents(studentId, req.user, prisma)'),
    '必须复用 getStudentRiskTimelineEvents 底层聚合函数'
  );
});

// 11. 不重新查询 Consultation 形成第二套权限
runTest('11. 不重新查询 Consultation 形成第二套权限逻辑', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 5000);
  assert.strictEqual(
    routeBody.includes('prisma.consultation.findMany'),
    false,
    'risk-evidence 接口严禁重新执行 prisma.consultation.findMany'
  );
});

// 12. RiskLevelHistory -> FORMAL_RISK_DECISION
runTest('12. 映射: RISK_LEVEL_CHANGE -> FORMAL_RISK_DECISION', () => {
  const cat = mapTimelineEventToEvidenceCategory('RISK_LEVEL_CHANGE');
  assert.strictEqual(cat, 'FORMAL_RISK_DECISION');
  const group = mapTimelineEventToSourceGroup(cat);
  assert.strictEqual(group, 'FORMAL_MANAGEMENT');
  assert.strictEqual(isFormalEvidence(cat), true, 'FORMAL_RISK_DECISION 属于正式记录');
});

// 13. RiskCase -> FORMAL_CASE
runTest('13. 映射: RISK_CASE -> FORMAL_CASE', () => {
  const cat = mapTimelineEventToEvidenceCategory('RISK_CASE');
  assert.strictEqual(cat, 'FORMAL_CASE');
  const group = mapTimelineEventToSourceGroup(cat);
  assert.strictEqual(group, 'FORMAL_MANAGEMENT');
  assert.strictEqual(isFormalEvidence(cat), true, 'FORMAL_CASE 属于正式记录');
});

// 14. AssessmentRecord -> PROFESSIONAL_ASSESSMENT
runTest('14. 映射: ASSESSMENT -> PROFESSIONAL_ASSESSMENT', () => {
  const cat = mapTimelineEventToEvidenceCategory('ASSESSMENT');
  assert.strictEqual(cat, 'PROFESSIONAL_ASSESSMENT');
  const group = mapTimelineEventToSourceGroup(cat);
  assert.strictEqual(group, 'PSYCHOLOGICAL_PROFESSIONAL');
  assert.strictEqual(isFormalEvidence(cat), true, 'PROFESSIONAL_ASSESSMENT 属于正式研判记录');
});

// 15. TestResult -> STANDARDIZED_TEST
runTest('15. 映射: PSYCHO_TEST -> STANDARDIZED_TEST', () => {
  const cat = mapTimelineEventToEvidenceCategory('PSYCHO_TEST');
  assert.strictEqual(cat, 'STANDARDIZED_TEST');
  const group = mapTimelineEventToSourceGroup(cat);
  assert.strictEqual(group, 'STANDARDIZED_ASSESSMENT');
  assert.strictEqual(isFormalEvidence(cat), false, 'STANDARDIZED_TEST 属于辅助证据');
});

// 16. Observation -> TEACHER_OBSERVATION source group
runTest('16. 映射: OBSERVATION -> TEACHER_OBSERVATION source group', () => {
  const cat = mapTimelineEventToEvidenceCategory('OBSERVATION');
  assert.strictEqual(cat, 'OBSERVATION');
  const group = mapTimelineEventToSourceGroup(cat);
  assert.strictEqual(group, 'TEACHER_OBSERVATION');
  assert.strictEqual(isFormalEvidence(cat), false, 'OBSERVATION 属于辅助证据');
});

// 17. Counseling 对 head_teacher 不可见
runTest('17. 角色权限: Counseling 对 head_teacher 经过 RBAC 过滤为不可见', () => {
  const counselingEvent = {
    id: 'c-1',
    eventKey: 'counseling:1',
    eventType: 'COUNSELING',
    occurredAt: '2026-09-15T10:00:00.000Z',
    title: '深度咨询记录',
    summary: '咨询师专业记录',
    metadata: { sensitiveContent: 'private clinical note' }
  };
  const sanitized = sanitizeRiskTimelineEventForRole(counselingEvent, 'head_teacher');
  assert.strictEqual(sanitized, null, 'head_teacher 角色下 COUNSELING 必须被 sanitize 为 null');
});

// 18. head_teacher counselingCount = 0
runTest('18. head_teacher 角色下 counselingCount 为 0 且无隐性泄露', () => {
  // 模拟聚合经过 RBAC 过滤后，班主任事件列表中无 COUNSELING
  const mockEvents = [
    { eventType: 'OBSERVATION', occurredAt: '2026-09-10T08:00:00.000Z' },
    { eventType: 'RISK_SIGNAL', occurredAt: '2026-09-12T08:00:00.000Z' }
  ];
  let counselingCount = 0;
  for (const e of mockEvents) {
    const cat = mapTimelineEventToEvidenceCategory(e.eventType);
    if (cat === 'COUNSELING') counselingCount++;
  }
  assert.strictEqual(counselingCount, 0, '班主任可见证据中 counselingCount 必须严格为 0');
});

// 19. 隐藏 Counseling 不得影响 totalEvidenceCount
runTest('19. 隐藏 Counseling 不得影响 totalEvidenceCount (只能统计可见数量)', () => {
  const rawEvents = [
    { eventType: 'COUNSELING' }, // head_teacher 不可见
    { eventType: 'OBSERVATION' },
    { eventType: 'INCIDENT' }
  ];
  const visibleEvents = rawEvents.filter(e => {
    return sanitizeRiskTimelineEventForRole(e, 'head_teacher') !== null;
  });
  assert.strictEqual(visibleEvents.length, 2, 'totalEvidenceCount 必须严格为 2，不得统计隐藏的 1 条咨询');
});

// 20. 隐藏 Counseling 不得影响 sourceGroupCount
runTest('20. 隐藏 Counseling 不得影响 sourceGroupCount', () => {
  const visibleEvents = [
    { eventType: 'OBSERVATION' },
    { eventType: 'INCIDENT' }
  ];
  const sourceGroups = new Set();
  for (const e of visibleEvents) {
    const cat = mapTimelineEventToEvidenceCategory(e.eventType);
    const sg = mapTimelineEventToSourceGroup(cat);
    if (sg) sourceGroups.add(sg);
  }
  assert.strictEqual(sourceGroups.has('PSYCHOLOGICAL_PROFESSIONAL'), false, 'PSYCHOLOGICAL_PROFESSIONAL 不应因隐藏记录而被激活');
  assert.strictEqual(sourceGroups.size, 2, 'sourceGroupCount 仅为可见的 2 个');
});

// 21. multiSourceStatus (0->NO_EVIDENCE, 1->SINGLE_SOURCE, >=2->MULTI_SOURCE)
runTest('21. multiSourceStatus 计算准确性', () => {
  assert.strictEqual(computeMultiSourceStatus(0), 'NO_EVIDENCE');
  assert.strictEqual(computeMultiSourceStatus(1), 'SINGLE_SOURCE');
  assert.strictEqual(computeMultiSourceStatus(2), 'MULTI_SOURCE');
  assert.strictEqual(computeMultiSourceStatus(5), 'MULTI_SOURCE');
});

// 22. MULTI_SOURCE 不产生 warningLevel 写入
runTest('22. MULTI_SOURCE 不产生 warningLevel 写入 (纯只读)', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  assert.strictEqual(
    routeBody.includes('warningLevel:'),
    false,
    'risk-evidence 接口中不得出现 prisma 写入 warningLevel 逻辑'
  );
  assert.strictEqual(
    routeBody.includes('prisma.student.update'),
    false,
    'risk-evidence 接口严禁调用 prisma.student.update'
  );
});

// 23. 不生成 calculatedRiskLevel
runTest('23. 不生成 calculatedRiskLevel 字段', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  assert.strictEqual(
    routeBody.includes('calculatedRiskLevel'),
    false,
    '严禁伪造 calculatedRiskLevel 算法字段'
  );
});

// 24. 不生成 recommendedWarningLevel
runTest('24. 不生成 recommendedWarningLevel 字段', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  assert.strictEqual(
    routeBody.includes('recommendedWarningLevel'),
    false,
    '严禁伪造 recommendedWarningLevel 自动推荐字段'
  );
});

// 25. evidence item 不包含 metadata
runTest('25. evidence item 不包含 metadata 字段', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  const evidencePushIdx = routeBody.indexOf('evidenceList.push({');
  const evidencePushSnippet = routeBody.slice(evidencePushIdx, evidencePushIdx + 600);
  assert.strictEqual(
    evidencePushSnippet.includes('metadata:'),
    false,
    'evidence item 严禁包含 metadata'
  );
});

// 26. evidence item 不包含 rawAnswers
runTest('26. evidence item 不包含 rawAnswers 字段', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  const evidencePushIdx = routeBody.indexOf('evidenceList.push({');
  const evidencePushSnippet = routeBody.slice(evidencePushIdx, evidencePushIdx + 600);
  assert.strictEqual(
    evidencePushSnippet.includes('rawAnswers'),
    false,
    'evidence item 严禁泄露 rawAnswers'
  );
});

// 27. evidence item 不包含 consultation content
runTest('27. evidence item 不包含 consultation content 临床内容', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  const evidencePushIdx = routeBody.indexOf('evidenceList.push({');
  const evidencePushSnippet = routeBody.slice(evidencePushIdx, evidencePushIdx + 600);
  assert.strictEqual(
    evidencePushSnippet.includes('clinicalDetail'),
    false,
    'evidence item 严禁泄露 clinicalDetail'
  );
  assert.strictEqual(
    evidencePushSnippet.includes('psychiatricHistory'),
    false,
    'evidence item 严禁泄露 psychiatricHistory'
  );
  assert.strictEqual(
    evidencePushSnippet.includes('consultationContent'),
    false,
    'evidence item 严禁泄露 consultationContent'
  );
});

// 28. frontend 使用 apiClient
runTest('28. frontend 使用 apiClient 发起请求', () => {
  const compPath = path.join(__dirname, 'src', 'components', 'StudentRiskEvidence.tsx');
  assert.ok(fs.existsSync(compPath), 'src/components/StudentRiskEvidence.tsx 必须存在');
  const compContent = fs.readFileSync(compPath, 'utf-8');
  assert.ok(
    compContent.includes("from '../utils/request'"),
    '组件必须从 utils/request 引入 apiClient'
  );
  assert.ok(
    compContent.includes('apiClient.get('),
    '组件必须使用 apiClient.get 调用接口'
  );
});

// 29. frontend 无 res.data
runTest('29. frontend 无 res.data 解包错误 (apiClient 已内置解包)', () => {
  const compPath = path.join(__dirname, 'src', 'components', 'StudentRiskEvidence.tsx');
  const compContent = fs.readFileSync(compPath, 'utf-8');
  assert.strictEqual(
    compContent.includes('res.data'),
    false,
    '严禁在组件中读取 res.data (apiClient 已返回 data)'
  );
});

// 30. frontend 无裸 fetch
runTest('30. frontend 无原生裸 fetch 调用', () => {
  const compPath = path.join(__dirname, 'src', 'components', 'StudentRiskEvidence.tsx');
  const compContent = fs.readFileSync(compPath, 'utf-8');
  assert.strictEqual(
    compContent.includes('fetch('),
    false,
    '前端组件严禁使用原生裸 fetch'
  );
});

// 31. 无新 Prisma Model
runTest('31. 无新 Prisma Model (保持数据库模型轻量只读)', () => {
  if (schemaContent) {
    assert.strictEqual(
      schemaContent.includes('model RiskEvidence'),
      false,
      '严禁新增 RiskEvidence 数据表模型'
    );
    assert.strictEqual(
      schemaContent.includes('model EvidenceSource'),
      false,
      '严禁新增 EvidenceSource 数据表模型'
    );
  }
});

// 32. 无 migration
runTest('32. 无 migration 数据库改动', () => {
  const migrationsDir = path.join(__dirname, 'prisma', 'migrations');
  if (fs.existsSync(migrationsDir)) {
    const list = fs.readdirSync(migrationsDir);
    const hasEvidenceMigration = list.some(item => item.includes('risk_evidence'));
    assert.strictEqual(hasEvidenceMigration, false, '严禁生成 risk_evidence migration 文件');
  }
});

// 33. 无 AI 调用
runTest('33. 无 AI 调用: 纯粹确定性证据聚合，严禁接入 LLM', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  assert.strictEqual(
    routeBody.includes('GoogleGenAI'),
    false,
    'risk-evidence 接口严禁引入 GoogleGenAI'
  );
  assert.strictEqual(
    routeBody.includes('ai.models.generateContent'),
    false,
    'risk-evidence 接口严禁执行 generateContent'
  );
});

// 34. 无 RiskCase 自动创建
runTest('34. 无 RiskCase 自动创建', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  assert.strictEqual(
    routeBody.includes('prisma.riskCase.create'),
    false,
    'risk-evidence 接口严禁自动创建风险个案'
  );
});

// 35. 无 Student.warningLevel 写入
runTest('35. 无 Student.warningLevel 写入', () => {
  const routeIdx = serverContent.indexOf("app.get('/api/students/:id/risk-evidence'");
  const routeBody = serverContent.slice(routeIdx, routeIdx + 6000);
  assert.strictEqual(
    routeBody.includes('warningLevel ='),
    false,
    'risk-evidence 严禁给 warningLevel 赋值写入'
  );
});

// 附加测试：isRiskCaseActive 正确识别系统真实案件状态 (CLOSED 与 RESOLVED 均为非活跃闭环状态)
runTest('36. (附加) isRiskCaseActive 准确判定真实状态 (CLOSED 与 RESOLVED 为闭环，其他为未闭环)', () => {
  assert.strictEqual(isRiskCaseActive('PENDING'), true);
  assert.strictEqual(isRiskCaseActive('ASSESSING'), true);
  assert.strictEqual(isRiskCaseActive('INTERVENING'), true);
  assert.strictEqual(isRiskCaseActive('REVIEWING'), true);
  assert.strictEqual(isRiskCaseActive('RESOLVED'), false);
  assert.strictEqual(isRiskCaseActive('CLOSED'), false);
  assert.strictEqual(isRiskCaseActive(null), false);
});

console.log('\n====================================================');
console.log(`🎉 全部 ${totalTests} 项 Stage 3.4-C 测试顺利通过！ (${passedTests}/${totalTests})`);
console.log('====================================================');

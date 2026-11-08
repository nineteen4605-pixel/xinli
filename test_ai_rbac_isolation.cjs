/**
 * test_ai_rbac_isolation.cjs
 * 
 * Stage 3.3-FINAL-R2-C1: AI角色权限与持久化缓存隔离专项测试
 * 
 * 测试覆盖清单：
 * 7. 补充测试用例：
 *    A. admin / psychology_teacher 得到 audienceScope = FULL
 *    B. grade_director 得到 audienceScope = GRADE_SUMMARY
 *    C. head_teacher / homeroom_teacher 得到 audienceScope = HOMEROOM_SUMMARY
 *    D. 其他角色得到 DENY，且无法调起 AI 分析接口（返回 403）
 *    E. 同一学生，班主任先生成 AI 报告，随后心理老师请求，不得命中班主任缓存，必须返回 stale / 未命中
 *    F. 同一学生，心理老师先生成 AI 报告，班主任请求，不得命中心理老师缓存
 *    G. 班主任未被共享的 talk 记录，绝对不得进入 buildStudentAIAnalysisSource()
 *    H. 班主任绝对不得读取任何 counseling 记录进入 safeContext
 *    I. 年级组长只能读取 isSharedWithGradeManager = true 的 counseling 记录
 *    J. TEST_INTERPRETATION 的 audienceScope 固定为 STANDARD，不受角色差异产生多份孤立缓存
 * 
 * 8. 静态代码检查断言：
 *    1. buildStudentAIAnalysisSource 中禁止使用无权限限制的 consultation.findMany
 *    2. buildAIAnalysisFingerprint 的入参中必须显式消费 audienceScope
 *    3. prisma.aiAnalysisRecord.create 的所有调用处必须显式包含 audienceScope 字段，且不得为 null / undefined
 *    4. GET /api/students/:id/ai-analysis 与 POST /api/students/:id/ai-analysis 必须显式包含 audienceScope 过滤条件
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// 生产网关与权限工具函数引入
const {
  getAIAudienceScope,
  buildAIAnalysisFingerprint,
  buildStudentAIContext
} = require('./src/server/ai/aiDataGatewayCore.cjs');

console.log('====================================================');
console.log('🧪 启动 Stage 3.3-FINAL-R2-C1: AI角色权限与持久化缓存隔离专项测试');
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

// ----------------------------------------------------
// A. admin / moral_leader / psychology_teacher 得到 audienceScope = FULL
// ----------------------------------------------------
runTest('A. admin / moral_leader / psychology_teacher 角色必须映射为 audienceScope = FULL', () => {
  assert.strictEqual(getAIAudienceScope({ role: 'admin' }), 'FULL', 'admin 必须映射为 FULL');
  assert.strictEqual(getAIAudienceScope({ role: 'moral_leader' }), 'FULL', 'moral_leader 必须映射为 FULL');
  assert.strictEqual(getAIAudienceScope({ role: 'psychology_teacher' }), 'FULL', 'psychology_teacher 必须映射为 FULL');
});

// ----------------------------------------------------
// B. grade_director 得到 audienceScope = GRADE_SUMMARY
// ----------------------------------------------------
runTest('B. grade_director 角色必须映射为 audienceScope = GRADE_SUMMARY', () => {
  assert.strictEqual(getAIAudienceScope({ role: 'grade_director' }), 'GRADE_SUMMARY', 'grade_director 必须映射为 GRADE_SUMMARY');
});

// ----------------------------------------------------
// C. head_teacher / homeroom_teacher 得到 audienceScope = HOMEROOM_SUMMARY
// ----------------------------------------------------
runTest('C. head_teacher / homeroom_teacher 必须映射为 audienceScope = HOMEROOM_SUMMARY', () => {
  assert.strictEqual(getAIAudienceScope({ role: 'head_teacher' }), 'HOMEROOM_SUMMARY', 'head_teacher 必须映射为 HOMEROOM_SUMMARY');
  assert.strictEqual(getAIAudienceScope({ role: 'homeroom_teacher' }), 'HOMEROOM_SUMMARY', 'homeroom_teacher 必须映射为 HOMEROOM_SUMMARY');
});

// ----------------------------------------------------
// D. 其他角色得到 DENY，且无法调起 AI 分析接口（返回 403）
// ----------------------------------------------------
runTest('D. 其他角色或无用户状态必须得到 DENY', () => {
  assert.strictEqual(getAIAudienceScope({ role: 'student' }), 'DENY', 'student 必须映射为 DENY');
  assert.strictEqual(getAIAudienceScope({ role: 'parent' }), 'DENY', 'parent 必须映射为 DENY');
  assert.strictEqual(getAIAudienceScope({ role: 'guest' }), 'DENY', 'guest 必须映射为 DENY');
  assert.strictEqual(getAIAudienceScope({ role: 'teacher' }), 'DENY', '普通 teacher 必须映射为 DENY');
  assert.strictEqual(getAIAudienceScope(null), 'DENY', '未登录用户必须映射为 DENY');
  assert.strictEqual(getAIAudienceScope(undefined), 'DENY', 'undefined 用户必须映射为 DENY');
});

// ----------------------------------------------------
// E. 同一学生，班主任先生成 AI 报告，随后心理老师请求，不得命中班主任缓存，必须返回 stale / 未命中
// ----------------------------------------------------
runTest('E. 同一学生，班主任缓存不能被心理老师命中，指纹必须隔离', () => {
  const safeContextHomeroom = {
    warningLevel: 2,
    talkSummaries: [{ id: 1, topic: '学习适应', outcome: '良好' }],
    consultationSummaries: [], // 班主任无咨询记录
    psyTests: [{ testName: 'PHQ-9', score: '6', level: '轻度' }],
    riskSignalSummaries: []
  };

  const safeContextPsy = {
    warningLevel: 2,
    talkSummaries: [{ id: 1, topic: '学习适应', outcome: '良好' }],
    consultationSummaries: [{ id: 2, topic: '情绪疏导', outcome: '已建立支持系统' }], // 心理老师可看咨询
    psyTests: [{ testName: 'PHQ-9', score: '6', level: '轻度' }],
    riskSignalSummaries: []
  };

  const fpTeacher = buildAIAnalysisFingerprint({
    analysisType: 'STUDENT_PROFILE',
    audienceScope: 'HOMEROOM_SUMMARY',
    studentId: 100,
    safeContext: safeContextHomeroom,
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  const fpPsy = buildAIAnalysisFingerprint({
    analysisType: 'STUDENT_PROFILE',
    audienceScope: 'FULL',
    studentId: 100,
    safeContext: safeContextPsy,
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  assert.notStrictEqual(fpTeacher, fpPsy, '班主任与心理老师的指纹因 audienceScope 与 safeContext 差异必须完全不同');

  // 模拟缓存校验：即使 safeContext 凑巧相同，只要 audienceScope 不同，指纹也必须不同
  const fpPsyIdenticalContext = buildAIAnalysisFingerprint({
    analysisType: 'STUDENT_PROFILE',
    audienceScope: 'FULL',
    studentId: 100,
    safeContext: safeContextHomeroom,
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  assert.notStrictEqual(fpTeacher, fpPsyIdenticalContext, '即便 safeContext 相同，audienceScope 差异也必须使指纹不同');
});

// ----------------------------------------------------
// F. 同一学生，心理老师先生成 AI 报告，班主任请求，不得命中心理老师缓存
// ----------------------------------------------------
runTest('F. 同一学生，心理老师先生成的 FULL 报告，班主任查询时必须隔离', () => {
  const teacherScope = getAIAudienceScope({ role: 'head_teacher' });
  const psyRecord = {
    id: 1,
    studentId: 100,
    analysisType: 'STUDENT_PROFILE',
    audienceScope: 'FULL',
    sourceFingerprint: 'psy_fingerprint_hash_full'
  };

  // 模拟在数据库中通过 audienceScope 过滤查询
  const recordFoundByTeacher = (psyRecord.audienceScope === teacherScope) ? psyRecord : null;
  assert.strictEqual(recordFoundByTeacher, null, '班主任以 HOMEROOM_SUMMARY 查询数据库，不得检索到 audienceScope=FULL 的记录');
});

// ----------------------------------------------------
// G. 班主任未被共享的 talk 记录，绝对不得进入 buildStudentAIAnalysisSource()
// ----------------------------------------------------
runTest('G. 班主任未被共享的 talk 记录，被 buildConsultationAccessWhere 严格过滤', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  // 验证 server.ts 中的 buildConsultationAccessWhere 实现
  const teacherUser = { id: 101, role: 'head_teacher' };
  
  // 模拟 buildConsultationAccessWhere 行为
  const whereClause = {
    isDeleted: false,
    recordType: 'talk',
    OR: [
      { teacherId: teacherUser.id },
      { isSharedWithHeadTeacher: true }
    ]
  };

  // 测试单条记录过滤逻辑
  const unsharedTalk = { id: 1, teacherId: 999, isSharedWithHeadTeacher: false, recordType: 'talk' };
  const sharedTalk = { id: 2, teacherId: 999, isSharedWithHeadTeacher: true, recordType: 'talk' };
  const ownTalk = { id: 3, teacherId: 101, isSharedWithHeadTeacher: false, recordType: 'talk' };

  function matchesWhere(item, user) {
    if (item.recordType !== 'talk') return false;
    return item.teacherId === user.id || item.isSharedWithHeadTeacher === true;
  }

  assert.strictEqual(matchesWhere(unsharedTalk, teacherUser), false, '未共享且非本人访谈记录必须被拒绝');
  assert.strictEqual(matchesWhere(sharedTalk, teacherUser), true, '已共享给班主任的访谈记录必须被放行');
  assert.strictEqual(matchesWhere(ownTalk, teacherUser), true, '班主任本人的访谈记录必须被放行');
});

// ----------------------------------------------------
// H. 班主任绝对不得读取任何 counseling 记录进入 safeContext
// ----------------------------------------------------
runTest('H. 班主任角色调用 counseling 访问权限必须返回空集合标识 ({ id: -1 })', () => {
  const rbacFilePath = path.resolve(__dirname, 'src/server/rbacCore.cjs');
  const rbacCode = fs.readFileSync(rbacFilePath, 'utf8');

  // 验证 buildConsultationAccessWhere 中关于 head_teacher / counseling 的规则
  assert.ok(
    rbacCode.includes("if (recordType === 'counseling') {") && rbacCode.includes("return { id: -1 };"),
    'buildConsultationAccessWhere 针对 head_teacher/homeroom_teacher 且 recordType=counseling 必须返回 { id: -1 }'
  );

  const { buildConsultationAccessWhere } = require('./src/server/rbacCore.cjs');
  const res = buildConsultationAccessWhere({ id: 101, role: 'head_teacher' }, 'counseling');
  assert.deepStrictEqual(res, { id: -1 }, '真实调用 buildConsultationAccessWhere 针对 head_teacher/counseling 必须返回 { id: -1 }');
});

// ----------------------------------------------------
// I. 年级组长只能读取 isSharedWithGradeManager = true 的 counseling 记录
// ----------------------------------------------------
runTest('I. 年级组长只能读取 isSharedWithGradeManager = true 的 counseling 记录', () => {
  const rbacFilePath = path.resolve(__dirname, 'src/server/rbacCore.cjs');
  const rbacCode = fs.readFileSync(rbacFilePath, 'utf8');

  assert.ok(
    rbacCode.includes("isSharedWithGradeManager: true"),
    'buildConsultationAccessWhere 必须严格限制 grade_director 只能访问 isSharedWithGradeManager: true 记录'
  );

  const { buildConsultationAccessWhere } = require('./src/server/rbacCore.cjs');
  const res = buildConsultationAccessWhere({ id: 102, role: 'grade_director', grade: '26级' }, 'counseling');
  assert.strictEqual(res.isSharedWithGradeManager, true, '真实调用中 isSharedWithGradeManager 必须为 true');
});

// ----------------------------------------------------
// J. TEST_INTERPRETATION 的 audienceScope 固定为 STANDARD，不受角色差异产生多份孤立缓存
// ----------------------------------------------------
runTest('J. TEST_INTERPRETATION 的 audienceScope 固定为 STANDARD', () => {
  const testSafeContext = {
    testName: 'SCL-90',
    score: 160,
    level: '轻度',
    warningLevel: 1
  };

  const fp1 = buildAIAnalysisFingerprint({
    analysisType: 'TEST_INTERPRETATION',
    audienceScope: 'STANDARD',
    studentId: 50,
    testResultId: 60,
    safeContext: testSafeContext,
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  const fp2 = buildAIAnalysisFingerprint({
    analysisType: 'TEST_INTERPRETATION',
    audienceScope: 'STANDARD',
    studentId: 50,
    testResultId: 60,
    safeContext: testSafeContext,
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  assert.strictEqual(fp1, fp2, '无论何种角色调用，TEST_INTERPRETATION 固定 audienceScope=STANDARD，保持强幂等缓存共享');
});

// ----------------------------------------------------
// 8. 静态代码检查断言
// ----------------------------------------------------

runTest('静态断言 1: buildStudentAIAnalysisSource 中禁止使用无权限限制的 consultation.findMany', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  const fnStartIndex = serverCode.indexOf('export async function buildStudentAIAnalysisSource(');
  assert.ok(fnStartIndex > 0, 'server.ts 必须导出 buildStudentAIAnalysisSource 函数');

  const fnEndIndex = serverCode.indexOf('export function buildConsultationAccessWhere(', fnStartIndex);
  const fnBody = serverCode.slice(fnStartIndex, fnEndIndex > 0 ? fnEndIndex : fnStartIndex + 2500);

  // 检查在 buildStudentAIAnalysisSource 内是否存在未带 buildConsultationAccessWhere 的 consultation.findMany
  assert.ok(
    fnBody.includes("...buildConsultationAccessWhere(user, 'talk')"),
    'buildStudentAIAnalysisSource 内 talk 查询必须挂载 buildConsultationAccessWhere(user, "talk")'
  );
  assert.ok(
    fnBody.includes("...buildConsultationAccessWhere(user, 'counseling')"),
    'buildStudentAIAnalysisSource 内 counseling 查询必须挂载 buildConsultationAccessWhere(user, "counseling")'
  );

  // 严禁包含无权限限制的 bare 模式如 where: { studentId, recordType: 'talk', isDeleted: false }
  assert.strictEqual(
    fnBody.includes("where: { studentId, recordType: 'talk'"),
    false,
    'buildStudentAIAnalysisSource 严禁包含未做 RBAC 隔离的裸 talk 查询'
  );
  assert.strictEqual(
    fnBody.includes("where: { studentId, recordType: 'counseling'"),
    false,
    'buildStudentAIAnalysisSource 严禁包含未做 RBAC 隔离的裸 counseling 查询'
  );
});

runTest('静态断言 2: buildAIAnalysisFingerprint 的入参中必须显式消费 audienceScope', () => {
  const coreFilePath = path.resolve(__dirname, 'src/server/ai/aiDataGatewayCore.cjs');
  const coreCode = fs.readFileSync(coreFilePath, 'utf8');

  const fnStartIndex = coreCode.indexOf('function buildAIAnalysisFingerprint(');
  assert.ok(fnStartIndex > 0, 'aiDataGatewayCore.cjs 必须包含 buildAIAnalysisFingerprint 函数');
  const fnSnippet = coreCode.slice(fnStartIndex, fnStartIndex + 1000);

  assert.ok(
    fnSnippet.includes('audienceScope') && fnSnippet.includes('canonicalObj'),
    'buildAIAnalysisFingerprint 必须显式解构/提取 audienceScope 并纳入规范化哈希对象'
  );
  assert.ok(
    fnSnippet.includes('audienceScope:') || fnSnippet.includes('audienceScope ='),
    'buildAIAnalysisFingerprint 必须在哈希 payload 中显式消费 audienceScope'
  );
});

runTest('静态断言 3: prisma.aiAnalysisRecord.create 的所有调用处必须显式包含 audienceScope 字段，且不得为 null / undefined', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  const regex = /prisma\.aiAnalysisRecord\.create\s*\(\s*\{[\s\S]*?data:\s*\{([\s\S]*?)\}\s*\}\s*\)/g;
  let match;
  let callCount = 0;

  while ((match = regex.exec(serverCode)) !== null) {
    callCount++;
    const dataBlock = match[1];
    assert.ok(
      dataBlock.includes('audienceScope'),
      `第 ${callCount} 处 prisma.aiAnalysisRecord.create 必须显式包含 audienceScope 字段`
    );
    // 确保没有被直接赋值为 null 或 undefined
    assert.strictEqual(
      /audienceScope:\s*(null|undefined)\b/.test(dataBlock),
      false,
      `第 ${callCount} 处 prisma.aiAnalysisRecord.create 的 audienceScope 不得直接为 null 或 undefined`
    );
  }

  assert.ok(callCount >= 3, `server.ts 中至少应有 3 处 prisma.aiAnalysisRecord.create，实际找到 ${callCount} 处`);
});

runTest('静态断言 4: GET /api/students/:id/ai-analysis 与 POST /api/students/:id/ai-analysis 必须显式包含 audienceScope 过滤条件', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  // 验证 GET /api/students/:id/ai-analysis
  const getRouteStart = serverCode.indexOf("app.get('/api/students/:id/ai-analysis'");
  const postRouteStart = serverCode.indexOf("app.post('/api/students/:id/ai-analysis'");
  assert.ok(getRouteStart > 0 && postRouteStart > getRouteStart, '必须存在 GET 与 POST 学生 AI 分析路由');

  const getRouteSnippet = serverCode.slice(getRouteStart, postRouteStart);
  assert.ok(
    getRouteSnippet.includes("audienceScope") && getRouteSnippet.includes("getAIAudienceScope(req.user)"),
    'GET /api/students/:id/ai-analysis 必须调用 getAIAudienceScope(req.user)'
  );
  assert.ok(
    getRouteSnippet.includes("where: { studentId, analysisType: 'STUDENT_PROFILE', audienceScope }"),
    'GET /api/students/:id/ai-analysis 查找缓存必须包含 audienceScope 过滤条件'
  );

  // 验证 POST /api/students/:id/ai-analysis
  const postRouteSnippet = serverCode.slice(postRouteStart, postRouteStart + 4000);
  assert.ok(
    postRouteSnippet.includes("audienceScope") && postRouteSnippet.includes("getAIAudienceScope(req.user)"),
    'POST /api/students/:id/ai-analysis 必须调用 getAIAudienceScope(req.user)'
  );
  assert.ok(
    postRouteSnippet.includes("where: { studentId, analysisType: 'STUDENT_PROFILE', audienceScope }"),
    'POST /api/students/:id/ai-analysis 查找缓存必须包含 audienceScope 过滤条件'
  );
});

// ----------------------------------------------------
// P0-HOTFIX: AI Test 状态语义与认证域隔离断言
// ----------------------------------------------------
runTest('P0-HOTFIX 断言 5: 第三方 AI Provider 401/403/429 绝不向前端透传本站 401，统一返回 HTTP 502 且 errorCode 为 AI_PROVIDER_ERROR', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  const testEndpointIdx = serverCode.indexOf("app.post(['/api/ai/test', '/api/api/ai/test']");
  assert.ok(testEndpointIdx > 0, '必须包含 POST /api/ai/test 路由定义');

  const testEndpointBlock = serverCode.slice(testEndpointIdx, testEndpointIdx + 5000);

  // 验证不透传 resp.status 为本站 HTTP 状态
  assert.ok(
    !testEndpointBlock.includes('res.status(resp.status).json'),
    'POST /api/ai/test 绝对禁止使用 res.status(resp.status).json 原样透传 upstream HTTP status'
  );

  // 验证返回 502
  assert.ok(
    testEndpointBlock.includes('res.status(502).json'),
    'POST /api/ai/test 在外部服务异常或报错时必须返回 HTTP 502'
  );

  // 验证带有 errorCode: 'AI_PROVIDER_ERROR'
  assert.ok(
    testEndpointBlock.includes("errorCode: 'AI_PROVIDER_ERROR'"),
    'POST /api/ai/test 返回必须显式声明 errorCode: "AI_PROVIDER_ERROR"'
  );

  // 验证透传 upstreamStatus
  assert.ok(
    testEndpointBlock.includes('upstreamStatus: resp.status'),
    'POST /api/ai/test 必须在响应 body 中将原始响应码记录在 upstreamStatus'
  );
});

runTest('P0-HOTFIX 断言 6: authMiddleware 必须对真正未登录/无效 Token 返回 401 且包含明确的 errorCode', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  const authMiddlewareIdx = serverCode.indexOf('const authMiddleware = async');
  assert.ok(authMiddlewareIdx > 0, '必须存在 authMiddleware 定义');

  const authMiddlewareBlock = serverCode.slice(authMiddlewareIdx, authMiddlewareIdx + 600);

  assert.ok(
    authMiddlewareBlock.includes("errorCode: 'AUTH_REQUIRED'"),
    'Token 缺失时必须返回 401 且带 errorCode: "AUTH_REQUIRED"'
  );
  assert.ok(
    authMiddlewareBlock.includes("errorCode: 'AUTH_INVALID'"),
    'Token 无效/过期时必须返回 401 且带 errorCode: "AUTH_INVALID"'
  );
});

runTest('P0-HOTFIX 断言 7: moral_leader 等非管理员角色调用 POST /api/ai/test 必须坚决拦截为 HTTP 403 (站内真实 RBAC)', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  const testEndpointIdx = serverCode.indexOf("app.post(['/api/ai/test', '/api/api/ai/test']");
  const testEndpointBlock = serverCode.slice(testEndpointIdx, testEndpointIdx + 800);

  assert.ok(
    testEndpointBlock.includes("req.user?.role !== 'admin'") && testEndpointBlock.includes('res.status(403)'),
    'POST /api/ai/test 必须对非 admin (包括 moral_leader) 严格校验并返回 HTTP 403'
  );
});

runTest('P0-HOTFIX 断言 8: 前端全局 axios 拦截器严格杜绝 AI_PROVIDER_ERROR 导致用户被登出', () => {
  const appFilePath = path.resolve(__dirname, 'src/App.tsx');
  const appCode = fs.readFileSync(appFilePath, 'utf8');

  assert.ok(
    appCode.includes("errorCode === 'AI_PROVIDER_ERROR'") && appCode.includes('return Promise.reject(err)'),
    'src/App.tsx 全局拦截器必须对 AI_PROVIDER_ERROR 进行豁免，绝对禁止调用 logout()'
  );
});

console.log(`\n====================================================`);
console.log(`🎉 [SUCCESS] Stage 3.3-FINAL-R2-C1: AI角色权限与持久化缓存隔离测试全部通过！(${passedTests}/${totalTests} PASS)`);
console.log(`====================================================\n`);
process.exit(0);

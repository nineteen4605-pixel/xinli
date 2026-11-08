/**
 * test_ai_identity_isolation.cjs
 * 
 * Stage 3.3-FINAL-R2-A-FIX: 学生身份隔离、响应一致性强校验与 RBAC 访问权限专项测试
 * 
 * 核心验证内容 (严格调用生产核心源码，严禁任何 mock)：
 * 1. AI 响应 studentId 强校验 (verifyAiResponseStudentIdentity): 跨学生篡改或并发串号立即 Fail-Closed 拦截拒显
 * 2. AI 响应 testResultId 强校验 (verifyAiResponseTestResultIdentity): 跨测评记录篡改立即拦截
 * 3. 生产 canAccessStudent 真实权限强校验: 班主任跨班级/跨年级越权、年级组长跨年级越权全部 Fail-Closed 拦截
 * 4. 生产 buildConsultationAccessWhere 敏感个案隔离: 班主任对专业心理辅导绝对隔离 (id: -1)
 * 5. 临时脱敏别名 (generateEphemeralStudentAlias): 确保无真实姓名与学号外泄且具备随机盐值
 * 6. 生产数据安全网关上下文 (buildStudentAIContext): 彻底脱敏姓名、手机、住址等隐私
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

// 严格引入生产核心模块 (单一事实来源，无任何测试自写 mock)
const {
  generateEphemeralStudentAlias,
  buildStudentAIContext,
  sanitizeFreeTextForAI,
  verifyAiResponseStudentIdentity,
  verifyAiResponseTestResultIdentity
} = require('./src/server/ai/aiDataGatewayCore.cjs');

const {
  canAccessStudent,
  buildConsultationAccessWhere
} = require('./src/server/rbacCore.cjs');

console.log('====================================================');
console.log('🧪 启动 Stage 3.3-FINAL-R2-A-FIX: 学生身份隔离与 RBAC 访问控制专项测试');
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
// 测试 1: AI 响应 studentId 生产真实强校验 (verifyAiResponseStudentIdentity)
// ----------------------------------------------------
runTest('生产 verifyAiResponseStudentIdentity: 跨学生 ID 响应必须被拦截 (Fail-Closed)', () => {
  const targetStudentId = 88;
  
  // 场景 A: 恶意/串号返回学生 89 的 ID
  const poisonedResponse = {
    studentId: 89,
    summary: '该生存在严重考前焦虑',
    riskLevel: 'ORANGE'
  };
  const resultA = verifyAiResponseStudentIdentity(targetStudentId, poisonedResponse);
  assert.strictEqual(resultA.valid, false, '必须拦截串号学生响应');
  assert.ok(resultA.error.includes('AI 响应学生身份不匹配'), '错误信息必须指出身份不匹配');

  // 场景 B: 身份完全一致
  const validResponse = {
    studentId: 88,
    summary: '该生心理状态稳定',
    riskLevel: 'GREEN'
  };
  const resultB = verifyAiResponseStudentIdentity(targetStudentId, validResponse);
  assert.strictEqual(resultB.valid, true, '身份一致时必须通过校验');

  // 场景 C: 字符串与数字类型一致性兼容
  const strIdResponse = {
    studentId: '88',
    summary: '状态正常'
  };
  const resultC = verifyAiResponseStudentIdentity(targetStudentId, strIdResponse);
  assert.strictEqual(resultC.valid, true, '数字与字符串 ID 转换匹配应判定为合法');

  // 场景 D: 响应为空或非对象输入
  const invalidEmpty = verifyAiResponseStudentIdentity(targetStudentId, null);
  assert.strictEqual(invalidEmpty.valid, false, 'null 输入必须拦截');
});

// ----------------------------------------------------
// 测试 2: AI 响应 testResultId 生产真实强校验 (verifyAiResponseTestResultIdentity)
// ----------------------------------------------------
runTest('生产 verifyAiResponseTestResultIdentity: 跨测评记录与学生双重身份拦截', () => {
  const targetStudentId = 88;
  const targetTestResultId = 101;

  // 场景 A: 测评记录 ID 串号
  const mismatchedTest = {
    studentId: 88,
    testResultId: 102,
    summary: '测评解读报告'
  };
  const resA = verifyAiResponseTestResultIdentity(targetStudentId, targetTestResultId, mismatchedTest);
  assert.strictEqual(resA.valid, false, '测评记录 ID 不匹配必须拦截');
  assert.ok(resA.error.includes('测评记录身份不匹配'));

  // 场景 B: 学生 ID 串号即使测评记录一致
  const mismatchedStudent = {
    studentId: 89,
    testResultId: 101,
    summary: '测评解读报告'
  };
  const resB = verifyAiResponseTestResultIdentity(targetStudentId, targetTestResultId, mismatchedStudent);
  assert.strictEqual(resB.valid, false, '学生 ID 不匹配必须拦截');

  // 场景 C: 双重身份均一致
  const matchedAll = {
    studentId: 88,
    testResultId: 101,
    summary: '合格解读报告'
  };
  const resC = verifyAiResponseTestResultIdentity(targetStudentId, targetTestResultId, matchedAll);
  assert.strictEqual(resC.valid, true, '双重身份均一致时必须通过');
});

// ----------------------------------------------------
// 测试 3: 生产 canAccessStudent 真实权限判定 - 班主任跨班越权防护
// ----------------------------------------------------
runTest('生产 canAccessStudent: 班主任仅能访问本班学生，跨班级/跨年级请求必须拦截', () => {
  const headTeacher = {
    id: 10,
    role: 'head_teacher',
    grade: '26级',
    class: '2601班'
  };

  const studentSameClass = { id: 101, grade: '26级', class: '2601班' };
  const studentDiffClass = { id: 102, grade: '26级', class: '2602班' };
  const studentDiffGrade = { id: 103, grade: '25级', class: '2601班' };

  assert.strictEqual(canAccessStudent(headTeacher, studentSameClass), true, '本班学生应允许访问');
  assert.strictEqual(canAccessStudent(headTeacher, studentDiffClass), false, '跨班级学生必须被拒绝');
  assert.strictEqual(canAccessStudent(headTeacher, studentDiffGrade), false, '跨年级学生必须被拒绝');
});

// ----------------------------------------------------
// 测试 4: 生产 canAccessStudent 真实权限判定 - 年级组长与全校角色
// ----------------------------------------------------
runTest('生产 canAccessStudent: 年级组长限定本年级，心理老师与管理员具备全校访问权限', () => {
  const gradeDirector = {
    id: 20,
    role: 'grade_director',
    grade: '26级'
  };

  const studentG26_1 = { id: 201, grade: '26级', class: '2601班' };
  const studentG26_2 = { id: 202, grade: '26级', class: '2602班' };
  const studentG25_1 = { id: 203, grade: '25级', class: '2501班' };

  assert.strictEqual(canAccessStudent(gradeDirector, studentG26_1), true, '年级组长可访问本年级 1 班');
  assert.strictEqual(canAccessStudent(gradeDirector, studentG26_2), true, '年级组长可访问本年级 2 班');
  assert.strictEqual(canAccessStudent(gradeDirector, studentG25_1), false, '年级组长不得跨年级访问 25 级');

  const psychTeacher = { id: 30, role: 'psychology_teacher' };
  const admin = { id: 1, role: 'admin' };
  assert.strictEqual(canAccessStudent(psychTeacher, studentG25_1), true, '专职心理教师可跨年级研判');
  assert.strictEqual(canAccessStudent(admin, studentG25_1), true, '管理员可跨年级研判');

  // 未登录拦截
  assert.strictEqual(canAccessStudent(null, studentG26_1), false, '未登录用户必须拦截');
});

// ----------------------------------------------------
// 测试 5: 生产 buildConsultationAccessWhere 敏感个案详情隔离
// ----------------------------------------------------
runTest('生产 buildConsultationAccessWhere: 班主任角色绝对隔离保密心理辅导实录', () => {
  const headTeacher = {
    id: 15,
    role: 'head_teacher',
    grade: '26级',
    class: '2601班'
  };

  // 班主任查询 counseling (心理辅导明细) -> 必须被隔离 (返回 { id: -1 })
  const headTeacherCounselingWhere = buildConsultationAccessWhere(headTeacher, 'counseling');
  assert.strictEqual(headTeacherCounselingWhere.id, -1, '班主任对心理咨询明细必须完全不可见 (id: -1)');

  // 班主任查询 talk (日常谈心谈话) -> 仅限自己创建或显式共享的
  const headTeacherTalkWhere = buildConsultationAccessWhere(headTeacher, 'talk');
  assert.strictEqual(headTeacherTalkWhere.isDeleted, false);
  assert.strictEqual(headTeacherTalkWhere.recordType, 'talk');
  assert.ok(Array.isArray(headTeacherTalkWhere.OR), '必须包含 OR 限制条件');
  assert.deepStrictEqual(headTeacherTalkWhere.OR, [
    { teacherId: 15 },
    { isSharedWithHeadTeacher: true }
  ]);

  // 心理老师查询 -> 全量开放未删除数据
  const psychTeacher = { id: 2, role: 'psychology_teacher' };
  const psychWhere = buildConsultationAccessWhere(psychTeacher, 'all');
  assert.strictEqual(psychWhere.isDeleted, false);
  assert.strictEqual(psychWhere.id, undefined, '心理老师无需 id: -1 限制');
});

// ----------------------------------------------------
// 测试 6: 临时脱敏别名 (Ephemeral Alias) 不泄露真实信息且多次生成独立不可追踪
// ----------------------------------------------------
runTest('临时脱敏别名格式严谨且多次生成保持临时独立性，禁止暴露真实姓名与学号', () => {
  const realStudent = {
    id: 10086,
    name: '王小明',
    studentId: 'STU20260901888'
  };

  const alias1 = generateEphemeralStudentAlias(realStudent.id);
  const alias2 = generateEphemeralStudentAlias(realStudent.id);

  assert.match(alias1, /^S-[A-F0-9]+$/, '临时别名必须符合 S-XXXX 规范');
  assert.match(alias2, /^S-[A-F0-9]+$/, '临时别名必须符合 S-XXXX 规范');
  assert.notStrictEqual(alias1, realStudent.name, '别名不得为真实姓名');
  assert.notStrictEqual(alias1, realStudent.studentId, '别名不得为真实学号');
  assert.notStrictEqual(alias1, alias2, '多次生成的临时别名需具备随机盐值隔离，防止外部会话追踪');
});

// ----------------------------------------------------
// 测试 7: 生产安全上下文 buildStudentAIContext 彻底杜绝敏感隐私外泄
// ----------------------------------------------------
runTest('生产 buildStudentAIContext 彻底脱敏真实姓名、电话与详细住址', () => {
  const rawStudentData = {
    id: 999,
    name: '赵同学',
    grade: '初一',
    class: '2301班',
    consultations: [
      {
        id: 1,
        summary: '学生自述与父母发生争执，并在笔记本记录消极情绪。经过倾听与共情支持，情绪已缓解。',
        notes: '隐私笔记：家长手机号 13800138000，家住阳光花园3栋。'
      }
    ]
  };

  const context = buildStudentAIContext(rawStudentData);
  const contextStr = JSON.stringify(context);

  assert.ok(!contextStr.includes('赵同学'), '绝不得包含真实姓名');
  assert.ok(!contextStr.includes('13800138000'), '绝不得包含电话号码');
  assert.ok(!contextStr.includes('阳光花园'), '绝不得包含详细住址');
  assert.ok(contextStr.includes('S-'), '必须使用脱敏代号');
});

// ----------------------------------------------------
// 测试 8: 真实前端源码静态回归断言 (Stage 3.3-FINAL-R2-A-FIX2)
// ----------------------------------------------------
runTest('真实前端静态回归断言: AIInterpretationCard, useStudentAI, App.tsx 严格遵守身份隔离且无违规调用', () => {
  // 1. 读取真实 AIInterpretationCard.tsx
  const cardPath = path.resolve(__dirname, 'src/components/AIInterpretationCard.tsx');
  assert.ok(fs.existsSync(cardPath), 'src/components/AIInterpretationCard.tsx 文件必须存在');
  const cardCode = fs.readFileSync(cardPath, 'utf8');

  assert.ok(cardCode.includes('activeIdentityRef'), 'AIInterpretationCard 必须包含 activeIdentityRef 跨异步请求身份令牌');
  assert.ok(
    cardCode.includes('/test-results/${testResultId}/ai-analysis') && cardCode.includes('.get('),
    'AIInterpretationCard 必须包含 GET /test-results/${testResultId}/ai-analysis'
  );
  assert.ok(
    cardCode.includes('/test-results/${testResultId}/ai-analysis') && cardCode.includes('.post('),
    'AIInterpretationCard 必须包含 POST /test-results/${testResultId}/ai-analysis'
  );
  assert.ok(
    cardCode.includes('resStudentId !== currentStudentId || resTestId !== currentTestId'),
    'AIInterpretationCard 必须包含 studentId / testResultId 返回身份强校验比较'
  );

  // 2. 读取真实 App.tsx
  const appPath = path.resolve(__dirname, 'src/App.tsx');
  assert.ok(fs.existsSync(appPath), 'src/App.tsx 文件必须存在');
  const appCode = fs.readFileSync(appPath, 'utf8');

  assert.ok(appCode.includes('key={`${student.id}:${t.id}`}'), 'App.tsx 历史测评卡片必须存在 key={`${student.id}:${t.id}`}');
  assert.ok(appCode.includes('studentId={student.id}'), 'App.tsx 历史测评卡片必须传递 studentId={student.id}');
  assert.ok(appCode.includes('testResultId={t.id}'), 'App.tsx 历史测评卡片必须传递 testResultId={t.id}');

  // 3. 读取真实 useStudentAI.ts
  const hookPath = path.resolve(__dirname, 'src/hooks/useStudentAI.ts');
  assert.ok(fs.existsSync(hookPath), 'src/hooks/useStudentAI.ts 文件必须存在');
  const hookCode = fs.readFileSync(hookPath, 'utf8');

  assert.ok(
    hookCode.includes('/students/${studentId}/ai-analysis') && hookCode.includes('axiosInstance.get('),
    'useStudentAI 必须 GET /students/${studentId}/ai-analysis'
  );
  assert.ok(
    hookCode.includes('/students/${studentId}/ai-analysis') && hookCode.includes('axiosInstance.post('),
    'useStudentAI 必须 POST /students/${studentId}/ai-analysis'
  );

  // 4. 扫描 src 正常 UI 代码，严禁出现 generateFallbackAIReport, /api/ai/analyze-student, /api/ai/analyze
  function scanDirForForbiddenStrings(dir) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        scanDirForForbiddenStrings(fullPath);
      } else if (/\.(tsx|ts|jsx|js)$/.test(file)) {
        const content = fs.readFileSync(fullPath, 'utf8');
        assert.ok(!content.includes('generateFallbackAIReport'), `${file} 严禁包含 generateFallbackAIReport`);
        assert.ok(!content.includes('/api/ai/analyze-student'), `${file} 严禁包含已废弃的 /api/ai/analyze-student`);
        assert.ok(!content.includes('/api/ai/analyze'), `${file} 严禁包含未持久化的 /api/ai/analyze`);
      }
    }
  }

  scanDirForForbiddenStrings(path.resolve(__dirname, 'src'));
});

console.log(`\n====================================================`);
console.log(`✅ [SUCCESS] Stage 3.3-FINAL-R2-A-FIX2: 学生身份隔离与 RBAC 访问控制专项测试全部通过！(${passedTests}/${totalTests})`);
console.log(`====================================================\n`);
process.exit(0);

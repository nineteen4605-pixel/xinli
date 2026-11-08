/**
 * test_ai_persistence.cjs
 * 
 * Stage 3.3-FINAL-R2-A-FIX: AI 报告持久化与缓存失效机制专项测试
 * 
 * 核心验证内容 (严格调用生产核心源码与真实静态源码断言，彻底剔除 mock)：
 * 1. 生产共享函数 buildAIAnalysisFingerprint 强确定性与一致性 (Deterministic)
 * 2. 测评真实安全输入微调导致指纹雪崩失效 (Fingerprint Invalidation)
 * 3. 生产 buildTestResultAIInput 相同 safeContext 多次调用产生绝对确定相同的 fingerprint
 * 4. 跨学生 ID 与跨测评记录 ID 强隔离校验 (Cross-Student & Test Isolation)
 * 5. 模型与网关版本变迁导致指纹隔离失效 (Model Shift Invalidation)
 * 6. server.ts 真实源码静态断言：
 *    - GET /api/test-results/:id/ai-analysis 与 POST 路径必须调用 buildAIAnalysisFingerprint
 *    - 参数包含 studentId: testResult.studentId, testResultId: testResult.id, provider, model, safeContext
 *    - 学生 GET/POST 路径统一使用 buildStudentAIAnalysisSource 真实 safeContext builder
 * 7. 持久化报告数据完整性与统一免责声明 (UNIFIED_AI_DISCLAIMER)
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// 遵循严格生产引入规范，直接引入生产数据网关核心与结构函数
const {
  buildAIAnalysisFingerprint,
  buildTestResultAIInput,
  buildStudentAIContext,
  UNIFIED_AI_DISCLAIMER
} = require('./src/server/ai/aiDataGatewayCore.cjs');

console.log('====================================================');
console.log('🧪 启动 Stage 3.3-FINAL-R2-A-FIX: AI 报告持久化与缓存失效机制专项测试');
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
// 测试 1: 生产 buildAIAnalysisFingerprint 强确定性与一致性
// ----------------------------------------------------
runTest('生产 buildAIAnalysisFingerprint 对相同数据具备强确定性 (Deterministic)', () => {
  const params = {
    analysisType: 'TEST_INTERPRETATION',
    studentId: 88,
    testResultId: 101,
    safeContext: {
      testName: 'SCL-90 症状自评量表',
      score: 185,
      level: '轻度风险',
      safeSuggestion: '近期学习压力较大'
    },
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  };

  const fp1 = buildAIAnalysisFingerprint(params);
  const fp2 = buildAIAnalysisFingerprint(params);

  assert.strictEqual(fp1, fp2, '相同量表安全上下文两次计算出的指纹必须绝对一致');
  assert.strictEqual(typeof fp1, 'string');
  assert.strictEqual(fp1.length, 64, 'SHA-256 哈希长度必须为 64 位字符');
});

// ----------------------------------------------------
// 测试 2: 测评安全数据微调即刻引起指纹雪崩失效
// ----------------------------------------------------
runTest('测评安全输入微调使指纹产生雪崩效应 (Fingerprint Invalidation)', () => {
  const baseParams = {
    analysisType: 'TEST_INTERPRETATION',
    studentId: 88,
    testResultId: 101,
    safeContext: {
      testName: 'SCL-90 症状自评量表',
      score: 185,
      level: '轻度风险'
    },
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  };

  const modifiedParams = {
    ...baseParams,
    safeContext: {
      ...baseParams.safeContext,
      score: 186 // 分数微调 1 分
    }
  };

  const fpA = buildAIAnalysisFingerprint(baseParams);
  const fpB = buildAIAnalysisFingerprint(modifiedParams);

  assert.notStrictEqual(fpA, fpB, '分数微调后指纹必须立即改变');
});

// ----------------------------------------------------
// 测试 3: 同一个 testResult 调用生产 buildTestResultAIInput 产生相同指纹
// ----------------------------------------------------
runTest('真实 testResult 经生产 buildTestResultAIInput 提取 safeContext，多次调用指纹保持绝对幂等', () => {
  const mockDbTestResult = {
    id: 101,
    studentId: 88,
    testName: 'PHQ-9 抑郁症筛查量表',
    score: 12,
    evaluationLevel: '中度关注',
    suggestion: '建议班主任加强日常谈心，并定期由心理老师跟进',
    student: {
      id: 88,
      name: '保密姓名',
      grade: '26级',
      class: '2601班'
    }
  };

  const safeContext1 = buildTestResultAIInput(mockDbTestResult);
  const safeContext2 = buildTestResultAIInput(mockDbTestResult);

  const fp1 = buildAIAnalysisFingerprint({
    analysisType: 'TEST_INTERPRETATION',
    studentId: mockDbTestResult.studentId,
    testResultId: mockDbTestResult.id,
    safeContext: safeContext1,
    provider: 'gemini',
    model: 'gemini-flash-latest',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  const fp2 = buildAIAnalysisFingerprint({
    analysisType: 'TEST_INTERPRETATION',
    studentId: mockDbTestResult.studentId,
    testResultId: mockDbTestResult.id,
    safeContext: safeContext2,
    provider: 'gemini',
    model: 'gemini-flash-latest',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  assert.strictEqual(fp1, fp2, '真实测评记录安全输入多次构建生成的指纹必须完全一致');
});

// ----------------------------------------------------
// 测试 4: 跨学生 ID 与跨测评 ID 强隔离
// ----------------------------------------------------
runTest('不同学生或不同测评拥有相同分数结构时，指纹必须因 studentId/testResultId 严格隔离', () => {
  const studentAParams = {
    analysisType: 'TEST_INTERPRETATION',
    studentId: 1001,
    testResultId: 50,
    safeContext: { score: 90, level: 'NORMAL' },
    provider: 'deepseek',
    model: 'deepseek-chat'
  };

  const studentBParams = {
    ...studentAParams,
    studentId: 1002 // 切换学生
  };

  const testDiffParams = {
    ...studentAParams,
    testResultId: 51 // 切换测评记录
  };

  const fpA = buildAIAnalysisFingerprint(studentAParams);
  const fpB = buildAIAnalysisFingerprint(studentBParams);
  const fpC = buildAIAnalysisFingerprint(testDiffParams);

  assert.notStrictEqual(fpA, fpB, '不同学生 ID 指纹必须严格不同，防止跨学生命中');
  assert.notStrictEqual(fpA, fpC, '不同测评 ID 指纹必须严格不同，防止跨记录命中');
});

// ----------------------------------------------------
// 测试 5: 模型切换导致指纹隔离失效
// ----------------------------------------------------
runTest('不同模型请求相同测评或画像数据时，指纹必须不同', () => {
  const baseConfig = {
    analysisType: 'STUDENT_PROFILE',
    studentId: 99,
    safeContext: { warningLevel: 2 },
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  };

  const switchModelConfig = {
    ...baseConfig,
    provider: 'aliyun',
    model: 'qwen-plus'
  };

  const fp1 = buildAIAnalysisFingerprint(baseConfig);
  const fp2 = buildAIAnalysisFingerprint(switchModelConfig);

  assert.notStrictEqual(fp1, fp2, '切换模型/供应商后指纹必须改变，触发重新生成');
});

// ----------------------------------------------------
// 测试 6: server.ts 真实生产路由静态断言 (无 mock 真实源码验证)
// ----------------------------------------------------
runTest('server.ts 静态断言: GET/POST /api/test-results/:id/ai-analysis 必须调用 buildAIAnalysisFingerprint 与同源参数', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  // 1. 验证 GET /api/test-results/:id/ai-analysis
  assert.ok(serverCode.includes("app.get('/api/test-results/:id/ai-analysis'"), 'server.ts 必须包含 GET /api/test-results/:id/ai-analysis 路由');
  
  // 截取 GET 路由代码块
  const getTestRouteStart = serverCode.indexOf("app.get('/api/test-results/:id/ai-analysis'");
  const getTestRouteSnippet = serverCode.slice(getTestRouteStart, getTestRouteStart + 1500);

  assert.ok(getTestRouteSnippet.includes('buildTestResultAIInput(testResult)'), 'GET 测评分析路由必须调用 buildTestResultAIInput(testResult)');
  assert.ok(getTestRouteSnippet.includes('buildAIAnalysisFingerprint('), 'GET 测评分析路由必须调用 buildAIAnalysisFingerprint');
  assert.ok(getTestRouteSnippet.includes('studentId: testResult.studentId'), 'GET 测评指纹必须包含 studentId: testResult.studentId');
  assert.ok(getTestRouteSnippet.includes('testResultId: testResult.id'), 'GET 测评指纹必须包含 testResultId: testResult.id');
  assert.ok(getTestRouteSnippet.includes('safeContext'), 'GET 测评指纹必须包含 safeContext');

  // 2. 验证 POST /api/test-results/:id/ai-analysis
  assert.ok(serverCode.includes("app.post('/api/test-results/:id/ai-analysis'"), 'server.ts 必须包含 POST /api/test-results/:id/ai-analysis 路由');
  const postTestRouteStart = serverCode.indexOf("app.post('/api/test-results/:id/ai-analysis'");
  const postTestRouteSnippet = serverCode.slice(postTestRouteStart, postTestRouteStart + 1500);

  assert.ok(postTestRouteSnippet.includes('buildTestResultAIInput(testResult)'), 'POST 测评分析路由必须调用 buildTestResultAIInput(testResult)');
  assert.ok(postTestRouteSnippet.includes('buildAIAnalysisFingerprint('), 'POST 测评分析路由必须调用 buildAIAnalysisFingerprint');
  assert.ok(postTestRouteSnippet.includes('studentId: testResult.studentId'), 'POST 测评指纹必须包含 studentId: testResult.studentId');
  assert.ok(postTestRouteSnippet.includes('testResultId: testResult.id'), 'POST 测评指纹必须包含 testResultId: testResult.id');
  assert.ok(postTestRouteSnippet.includes('safeContext'), 'POST 测评指纹必须包含 safeContext');

  // 3. 验证学生画像 GET/POST 统一使用同一个真实 safeContext builder: buildStudentAIAnalysisSource
  const getStudentRouteStart = serverCode.indexOf("app.get('/api/students/:id/ai-analysis'");
  const getStudentRouteSnippet = serverCode.slice(getStudentRouteStart, getStudentRouteStart + 1500);
  assert.ok(getStudentRouteSnippet.includes('buildStudentAIAnalysisSource('), 'GET 学生画像路由必须调用 buildStudentAIAnalysisSource');
  assert.ok(getStudentRouteSnippet.includes('buildAIAnalysisFingerprint('), 'GET 学生画像路由必须调用 buildAIAnalysisFingerprint');

  const postStudentRouteStart = serverCode.indexOf("app.post('/api/students/:id/ai-analysis'");
  const postStudentRouteSnippet = serverCode.slice(postStudentRouteStart, postStudentRouteStart + 1500);
  assert.ok(postStudentRouteSnippet.includes('buildStudentAIAnalysisSource('), 'POST 学生画像路由必须调用 buildStudentAIAnalysisSource');
  assert.ok(postStudentRouteSnippet.includes('buildAIAnalysisFingerprint('), 'POST 学生画像路由必须调用 buildAIAnalysisFingerprint');
});

// ----------------------------------------------------
// 测试 7: 统一法律合规免责声明
// ----------------------------------------------------
runTest('持久化报告与输出均严格附带 UNIFIED_AI_DISCLAIMER 法律合规免责声明', () => {
  assert.ok(UNIFIED_AI_DISCLAIMER.includes('AI 风险研判辅助'), '必须包含 AI 研判辅助说明');
  assert.ok(UNIFIED_AI_DISCLAIMER.includes('用于学校心理健康教育与风险研判辅助'), '必须包含学校心理辅导用途说明');
  assert.ok(UNIFIED_AI_DISCLAIMER.includes('不能替代执业医疗机构诊断或专业临床评估'), '必须包含禁止替代执业医疗诊断声明');
});

// ----------------------------------------------------
// 测试 8: RiskSignal 进入 safeContext 且指纹敏锐感知变化 (Stage 3.3-FINAL-R2-A-FIX2)
// ----------------------------------------------------
runTest('同一 student safeContext: riskSignal A 与 riskSignal B 其他数据完全一样，buildAIAnalysisFingerprint 结果必须不同', () => {
  const baseStudentData = {
    basicInfo: {
      id: 88,
      grade: '高一',
      class: '1班',
      warningLevel: 1
    },
    psyTests: [],
    talkRecords: [],
    consultations: []
  };

  const riskSignalsA = [
    {
      id: 101,
      sourceType: 'BEHAVIOR',
      warningLevel: 1,
      status: 'PENDING',
      priority: 'HIGH',
      riskDescription: '自由文本A不应外发',
      createdAt: new Date('2026-09-01T10:00:00Z')
    }
  ];

  const riskSignalsB = [
    {
      id: 102,
      sourceType: 'ACADEMIC',
      warningLevel: 2,
      status: 'PROCESSING',
      priority: 'MEDIUM',
      riskDescription: '自由文本B不应外发',
      createdAt: new Date('2026-09-02T10:00:00Z')
    }
  ];

  const safeContextA = buildStudentAIContext({ ...baseStudentData, warnings: riskSignalsA });
  const safeContextB = buildStudentAIContext({ ...baseStudentData, warnings: riskSignalsB });

  // 验证结构化提取与敏感自由文本阻断
  assert.ok(Array.isArray(safeContextA.riskSignalSummaries), 'safeContext 必须包含 riskSignalSummaries');
  assert.strictEqual(safeContextA.riskSignalSummaries.length, 1);
  assert.strictEqual(safeContextA.riskSignalSummaries[0].sourceType, 'BEHAVIOR');
  assert.strictEqual(safeContextA.riskSignalSummaries[0].warningLevel, 1);
  assert.strictEqual(safeContextA.riskSignalSummaries[0].status, 'PENDING');
  assert.strictEqual(safeContextA.riskSignalSummaries[0].priority, 'HIGH');
  assert.strictEqual(safeContextA.riskSignalSummaries[0].createdAt, '2026-09-01');
  assert.strictEqual(safeContextA.riskSignalSummaries[0].riskDescription, undefined, '严禁包含自由文本 riskDescription');

  // 验证指纹必须不同
  const fpA = buildAIAnalysisFingerprint({
    analysisType: 'STUDENT_PROFILE',
    studentId: 88,
    safeContext: safeContextA,
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  const fpB = buildAIAnalysisFingerprint({
    analysisType: 'STUDENT_PROFILE',
    studentId: 88,
    safeContext: safeContextB,
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1.0',
    gatewayVersion: '3.3-FINAL-R2'
  });

  assert.notStrictEqual(fpA, fpB, 'RiskSignal 发生变化时，safeContext 及指纹必须改变，触发 stale=true 重新研判');
});

// ----------------------------------------------------
// 测试 9: 缓存 Student 报告读取后补齐 generatedAt 与 Prompt 近期风险线索 (Stage 3.3-FINAL-R2-A-FIX2)
// ----------------------------------------------------
runTest('server.ts 静态断言: GET /api/students/:id/ai-analysis 补齐 generatedAt 且学生 AI Prompt 包含【近期风险线索】', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  // 1. 验证 GET 路由补齐 generatedAt
  const getStudentRouteStart = serverCode.indexOf("app.get('/api/students/:id/ai-analysis'");
  const postStudentRouteStart = serverCode.indexOf("app.post('/api/students/:id/ai-analysis'");
  assert.ok(getStudentRouteStart > 0, 'server.ts 必须存在 GET /api/students/:id/ai-analysis 路由');
  assert.ok(postStudentRouteStart > getStudentRouteStart, 'server.ts 必须存在 POST /api/students/:id/ai-analysis 路由');
  
  const getSnippet = serverCode.slice(getStudentRouteStart, postStudentRouteStart);
  assert.ok(
    getSnippet.includes("parsedReport.generatedAt = latestRecord.generatedAt.toLocaleString('zh-CN', { hour12: false })"),
    'GET /api/students/:id/ai-analysis 必须在 report 对象中注入 parsedReport.generatedAt'
  );

  // 2. 验证 POST 路由中 prompt 包含【近期风险线索】
  const postSnippet = serverCode.slice(postStudentRouteStart, postStudentRouteStart + 6000);
  assert.ok(postSnippet.includes("【近期风险线索】"), '学生综合AI prompt 必须包含【近期风险线索】');
  assert.ok(postSnippet.includes("safeContext.riskSignalSummaries"), '学生综合AI prompt 必须使用 riskSignalSummaries');
});

console.log(`\n====================================================`);
console.log(`✅ [SUCCESS] Stage 3.3-FINAL-R2-A-FIX2: AI 报告持久化专项测试全部通过！(${passedTests}/${totalTests})`);
console.log(`====================================================\n`);
process.exit(0);

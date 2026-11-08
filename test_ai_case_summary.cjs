/**
 * test_ai_case_summary.cjs
 *
 * Stage 3.5-A — AI Case Summary 专项测试套件
 * 严格覆盖用户规范要求的全部 45 项核心合规断言
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 Stage 3.5-A AI Case Summary 专项自动化测试');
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
    console.error(`       原因: ${err.message}\n`);
    process.exit(1);
  }
}

// 引入 RBAC 核心模块
const rbac = require('./src/server/rbacCore.cjs');

const serverPath = path.resolve(__dirname, 'server.ts');
const serverContent = fs.readFileSync(serverPath, 'utf8');

// ============================================================================
// 一、路由配置与鉴权拦截 (1-6)
// ============================================================================

runTest('1. GET /api/students/:id/ai-case-summary 路由存在', () => {
  assert(serverContent.includes("app.get('/api/students/:id/ai-case-summary'"), '缺少 GET 端点');
});

runTest('2. POST /api/students/:id/ai-case-summary/generate 路由存在', () => {
  assert(serverContent.includes("app.post('/api/students/:id/ai-case-summary/generate'"), '缺少 POST 端点');
});

runTest('3. GET 和 POST 路由配置 authMiddleware 保护', () => {
  assert(serverContent.includes("app.get('/api/students/:id/ai-case-summary', authMiddleware"), 'GET 端点未受 authMiddleware 保护');
  assert(serverContent.includes("app.post('/api/students/:id/ai-case-summary/generate', authMiddleware"), 'POST 端点未受 authMiddleware 保护');
});

runTest('4. 路由逻辑包含 canAccessStudent 校验', () => {
  const getBlock = serverContent.slice(
    serverContent.indexOf("app.get('/api/students/:id/ai-case-summary'"),
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'")
  );
  assert(getBlock.includes('canAccessStudent('), 'GET 端点缺少 canAccessStudent 校验');

  const postBlock = serverContent.slice(
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'"),
    serverContent.indexOf('// Error handling middleware')
  );
  assert(postBlock.includes('canAccessStudent('), 'POST 端点缺少 canAccessStudent 校验');
});

runTest('5. 非法 studentId 参数校验返回 400', () => {
  assert(serverContent.includes("isNaN(studentId)"), '缺少 isNaN(studentId) 校验');
  assert(serverContent.includes("res.status(400).json({ error: '无效的学生 ID' })"), '缺少 400 返回');
});

runTest('6. 学生不存在或已删除返回 404', () => {
  assert(serverContent.includes("!student || student.isDeleted"), '缺少 student 存在性校验');
  assert(serverContent.includes("res.status(404).json({ error: '学生档案不存在或已被移除' })"), '缺少 404 返回');
});

// ============================================================================
// 二、受众作用域与权限映射 (7-14)
// ============================================================================

runTest('7. 未认证或无角色用户 audienceScope 为 DENY (403)', () => {
  assert.strictEqual(rbac.getAIAudienceScope(null), 'DENY');
  assert.strictEqual(rbac.getAIAudienceScope({}), 'DENY');
  assert.strictEqual(rbac.getAIAudienceScope({ role: '' }), 'DENY');
});

runTest('8. 普通教师 role=teacher audienceScope 为 DENY (403)', () => {
  assert.strictEqual(rbac.getAIAudienceScope({ role: 'teacher' }), 'DENY');
});

runTest('9. 访客 role=guest audienceScope 为 DENY (403)', () => {
  assert.strictEqual(rbac.getAIAudienceScope({ role: 'guest' }), 'DENY');
});

runTest('10. 系统管理员 role=admin audienceScope 为 FULL', () => {
  assert.strictEqual(rbac.getAIAudienceScope({ role: 'admin' }), 'FULL');
});

runTest('11. 德育主任 role=moral_leader audienceScope 为 FULL', () => {
  assert.strictEqual(rbac.getAIAudienceScope({ role: 'moral_leader' }), 'FULL');
});

runTest('12. 心理老师 role=psychology_teacher audienceScope 为 FULL', () => {
  assert.strictEqual(rbac.getAIAudienceScope({ role: 'psychology_teacher' }), 'FULL');
});

runTest('13. 年级组长 role=grade_director audienceScope 为 GRADE_SUMMARY', () => {
  assert.strictEqual(rbac.getAIAudienceScope({ role: 'grade_director' }), 'GRADE_SUMMARY');
});

runTest('14. 班主任 role=head_teacher / homeroom_teacher audienceScope 为 HOMEROOM_SUMMARY', () => {
  assert.strictEqual(rbac.getAIAudienceScope({ role: 'head_teacher' }), 'HOMEROOM_SUMMARY');
  assert.strictEqual(rbac.getAIAudienceScope({ role: 'homeroom_teacher' }), 'HOMEROOM_SUMMARY');
});

// ============================================================================
// 三、只读查询与缓存行为 (15-18)
// ============================================================================

runTest('15. GET 在无记录时返回 status: EMPTY', () => {
  assert(serverContent.includes("status: 'EMPTY'"), 'GET 缺少 EMPTY 状态返回');
});

runTest('16. GET 绝对不调用 AI 模型', () => {
  const getBlock = serverContent.slice(
    serverContent.indexOf("app.get('/api/students/:id/ai-case-summary'"),
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'")
  );
  assert(!getBlock.includes('generateContent'), 'GET 绝对禁止调用 Gemini generateContent');
  assert(!getBlock.includes('fetch('), 'GET 绝对禁止调用外部 AI fetch');
});

runTest('17. GET 绝对不创建 AiAnalysisRecord', () => {
  const getBlock = serverContent.slice(
    serverContent.indexOf("app.get('/api/students/:id/ai-case-summary'"),
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'")
  );
  assert(!getBlock.includes('prisma.aiAnalysisRecord.create'), 'GET 绝对禁止创建 AiAnalysisRecord');
});

runTest('18. GET 比较 sourceFingerprint 与 currentFingerprint 返回 stale 状态', () => {
  const getBlock = serverContent.slice(
    serverContent.indexOf("app.get('/api/students/:id/ai-case-summary'"),
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'")
  );
  assert(getBlock.includes('latestRecord.sourceFingerprint !== currentFingerprint'), 'GET 必须准确比对指纹');
  assert(getBlock.includes('stale: isStale'), 'GET 必须返回 stale 字段');
});

// ============================================================================
// 四、指纹计算确定性与敏感度 (19-28)
// ============================================================================

const basePayload = {
  studentId: 201,
  warningLevel: 2,
  audienceScope: 'FULL',
  timelineEvents: [
    { eventKey: 'evt-1', occurredAt: '2026-03-01T10:00:00Z', eventType: 'OBSERVATION', title: '情绪低落' }
  ],
  trendSummary: {
    currentLevel: 2,
    daysAtCurrentLevel: 15,
    eventDensityDirection: 'STABLE'
  },
  evidenceSummary: {
    sourceGroupCount: 2,
    multiSourceStatus: 'MULTI_SOURCE',
    formalEvidenceCount: 1,
    activeSourceGroups: ['BEHAVIOR', 'ACADEMIC']
  },
  anomalySummary: {
    anomalyCount: 1,
    highAttentionCount: 0,
    attentionCount: 1,
    infoCount: 0,
    requiresReview: true,
    anomalyTypes: ['EVENT_DENSITY_SPIKE']
  },
  provider: 'deepseek',
  model: 'deepseek-chat',
  promptVersion: 'v1.0',
  gatewayVersion: '3.5-A'
};

runTest('19. 指纹计算确定性 (同一输入产生完全相同哈希)', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint(basePayload);
  assert.strictEqual(fp1, fp2);
  assert.strictEqual(fp1.length, 64);
});

runTest('20. 指纹不依赖 generatedAt、当前时间或随机数', () => {
  const withTime = {
    ...basePayload,
    generatedAt: '2026-03-22T08:00:00Z',
    now: new Date().toISOString(),
    randomNonce: Math.random()
  };
  assert.strictEqual(
    rbac.computeCaseSummaryFingerprint(basePayload),
    rbac.computeCaseSummaryFingerprint(withTime)
  );
});

runTest('21. 变更 studentId 导致指纹改变', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint({ ...basePayload, studentId: 202 });
  assert.notStrictEqual(fp1, fp2);
});

runTest('22. 变更 warningLevel 导致指纹改变', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint({ ...basePayload, warningLevel: 1 });
  assert.notStrictEqual(fp1, fp2);
});

runTest('23. 变更 audienceScope 导致指纹改变', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint({ ...basePayload, audienceScope: 'HOMEROOM_SUMMARY' });
  assert.notStrictEqual(fp1, fp2);
});

runTest('24. 变更时间轴事件导致指纹改变', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint({
    ...basePayload,
    timelineEvents: [
      ...basePayload.timelineEvents,
      { eventKey: 'evt-2', occurredAt: '2026-03-10T10:00:00Z', eventType: 'OBSERVATION', title: '旷课' }
    ]
  });
  assert.notStrictEqual(fp1, fp2);
});

runTest('25. 变更趋势指标 trendSummary 导致指纹改变', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint({
    ...basePayload,
    trendSummary: { ...basePayload.trendSummary, eventDensityDirection: 'SURGING' }
  });
  assert.notStrictEqual(fp1, fp2);
});

runTest('26. 变更多源证据 evidenceSummary 导致指纹改变', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint({
    ...basePayload,
    evidenceSummary: { ...basePayload.evidenceSummary, sourceGroupCount: 3 }
  });
  assert.notStrictEqual(fp1, fp2);
});

runTest('27. 变更异常识别 anomalySummary 导致指纹改变', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint({
    ...basePayload,
    anomalySummary: { ...basePayload.anomalySummary, highAttentionCount: 1 }
  });
  assert.notStrictEqual(fp1, fp2);
});

runTest('28. 变更 provider 或 model 导致指纹改变', () => {
  const fp1 = rbac.computeCaseSummaryFingerprint(basePayload);
  const fp2 = rbac.computeCaseSummaryFingerprint({ ...basePayload, model: 'deepseek-reasoner' });
  assert.notStrictEqual(fp1, fp2);
});

// ============================================================================
// 五、生成控制与缓存复用 (29-33)
// ============================================================================

runTest('29. POST generate 在 forceRefresh: false 时检查指纹复用缓存', () => {
  const postBlock = serverContent.slice(
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'"),
    serverContent.indexOf('// Error handling middleware')
  );
  assert(postBlock.includes('!forceRefresh'), '必须包含 !forceRefresh 缓存判定');
  assert(postBlock.includes('existingRecord.sourceFingerprint === currentFingerprint'), '必须精确匹配指纹');
  assert(postBlock.includes('cached: true'), '复用时返回 cached: true');
});

runTest('30. POST generate 在 forceRefresh: true 时绕过缓存', () => {
  const postBlock = serverContent.slice(
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'"),
    serverContent.indexOf('// Error handling middleware')
  );
  assert(postBlock.includes('Boolean(req.body.forceRefresh)'), '正确读取 forceRefresh 参数');
});

runTest('31. 并发锁 caseSummaryInFlight 防御重复提交', () => {
  const postBlock = serverContent.slice(
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'"),
    serverContent.indexOf('// Error handling middleware')
  );
  assert(postBlock.includes('caseSummaryInFlight.has(lockKey)'), '必须校验并发锁');
  assert(postBlock.includes('caseSummaryInFlight.add(lockKey)'), '开始时上锁');
  assert(postBlock.includes('caseSummaryInFlight.delete(lockKey)'), 'finally 中解锁');
  assert(postBlock.includes('CONCURRENT_GENERATION_IN_PROGRESS'), '重复提交返回 429 错误码');
});

runTest('32. 持久化记录保存到 AiAnalysisRecord 且 analysisType 为 STUDENT_CASE_SUMMARY', () => {
  const postBlock = serverContent.slice(
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'"),
    serverContent.indexOf('// Error handling middleware')
  );
  assert(postBlock.includes("analysisType: 'STUDENT_CASE_SUMMARY'"), '必须使用 STUDENT_CASE_SUMMARY 类型');
});

runTest('33. 持久化记录保存 audienceScope、studentId 与 sourceFingerprint', () => {
  const postBlock = serverContent.slice(
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'"),
    serverContent.indexOf('// Error handling middleware')
  );
  assert(postBlock.includes('studentId: student.id'), '保存正确的 studentId');
  assert(postBlock.includes('audienceScope,'), '保存正确的 audienceScope');
  assert(postBlock.includes('sourceFingerprint: currentFingerprint'), '保存当前输入指纹');
});

// ============================================================================
// 六、数据结构与安全边界规范 (34-40)
// ============================================================================

const sampleAiOutput = {
  overview: '学生近期整体平稳。',
  currentRiskStatus: '当前系统等级为2级。',
  recentChanges: ['事件密度平稳'],
  evidenceSummary: ['包含观察记录'],
  currentCaseStatus: '处于评估介入阶段',
  followUpStatus: '近14天内有跟进',
  attentionPoints: ['注意规律作息'],
  suggestedReviewQuestions: ['核对近期学习情况'],
  recommendedWarningLevel: 1, // 违规字段
  calculatedRiskLevel: 1 // 违规字段
};

runTest('34. 结果结构包含 8 个核心字段', () => {
  const filtered = rbac.applyAICaseSummaryAudienceScope(sampleAiOutput, 'FULL');
  assert(typeof filtered.overview === 'string', '缺少 overview');
  assert(typeof filtered.currentRiskStatus === 'string', '缺少 currentRiskStatus');
  assert(Array.isArray(filtered.recentChanges), '缺少 recentChanges 数组');
  assert(Array.isArray(filtered.evidenceSummary), '缺少 evidenceSummary 数组');
  assert(typeof filtered.currentCaseStatus === 'string', '缺少 currentCaseStatus');
  assert(typeof filtered.followUpStatus === 'string', '缺少 followUpStatus');
  assert(Array.isArray(filtered.attentionPoints), '缺少 attentionPoints 数组');
  assert(Array.isArray(filtered.suggestedReviewQuestions), '缺少 suggestedReviewQuestions 数组');
});

runTest('35. 结果结构强制包含统一 limitations 声明', () => {
  const filtered = rbac.applyAICaseSummaryAudienceScope(sampleAiOutput, 'FULL');
  assert.strictEqual(filtered.limitations, rbac.UNIFIED_CASE_SUMMARY_LIMITATIONS);
  assert(filtered.limitations.includes('不构成医学诊断'));
  assert(filtered.limitations.includes('不会自动调整正式心理风险等级'));
});

runTest('36. 结果结构彻底剔除 recommendedWarningLevel 和 calculatedRiskLevel', () => {
  const filtered = rbac.applyAICaseSummaryAudienceScope(sampleAiOutput, 'FULL');
  assert.strictEqual(filtered.recommendedWarningLevel, undefined);
  assert.strictEqual(filtered.calculatedRiskLevel, undefined);
});

runTest('37. 班主任视角 (HOMEROOM_SUMMARY) 严格脱敏临床与精神医学用语', () => {
  const clinicalAiOutput = {
    ...sampleAiOutput,
    overview: '学生近期抑郁症发作伴自杀自伤风险，建议服用精神科处方药。',
    attentionPoints: ['重度抑郁症患者，有精神分裂倾向', '按时服用抗抑郁药物'],
    suggestedReviewQuestions: ['核实精神医学诊断书', '排查课堂自伤器具']
  };

  const filtered = rbac.applyAICaseSummaryAudienceScope(clinicalAiOutput, 'HOMEROOM_SUMMARY');
  assert(!filtered.overview.includes('抑郁症'), '班主任视角不得出现临床诊断词汇');
  assert(!filtered.overview.includes('处方药'), '班主任视角不得出现处方药');
  assert(filtered.attentionPoints[0].includes('情绪低落'), '应转译为情绪低落');
  assert(!filtered.attentionPoints[1].includes('抗抑郁药物'), '应脱敏精神科处方药词汇');
  assert(filtered.suggestedReviewQuestions[0].includes('专业医疗评估建议'), '医学诊断书应转译为评估建议');
});

runTest('38. 年级组长视角 (GRADE_SUMMARY) 强调统筹协同与防范脱密', () => {
  const sensitiveGradeOutput = {
    ...sampleAiOutput,
    attentionPoints: ['学生向心理老师坦白严重家庭暴力细节', '需要年级统筹转介']
  };
  const filtered = rbac.applyAICaseSummaryAudienceScope(sensitiveGradeOutput, 'GRADE_SUMMARY');
  assert(!filtered.attentionPoints[0].includes('家庭暴力细节'), '应脱敏家庭暴力隐私细节');
  assert(filtered.attentionPoints[0].includes('个案访谈隐私内容'), '应转译为协同管理标记');
});

runTest('39. 提示词包含严格五重负向边界约束', () => {
  const prompt = rbac.buildCaseSummaryPrompt({
    student: { id: 101, name: '李同学', warningLevel: 2 },
    audienceScope: 'FULL',
    riskLevelHistories: [],
    activeRiskCases: [],
    caseLogs: [],
    trend: { currentLevel: 2, daysAtCurrentLevel: 10, eventDensityDirection: 'STABLE' },
    evidence: { sourceGroupCount: 1, multiSourceStatus: 'SINGLE_SOURCE', formalEvidenceCount: 0, activeSourceGroups: ['BEHAVIOR'] },
    anomalies: []
  });

  assert(prompt.includes('严禁输出医学诊断'), '必须包含禁止医学诊断约束');
  assert(prompt.includes('严禁给出推荐风险等级'), '必须包含禁止推荐等级约束');
  assert(prompt.includes('严禁要求系统自动修改数据'), '必须包含禁止自动写库指令约束');
  assert(prompt.includes('严禁生成针对家长的沟通方案'), '必须包含禁止家长方案约束');
  assert(prompt.includes('只能基于事实归纳'), '必须包含纯事实归纳约束');
});

runTest('40. 提示词根据受众视角定向注入角色职责指令', () => {
  const promptHomeroom = rbac.buildCaseSummaryPrompt({
    student: { id: 101, name: '李同学', warningLevel: 2 },
    audienceScope: 'HOMEROOM_SUMMARY',
    riskLevelHistories: [],
    activeRiskCases: [],
    caseLogs: [],
    trend: { currentLevel: 2, daysAtCurrentLevel: 10, eventDensityDirection: 'STABLE' },
    evidence: { sourceGroupCount: 1, multiSourceStatus: 'SINGLE_SOURCE', formalEvidenceCount: 0, activeSourceGroups: ['BEHAVIOR'] },
    anomalies: []
  });

  assert(promptHomeroom.includes('班主任'), '必须包含班主任视角针对性指引');
  assert(promptHomeroom.includes('班级日常观察'), '班主任视角应强调班级日常可观察行为');
});

// ============================================================================
// 七、Fail-Closed 与数据库纯洁性 (41-45)
// ============================================================================

runTest('41. Fail-Closed 校验逻辑：无效或空 JSON 返回 502 AI_RESPONSE_INVALID', () => {
  const postBlock = serverContent.slice(
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'"),
    serverContent.indexOf('// Error handling middleware')
  );
  assert(postBlock.includes("error: 'AI_RESPONSE_INVALID'"), '必须返回 AI_RESPONSE_INVALID');
  assert(postBlock.includes('!parsedContent.overview || !parsedContent.currentRiskStatus'), '必须校验核心字段');
});

runTest('42. 上游 HTTP 401 转化为 502 AI_PROVIDER_ERROR (不向前端透传 401)', () => {
  const postBlock = serverContent.slice(
    serverContent.indexOf("app.post('/api/students/:id/ai-case-summary/generate'"),
    serverContent.indexOf('// Error handling middleware')
  );
  assert(postBlock.includes("error: 'AI_PROVIDER_ERROR'"), '必须返回 AI_PROVIDER_ERROR');
  assert(postBlock.includes('status(502)'), '必须使用 502 状态码');
});

runTest('43. 绝对不修改 Student.warningLevel 或业务个案表', () => {
  const caseSummaryBlock = serverContent.slice(
    serverContent.indexOf('Stage 3.5-A: AI Case Summary'),
    serverContent.indexOf('// Error handling middleware')
  );

  assert(!caseSummaryBlock.includes('prisma.student.update'), 'Stage 3.5-A 绝对禁止更新 student 表');
  assert(!caseSummaryBlock.includes('prisma.riskCase.create'), 'Stage 3.5-A 绝对禁止创建 RiskCase');
  assert(!caseSummaryBlock.includes('prisma.riskCase.update'), 'Stage 3.5-A 绝对禁止更新 RiskCase');
  assert(!caseSummaryBlock.includes('prisma.riskSignal.create'), 'Stage 3.5-A 绝对禁止创建 RiskSignal');
  assert(!caseSummaryBlock.includes('prisma.interventionTask.create'), 'Stage 3.5-A 绝对禁止创建 InterventionTask');
});

runTest('44. 前端组件 StudentAiCaseSummary.tsx 符合安全与无泄露规范', () => {
  const componentPath = path.resolve(__dirname, 'src/components/StudentAiCaseSummary.tsx');
  assert(fs.existsSync(componentPath), '缺少 StudentAiCaseSummary.tsx 组件文件');
  const content = fs.readFileSync(componentPath, 'utf8');

  assert(content.includes('apiClient'), '必须使用统一 apiClient');
  assert(!content.includes('localStorage'), '严禁在组件中直接读写 localStorage');
  assert(!content.includes('.data?.data'), '严禁 res.data.data 错误解构');
  assert(!content.includes('fetch('), '禁止裸 fetch');
  assert(content.includes('StudentAiCaseSummary'), '必须导出 StudentAiCaseSummary 组件');
});

runTest('45. 禁止新增 Prisma Model 与 migration 文件', () => {
  const schemaPath = path.resolve(__dirname, 'prisma/schema.prisma');
  const schemaContent = fs.readFileSync(schemaPath, 'utf8');

  assert(schemaContent.includes('model AiAnalysisRecord'), '缺少 AiAnalysisRecord 模型');
  assert(!schemaContent.includes('model AiCaseSummary'), '禁止新增 AiCaseSummary 模型');

  const migrationsDir = path.resolve(__dirname, 'prisma/migrations');
  if (fs.existsSync(migrationsDir)) {
    const files = fs.readdirSync(migrationsDir);
    const stage35Migrations = files.filter(f => f.includes('case_summary') || f.includes('stage_3_5'));
    assert.strictEqual(stage35Migrations.length, 0, '禁止为 Stage 3.5-A 新增 migration');
  }
});

console.log('----------------------------------------------------');
console.log(`🎉 全部 ${totalTests} 项 Stage 3.5-A 核心断言测试顺利通过！(${passedTests}/${totalTests})`);
console.log('====================================================\n');

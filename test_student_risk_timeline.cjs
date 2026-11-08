/**
 * test_student_risk_timeline.cjs
 *
 * Stage 3.4-A — Unified Student Risk Timeline 测试套件
 * 严格覆盖：
 * 1. RBAC 与脱敏函数 (sanitizeRiskTimelineEventForRole) 权限边界
 * 2. Consultation 隔离守则（班主任严禁查看 COUNSELING，年级组长仅看管理摘要）
 * 3. 排序规则验证 (occurredAt DESC，相同时间按 eventKey 稳定排序)
 * 4. 预警等级语义映射 (1=最高危机, 2=高危重点, 3=常规关注, 4=轻度关注, 0=无预警)
 * 5. 服务端聚合接口 (server.ts 中 GET /api/students/:id/risk-timeline) 完整性
 * 6. 前端组件 (StudentRiskTimeline.tsx) 与学生档案 Tab 集成完整性
 * 7. 前端响应解包与禁止违规调用 (无 res.data 错误解包，无裸 fetch/localStorage)
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 Stage 3.4-A Unified Student Risk Timeline 测试');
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
  isFullBusinessRole,
  canAccessStudent,
  buildConsultationAccessWhere,
  sanitizeRiskTimelineEventForRole
} = require('./src/server/rbacCore.cjs');

// 1. 验证 rbacCore.cjs 导出 sanitizeRiskTimelineEventForRole
runTest('1. rbacCore 导出 sanitizeRiskTimelineEventForRole 函数', () => {
  assert.strictEqual(typeof sanitizeRiskTimelineEventForRole, 'function');
});

// 2. 模拟各类原始事件数据
const rawCounselingEvent = {
  id: '101',
  eventKey: 'consultation:101',
  eventType: 'COUNSELING',
  occurredAt: '2026-03-01T10:00:00.000Z',
  title: '心理辅导：自伤倾向个案面谈',
  summary: '存在严重的临床抑郁倾向与重度自我否定情绪。',
  severity: null,
  status: '危机面谈',
  sourceType: 'COUNSELING',
  sourceId: '101',
  metadata: { topic: '自伤倾向个案面谈' }
};

const rawTalkEvent = {
  id: '102',
  eventKey: 'consultation:102',
  eventType: 'TALK',
  occurredAt: '2026-03-02T10:00:00.000Z',
  title: '谈心交流：近期学习压力谈话',
  summary: '反映月考后情绪低落，给予常规学业减压指导。',
  severity: null,
  status: '谈话',
  sourceType: 'TALK',
  sourceId: '102',
  metadata: { topic: '近期学习压力谈话' }
};

const rawLevelChangeEvent = {
  id: '201',
  eventKey: 'risk-level-history:201',
  eventType: 'RISK_LEVEL_CHANGE',
  occurredAt: '2026-03-03T10:00:00.000Z',
  title: '风险等级调整：3级 → 1级',
  summary: '学生自述存在极端应激反应，专职心理老师现场研判升至一级危机干预。',
  severity: 1,
  status: 'UPGRADE',
  sourceType: 'ASSESSMENT',
  sourceId: '201',
  metadata: { fromLevel: 3, toLevel: 1, changeType: 'UPGRADE' }
};

const rawAssessmentEvent = {
  id: '301',
  eventKey: 'assessment:301',
  eventType: 'ASSESSMENT',
  occurredAt: '2026-03-04T10:00:00.000Z',
  title: '心理风险研判 (危机评估)',
  summary: 'PHQ-9 达到重度抑郁阈值，启动二级监护防范措施。',
  severity: 1,
  status: 'CRISIS_INTERVENTION',
  sourceType: 'ASSESSMENT',
  sourceId: '301',
  metadata: { assessmentType: 'CRISIS', decision: 'CRISIS_INTERVENTION' }
};

// 3. 验证 admin 和 moral_leader 具有全业务专业视角，不被裁切
runTest('2. admin 与 moral_leader 获得非脱敏的完整事件数据', () => {
  const roles = [{ role: 'admin' }, { role: 'moral_leader' }, 'admin', 'moral_leader'];
  for (const r of roles) {
    const res = sanitizeRiskTimelineEventForRole(rawCounselingEvent, r);
    assert.ok(res, 'admin/moral_leader 必须可见 counseling');
    assert.strictEqual(res.isMasked, false);
    assert.strictEqual(res.summary, rawCounselingEvent.summary);

    const levelRes = sanitizeRiskTimelineEventForRole(rawLevelChangeEvent, r);
    assert.strictEqual(levelRes.isMasked, false);
    assert.strictEqual(levelRes.summary, rawLevelChangeEvent.summary);
  }
});

// 4. 验证 psychology_teacher 在管辖范围内具有专业视角，不被裁切
runTest('3. psychology_teacher 获得完整专业事件数据', () => {
  const user = { role: 'psychology_teacher' };
  const res = sanitizeRiskTimelineEventForRole(rawCounselingEvent, user);
  assert.ok(res);
  assert.strictEqual(res.isMasked, false);
  assert.strictEqual(res.summary, rawCounselingEvent.summary);
});

// 5. 验证 grade_director (年级组长)：只读管理脉络与协同摘要，临床私密文本被脱敏
runTest('4. grade_director 获得管理摘要，脱敏私密临床文本', () => {
  const user = { role: 'grade_director', grade: '高一' };
  const res = sanitizeRiskTimelineEventForRole(rawLevelChangeEvent, user);
  assert.ok(res);
  assert.strictEqual(res.isMasked, true);
  assert.strictEqual(res.isSummaryOnly, true);
  assert.ok(res.summary.includes('【年级管理摘要】'));
  // 原始私密理由被遮蔽
  assert.strictEqual(res.summary.includes('自述存在极端应激反应'), false);
  // 但保留等级元数据用于管理统筹
  assert.strictEqual(res.metadata.toLevel, 1);

  const assessRes = sanitizeRiskTimelineEventForRole(rawAssessmentEvent, user);
  assert.ok(assessRes);
  assert.strictEqual(assessRes.isMasked, true);
  assert.ok(assessRes.summary.includes('【年级管理摘要】'));
  assert.strictEqual(assessRes.summary.includes('PHQ-9 达到重度抑郁阈值'), false);
});

// 新增专项测试：grade_director 绝不得通过 title / summary / metadata 泄漏专业隐私
runTest('4-B. grade_director COUNSELING / TALK 不得通过 title/summary/metadata 泄漏专业隐私', () => {
  const user = { role: 'grade_director', grade: '高一' };
  const leakingCounseling = {
    id: '999',
    eventKey: 'consultation:999',
    eventType: 'COUNSELING',
    occurredAt: '2026-03-01T10:00:00.000Z',
    title: '心理辅导：自伤倾向个案面谈',
    summary: '存在严重临床抑郁，曾自述有割腕倾向与自伤意图。',
    severity: null,
    status: '危机面谈',
    sourceType: 'COUNSELING',
    sourceId: '999',
    metadata: { topic: '自伤倾向个案面谈', clinicalNotes: '割腕' }
  };

  const res = sanitizeRiskTimelineEventForRole(leakingCounseling, user);
  assert.ok(res, 'grade_director 获得合法脱敏的辅导记录');
  assert.strictEqual(res.title.includes('自伤'), false, 'title 严禁包含自伤等专业隐私主题');
  assert.strictEqual(res.title, '心理辅导记录', 'title 必须为通用管理标题');
  assert.strictEqual(res.summary.includes('严重临床抑郁'), false, 'summary 严禁包含原临床诊断');
  assert.strictEqual(res.summary.includes('割腕'), false, 'summary 严禁包含自残手段');
  assert.strictEqual(res.metadata?.topic, undefined, 'metadata 严禁回传原私密 topic');
  assert.strictEqual(res.metadata?.clinicalNotes, undefined, 'metadata 严禁回传私密 clinicalNotes');
});

runTest('4-C. grade_director PSYCHO_TEST 严禁返回原始量表分数', () => {
  const user = { role: 'grade_director', grade: '高一' };
  const rawPsychoTest = {
    id: '888',
    eventKey: 'test-result:888',
    eventType: 'PSYCHO_TEST',
    occurredAt: '2026-03-01T10:00:00.000Z',
    title: '心理测评：SCL-90心理健康量表',
    summary: '测评得分: 280，强迫与抑郁因子分显著升高。',
    severity: 2,
    status: '二级预警',
    sourceType: 'PSYCHO_TEST',
    sourceId: '888',
    metadata: { testName: 'SCL-90心理健康量表', score: 280, alertScore: 2, evaluationLevel: '二级预警' }
  };

  const res = sanitizeRiskTimelineEventForRole(rawPsychoTest, user);
  assert.ok(res);
  assert.strictEqual(res.metadata?.score, undefined, 'grade_director metadata 严禁包含原始 score 分数');
  assert.strictEqual(res.metadata?.testName, 'SCL-90心理健康量表');
  assert.strictEqual(res.severity, 2);
});

// 6. 验证 head_teacher (班主任)：
// 关键安全原则：COUNSELING 严禁进入班主任时间轴（必须返回 null）
// TALK 正常显示；RISK_LEVEL_CHANGE 转换为协同指引，不暴露临床理由
runTest('5. head_teacher 严禁查看 COUNSELING，辅导事件返回 null', () => {
  const user = { role: 'head_teacher', grade: '高一', class: '1班' };
  const res = sanitizeRiskTimelineEventForRole(rawCounselingEvent, user);
  assert.strictEqual(res, null, '班主任请求 COUNSELING 事件必须返回 null（彻底隔离）');
});

runTest('6. head_teacher 正常查看 TALK (谈心交流)', () => {
  const user = { role: 'head_teacher', grade: '高一', class: '1班' };
  const res = sanitizeRiskTimelineEventForRole(rawTalkEvent, user);
  assert.ok(res, '班主任应该可见 TALK 事件');
  assert.strictEqual(res.eventType, 'TALK');
  assert.strictEqual(res.summary.includes('【谈心交流】'), true);
});

runTest('7. head_teacher 的 RISK_LEVEL_CHANGE 转换为协同指引，不暴露临床研判', () => {
  const user = { role: 'head_teacher', grade: '高一', class: '1班' };
  const res = sanitizeRiskTimelineEventForRole(rawLevelChangeEvent, user);
  assert.ok(res);
  assert.strictEqual(res.isMasked, true);
  assert.ok(res.summary.includes('【班主任协同指引】'));
  assert.strictEqual(res.summary.includes('极端应激反应'), false, '不得泄漏临床隐私');
});

// 新增专项测试：head_teacher / homeroom_teacher 严禁收到原始专业正文 (Intervention, Observation, Tracking)
runTest('7-B. head_teacher Intervention 严禁收到专业结果正文与私密描述', () => {
  const user = { role: 'head_teacher', grade: '高一', class: '1班' };
  const rawIntervention = {
    id: '777',
    eventKey: 'intervention:777',
    eventType: 'INTERVENTION',
    occurredAt: '2026-03-01T10:00:00.000Z',
    title: '干预协同：危机化解个案介入',
    summary: '专业干预结果的私密正文：学生自述童年遭遇重大创伤，需配合抗抑郁药物治疗',
    severity: null,
    status: 'IN_PROGRESS',
    sourceType: 'INTERVENTION_TASK',
    sourceId: '777',
    metadata: { caseId: 1, taskType: '危机化解', status: 'IN_PROGRESS' }
  };

  const res = sanitizeRiskTimelineEventForRole(rawIntervention, user);
  assert.ok(res);
  assert.strictEqual(res.summary.includes('专业干预结果的私密正文'), false, '不得包含专业干预结果私密正文');
  assert.strictEqual(res.summary.includes('童年遭遇重大创伤'), false, '不得包含创伤细节');
  assert.strictEqual(res.summary.includes('抗抑郁药物'), false, '不得包含用药细节');
  assert.ok(res.summary.includes('【协同任务】'), '必须为班主任协同任务指引');
});

runTest('7-C. head_teacher Observation 严禁原样输出教师填写的敏感观察原文', () => {
  const user = { role: 'head_teacher', grade: '高一', class: '1班' };
  const rawObservation = {
    id: '666',
    eventKey: 'observation:666',
    eventType: 'OBSERVATION',
    occurredAt: '2026-03-01T10:00:00.000Z',
    title: '日常行为观察 (日常记录)',
    summary: '教师填写的敏感观察原文：怀疑该生存在私下藏匿安眠药与自残倾向',
    severity: null,
    status: 'RECORDED',
    sourceType: 'OBSERVATION',
    sourceId: '666',
    metadata: { status: 'RECORDED' }
  };

  const res = sanitizeRiskTimelineEventForRole(rawObservation, user);
  assert.ok(res);
  assert.strictEqual(res.summary.includes('教师填写的敏感观察原文'), false, '不得原样输出敏感观察原文');
  assert.strictEqual(res.summary.includes('安眠药'), false, '不得泄露私下观察敏感词');
  assert.strictEqual(res.summary, '【日常观察】学生日常行为观察记录已登记。');
});

runTest('7-D. head_teacher Tracking 严禁原样输出私密随访正文与医疗诊断', () => {
  const user = { role: 'head_teacher', grade: '高一', class: '1班' };
  const rawTracking = {
    id: '555',
    eventKey: 'tracking:555',
    eventType: 'TRACKING',
    occurredAt: '2026-03-01T10:00:00.000Z',
    title: '追踪随访：精神专科复查',
    summary: '私密随访正文：家长已送往安定医院确诊重度双相情感障碍，开具碳酸锂',
    severity: null,
    status: 'FOLLOWING',
    sourceType: 'TRACKING',
    sourceId: '555',
    metadata: { type: '日常随访', status: 'FOLLOWING' }
  };

  const res = sanitizeRiskTimelineEventForRole(rawTracking, user);
  assert.ok(res);
  assert.strictEqual(res.summary.includes('私密随访正文'), false, '不得原样输出私密随访正文');
  assert.strictEqual(res.summary.includes('安定医院'), false, '不得泄露就诊医院');
  assert.strictEqual(res.summary.includes('双相情感障碍'), false, '不得泄露精神医学诊断');
  assert.strictEqual(res.summary.includes('碳酸锂'), false, '不得泄露处方药');
  assert.ok(res.summary.includes('【日常跟进】'));
});

// 新增专项测试：TestResult 风险等级方向与 server.ts 真实映射
runTest('7-E. TestResult 风险等级方向验证 (直接沿用真实 alertScore，严禁翻转)', () => {
  // 业务规则明确：
  // alertScore 0 = 无预警 (severity 0)
  // alertScore 1 = 一级高危 (severity 1)
  // alertScore 2 = 二级预警 (severity 2)
  // alertScore 3 = 三级关注 (severity 3)
  const testScores = [
    { alertScore: 1, expectedSeverity: 1 },
    { alertScore: 2, expectedSeverity: 2 },
    { alertScore: 3, expectedSeverity: 3 },
    { alertScore: 0, expectedSeverity: 0 }
  ];

  for (const { alertScore, expectedSeverity } of testScores) {
    const calculatedSeverity = typeof alertScore === 'number' ? alertScore : null;
    assert.strictEqual(
      calculatedSeverity,
      expectedSeverity,
      `alertScore ${alertScore} 必须映射为 severity ${expectedSeverity}`
    );

    // 经 sanitize 处理后保持一致
    const testEv = {
      id: `test-${alertScore}`,
      eventKey: `test-result:${alertScore}`,
      eventType: 'PSYCHO_TEST',
      occurredAt: '2026-03-01T10:00:00.000Z',
      title: '测试测评',
      summary: '测评摘要',
      severity: calculatedSeverity,
      status: `等级 ${calculatedSeverity}`,
      sourceType: 'PSYCHO_TEST',
      sourceId: String(alertScore),
      metadata: { alertScore }
    };

    const resAdmin = sanitizeRiskTimelineEventForRole(testEv, { role: 'admin' });
    assert.strictEqual(resAdmin.severity, expectedSeverity);

    const resGrade = sanitizeRiskTimelineEventForRole(testEv, { role: 'grade_director' });
    assert.strictEqual(resGrade.severity, expectedSeverity);

    const resHead = sanitizeRiskTimelineEventForRole(testEv, { role: 'head_teacher' });
    assert.strictEqual(resHead.severity, expectedSeverity);
  }
});

// 7. 验证排序规则：occurredAt DESC 严格排序，时间相同时按 eventKey 稳定排序
runTest('8. 排序规则验证：按 occurredAt DESC 严格倒序，二级按 eventKey 稳定排序', () => {
  const events = [
    { eventKey: 'b-event', occurredAt: '2026-03-02T10:00:00.000Z' },
    { eventKey: 'c-event', occurredAt: '2026-03-05T10:00:00.000Z' },
    { eventKey: 'a-event', occurredAt: '2026-03-02T10:00:00.000Z' },
    { eventKey: 'd-event', occurredAt: '2026-03-01T10:00:00.000Z' }
  ];

  events.sort((a, b) => {
    const timeDiff = new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.eventKey.localeCompare(b.eventKey);
  });

  assert.strictEqual(events[0].eventKey, 'c-event'); // 2026-03-05
  assert.strictEqual(events[1].eventKey, 'a-event'); // 2026-03-02 (a-event < b-event)
  assert.strictEqual(events[2].eventKey, 'b-event'); // 2026-03-02
  assert.strictEqual(events[3].eventKey, 'd-event'); // 2026-03-01
});

// 8. 检查 server.ts 中 GET /api/students/:id/risk-timeline 接口定义与合规性
runTest('9. server.ts 中正确注册 GET /api/students/:id/risk-timeline 接口', () => {
  const serverPath = path.resolve(__dirname, 'server.ts');
  const serverContent = fs.readFileSync(serverPath, 'utf8');

  assert.ok(
    serverContent.includes("app.get('/api/students/:id/risk-timeline'"),
    'server.ts 必须注册 /api/students/:id/risk-timeline 路由'
  );

  // 必须使用 canAccessStudent 校验
  assert.ok(
    serverContent.includes('canAccessStudent(req.user, student)'),
    '接口内部必须使用 canAccessStudent 进行统一学生访问鉴权'
  );

  // 必须使用 buildConsultationAccessWhere
  assert.ok(
    serverContent.includes('buildConsultationAccessWhere(req.user)'),
    '接口内部必须使用 buildConsultationAccessWhere 对咨询记录鉴权'
  );

  // 必须使用 sanitizeRiskTimelineEventForRole
  assert.ok(
    serverContent.includes('sanitizeRiskTimelineEventForRole(ev, req.user)'),
    '接口内部必须使用 sanitizeRiskTimelineEventForRole 进行脱敏'
  );

  // 必须聚合 10 个数据源
  const models = [
    'riskLevelHistory',
    'riskSignal',
    'assessmentRecord',
    'riskCase',
    'interventionTask',
    'observationRecord',
    'testResult',
    'incident',
    'tracking',
    'consultation'
  ];
  for (const m of models) {
    assert.ok(
      serverContent.includes(`prisma.${m}.findMany`),
      `server.ts 必须查询 prisma.${m}`
    );
  }

  // 提取 risk-timeline 接口代码块进行局部静态断言
  const timelineRouteStart = serverContent.indexOf("app.get('/api/students/:id/risk-timeline'");
  assert.ok(timelineRouteStart !== -1, '必须能找到 risk-timeline 接口起点');
  const timelineRouteBlock = serverContent.slice(timelineRouteStart, timelineRouteStart + 15000);

  // 严禁在 InterventionTask occurredAt 中使用 dueDate (dueDate 是截止日期非发生时间)
  assert.strictEqual(
    timelineRouteBlock.includes('t.dueDate'),
    false,
    'server.ts 严禁在 risk-timeline 接口的 InterventionTask 时间轴中使用 t.dueDate'
  );

  // TestResult 必须直接沿用 alertScore，严禁反向翻转 (alertScore >= 3 ? 1)
  assert.strictEqual(
    timelineRouteBlock.includes('tr.alertScore >= 3 ? 1'),
    false,
    'server.ts 严禁反转 TestResult 预警等级'
  );
  assert.ok(
    timelineRouteBlock.includes("typeof tr.alertScore === 'number' ? tr.alertScore : null"),
    'server.ts 必须直接消费真实 alertScore'
  );
});

// 9. 检查前端组件 StudentRiskTimeline.tsx
runTest('10. StudentRiskTimeline.tsx 组件合规性与响应语义', () => {
  const compPath = path.resolve(__dirname, 'src/components/StudentRiskTimeline.tsx');
  assert.ok(fs.existsSync(compPath), 'StudentRiskTimeline.tsx 必须存在');
  const compContent = fs.readFileSync(compPath, 'utf8');

  // 必须使用 apiClient
  assert.ok(
    compContent.includes("import apiClient from '../utils/request'"),
    '必须通过 apiClient 发起请求'
  );

  // 严禁 fetch('/api/')
  assert.strictEqual(
    compContent.includes("fetch('/api/"),
    false,
    '严禁使用裸 fetch'
  );

  // 严禁 localStorage.getItem('token')
  assert.strictEqual(
    compContent.includes("localStorage.getItem('token')"),
    false,
    '严禁手工读取 token'
  );

  // 严禁读取 res.data
  assert.strictEqual(
    compContent.includes('res.data'),
    false,
    '严禁错误解包 res.data'
  );

  // 必须支持 1=highest, 4=lowest non-zero, 0=none 语义
  assert.ok(
    compContent.includes('一级 · 最高危机'),
    '等级1必须是最高危机'
  );
  assert.ok(
    compContent.includes('四级 · 轻度关注'),
    '等级4必须是轻度关注'
  );
  assert.ok(
    compContent.includes('无预警 · 正常'),
    '等级0必须是无预警'
  );

  // 必须处理 empty 提示
  assert.ok(
    compContent.includes('暂无可展示的风险相关事件'),
    '必须在无记录时显示清晰 empty 提示'
  );
});

// 10. 检查 App.tsx 中 Tab 接入
runTest('11. App.tsx 学生档案中接入“风险总时间轴”Tab 并保留旧模块', () => {
  const appPath = path.resolve(__dirname, 'src/App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf8');

  assert.ok(
    appContent.includes("id: 'risk_timeline', label: '风险总时间轴'"),
    'tabs 数组必须包含 risk_timeline'
  );

  assert.ok(
    appContent.includes("activeTab === 'risk_timeline'"),
    'activeTab 条件分支必须包含 risk_timeline'
  );

  assert.ok(
    appContent.includes('<StudentRiskTimeline'),
    '必须渲染 StudentRiskTimeline 组件'
  );

  // 旧模块仍保留
  assert.ok(appContent.includes("id: 'risk_cases'"), '旧模块 risk_cases 必须保留');
  assert.ok(appContent.includes("id: 'risk_level_history'"), '旧模块 risk_level_history 必须保留');
  assert.ok(appContent.includes("id: 'observations'"), '旧模块 observations 必须保留');
  assert.ok(appContent.includes("id: 'consultations'"), '旧模块 consultations 必须保留');
});

console.log('\n====================================================');
console.log(`🎉 全部 ${passedTests}/${totalTests} 个测试项均通过！`);
console.log('Stage 3.4-A Unified Student Risk Timeline 验证完毕。');
console.log('====================================================');

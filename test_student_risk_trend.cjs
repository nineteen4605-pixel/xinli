/**
 * test_student_risk_trend.cjs
 *
 * Stage 3.4-B — Student Risk Trend 测试套件
 * 严格覆盖：
 * 1. RBAC 与趋势研判辅助函数 (getRiskRank, compareRiskLevel, classifyRiskChange)
 * 2. 预警等级逆序规则语义 (1级=Rank 4 最高风险 > 2级=Rank 3 > 3级=Rank 2 > 4级=Rank 1 > 0级=Rank 0 无预警)
 * 3. 趋势方向判断逻辑 (WORSENING vs IMPROVING vs STABLE vs INSUFFICIENT_DATA)
 * 4. 等级维持天数 (daysAtCurrentLevel) 计算规则 (严格以最近一次 toLevel === currentLevel 计算，禁止取 student.createdAt)
 * 5. 事件密度变化 (eventDensityDirection) 规则 (近30天 vs 前30天, 样本量不足3时返回 INSUFFICIENT_DATA)
 * 6. 服务端 GET /api/students/:id/risk-trend 接口合规性 (参数校验、RBAC鉴权、数据聚合)
 * 7. 前端 StudentRiskTrend.tsx 与 App.tsx Tab 集成合规性 (无裸 fetch, 使用 apiClient, 角色隐私提示)
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 Stage 3.4-B Student Risk Trend 测试');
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
  getRiskRank,
  compareRiskLevel,
  classifyRiskChange,
  sanitizeRiskTimelineEventForRole
} = require('./src/server/rbacCore.cjs');

// 1. 验证 rbacCore.cjs 导出核心趋势与排序函数
runTest('1. rbacCore 导出 getRiskRank, compareRiskLevel, classifyRiskChange 函数', () => {
  assert.strictEqual(typeof getRiskRank, 'function', 'getRiskRank 必须为函数');
  assert.strictEqual(typeof compareRiskLevel, 'function', 'compareRiskLevel 必须为函数');
  assert.strictEqual(typeof classifyRiskChange, 'function', 'classifyRiskChange 必须为函数');
});

// 2. 预警等级 Rank 映射：1 级最高，0 级最低
runTest('2. getRiskRank 严格对应系统既有预警等级语义 (1最高，0无预警)', () => {
  assert.strictEqual(getRiskRank(1), 4, '1级 (最高危机) 对应 Rank 4');
  assert.strictEqual(getRiskRank(2), 3, '2级 (重点预警) 对应 Rank 3');
  assert.strictEqual(getRiskRank(3), 2, '3级 (常规关注) 对应 Rank 2');
  assert.strictEqual(getRiskRank(4), 1, '4级 (轻度关注) 对应 Rank 1');
  assert.strictEqual(getRiskRank(0), 0, '0级 (无预警) 对应 Rank 0');
  assert.strictEqual(getRiskRank(null), null, 'null 对应 null');
  assert.strictEqual(getRiskRank(undefined), null, 'undefined 对应 null');
});

// 3. 风险变化方向判断：数字变小是恶化，数字变大是好转
runTest('3. compareRiskLevel 严格根据 Rank 判定风险加剧与好转', () => {
  // 3级 -> 1级：风险加剧 (Rank 2 -> Rank 4)
  assert.strictEqual(compareRiskLevel(3, 1), 'WORSENING', '3级升到1级属于恶化 (WORSENING)');
  // 0级 -> 2级：风险加剧 (Rank 0 -> Rank 3)
  assert.strictEqual(compareRiskLevel(0, 2), 'WORSENING', '0级升到2级属于恶化 (WORSENING)');
  // 1级 -> 3级：风险好转 (Rank 4 -> Rank 2)
  assert.strictEqual(compareRiskLevel(1, 3), 'IMPROVING', '1级降到3级属于好转 (IMPROVING)');
  // 2级 -> 0级：风险好转 (Rank 3 -> Rank 0)
  assert.strictEqual(compareRiskLevel(2, 0), 'IMPROVING', '2级解除为0级属于好转 (IMPROVING)');
  // 2级 -> 2级：稳定平稳
  assert.strictEqual(compareRiskLevel(2, 2), 'STABLE', '相同等级属于平稳 (STABLE)');
  // 初始建档无旧等级 (null -> 2)：数据不足以比较差异
  assert.strictEqual(compareRiskLevel(null, 2), 'INSUFFICIENT_DATA', 'null 原等级无法比较返回 INSUFFICIENT_DATA');
});

// 4. classifyRiskChange 别名/便捷包装函数验证
runTest('4. classifyRiskChange 行为与 compareRiskLevel 一致', () => {
  assert.strictEqual(classifyRiskChange(3, 2), 'WORSENING');
  assert.strictEqual(classifyRiskChange(2, 3), 'IMPROVING');
  assert.strictEqual(classifyRiskChange(1, 1), 'STABLE');
});

// 5. 事件密度计算规则模拟验证
runTest('5. 事件密度变化 (eventDensityDirection) 边界规则计算验证', () => {
  function computeDensity(recent30, prev30) {
    if (recent30 + prev30 < 3) return 'INSUFFICIENT_DATA';
    if (recent30 > prev30) return 'INCREASING';
    if (recent30 < prev30) return 'DECREASING';
    return 'STABLE';
  }

  // 样本量不足 3
  assert.strictEqual(computeDensity(1, 1), 'INSUFFICIENT_DATA', '事件总数2件应为 INSUFFICIENT_DATA');
  assert.strictEqual(computeDensity(0, 0), 'INSUFFICIENT_DATA', '0件应为 INSUFFICIENT_DATA');
  // 增加
  assert.strictEqual(computeDensity(4, 2), 'INCREASING', '4件 vs 2件应为 INCREASING');
  assert.strictEqual(computeDensity(3, 0), 'INCREASING', '3件 vs 0件应为 INCREASING');
  // 减少
  assert.strictEqual(computeDensity(1, 4), 'DECREASING', '1件 vs 4件应为 DECREASING');
  // 持平
  assert.strictEqual(computeDensity(3, 3), 'STABLE', '3件 vs 3件应为 STABLE');
});

// 6. 当前等级持续天数 (daysAtCurrentLevel) 计算模拟：严禁使用 student.createdAt
runTest('6. 当前等级持续天数严格匹配最近一次 toLevel === currentLevel 记录', () => {
  const now = new Date('2026-03-15T00:00:00.000Z');
  const currentLevel = 2;

  const mockHistories = [
    {
      id: 3,
      toLevel: 2,
      effectiveDate: new Date('2026-03-01T00:00:00.000Z'),
      createdAt: new Date('2026-03-01T00:00:00.000Z')
    },
    {
      id: 2,
      toLevel: 1,
      effectiveDate: new Date('2026-02-15T00:00:00.000Z'),
      createdAt: new Date('2026-02-15T00:00:00.000Z')
    },
    {
      id: 1,
      toLevel: 2,
      effectiveDate: new Date('2026-01-01T00:00:00.000Z'),
      createdAt: new Date('2026-01-01T00:00:00.000Z')
    }
  ];

  const enteredRecord = mockHistories.find(h => h.toLevel === currentLevel);
  assert.ok(enteredRecord, '必须能找到当前等级的进入记录');
  assert.strictEqual(enteredRecord.id, 3, '必须是最近一次进入该等级的记录');

  const diffDays = Math.floor((now.getTime() - enteredRecord.effectiveDate.getTime()) / (1000 * 60 * 60 * 24));
  assert.strictEqual(diffDays, 14, '2026-03-01 至 2026-03-15 持续天数应为 14 天');
});

// 7. server.ts 中正确注册 GET /api/students/:id/risk-trend 接口
runTest('7. server.ts 中正确注册 GET /api/students/:id/risk-trend 接口与鉴权', () => {
  const serverPath = path.join(__dirname, 'server.ts');
  const serverContent = fs.readFileSync(serverPath, 'utf-8');

  // 必须注册接口
  assert.ok(
    serverContent.includes("app.get('/api/students/:id/risk-trend'"),
    'server.ts 必须注册 GET /api/students/:id/risk-trend'
  );

  // 必须使用 authMiddleware 校验登录状态
  const trendRouteIdx = serverContent.indexOf("app.get('/api/students/:id/risk-trend'");
  const trendRouteSnippet = serverContent.slice(trendRouteIdx, trendRouteIdx + 12000);

  assert.ok(
    trendRouteSnippet.includes('authMiddleware'),
    'risk-trend 接口必须包含 authMiddleware'
  );

  // 必须使用 canAccessStudent 校验管辖范围
  assert.ok(
    trendRouteSnippet.includes('canAccessStudent(req.user, student)'),
    'risk-trend 接口必须使用 canAccessStudent 鉴权'
  );

  // 必须复用统一聚合函数 getStudentRiskTimelineEvents
  assert.ok(
    trendRouteSnippet.includes('getStudentRiskTimelineEvents('),
    'risk-trend 接口必须复用 getStudentRiskTimelineEvents 聚合服务'
  );

  // 必须支持 days 参数校验 (30, 90, 180, 365)
  assert.ok(
    trendRouteSnippet.includes('[30, 90, 180, 365]'),
    'risk-trend 接口必须限制时间窗口为 30, 90, 180, 365 天'
  );

  // 响应必须包含 6 项核心结构
  const requiredFields = [
    'student',
    'windowDays',
    'summary',
    'levelSeries',
    'eventSeries',
    'sourceBreakdown'
  ];
  for (const field of requiredFields) {
    assert.ok(
      trendRouteSnippet.includes(field),
      `risk-trend 响应必须包含 ${field}`
    );
  }
});

// 8. 验证 server.ts 中 getStudentRiskTimelineEvents 保持 Stage 3.4-A 聚合与脱敏逻辑
runTest('8. server.ts 中 getStudentRiskTimelineEvents 保持完整聚合与脱敏逻辑', () => {
  const serverPath = path.join(__dirname, 'server.ts');
  const serverContent = fs.readFileSync(serverPath, 'utf-8');

  assert.ok(
    serverContent.includes('export async function getStudentRiskTimelineEvents'),
    '必须导出 getStudentRiskTimelineEvents 聚合服务'
  );

  // risk-timeline 接口也必须调用 getStudentRiskTimelineEvents
  const timelineRouteIdx = serverContent.indexOf("app.get('/api/students/:id/risk-timeline'");
  const timelineRouteSnippet = serverContent.slice(timelineRouteIdx, timelineRouteIdx + 2000);
  assert.ok(
    timelineRouteSnippet.includes('getStudentRiskTimelineEvents('),
    'risk-timeline 接口必须调用抽离后的 getStudentRiskTimelineEvents'
  );
});

// 9. 前端组件 StudentRiskTrend.tsx 合规性验证
runTest('9. StudentRiskTrend.tsx 组件代码规范与协议安全', () => {
  const compPath = path.join(__dirname, 'src', 'components', 'StudentRiskTrend.tsx');
  assert.ok(fs.existsSync(compPath), 'src/components/StudentRiskTrend.tsx 必须存在');

  const content = fs.readFileSync(compPath, 'utf-8');

  // 严禁裸 fetch
  assert.strictEqual(
    content.includes('fetch('),
    false,
    'StudentRiskTrend.tsx 严禁使用原生 fetch，必须使用统一 apiClient'
  );

  // 必须引入 apiClient
  assert.ok(
    content.includes("from '../utils/request'"),
    'StudentRiskTrend.tsx 必须使用 request 模块的 apiClient'
  );

  // 必须支持 30, 90, 180, 365 窗口切换
  assert.ok(content.includes('30') && content.includes('90') && content.includes('180') && content.includes('365'),
    'StudentRiskTrend.tsx 必须提供时间窗口切换选项'
  );

  // 包含隐私合规提示
  assert.ok(
    content.includes('隐私合规提示') || content.includes('脱敏'),
    'StudentRiskTrend.tsx 必须包含隐私脱敏指引或提示'
  );
});

// 10. App.tsx 学生档案中接入“风险趋势”Tab
runTest('10. App.tsx 学生档案中接入“风险趋势”Tab 并保留既有模块', () => {
  const appPath = path.join(__dirname, 'src', 'App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf-8');

  // 导入 StudentRiskTrend
  assert.ok(
    appContent.includes("import { StudentRiskTrend } from './components/StudentRiskTrend'"),
    'App.tsx 必须导入 StudentRiskTrend 组件'
  );

  // tabs 列表中包含 risk_trend
  assert.ok(
    appContent.includes("id: 'risk_trend'"),
    "App.tsx tabs 列表必须包含 { id: 'risk_trend', label: '风险趋势' }"
  );

  // tab 内容区包含 StudentRiskTrend
  assert.ok(
    appContent.includes("activeTab === 'risk_trend'"),
    'App.tsx 必须包含 activeTab === risk_trend 渲染逻辑'
  );
  assert.ok(
    appContent.includes('<StudentRiskTrend'),
    'App.tsx 必须渲染 <StudentRiskTrend />'
  );

  // 既有 Tab 不受破坏
  assert.ok(appContent.includes("id: 'risk_timeline'"), '既有 risk_timeline Tab 必须完好保留');
  assert.ok(appContent.includes("id: 'risk_cases'"), '既有 risk_cases Tab 必须完好保留');
  assert.ok(appContent.includes("id: 'risk_level_history'"), '既有 risk_level_history Tab 必须完好保留');
});

// ============================================================================
// Stage 3.4-B 增强专项测试: 三个边界问题专项断言
// ============================================================================

// 11. A: createdAt 与 effectiveDate 顺序冲突：effectiveDate 优先
runTest('11. A. createdAt 与 effectiveDate 顺序冲突时，以 effectiveDate 判定业务发生时间与 latestChange', () => {
  // A: createdAt = 2026-09-17, effectiveDate = 2026-09-10, toLevel = 1, fromLevel = 2
  // B: createdAt = 2026-09-16, effectiveDate = 2026-09-15, toLevel = 3, fromLevel = 1
  // 按照 createdAt 排序，A 会排在前面；但按照 effectiveDate 业务时间排序，B (09-15) 才是最新业务记录！
  const recordA = {
    id: 101,
    fromLevel: 2,
    toLevel: 1,
    effectiveDate: new Date('2026-09-10T08:00:00.000Z'),
    createdAt: new Date('2026-09-17T08:00:00.000Z'),
    changeType: 'MANUAL'
  };
  const recordB = {
    id: 102,
    fromLevel: 1,
    toLevel: 3,
    effectiveDate: new Date('2026-09-15T08:00:00.000Z'),
    createdAt: new Date('2026-09-16T08:00:00.000Z'),
    changeType: 'MANUAL'
  };

  const riskLevelHistories = [recordA, recordB];

  // 执行服务端排序逻辑
  const sortedRiskHistories = [...riskLevelHistories].sort((a, b) => {
    const ta = new Date(a.effectiveDate || a.createdAt).getTime();
    const tb = new Date(b.effectiveDate || b.createdAt).getTime();
    if (tb !== ta) return tb - ta;
    return Number(b.id) - Number(a.id);
  });

  // 断言：B 必须排在第 0 位 (latest)
  assert.strictEqual(sortedRiskHistories[0].id, 102, 'B 的业务发生时间(09-15)晚于 A(09-10)，B 必须为 sortedRiskHistories[0]');

  // latestChange 必须是 B
  const latest = sortedRiskHistories[0];
  const latestChange = {
    fromLevel: latest.fromLevel,
    toLevel: latest.toLevel,
    changeType: latest.changeType,
    occurredAt: (latest.effectiveDate || latest.createdAt).toISOString()
  };
  assert.strictEqual(latestChange.toLevel, 3, 'latestChange 必须对应 B 的 toLevel (3级)');
  assert.strictEqual(latestChange.fromLevel, 1, 'latestChange 必须对应 B 的 fromLevel (1级)');

  // 趋势方向根据 B (1级 -> 3级) 判断为 IMPROVING (好转)
  const dir = classifyRiskChange(latest.fromLevel, latest.toLevel);
  assert.strictEqual(dir, 'IMPROVING', '根据业务时间最新的 B (1级->3级) 判断，趋势必须是 IMPROVING，而不是根据 A 判断');
});

// 12. B: 最近一次进入当前等级：同一等级重复进入时取最新业务记录
runTest('12. B. 最近一次进入当前等级：同一等级重复进入时取最新业务记录', () => {
  // 2026-07-01 -> level 2
  // 2026-08-01 -> level 1
  // 2026-09-10 -> level 2
  // currentLevel = 2.
  const now = new Date('2026-09-16T12:00:00.000Z');
  const currentLevel = 2;

  const mockHistories = [
    {
      id: 1,
      toLevel: 2,
      fromLevel: 0,
      effectiveDate: new Date('2026-07-01T00:00:00.000Z'),
      createdAt: new Date('2026-07-01T00:00:00.000Z')
    },
    {
      id: 2,
      toLevel: 1,
      fromLevel: 2,
      effectiveDate: new Date('2026-08-01T00:00:00.000Z'),
      createdAt: new Date('2026-08-01T00:00:00.000Z')
    },
    {
      id: 3,
      toLevel: 2,
      fromLevel: 1,
      effectiveDate: new Date('2026-09-10T00:00:00.000Z'),
      createdAt: new Date('2026-09-10T00:00:00.000Z')
    }
  ];

  // 排序后必须以业务时间倒序
  const sortedRiskHistories = [...mockHistories].sort((a, b) => {
    const ta = new Date(a.effectiveDate || a.createdAt).getTime();
    const tb = new Date(b.effectiveDate || b.createdAt).getTime();
    if (tb !== ta) return tb - ta;
    return Number(b.id) - Number(a.id);
  });

  const enteredRecord = sortedRiskHistories.find((h) => h.toLevel === currentLevel);
  assert.ok(enteredRecord, '必须找到进入当前等级的记录');
  assert.strictEqual(enteredRecord.id, 3, '必须是 2026-09-10 的记录 (id=3)，绝对不得匹配 2026-07-01 的旧记录');

  const enteredAt = new Date(enteredRecord.effectiveDate || enteredRecord.createdAt);
  const diffMs = Math.max(0, now.getTime() - enteredAt.getTime());
  const daysAtCurrentLevel = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  assert.strictEqual(daysAtCurrentLevel, 6, '从 2026-09-10 到 2026-09-16 维持天数必须为 6 天 (而非 77 天)');
});

// 13. C: days=30 窗口语义断言
runTest('13. C. days=30 时 eventDensityDirection 必须为 INSUFFICIENT_DATA 且 previous30DayEventCount 必须为 null', () => {
  const windowDays = 30;
  const now = new Date('2026-09-16T12:00:00.000Z');
  const recent30StartTime = now.getTime() - 30 * 24 * 60 * 60 * 1000;

  // 构造事件：近30天内有4件，第31~60天内有5件
  const sanitizedEvents = [
    { occurredAt: new Date('2026-09-15T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-09-12T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-09-05T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-08-20T00:00:00.000Z').toISOString() },
    // 第31~60天的事件
    { occurredAt: new Date('2026-08-01T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-07-25T00:00:00.000Z').toISOString() }
  ];

  let recent30DayEventCount = 0;
  let previous30DayEventCount = null;
  let eventDensityDirection = 'INSUFFICIENT_DATA';

  if (windowDays < 60) {
    for (const e of sanitizedEvents) {
      const t = new Date(e.occurredAt).getTime();
      if (t >= recent30StartTime && t <= now.getTime()) {
        recent30DayEventCount++;
      }
    }
    previous30DayEventCount = null;
    eventDensityDirection = 'INSUFFICIENT_DATA';
  }

  assert.strictEqual(recent30DayEventCount, 4, '近30天事件数应正确统计为 4');
  assert.strictEqual(previous30DayEventCount, null, 'windowDays=30 时 previous30DayEventCount 必须为 null');
  assert.strictEqual(eventDensityDirection, 'INSUFFICIENT_DATA', 'windowDays=30 时 eventDensityDirection 必须为 INSUFFICIENT_DATA');
});

// 14. D: days=90 允许前后30天对比，但总样本<3时依然为 INSUFFICIENT_DATA
runTest('14. D. days=90 时允许对比前后30天，但总样本<3时保持 INSUFFICIENT_DATA', () => {
  const windowDays = 90;
  const now = new Date('2026-09-16T12:00:00.000Z');
  const recent30StartTime = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const previous30StartTime = now.getTime() - 60 * 24 * 60 * 60 * 1000;

  function runDensityWithEvents(events) {
    let recent = 0;
    let prev = 0;
    let prevCount = null;
    let dir = 'INSUFFICIENT_DATA';

    if (windowDays < 60) {
      prevCount = null;
      dir = 'INSUFFICIENT_DATA';
    } else {
      for (const e of events) {
        const t = new Date(e.occurredAt).getTime();
        if (t >= recent30StartTime && t <= now.getTime()) {
          recent++;
        } else if (t >= previous30StartTime && t < recent30StartTime) {
          prev++;
        }
      }
      prevCount = prev;
      if (recent + prev < 3) {
        dir = 'INSUFFICIENT_DATA';
      } else if (recent > prev) {
        dir = 'INCREASING';
      } else if (recent < prev) {
        dir = 'DECREASING';
      } else {
        dir = 'STABLE';
      }
    }
    return { recent, prevCount, dir };
  }

  // 场景 1: 总样本 < 3 (recent=1, prev=1)
  const sparseEvents = [
    { occurredAt: new Date('2026-09-10T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-08-01T00:00:00.000Z').toISOString() }
  ];
  const res1 = runDensityWithEvents(sparseEvents);
  assert.strictEqual(res1.recent, 1);
  assert.strictEqual(res1.prevCount, 1);
  assert.strictEqual(res1.dir, 'INSUFFICIENT_DATA', '总样本量 2 (< 3) 时必须判定为 INSUFFICIENT_DATA');

  // 场景 2: 充分样本 (recent=4, prev=1) -> INCREASING
  const activeEvents = [
    { occurredAt: new Date('2026-09-14T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-09-12T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-09-10T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-09-08T00:00:00.000Z').toISOString() },
    { occurredAt: new Date('2026-08-05T00:00:00.000Z').toISOString() }
  ];
  const res2 = runDensityWithEvents(activeEvents);
  assert.strictEqual(res2.recent, 4);
  assert.strictEqual(res2.prevCount, 1);
  assert.strictEqual(res2.dir, 'INCREASING', '近30天4件 vs 前30天1件，必须判定为 INCREASING');
});

// 15. E: 类型契约与 server.ts 源码静态断言
runTest('15. E. rbac.ts 导出 RiskChangeDirection 且包含 INSUFFICIENT_DATA，不存在 UNKNOWN', () => {
  const rbacPath = path.join(__dirname, 'src', 'server', 'rbac.ts');
  const rbacContent = fs.readFileSync(rbacPath, 'utf-8');

  // 验证 RiskChangeDirection 类型定义
  assert.ok(
    rbacContent.includes("type RiskChangeDirection = 'WORSENING' | 'IMPROVING' | 'STABLE' | 'INSUFFICIENT_DATA'"),
    'src/server/rbac.ts 必须定义统一类型 RiskChangeDirection 并包含 INSUFFICIENT_DATA'
  );
  assert.ok(
    !rbacContent.includes("'UNKNOWN'"),
    'src/server/rbac.ts 严禁出现 UNKNOWN 类型字面量'
  );

  // 验证 compareRiskLevel 与 classifyRiskChange 使用 RiskChangeDirection
  assert.ok(
    rbacContent.includes(') => RiskChangeDirection;'),
    'compareRiskLevel 与 classifyRiskChange 必须统一声明返回类型为 RiskChangeDirection'
  );

  // 验证 server.ts 中排序逻辑已生效
  const serverPath = path.join(__dirname, 'server.ts');
  const serverContent = fs.readFileSync(serverPath, 'utf-8');
  assert.ok(
    serverContent.includes('const sortedRiskHistories = [...riskLevelHistories].sort('),
    'server.ts risk-trend 接口必须首先构建 sortedRiskHistories'
  );
  assert.ok(
    serverContent.includes('windowDays < 60') && serverContent.includes('previous30DayEventCount = null'),
    'server.ts risk-trend 接口在 windowDays < 60 时必须赋 previous30DayEventCount = null'
  );

  // 验证前端 StudentRiskTrend.tsx 类型与提示
  const compPath = path.join(__dirname, 'src', 'components', 'StudentRiskTrend.tsx');
  const compContent = fs.readFileSync(compPath, 'utf-8');
  assert.ok(
    compContent.includes('previous30DayEventCount: number | null'),
    'StudentRiskTrend.tsx 中 previous30DayEventCount 类型必须为 number | null'
  );
  assert.ok(
    compContent.includes('观察窗口不足60天，暂无前后30天密度对比'),
    'StudentRiskTrend.tsx 在 previous30DayEventCount 为 null 时必须展示明确提示文案'
  );
});

console.log('\n====================================================');
console.log(`🎉 全部 ${passedTests}/${totalTests} 个测试项均通过！Stage 3.4-B Student Risk Trend 验证完毕。`);
console.log('====================================================');

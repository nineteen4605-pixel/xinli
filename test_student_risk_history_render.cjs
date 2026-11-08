/**
 * test_student_risk_history_render.cjs
 * 
 * 回归测试：学生个人档案“风险等级历史”渲染正确性
 * 验证规避 window.History 构造器冲突导致 TypeError: Illegal constructor
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 学生档案风险等级历史渲染回归测试');
console.log('====================================================\n');

const appPath = path.resolve(__dirname, 'src/App.tsx');
assert.ok(fs.existsSync(appPath), 'src/App.tsx 文件必须存在');
const appContent = fs.readFileSync(appPath, 'utf8');

// 1. 断言不存在 <History 标签 (避免与 window.History 原生构造器冲突)
assert.strictEqual(
  /<History\b/.test(appContent),
  false,
  'App.tsx 中不得存在 <History 标签 (禁止直接使用未导入的 History 变量触发 window.History)'
);

// 2. 必须存在显式的 lucide History 图标别名绑定
assert.ok(
  /History\s+as\s+HistoryIcon/.test(appContent),
  'App.tsx 必须显式从 lucide-react 别名导入 History as HistoryIcon'
);

// 3. 必须存在 <HistoryIcon 渲染使用
assert.ok(
  appContent.includes('<HistoryIcon'),
  'App.tsx 中必须存在 <HistoryIcon 渲染标签'
);

// 4. RiskLevelTimeline 必须仍然挂载于 activeTab === "risk_level_history"
assert.ok(
  appContent.includes("activeTab === 'risk_level_history'"),
  'App.tsx 必须包含 activeTab === "risk_level_history" 条件分支'
);

const riskTabBlockStart = appContent.indexOf("activeTab === 'risk_level_history'");
const riskTabBlock = appContent.slice(riskTabBlockStart, riskTabBlockStart + 1000);
assert.ok(
  riskTabBlock.includes('<RiskLevelTimeline'),
  'RiskLevelTimeline 必须仍然挂载于 activeTab === "risk_level_history" 代码块中'
);

assert.ok(
  riskTabBlock.includes('<HistoryIcon'),
  '风险等级历史标题中必须包含 <HistoryIcon 图标组件'
);

// 5. RiskLevelTimeline 必须使用 apiClient 发起带 JWT 的请求，禁止裸 axios
const timelinePath = path.resolve(__dirname, 'src/components/RiskLevelTimeline.tsx');
assert.ok(fs.existsSync(timelinePath), 'src/components/RiskLevelTimeline.tsx 文件必须存在');
const timelineContent = fs.readFileSync(timelinePath, 'utf8');

assert.ok(
  timelineContent.includes("import apiClient from '../utils/request'"),
  'RiskLevelTimeline 必须引入统一带认证客户端 apiClient'
);
assert.strictEqual(
  /import\s+axios\s+from\s+['"]axios['"]/.test(timelineContent),
  false,
  'RiskLevelTimeline 严禁使用裸 axios 发起请求 (防止丢失 JWT)'
);
assert.ok(
  timelineContent.includes("apiClient.get(`/students/${studentId}/risk-level-history`)"),
  'RiskLevelTimeline 必须使用 apiClient.get 请求 /students/:id/risk-level-history'
);
assert.ok(
  timelineContent.includes("apiClient.post(`/students/${studentId}/risk-level-change`"),
  'RiskLevelTimeline 必须使用 apiClient.post 请求 /students/:id/risk-level-change'
);
assert.ok(
  timelineContent.includes('moral_leader'),
  'RiskLevelTimeline 必须包含 moral_leader 角色支持'
);

// 6. RiskLevelTimeline 响应直接解包断言 (apiClient 拦截器返回 response.data，不得使用 res.data)
assert.strictEqual(
  timelineContent.includes('res.data?.success'),
  false,
  'RiskLevelTimeline 不得存在 res.data?.success，必须直接读取业务响应对象'
);
assert.strictEqual(
  timelineContent.includes('res.data.history'),
  false,
  'RiskLevelTimeline 不得存在 res.data.history，必须直接读取业务响应对象'
);
assert.strictEqual(
  timelineContent.includes('res.data.currentLevel'),
  false,
  'RiskLevelTimeline 不得存在 res.data.currentLevel，必须直接读取业务响应对象'
);
assert.strictEqual(
  timelineContent.includes('res.data.confidentialNotice'),
  false,
  'RiskLevelTimeline 不得存在 res.data.confidentialNotice，必须直接读取业务响应对象'
);
assert.strictEqual(
  timelineContent.includes('res.data?.message'),
  false,
  'RiskLevelTimeline POST 成功消息不得读取 res.data?.message，必须直接读取业务响应对象'
);
assert.ok(
  timelineContent.includes('data?.success'),
  'RiskLevelTimeline 必须直接对业务响应对象做 data?.success 判定'
);
assert.ok(
  timelineContent.includes('data.history'),
  'RiskLevelTimeline 必须直接从业务响应对象读取 data.history'
);

console.log('✅ 断言 1 通过: App.tsx 中已消除未绑定的 <History 标签');
console.log('✅ 断言 2 通过: 显式别名导入 History as HistoryIcon 存在');
console.log('✅ 断言 3 通过: 明确渲染 <HistoryIcon 标签');
console.log('✅ 断言 4 通过: RiskLevelTimeline 正确挂载于 activeTab === "risk_level_history"');
console.log('✅ 断言 5 通过: RiskLevelTimeline 正确使用 apiClient 携带 JWT，并支持 moral_leader');
console.log('✅ 断言 6 通过: RiskLevelTimeline 彻底规避 res.data 重复解包，直接消费业务对象');
console.log('\n🎉 所有风险等级历史渲染与带鉴权调用断言全部通过！\n');

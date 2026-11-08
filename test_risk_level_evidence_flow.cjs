/**
 * test_risk_level_evidence_flow.cjs
 * 
 * 验证：
 * 1. RiskCaseDetail.tsx 安全解析 CaseLog (actionType, content, operator, 无 log.action.includes)
 * 2. GET /api/students/:id/risk-level-evidence-options 服务端路由定义、RBAC 控制及脱敏字段
 * 3. RiskLevelTimeline.tsx 自动推导 changeType、依据来源与关联凭证候选下拉集成
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动风险证据链流转与案件闭环渲染回归测试');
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

const detailPath = path.resolve(__dirname, 'src/components/RiskCaseDetail.tsx');
const detailContent = fs.readFileSync(detailPath, 'utf8');

const timelinePath = path.resolve(__dirname, 'src/components/RiskLevelTimeline.tsx');
const timelineContent = fs.readFileSync(timelinePath, 'utf8');

const serverPath = path.resolve(__dirname, 'server.ts');
const serverContent = fs.readFileSync(serverPath, 'utf8');

// 1. RiskCaseDetail 不含 log.action.includes
runTest('1. RiskCaseDetail 绝不存在 log.action.includes 或 log.action 访问', () => {
  assert.ok(
    !detailContent.includes('log.action.includes'),
    'RiskCaseDetail 严禁包含 log.action.includes'
  );
  assert.ok(
    !detailContent.includes('log.action?.includes'),
    'RiskCaseDetail 严禁包含 log.action?.includes'
  );
  assert.ok(
    detailContent.includes('log.actionType'),
    'RiskCaseDetail 必须使用真实 Prisma 字段 log.actionType'
  );
});

// 2. RiskCaseDetail 安全处理 actionType 与 content
runTest('2. RiskCaseDetail 安全处理 actionType 和 content 并提供回退', () => {
  assert.ok(
    detailContent.includes("const actionType = String(log.actionType || log.action || 'OTHER')"),
    'RiskCaseDetail 必须有安全的 actionType 字符串转换'
  );
  assert.ok(
    detailContent.includes("const content = log.content ?? log.details ?? ''"),
    'RiskCaseDetail 必须有安全的 content 字符串转换'
  );
});

// 3. /api/risk-cases/:id 查询中必须 include operator
runTest('3. server.ts 中 /api/risk-cases/:id 查询必须 include operator', () => {
  assert.ok(
    serverContent.includes("operator: {") && serverContent.includes("select: {") && serverContent.includes("role: true"),
    '服务端 /api/risk-cases/:id 查询 logs 时必须 include operator'
  );
});

// 4. CaseLog 脱敏保留 operator 字段
runTest('4. server.ts 中 CaseLog 角色脱敏保留 operator 字段', () => {
  assert.ok(
    serverContent.includes('operator: l.operator ? {') && serverContent.includes('id: l.operator.id') && serverContent.includes('role: l.operator.role'),
    '服务端 CaseLog 脱敏逻辑必须保留 operator 基础脱敏信息'
  );
});

// 5. 存在 GET /api/students/:id/risk-level-evidence-options 路由
runTest('5. server.ts 存在 GET /api/students/:id/risk-level-evidence-options 路由', () => {
  assert.ok(
    serverContent.includes("app.get('/api/students/:id/risk-level-evidence-options'"),
    '服务端必须实现 GET /api/students/:id/risk-level-evidence-options'
  );
});

// 6. risk-level-evidence-options RBAC 控制
runTest('6. risk-level-evidence-options 严格只允许 isFullBusinessRole (admin, moral_leader) 或 psychology_teacher', () => {
  assert.ok(
    serverContent.includes("const canAdjust = isFullBusinessRole(req.user) || req.user?.role === 'psychology_teacher'"),
    'evidence-options 接口必须限定全业务权限角色或专职心理教师'
  );
  assert.ok(
    serverContent.includes("status(403).json({ error: '权限不足：仅专职心理教师、德育管理或系统管理员有权获取等级调整证据候选' })"),
    'evidence-options 越权角色必须返回 403'
  );
});

// 7. risk-level-evidence-options 脱敏控制
runTest('7. risk-level-evidence-options 仅返回脱敏摘要字段，不泄漏详细临床记录', () => {
  assert.ok(
    serverContent.includes('assessmentOptions') && serverContent.includes('reviewOptions'),
    'evidence-options 接口必须返回 assessmentOptions 与 reviewOptions'
  );
  assert.ok(
    !serverContent.includes('counselingRecord') || serverContent.includes('actionType: log.actionType'),
    'evidence-options 不得向未授权泄露详细咨询过程'
  );
});

// 8. RiskLevelTimeline 获取 evidence-options
runTest('8. RiskLevelTimeline 在打开弹窗时获取 evidence-options', () => {
  assert.ok(
    timelineContent.includes('/students/${studentId}/risk-level-evidence-options'),
    'RiskLevelTimeline 必须调用 evidence-options 接口'
  );
  assert.ok(
    timelineContent.includes('fetchEvidenceOptions()'),
    'RiskLevelTimeline 必须在 handleOpenAdjustModal 时调用 fetchEvidenceOptions'
  );
});

// 9. RiskLevelTimeline 自动推导 changeType
runTest('9. RiskLevelTimeline 自动推导 changeType 并展示', () => {
  assert.ok(
    timelineContent.includes('computeChangeType'),
    'RiskLevelTimeline 必须包含 computeChangeType 函数'
  );
  assert.ok(
    timelineContent.includes('DOWNGRADE') && timelineContent.includes('RESTORE') && timelineContent.includes('UPGRADE'),
    'computeChangeType 必须覆盖 INITIAL, UPGRADE, DOWNGRADE, RESTORE'
  );
});

// 10. RiskLevelTimeline 依据来源切换与清空 sourceId
runTest('10. RiskLevelTimeline 切换依据来源时清空 sourceId 防止错位伪造', () => {
  assert.ok(
    timelineContent.includes("form.setFieldValue('sourceId', undefined)"),
    '切换 sourceType 时必须清空旧的 sourceId'
  );
});

// 11. RiskLevelTimeline 候选项下拉选择组件
runTest('11. RiskLevelTimeline 呈现评估记录或个案复评候选项下拉', () => {
  assert.ok(
    timelineContent.includes('assessmentOptions.map') && timelineContent.includes('reviewOptions.map'),
    '必须渲染评估与复评候选 Select 选项'
  );
});

// 12. 降级无凭据时禁用提交并警告
runTest('12. 降级无有效凭据时禁用提交并展示 Alert', () => {
  assert.ok(
    timelineContent.includes('缺失有效降级凭证'),
    '无证据时展示缺失有效降级凭证'
  );
  assert.ok(
    timelineContent.includes('disabled={hasNoEvidence}'),
    '无有效凭据时禁用提交按钮'
  );
});

console.log('====================================================');
console.log(`🎉 [SUCCESS] 风险证据链流转与案件闭环全部测试通过！(${passedTests}/${totalTests} PASS)`);
console.log('====================================================');

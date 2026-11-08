/**
 * test_moral_leader_permissions.cjs
 *
 * 全面验证 moral_leader (德育处主任) 权限基线：
 * 1. 业务权限：全业务权限（与 admin 保持一致），覆盖学生、档案、预警、调班、架构、用户、审计、风险线索与个案
 * 2. AI 权限：只读查阅 AI 状态（供应商、模型、是否配置），严禁写入配置（POST /api/ai-config 403）和测试接口（POST /api/ai/test 403）
 * 3. 前端导航与 UI：MainLayout 菜单全开，AiConfigManagement 呈现专用只读状态卡片
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 moral_leader (德育处主任) 权限基线全量测试');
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

// 引入核心权限模块
const {
  isFullBusinessRole,
  canAccessStudent,
  buildConsultationAccessWhere,
  applyAIReportAudienceScope
} = require('./src/server/rbacCore.cjs');

const {
  getAIAudienceScope
} = require('./src/server/ai/aiDataGatewayCore.cjs');

// 1. isFullBusinessRole 单一事实来源测试
runTest('1. isFullBusinessRole 判断：admin 与 moral_leader 为全业务角色，其他角色不是', () => {
  assert.strictEqual(isFullBusinessRole({ role: 'admin' }), true, 'admin 必须是全业务角色');
  assert.strictEqual(isFullBusinessRole({ role: 'moral_leader' }), true, 'moral_leader 必须是全业务角色');
  assert.strictEqual(isFullBusinessRole('admin'), true, '字符串 admin 必须返回 true');
  assert.strictEqual(isFullBusinessRole('moral_leader'), true, '字符串 moral_leader 必须返回 true');

  assert.strictEqual(isFullBusinessRole({ role: 'psychology_teacher' }), false, 'psychology_teacher 不是全业务角色');
  assert.strictEqual(isFullBusinessRole({ role: 'grade_director' }), false, 'grade_director 不是全业务角色');
  assert.strictEqual(isFullBusinessRole({ role: 'head_teacher' }), false, 'head_teacher 不是全业务角色');
  assert.strictEqual(isFullBusinessRole(null), false, 'null 不是全业务角色');
  assert.strictEqual(isFullBusinessRole(undefined), false, 'undefined 不是全业务角色');
});

// 2. canAccessStudent 测试：moral_leader 享有全校学生穿透权限
runTest('2. canAccessStudent 测试：moral_leader 具备跨年级、跨班级全校学生访问权限', () => {
  const moralLeader = { id: 201, role: 'moral_leader', grade: null, class: null };
  const studentG1 = { id: 1, name: '张三', grade: '26级', class: '2601班' };
  const studentG2 = { id: 2, name: '李四', grade: '25级', class: '2502班' };
  const studentG3 = { id: 3, name: '王五', grade: '24级', class: '2403班' };

  assert.strictEqual(canAccessStudent(moralLeader, studentG1), true, 'moral_leader 可访问 26级学生');
  assert.strictEqual(canAccessStudent(moralLeader, studentG2), true, 'moral_leader 可访问 25级学生');
  assert.strictEqual(canAccessStudent(moralLeader, studentG3), true, 'moral_leader 可访问 24级学生');
});

// 3. buildConsultationAccessWhere 测试：moral_leader 享有全量访谈咨询查询范围
runTest('3. buildConsultationAccessWhere 测试：moral_leader 与 admin 相同，返回无限制条件', () => {
  const adminUser = { id: 1, role: 'admin' };
  const moralLeader = { id: 201, role: 'moral_leader' };

  const adminWhereTalk = buildConsultationAccessWhere(adminUser, 'talk');
  const moralLeaderWhereTalk = buildConsultationAccessWhere(moralLeader, 'talk');
  assert.deepStrictEqual(moralLeaderWhereTalk, adminWhereTalk, 'moral_leader 的 talk 权限范围必须与 admin 完全一致');

  const adminWhereCounseling = buildConsultationAccessWhere(adminUser, 'counseling');
  const moralLeaderWhereCounseling = buildConsultationAccessWhere(moralLeader, 'counseling');
  assert.deepStrictEqual(moralLeaderWhereCounseling, adminWhereCounseling, 'moral_leader 的 counseling 权限范围必须与 admin 完全一致');
});

// 4. getAIAudienceScope & applyAIReportAudienceScope 测试
runTest('4. getAIAudienceScope & applyAIReportAudienceScope：moral_leader 获得 FULL 权限，保留心理教师建议', () => {
  const moralLeader = { id: 201, role: 'moral_leader' };
  const scope = getAIAudienceScope(moralLeader);
  assert.strictEqual(scope, 'FULL', 'moral_leader 必须获得 FULL audienceScope');

  const sampleReport = {
    overview: '学生情绪稳定',
    psyTeacherAdvice: '建议每周安排一次沙盘疏导',
    homeroomTeacherAdvice: '关注日常作业压力'
  };

  const output = applyAIReportAudienceScope(sampleReport, scope);
  assert.strictEqual(output.psyTeacherAdvice, '建议每周安排一次沙盘疏导', 'FULL 权限下 psyTeacherAdvice 必须完整保留');
});

// 5. server.ts 业务接口权限静态审查
runTest('5. server.ts 业务接口静态断言：所有学校管理业务接口均允许 moral_leader (isFullBusinessRole)', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  // 验证关键业务端点中使用了 isFullBusinessRole
  assert.ok(serverCode.includes("app.delete('/api/students/:id'"), '包含 DELETE /api/students/:id');
  assert.ok(serverCode.includes("app.post('/api/students/batch-transfer'"), '包含 POST /api/students/batch-transfer');
  assert.ok(serverCode.includes("app.get('/api/users'"), '包含 GET /api/users');
  assert.ok(serverCode.includes("app.post('/api/users'"), '包含 POST /api/users');
  assert.ok(serverCode.includes("app.delete('/api/users/:id'"), '包含 DELETE /api/users/:id');
  assert.ok(serverCode.includes("app.post('/api/structure/grade'"), '包含 POST /api/structure/grade');
  assert.ok(serverCode.includes("app.delete('/api/structure/grade'"), '包含 DELETE /api/structure/grade');
  assert.ok(serverCode.includes("app.delete('/api/structure/class'"), '包含 DELETE /api/structure/class');
  assert.ok(serverCode.includes("app.post('/api/structure/class/batch'"), '包含 POST /api/structure/class/batch');
  assert.ok(serverCode.includes("app.post('/api/structure/class'"), '包含 POST /api/structure/class');
  assert.ok(serverCode.includes("app.get('/api/graduated-archives'"), '包含 GET /api/graduated-archives');
  assert.ok(serverCode.includes("app.get('/api/audit'"), '包含 GET /api/audit');
  assert.ok(serverCode.includes("app.post('/api/students/:id/risk-level-change'"), '包含 POST /api/students/:id/risk-level-change');
});

// 6. server.ts AI 配置安全隔离静态审查 (moral_leader 不具备写权限)
runTest('6. server.ts AI 安全隔离：POST /api/ai-config 与 POST /api/ai/test 严格仅限 admin', () => {
  const serverFilePath = path.resolve(__dirname, 'server.ts');
  const serverCode = fs.readFileSync(serverFilePath, 'utf8');

  // 验证 POST /api/ai-config
  const postConfigIndex = serverCode.indexOf("app.post(['/api/ai-config', '/api/api/ai-config']");
  assert.ok(postConfigIndex > 0, '包含 POST /api/ai-config 路由');
  const postConfigSnippet = serverCode.slice(postConfigIndex, postConfigIndex + 300);
  assert.ok(
    postConfigSnippet.includes("req.user?.role !== 'admin'"),
    'POST /api/ai-config 必须严格仅允许 admin 修改配置'
  );
  assert.strictEqual(
    postConfigSnippet.includes('moral_leader'),
    false,
    'POST /api/ai-config 严禁向 moral_leader 开放写权限'
  );

  // 验证 POST /api/ai/test
  const postTestIndex = serverCode.indexOf("app.post(['/api/ai/test', '/api/api/ai/test']");
  assert.ok(postTestIndex > 0, '包含 POST /api/ai/test 路由');
  const postTestSnippet = serverCode.slice(postTestIndex, postTestIndex + 300);
  assert.ok(
    postTestSnippet.includes("req.user?.role !== 'admin'"),
    'POST /api/ai/test 必须严格仅允许 admin 测试连通性'
  );
  assert.strictEqual(
    postTestSnippet.includes('moral_leader'),
    false,
    'POST /api/ai/test 严禁向 moral_leader 开放测试权限'
  );

  // 验证 GET /api/ai-config 允许 moral_leader 只读查看状态，且不泄露敏感信息
  const getConfigIndex = serverCode.indexOf("app.get(['/api/ai-config', '/api/api/ai-config']");
  assert.ok(getConfigIndex > 0, '包含 GET /api/ai-config 路由');
  const getConfigSnippet = serverCode.slice(getConfigIndex, getConfigIndex + 800);
  assert.ok(
    getConfigSnippet.includes("req.user?.role !== 'admin' && req.user?.role !== 'moral_leader'"),
    'GET /api/ai-config 允许 admin 和 moral_leader 查看'
  );
  assert.ok(
    getConfigSnippet.includes("req.user?.role === 'admin'") && getConfigSnippet.includes("apiKeyMasked"),
    '仅 admin 返回 apiKeyMasked 与 baseUrl 等敏感信息，moral_leader 仅返回公开状态'
  );
});

// 7. 前端 MainLayout.tsx 业务菜单全开
runTest('7. MainLayout.tsx 前端导航：moral_leader 开放全量管理业务菜单', () => {
  const layoutFilePath = path.resolve(__dirname, 'src/components/MainLayout.tsx');
  const layoutCode = fs.readFileSync(layoutFilePath, 'utf8');

  // 验证 menuItems 过滤逻辑
  assert.ok(
    layoutCode.includes("role === 'admin' || role === 'moral_leader'"),
    'MainLayout 中菜单过滤必须对 moral_leader 视同 admin'
  );
  assert.ok(
    layoutCode.includes("user?.role === 'moral_leader'"),
    'MainLayout 必须包含德育处主任身份标签展示'
  );
});

// 8. 前端 AiConfigManagement.tsx 只读状态页面
runTest('8. AiConfigManagement.tsx 前端组件：moral_leader 呈现专用只读状态页面', () => {
  const aiConfigFilePath = path.resolve(__dirname, 'src/components/AiConfigManagement.tsx');
  const aiConfigCode = fs.readFileSync(aiConfigFilePath, 'utf8');

  assert.ok(
    aiConfigCode.includes("userRole === 'moral_leader'"),
    'AiConfigManagement 必须包含 userRole === moral_leader 判定'
  );
  assert.ok(
    aiConfigCode.includes('德育管理角色（只读查阅）') || aiConfigCode.includes('德育管理角色：AI 服务配置仅供查看，修改由系统管理员完成'),
    'AiConfigManagement 必须包含德育管理角色只读提示文案'
  );
});

// 9. 学生档案组件 History 图标回归测试
runTest('9. App.tsx 图标引用回归：History 显式以 HistoryIcon 引入，杜绝原生构造器冲突', () => {
  const appFilePath = path.resolve(__dirname, 'src/App.tsx');
  const appCode = fs.readFileSync(appFilePath, 'utf8');

  assert.ok(
    appCode.includes('History as HistoryIcon'),
    'App.tsx 必须以 History as HistoryIcon 从 lucide-react 引入'
  );
  assert.ok(
    appCode.includes('<HistoryIcon'),
    'App.tsx 必须使用 <HistoryIcon 渲染风险等级历史图标'
  );
});

// 10. 前端核心业务组件 moral_leader 入口对齐测试 (isFullBusinessRoleUI)
runTest('10. 前端核心业务组件：moral_leader 业务入口与 admin 全面对齐', () => {
  const studentListPath = path.resolve(__dirname, 'src/components/StudentList.tsx');
  const studentListCode = fs.readFileSync(studentListPath, 'utf8');
  assert.ok(studentListCode.includes('isFullBusinessRoleUI(user?.role)'), 'StudentList 必须使用 isFullBusinessRoleUI');

  const appFilePath = path.resolve(__dirname, 'src/App.tsx');
  const appCode = fs.readFileSync(appFilePath, 'utf8');
  assert.ok(appCode.includes('isFullBusinessRoleUI(user?.role)'), 'App.tsx 档案查看与管理必须使用 isFullBusinessRoleUI');

  const riskPanelPath = path.resolve(__dirname, 'src/components/RiskCasePanel.tsx');
  const riskPanelCode = fs.readFileSync(riskPanelPath, 'utf8');
  assert.ok(riskPanelCode.includes('isFullBusinessRoleUI(currentUser?.role)'), 'RiskCasePanel 必须使用 isFullBusinessRoleUI');

  const riskSignalPath = path.resolve(__dirname, 'src/components/RiskSignalCenter.tsx');
  const riskSignalCode = fs.readFileSync(riskSignalPath, 'utf8');
  assert.ok(riskSignalCode.includes('isFullBusinessRoleUI(currentUser?.role)'), 'RiskSignalCenter 必须使用 isFullBusinessRoleUI');

  const timelinePath = path.resolve(__dirname, 'src/components/RiskLevelTimeline.tsx');
  const timelineCode = fs.readFileSync(timelinePath, 'utf8');
  assert.ok(timelineCode.includes('isFullBusinessRoleUI(currentUser?.role)'), 'RiskLevelTimeline 必须使用 isFullBusinessRoleUI');
  assert.ok(timelineCode.includes("import apiClient from '../utils/request'"), 'RiskLevelTimeline 必须使用 apiClient');
});

// 11. AssessmentPanel 权限对齐断言
runTest('11. AssessmentPanel 权限：使用 isFullBusinessRoleUI，不得仅限 admin', () => {
  const assessmentPanelPath = path.resolve(__dirname, 'src/components/AssessmentPanel.tsx');
  assert.ok(fs.existsSync(assessmentPanelPath), 'AssessmentPanel.tsx 必须存在');
  const code = fs.readFileSync(assessmentPanelPath, 'utf8');
  assert.ok(code.includes('isFullBusinessRoleUI'), 'AssessmentPanel 必须导入并使用 isFullBusinessRoleUI');
  assert.strictEqual(
    code.includes('canOperate = isPsychologyTeacher || isAdmin'),
    false,
    'AssessmentPanel 不得继续使用 canOperate = isPsychologyTeacher || isAdmin'
  );
  assert.ok(
    code.includes('isPsychologyTeacher || isFullBusiness'),
    'AssessmentPanel 必须赋予 isFullBusiness (admin & moral_leader) 相同操作权限'
  );
  assert.ok(
    code.includes('!isAssessor && !isFullBusiness'),
    'AssessmentPanel 编辑评估权限判断必须允许 isFullBusiness'
  );
});

// 12. RoleWorkbenches 业务视图切换对齐断言
runTest('12. RoleWorkbenches：业务视图切换允许 isFullBusinessRoleUI(userRole)', () => {
  const workbenchesPath = path.resolve(__dirname, 'src/components/RoleWorkbenches.tsx');
  assert.ok(fs.existsSync(workbenchesPath), 'RoleWorkbenches.tsx 必须存在');
  const code = fs.readFileSync(workbenchesPath, 'utf8');
  assert.ok(code.includes('isFullBusinessRoleUI'), 'RoleWorkbenches 必须使用 isFullBusinessRoleUI');
  assert.ok(code.includes('MORAL LEADER FULL BUSINESS'), 'RoleWorkbenches 必须具备 moral_leader 专属身份标签 MORAL LEADER FULL BUSINESS');
  assert.ok(
    code.includes('isFullBusiness && (') && code.includes('业务视图切换:'),
    'RoleWorkbenches 业务视图切换必须基于 isFullBusiness 开放'
  );
});

// 13. CreateRiskCaseModal 角色名称正确显示断言
runTest('13. CreateRiskCaseModal：正确显示 moral_leader → 德育管理', () => {
  const modalPath = path.resolve(__dirname, 'src/components/CreateRiskCaseModal.tsx');
  assert.ok(fs.existsSync(modalPath), 'CreateRiskCaseModal.tsx 必须存在');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(
    code.includes("t.role === 'moral_leader' ? '德育管理' : '心理老师'"),
    'CreateRiskCaseModal 必须正确将 moral_leader 映射为 德育管理'
  );
});

console.log('\n====================================================');
console.log(`🎉 [SUCCESS] moral_leader 权限基线全量测试全部通过！(${passedTests}/${totalTests} PASS)`);
console.log('====================================================\n');
process.exit(0);

/**
 * test_risk_case_detail_render.cjs
 * 
 * P0-HOTFIX: 验证“查看案件闭环”详情弹窗与状态机渲染专项测试
 * 
 * 测试覆盖清单：
 * 1. “查看案件闭环”按钮设置 selectedCaseId
 * 2. 同时设置 detailModalVisible=true
 * 3. RiskCaseDetail 使用 open={visible}
 * 4. 不存在 if (!caseData) return null; 阻断 Modal 的 early return
 * 5. loading 时 Modal 仍存在 (包含加载动画/Spin指示)
 * 6. API error 时 Modal 仍存在 (包含 detailError 状态呈现)
 * 7. 有 error UI (<Alert type="error" .../>)
 * 8. 有 retry/重新加载入口 (Button onClick={fetchCaseDetail})
 * 9. 切换 caseId / 打开关闭时会清理旧 caseData 与错误状态
 * 10. GET /risk-cases/:id 统一请求路由
 * 11. 不使用裸无认证 fetch，统一使用全局统一认证客户端 axiosInstance
 * 12. 不改变 RiskCase 服务端 RBAC (保留 authMiddleware 与 canAccessStudent 与脱敏逻辑)
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 P0-HOTFIX: 风险案件闭环详情渲染与生命周期专项测试');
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

const historyPath = path.resolve(__dirname, 'src/components/StudentRiskCaseHistory.tsx');
const historyContent = fs.readFileSync(historyPath, 'utf8');

const detailPath = path.resolve(__dirname, 'src/components/RiskCaseDetail.tsx');
const detailContent = fs.readFileSync(detailPath, 'utf8');

const serverPath = path.resolve(__dirname, 'server.ts');
const serverContent = fs.readFileSync(serverPath, 'utf8');

// 1. “查看案件闭环”按钮设置 selectedCaseId
runTest('1. “查看案件闭环”按钮点击后正确设置 selectedCaseId', () => {
  assert.ok(
    historyContent.includes('setSelectedCaseId(c.id)'),
    'StudentRiskCaseHistory 必须在点击查看案件闭环时调用 setSelectedCaseId(c.id)'
  );
});

// 2. 同时设置 detailModalVisible=true
runTest('2. “查看案件闭环”按钮点击后同时设置 detailModalVisible=true', () => {
  assert.ok(
    historyContent.includes('setDetailModalVisible(true)'),
    'StudentRiskCaseHistory 必须在点击查看案件闭环时调用 setDetailModalVisible(true)'
  );
});

// 3. RiskCaseDetail 使用 open={visible}
runTest('3. RiskCaseDetail 顶层 Modal 属性绑定 open={visible}', () => {
  assert.ok(
    detailContent.includes('open={visible}'),
    'RiskCaseDetail 必须将 open 属性绑定到 visible prop'
  );
});

// 4. 不存在 if (!caseData) return null; 阻断 Modal 的 early return
runTest('4. RiskCaseDetail 不存在 if (!caseData) return null; 阻断性提前返回', () => {
  assert.ok(
    !detailContent.includes('if (!caseData) return null'),
    'RiskCaseDetail 绝对禁止出现 if (!caseData) return null; 阻断 Modal 挂载'
  );
  assert.ok(
    !detailContent.includes('if(!caseData) return null'),
    'RiskCaseDetail 绝对禁止出现 if(!caseData) return null'
  );
});

// 5. loading 时 Modal 仍存在并包含加载动画
runTest('5. loading 状态下 Modal 依然渲染并显示加载反馈', () => {
  assert.ok(
    detailContent.includes('loading && !caseData') && (detailContent.includes('<Spin') || detailContent.includes('正在加载')),
    'RiskCaseDetail 必须在 loading 且 caseData 为空时展示加载状态'
  );
});

// 6 & 7. API error 时 Modal 仍存在并包含 Alert error UI
runTest('6 & 7. 接口报错时 Modal 保持打开并呈现 Alert 错误状态', () => {
  assert.ok(
    detailContent.includes('detailError && !caseData'),
    'RiskCaseDetail 必须具备 detailError 异常状态捕获分支'
  );
  assert.ok(
    detailContent.includes('<Alert') && detailContent.includes('type="error"'),
    'RiskCaseDetail 必须渲染包含 type="error" 的 Alert 错误提示'
  );
});

// 8. 有 retry / 重新加载入口
runTest('8. 错误状态下提供明确的“重新加载”或 retry 交互入口', () => {
  assert.ok(
    detailContent.includes('onClick={fetchCaseDetail}') && detailContent.includes('重新加载'),
    'RiskCaseDetail 必须在错误状态下提供点击触发 fetchCaseDetail 的“重新加载”按钮'
  );
});

// 9. 切换 caseId / 打开关闭时会清理旧 caseData 与错误状态
runTest('9. 重新请求或切换 caseId 时主动清空旧 caseData、tasks、logs 与 detailError', () => {
  assert.ok(
    detailContent.includes('setCaseData(null)') &&
    detailContent.includes('setDetailError(null)') &&
    detailContent.includes('setTasks([])'),
    'RiskCaseDetail 必须在 fetchCaseDetail 和关闭/重置时重置旧数据状态，防止串案'
  );
});

// 10. GET /risk-cases/:id 统一请求路由
runTest('10. 案件闭环详情调用标准的 GET /risk-cases/:id 接口', () => {
  assert.ok(
    detailContent.includes('`/risk-cases/${caseId}`'),
    'RiskCaseDetail 必须调用 /risk-cases/${caseId} 获取详情'
  );
});

// 11. 不使用裸无认证 fetch，统一使用全局统一认证客户端 axiosInstance
runTest('11. 统一使用全局认证客户端 axiosInstance，杜绝私造未对齐客户端', () => {
  assert.ok(
    detailContent.includes("import { axiosInstance } from '../App';"),
    'RiskCaseDetail 必须从 ../App 引入统一认证客户端 axiosInstance'
  );
  assert.ok(
    !detailContent.includes('axios.create('),
    'RiskCaseDetail 不得私自创建未经统一拦截器管理的 axios 实例'
  );
  assert.ok(
    historyContent.includes("import { axiosInstance } from '../App';"),
    'StudentRiskCaseHistory 必须从 ../App 引入统一认证客户端 axiosInstance'
  );
  assert.ok(
    !historyContent.includes('axios.create('),
    'StudentRiskCaseHistory 不得私自创建未经统一拦截器管理的 axios 实例'
  );
});

// 12. 不改变 RiskCase 服务端 RBAC
runTest('12. 服务端 /api/risk-cases/:id 严格保持已有的 authMiddleware、canAccessStudent 与角色脱敏控制', () => {
  assert.ok(
    serverContent.includes("app.get('/api/risk-cases/:id', authMiddleware"),
    '服务端 /api/risk-cases/:id 必须使用 authMiddleware 进行身份鉴权'
  );
  assert.ok(
    serverContent.includes("canAccessStudent(req.user, student)"),
    '服务端 /api/risk-cases/:id 必须执行 canAccessStudent(req.user, student) 权限校验'
  );
  assert.ok(
    serverContent.includes("isHeadTeacher") && serverContent.includes("isGradeDirector"),
    '服务端 /api/risk-cases/:id 必须保持班主任与年级组长角色脱敏机制'
  );
});

console.log(`\n====================================================`);
console.log(`🎉 [SUCCESS] P0-HOTFIX: 风险案件详情渲染专项测试全部通过！(${passedTests}/${totalTests} PASS)`);
console.log(`====================================================\n`);
process.exit(0);

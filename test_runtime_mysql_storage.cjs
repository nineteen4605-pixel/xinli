/**
 * test_runtime_mysql_storage.cjs
 * 
 * Stage 3.3-FINAL-R2: 运行时业务数据统一存储 MySQL 专项审计测试
 * 
 * 核心验证内容：
 * 1. 根目录无运行时业务 JSON 读写与落地校验
 * 2. Prisma Schema 模型结构合规性校验 (AiConfig, ObservationRecord, ObservationFollowUp, AiAnalysisRecord)
 * 3. AiConfig 表敏感数据 AES-256-GCM 密文存储与掩码函数 (maskApiKey)
 * 4. Student.observationLogs 旧列只读审计：严禁业务代码对其进行写入操作
 * 5. 前端代码无敏感 Key 本地 LocalStorage 存储审查
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { maskApiKey } = require('./src/server/ai/aiSecretManagerCore.cjs');

console.log('====================================================');
console.log('🧪 启动 Stage 3.3-FINAL-R2: 运行时数据统一存储 MySQL 专项测试');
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
// 测试 1: 审查 server.ts 源码中禁止向根目录 JSON 写入运行时数据
// ----------------------------------------------------
runTest('服务端源码 (server.ts) 严禁向根目录写入 ai_config.json 或 observations.json', () => {
  const serverCode = fs.readFileSync(path.resolve(__dirname, 'server.ts'), 'utf-8');
  
  // 检查是否包含 writeFileSync / writeFile 到 ai_config.json
  const hasAiConfigWrite = /writeFileSync\s*\(\s*[^)]*ai_config\.json/i.test(serverCode);
  assert.strictEqual(hasAiConfigWrite, false, 'server.ts 中绝不允许 writeFileSync 到 ai_config.json');

  const hasObservationsWrite = /writeFileSync\s*\(\s*[^)]*observations\.json/i.test(serverCode);
  assert.strictEqual(hasObservationsWrite, false, 'server.ts 中绝不允许 writeFileSync 到 observations.json');
  
  // 检查是否使用数据库持久化 AI 配置
  assert.ok(serverCode.includes('loadAIConfigFromDatabase'), 'server.ts 必须从数据库加载 AI 配置');
  assert.ok(serverCode.includes('saveAIConfigToDatabase'), 'server.ts 必须将 AI 配置保存至数据库');
  assert.ok(serverCode.includes('prisma.aiAnalysisRecord'), 'server.ts 必须使用 prisma.aiAnalysisRecord 进行报告持久化');
});

// ----------------------------------------------------
// 测试 2: 审查前端源码杜绝向 LocalStorage 写入 ai_config
// ----------------------------------------------------
runTest('前端核心组件严禁在 localStorage 中保存 ai_config 或 apiKey', () => {
  const aiConfigComp = fs.readFileSync(path.resolve(__dirname, 'src/components/AiConfigManagement.tsx'), 'utf-8');
  assert.strictEqual(aiConfigComp.includes("localStorage.setItem('ai_config'"), false, 'AiConfigManagement 严禁使用 localStorage.setItem 保存配置');
  assert.strictEqual(aiConfigComp.includes("localStorage.getItem('ai_config'"), false, 'AiConfigManagement 严禁使用 localStorage.getItem 读取配置');

  const aiCardComp = fs.readFileSync(path.resolve(__dirname, 'src/components/AIInterpretationCard.tsx'), 'utf-8');
  assert.strictEqual(aiCardComp.includes("localStorage.getItem('ai_config'"), false, 'AIInterpretationCard 严禁读取 localStorage 中的 ai_config');
});

// ----------------------------------------------------
// 测试 3: Prisma Schema 中 AiConfig 表结构安全合规
// ----------------------------------------------------
runTest('Prisma Schema 中 AiConfig 模型结构合规且仅保存加密密文', () => {
  const schemaPath = path.resolve(__dirname, 'prisma/schema.prisma');
  const schemaContent = fs.readFileSync(schemaPath, 'utf-8');

  // 提取 model AiConfig
  const modelMatch = schemaContent.match(/model\s+AiConfig\s+{([^}]+)}/);
  assert.ok(modelMatch, 'prisma/schema.prisma 中必须存在 model AiConfig');
  const modelBody = modelMatch[1];

  assert.ok(modelBody.includes('provider'), '必须包含 provider');
  assert.ok(modelBody.includes('selectedModel'), '必须包含 selectedModel');
  assert.ok(modelBody.includes('baseUrl'), '必须包含 baseUrl');
  assert.ok(modelBody.includes('apiKeyCiphertext'), '必须包含 apiKeyCiphertext 密文字段');
  assert.ok(modelBody.includes('apiKeyIv'), '必须包含 apiKeyIv 初始向量');
  assert.ok(modelBody.includes('apiKeyAuthTag'), '必须包含 apiKeyAuthTag GCM认证标签');
  assert.strictEqual(modelBody.includes('apiKey String'), false, '严禁在数据库中定义明文 apiKey 字符串字段');
});

// ----------------------------------------------------
// 测试 4: Prisma Schema 中 ObservationRecord 与 ObservationFollowUp 合规
// ----------------------------------------------------
runTest('Prisma Schema 中日常观察与跟进记录必须为独立关系模型', () => {
  const schemaPath = path.resolve(__dirname, 'prisma/schema.prisma');
  const schemaContent = fs.readFileSync(schemaPath, 'utf-8');

  assert.ok(/model\s+ObservationRecord\s+{/.test(schemaContent), '必须定义 model ObservationRecord');
  assert.ok(/model\s+ObservationFollowUp\s+{/.test(schemaContent), '必须定义 model ObservationFollowUp');
});

// ----------------------------------------------------
// 测试 5: Student.observationLogs 只读审查 (严禁业务代码更新此字段)
// ----------------------------------------------------
runTest('业务代码禁止对 Student.observationLogs 进行新数据写入 (Legacy Read-Only)', () => {
  const serverCode = fs.readFileSync(path.resolve(__dirname, 'server.ts'), 'utf-8');
  
  // 检查是否存在 prisma.student.update ... observationLogs: 或 prisma.student.create ... observationLogs:
  const updatesObservationLogs = /prisma\.student\.(update|create)[^{]*\{[^}]*data:\s*\{[^}]*observationLogs/i.test(serverCode);
  assert.strictEqual(updatesObservationLogs, false, '严禁在业务逻辑中向 Student.observationLogs 写入新数据');
});

// ----------------------------------------------------
// 测试 6: maskApiKey 掩码脱敏函数合规性验证
// ----------------------------------------------------
runTest('maskApiKey 掩码脱敏函数准确隐藏中间敏感字符，防止明文泄露', () => {
  const key1 = 'sk-abcdef1234567890uvwxyz';
  const masked1 = maskApiKey(key1);
  assert.ok(masked1.startsWith('sk-'), '保留前缀');
  assert.ok(masked1.endsWith('wxyz'), '保留尾部');
  assert.ok(masked1.includes('*'), '中间必须带星号掩码');
  assert.strictEqual(masked1.includes('1234567890'), false, '不得泄漏中间密钥');

  // 短 key 兜底
  const key2 = 'shortkey';
  const masked2 = maskApiKey(key2);
  assert.ok(masked2.includes('*'));

  // 空 key 安全返回
  assert.strictEqual(maskApiKey(''), '');
  assert.strictEqual(maskApiKey(null), '');
  assert.strictEqual(maskApiKey(undefined), '');
});

// ----------------------------------------------------
// 测试 7 (R2-B1 A & B): 根目录不存在 observations.json 与 ai_config.json
// ----------------------------------------------------
runTest('R2-B1 A & B: 项目根目录下物理禁止存在 observations.json 与 ai_config.json', () => {
  const obsPath = path.resolve(__dirname, 'observations.json');
  const aiConfigPath = path.resolve(__dirname, 'ai_config.json');

  assert.strictEqual(fs.existsSync(obsPath), false, '项目根目录严禁存在 observations.json 运行时文件');
  assert.strictEqual(fs.existsSync(aiConfigPath), false, '项目根目录严禁存在 ai_config.json 运行时文件');
});

// ----------------------------------------------------
// 测试 8 (R2-B1 C & D): QuickReportForm.tsx 不存在 local_student_observations 与 localStorage.setItem
// ----------------------------------------------------
runTest('R2-B1 C & D: QuickReportForm.tsx 彻底移除 local_student_observations 与 localStorage.setItem', () => {
  const quickReportPath = path.resolve(__dirname, 'src/components/QuickReportForm.tsx');
  assert.ok(fs.existsSync(quickReportPath), 'src/components/QuickReportForm.tsx 文件必须存在');
  const formCode = fs.readFileSync(quickReportPath, 'utf-8');

  assert.strictEqual(
    formCode.includes('local_student_observations'),
    false,
    'QuickReportForm.tsx 必须彻底删除 local_student_observations'
  );
  assert.strictEqual(
    formCode.includes('localStorage.setItem'),
    false,
    'QuickReportForm.tsx 严禁存在业务数据 localStorage.setItem'
  );
});

// ----------------------------------------------------
// 测试 9 (R2-B1 E): QuickReport 提交 studentId 必须使用数据库主键 selectedStudent.id
// ----------------------------------------------------
runTest('R2-B1 E: QuickReportForm 提交 studentId 必须来自 selectedStudent.id，禁止学号主键混用', () => {
  const quickReportPath = path.resolve(__dirname, 'src/components/QuickReportForm.tsx');
  const formCode = fs.readFileSync(quickReportPath, 'utf-8');

  // 必须使用 studentId: selectedStudent.id
  assert.ok(
    formCode.includes('studentId: selectedStudent.id'),
    'QuickReport 提交 payload 必须包含 studentId: selectedStudent.id'
  );

  // 严禁 studentId = selectedStudent.studentNumber || selectedStudent.id
  const hasMixedIdPattern = /studentId:\s*selectedStudent\??\.studentNumber\s*\|\|\s*/.test(formCode);
  assert.strictEqual(hasMixedIdPattern, false, '严禁出现 studentId = selectedStudent.studentNumber || selectedStudent.id 混用');
});

// ----------------------------------------------------
// 测试 10 (R2-B1 F): API 失败分支不得误报成功、不得清空表单、不得调用 onSuccess
// ----------------------------------------------------
runTest('R2-B1 F: QuickReportForm API 失败分支严禁提示成功、严禁清空字段、严禁调用 onSuccess', () => {
  const quickReportPath = path.resolve(__dirname, 'src/components/QuickReportForm.tsx');
  const formCode = fs.readFileSync(quickReportPath, 'utf-8');

  // 定位 handleSubmit 函数
  const handleSubmitIndex = formCode.indexOf('const handleSubmit = async () =>');
  assert.ok(handleSubmitIndex > 0, '必须包含 handleSubmit 函数');
  const submitBlock = formCode.slice(handleSubmitIndex, handleSubmitIndex + 3000);

  // 检查 catch 分支
  const catchIndex = submitBlock.indexOf('catch (err)');
  assert.ok(catchIndex > 0, 'handleSubmit 必须包含 catch (err) 错误捕获分支');
  const finallyIndex = submitBlock.indexOf('finally', catchIndex);
  assert.ok(finallyIndex > catchIndex, 'handleSubmit 必须包含 finally 块');

  const catchBlock = submitBlock.slice(catchIndex, finallyIndex);

  // 1. catch 块必须提示具体的错误文案
  assert.ok(
    catchBlock.includes("message.error('日常观察提交失败，数据尚未保存，请检查网络后重试')") ||
    catchBlock.includes('日常观察提交失败，数据尚未保存，请检查网络后重试'),
    'catch 块必须提示: 日常观察提交失败，数据尚未保存，请检查网络后重试'
  );

  // 2. catch 块严禁 message.success
  assert.strictEqual(catchBlock.includes('message.success'), false, 'catch 块严禁调用 message.success');

  // 3. catch 块严禁调用 onSuccess
  assert.strictEqual(catchBlock.includes('onSuccess'), false, 'catch 块严禁调用 onSuccess');

  // 4. catch 块严禁重置字段
  assert.strictEqual(catchBlock.includes('setSelectedTags'), false, 'catch 块严禁重置 tags');
  assert.strictEqual(catchBlock.includes('setRemark'), false, 'catch 块严禁重置 remark');
  assert.strictEqual(catchBlock.includes('resetFields'), false, 'catch 块严禁调用 resetFields');
});

// ----------------------------------------------------
// 测试 11 (R2-B1 G): server.ts 正式 observation route 不得出现 observations.json 与 fs 运行时写操作
// ----------------------------------------------------
runTest('R2-B1 G: server.ts observation 路由只操作 Prisma MySQL 模型，严禁写入 observations.json 或调用 fs', () => {
  const serverCode = fs.readFileSync(path.resolve(__dirname, 'server.ts'), 'utf-8');

  // 定位 observation 路由
  const postObsIndex = serverCode.indexOf("app.post(['/api/observations'");
  const getObsIndex = serverCode.indexOf("app.get(['/api/observations'");
  const postStudentObsIndex = serverCode.indexOf("app.post('/api/students/:id/observations'");
  const putStudentObsIndex = serverCode.indexOf("app.put('/api/students/:id/observations/:logId'");

  assert.ok(postObsIndex > 0, '必须包含 POST /api/observations 路由');
  assert.ok(getObsIndex > 0, '必须包含 GET /api/observations 路由');
  assert.ok(postStudentObsIndex > 0, '必须包含 POST /api/students/:id/observations 路由');
  assert.ok(putStudentObsIndex > 0, '必须包含 PUT /api/students/:id/observations/:logId 路由');

  // 截取 observation 业务代码段
  const obsBlock = serverCode.slice(postStudentObsIndex, getObsIndex + 2500);

  assert.strictEqual(obsBlock.includes('observations.json'), false, '正式 observation 路由中严禁出现 observations.json');
  assert.strictEqual(obsBlock.includes('fs.writeFile'), false, '正式 observation 路由严禁调用 fs.writeFile');
  assert.strictEqual(obsBlock.includes('fs.writeFileSync'), false, '正式 observation 路由严禁调用 fs.writeFileSync');
  assert.strictEqual(obsBlock.includes('fs.appendFile'), false, '正式 observation 路由严禁调用 fs.appendFile');

  // 验证只写 MySQL 模型
  assert.ok(obsBlock.includes('prisma.observationRecord.create'), '必须使用 prisma.observationRecord.create 写入 MySQL');
  assert.ok(obsBlock.includes('prisma.observationFollowUp.create'), '必须使用 prisma.observationFollowUp.create 写入 MySQL');
});

// ----------------------------------------------------
// 测试 12 (Stage 3.3-FINAL-R2-B1-FIX): POST /api/observations 的 studentId 服务端契约必须严格使用 MySQL Student.id
// ----------------------------------------------------
runTest('R2-B1-FIX: POST /api/observations 严格使用 MySQL Student.id 且无任何 fallback 与孤儿记录', () => {
  const serverCode = fs.readFileSync(path.resolve(__dirname, 'server.ts'), 'utf-8');

  // 定位 POST /api/observations 路由
  const postObsIndex = serverCode.indexOf("app.post(['/api/observations'");
  assert.ok(postObsIndex > 0, 'server.ts 必须包含 POST /api/observations 路由');
  const nextRouteIndex = serverCode.indexOf("app.get(['/api/observations'", postObsIndex);
  assert.ok(nextRouteIndex > postObsIndex, '必须能定位到 POST /api/observations 结束位置');

  const postObsCode = serverCode.slice(postObsIndex, nextRouteIndex);

  // 1. 包含校验
  assert.ok(postObsCode.includes('Number(studentId)'), '必须包含 Number(studentId) 转换');
  assert.ok(postObsCode.includes('numericStudentId') && postObsCode.includes('Number.isInteger(numericStudentId)'), '必须严格校验 numericStudentId 整数性');
  assert.ok(postObsCode.includes('prisma.student.findFirst') && postObsCode.includes('id: numericStudentId'), '必须按 Student.id 主键查询学生');
  assert.ok(postObsCode.includes('isDeleted: false'), '必须包含 isDeleted: false 过滤');
  assert.ok(postObsCode.includes('canAccessStudent(req.user, student)'), '必须调用 canAccessStudent 进行权限校验');
  assert.ok(postObsCode.includes('studentId: student.id'), '创建记录必须严格使用 studentId: student.id');

  // 2. 禁止项断言
  assert.strictEqual(postObsCode.includes('studentNumber: String(studentId)'), false, '严禁将 studentId 当作 studentNumber 查询 (无 studentNumber fallback)');
  assert.strictEqual(/prisma\.student\.findFirst\(\s*\{\s*where:\s*\{[^}]*name:\s*studentName/i.test(postObsCode), false, '严禁按 studentName 查询学生 (无 studentName fallback)');
  assert.strictEqual(postObsCode.includes('class: normalizedClassName'), false, '严禁按 studentName + className 查询学生');
  assert.strictEqual(postObsCode.includes('student ? student.id : null'), false, '严禁使用 student ? student.id : null (严禁新建孤儿记录)');
  assert.strictEqual(postObsCode.includes('studentId: null'), false, '严禁创建 studentId 为 null 的记录');
});

console.log(`\n====================================================`);
console.log(`✅ [SUCCESS] 运行时数据统一存储 MySQL 专项测试全部通过！(${passedTests}/${totalTests})`);
console.log(`====================================================\n`);
process.exit(0);

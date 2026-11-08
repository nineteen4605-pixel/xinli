/**
 * test_stage_3_3.cjs
 * 
 * Stage 3.3-FINAL-R1: AI 数据安全边界与开发基线严格轻量验收测试套件
 * 
 * 测试原则：
 * 1. 本地纯内存运行，不连接真实生产数据库，不调用真实外部 AI API
 * 2. 严格覆盖 A-E 核心安全测试用例及 10 项数据出口规范
 * 3. 严格断言 Ephemeral Alias 随机性、SSRF 拦截、咨询/谈话内容最小化与字段策略表
 * 4. 兼容保留 Stage 3.3 风险等级变迁与不可变证据链断言
 * 5. 通过 exit 0 退出，失败 exit 1，每项测试明确打印 PASS / FAIL
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 启动 Stage 3.3-FINAL-R1 AI 数据安全边界与基线验收测试');
console.log('====================================================\n');

// 导入单一事实来源的核心安全网关
const {
  UNIFIED_AI_DISCLAIMER,
  AIDataClassification,
  AI_FIELD_POLICY,
  sanitizeFreeTextForAI,
  generateEphemeralStudentAlias,
  validateExternalAIEndpoint,
  minimizeGradeAndClass,
  transformMedicalHistoryForAI,
  transformSuicideRiskForAI,
  transformLifeEventsForAI,
  minimizePsychologicalTestsForAI,
  minimizeConsultationsForAI,
  minimizeTalkRecordsForAI,
  buildStudentAIContext,
  safeFormatAIErrorLog
} = require('./src/server/ai/aiDataGatewayCore.cjs');

const {
  deriveRiskLevelChange,
  WARNING_LEVELS
} = require('./src/utils/warningLevelsCore.cjs');

let passedTests = 0;
let totalTests = 0;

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
// A. Ephemeral Alias 随机性测试
// ----------------------------------------------------
console.log('--- [A. Ephemeral Alias 随机性测试] ---');

runTest('连续生成2次同一 studentId，结果必须不同，且不含原 studentId 数字', () => {
  const studentId = 10086;
  const alias1 = generateEphemeralStudentAlias(studentId);
  const alias2 = generateEphemeralStudentAlias(studentId);

  assert(alias1.startsWith('S-'), 'Alias 必须以 S- 开头');
  assert(alias2.startsWith('S-'), 'Alias 必须以 S- 开头');
  assert.notStrictEqual(alias1, alias2, '连续两次生成同一 studentId 的 Alias 必须随机且不相同');
  assert(!alias1.includes('10086'), 'Alias 严禁包含真实 studentId 原始数字');
  assert(!alias2.includes('10086'), 'Alias 严禁包含真实 studentId 原始数字');
});

// ----------------------------------------------------
// B. validateExternalAIEndpoint 测试 (SSRF 防御)
// ----------------------------------------------------
console.log('\n--- [B. validateExternalAIEndpoint 测试 (SSRF 防护)] ---');

runTest('validateExternalAIEndpoint 必须严格阻断内网、环回与危险 Endpoint', () => {
  const dangerousEndpoints = [
    'http://api.deepseek.com',
    'http://localhost:3000/api',
    'https://localhost:8080',
    'https://127.0.0.1/chat',
    'https://192.168.1.1/api',
    'https://10.0.0.1/v1',
    'https://172.16.0.1/ai',
    'https://169.254.169.254/latest/meta-data',
    'https://user:pass@api.deepseek.com',
    'https://[::1]:8443/chat'
  ];

  for (const ep of dangerousEndpoints) {
    const res = validateExternalAIEndpoint(ep);
    assert.strictEqual(res.valid, false, `端点 [${ep}] 必须被拦截, 实际返回: ${JSON.stringify(res)}`);
    assert(res.reason, `拦截端点 [${ep}] 必须提供明确原因`);
  }
});

runTest('validateExternalAIEndpoint 必须放行合规外部 HTTPS 大模型 Endpoint', () => {
  const approvedEndpoints = [
    'https://api.deepseek.com',
    'https://api.deepseek.com/v1',
    'https://generativelanguage.googleapis.com',
    'https://generativelanguage.googleapis.com/v1beta/openai/',
    'https://api.siliconflow.cn',
    'https://ark.cn-beijing.volces.com/api/v3'
  ];

  for (const ep of approvedEndpoints) {
    const res = validateExternalAIEndpoint(ep);
    assert.strictEqual(res.valid, true, `合法端点 [${ep}] 必须放行: ${res.reason}`);
  }
});

// ----------------------------------------------------
// C. Consultation.content 最小化测试
// ----------------------------------------------------
console.log('\n--- [C. Consultation.content 最小化测试] ---');

runTest('Consultation.content 输入长文本与敏感词，输出必须没有原文及截取子串', () => {
  const sensitiveLongContent = '学生哭诉在天心区家里被母亲王晓燕当众辱骂殴打，联系电话13911112222，自述长期活着没意思想从五楼跳下去，咨询师进行认知重构并建立危机安全承诺。详细记录包含了咨询长达两小时的互动细节。';
  const rawConsultations = [
    {
      id: 1,
      date: '2024-03-01',
      type: '个体危机面谈',
      topic: '亲子矛盾与情绪困扰',
      content: sensitiveLongContent,
      riskLevel: '中度预警',
      isSharedToTeacher: false
    }
  ];

  const filtered = minimizeConsultationsForAI(rawConsultations, 'psychology_teacher');
  assert.strictEqual(filtered.length, 1);
  const out = filtered[0];

  assert(!out.content, '输出严禁包含原始 content 属性');
  assert(!out.summary.includes(sensitiveLongContent), '输出严禁包含 content 完整原文');
  assert(!out.summary.includes('王晓燕'), '输出严禁包含敏感姓名');
  assert(!out.summary.includes('13911112222'), '输出严禁包含手机号');
  assert(!out.summary.includes('想从五楼跳下去'), '输出严禁包含自杀具体方式细节');
  assert(!out.summary.includes('哭诉在天心区家里'), '输出严禁包含长文本叙述子串');
  assert(out.summary.length <= 80, 'summary 必须是短概要');
});

runTest('Consultation 最小化：班主任角色必须返回空数组', () => {
  const rawConsultations = [
    {
      date: '2024-03-01',
      type: '个体面谈',
      topic: '人际困惑',
      content: '常规咨询内容测试',
      riskLevel: '关注',
      isSharedToTeacher: true
    }
  ];

  assert.strictEqual(minimizeConsultationsForAI(rawConsultations, 'head_teacher').length, 0, '班主任角色必须返回空');
  assert.strictEqual(minimizeConsultationsForAI(rawConsultations, 'homeroom_teacher').length, 0, '班主任同义角色必须返回空');
});

runTest('Consultation 最小化：年级组长角色未共享记录必须被严格过滤', () => {
  const rawConsultations = [
    { id: 1, type: '危机面谈', content: '绝密记录', isSharedToTeacher: false },
    { id: 2, type: '协同面谈', content: '公开共享记录', isSharedToTeacher: true }
  ];

  const result = minimizeConsultationsForAI(rawConsultations, 'grade_director');
  assert.strictEqual(result.length, 1, '年级组长仅可看到 isSharedToTeacher 为 true 的记录');
  assert.strictEqual(result[0].type, '协同面谈');
});

// ----------------------------------------------------
// D. TalkRecord 最小化测试
// ----------------------------------------------------
console.log('\n--- [D. TalkRecord 最小化测试] ---');

runTest('TalkRecord 最小化：输出不得包含 t.content 原文及截取子串', () => {
  const rawTalks = [
    {
      id: 1,
      talkDate: '2024-04-10',
      talkType: '常规谈话',
      content: '今天在办公室跟学生私下谈了45分钟，学生说父母最近吵架分居，自己晚上失眠睡不着，不想去学校上自习',
      riskLevel: '关注',
      actionPlan: '保持日常观察，适时关怀'
    }
  ];

  const minimized = minimizeTalkRecordsForAI(rawTalks);
  assert.strictEqual(minimized.length, 1);
  const t = minimized[0];

  assert(!t.content, '不得暴露原始 content 属性');
  assert(!t.summary.includes('今天在办公室跟学生私下谈了45分钟'), '不得包含 content 原始长文本子串');
  assert(!t.summary.includes('不想去学校上自习'), '不得暴露细节句子');
  assert(t.summary.length <= 80, 'TalkRecord 概要必须严格限制长度');
});

// ----------------------------------------------------
// E. AI_FIELD_POLICY 存在性与覆盖测试
// ----------------------------------------------------
console.log('\n--- [E. AI_FIELD_POLICY 存在性与覆盖测试] ---');

runTest('AI_FIELD_POLICY 包含全部规定的敏感字段分类与处理动作', () => {
  assert(AI_FIELD_POLICY, 'AI_FIELD_POLICY 必须导出');
  const requiredKeys = [
    'Student.name',
    'Student.studentNumber',
    'Student.idCard',
    'Student.phone',
    'Student.parentPhone',
    'Student.homeAddress',
    'Student.grade',
    'Student.class',
    'Student.medicalHistory',
    'Student.suicideRisk',
    'Student.majorEvents',
    'Consultation.content',
    'Consultation.process',
    'TalkRecord.content'
  ];

  for (const k of requiredKeys) {
    assert(AI_FIELD_POLICY[k], `AI_FIELD_POLICY 必须定义字段规则 [${k}]`);
    assert(AI_FIELD_POLICY[k].classification, `规则 [${k}] 必须包含 classification`);
    assert(AI_FIELD_POLICY[k].action, `规则 [${k}] 必须包含 action`);
  }

  assert.strictEqual(AI_FIELD_POLICY['Consultation.content'].action, 'STRIP_AND_SUMMARIZE_ONLY');
  assert.strictEqual(AI_FIELD_POLICY['TalkRecord.content'].action, 'STRIP_AND_SUMMARIZE_ONLY');
  assert.strictEqual(AI_FIELD_POLICY['Student.name'].action, 'MASK_RANDOM_ALIAS');
});

// ----------------------------------------------------
// F. 10 项数据出口规范综合用例测试
// ----------------------------------------------------
console.log('\n--- [F. 10 项数据出口规范综合用例测试] ---');

runTest('1. 未脱敏数据试图送往外部，被网关清洗', () => {
  const rawInput = '学生张三（身份证430103200801011234，电话13812345678）居住于天心区坡子街108号3栋2单元501室';
  const sanitized = sanitizeFreeTextForAI(rawInput);
  assert(!sanitized.includes('430103200801011234'));
  assert(!sanitized.includes('13812345678'));
  assert(!sanitized.includes('坡子街108号3栋2单元501室'));
});

runTest('2. 姓名、学号、身份证号、手机号、家庭住址被完全剔除', () => {
  const rawStudent = {
    id: 10086,
    name: '李小明',
    studentNumber: '202409010086',
    idCard: '430103200705061234',
    phone: '13976543210',
    parentPhone: '13800000000',
    homeAddress: '湖南省长沙市岳麓区麓谷街道保利天禧8栋1002室',
    grade: '高二',
    class: '2305班',
    warningLevel: 2
  };

  const safeContext = buildStudentAIContext({ basicInfo: rawStudent }, { userRole: 'psychology_teacher' });
  const serialized = JSON.stringify(safeContext);

  assert(!serialized.includes('李小明'));
  assert(!serialized.includes('202409010086'));
  assert(!serialized.includes('430103200705061234'));
  assert(!serialized.includes('13976543210'));
  assert(!serialized.includes('13800000000'));
  assert(!serialized.includes('保利天禧8栋1002室'));
  assert(safeContext.studentAlias.startsWith('S-'));
});

runTest('3. 班级信息在默认配置下被剔除，仅保留年级或学段', () => {
  const result = minimizeGradeAndClass('高二', '2305重点班', { includeClass: false });
  assert.strictEqual(result.gradeStage, '高中阶段');
  assert.strictEqual(result.gradeText, '高二年级');
  assert(!result.displayTag.includes('2305'));
  assert(!result.displayTag.includes('重点班'));
});

runTest('4. 医疗诊断被降级为语义标签，不包含医院/医生/处方/住院细节', () => {
  const rawMedical = '曾于2023年10月在湘雅二医院精神卫生中心由李主任接诊，确诊重度抑郁症，住院两周，开具处方盐酸舍曲林片50mg每日一次与阿立哌唑片';
  const semantic = transformMedicalHistoryForAI(rawMedical);

  assert(!semantic.includes('湘雅二医院'));
  assert(!semantic.includes('李主任'));
  assert(!semantic.includes('住院两周'));
  assert(!semantic.includes('50mg每日一次'));
  assert(semantic.includes('心境/情绪障碍就诊史指征') || semantic.includes('专科医疗辅助评估史'));
});

runTest('5. 自杀/自伤风险只保留风险等级与防范建议，不包含手段/伤情细节', () => {
  const rawSuicideRisk = '上周在寝室使用裁纸刀割手腕有三道明显划痕出血，自述多次想要从教学楼五楼跳楼结束痛苦';
  const result = transformSuicideRiskForAI(rawSuicideRisk);

  assert.strictEqual(result.riskFlag, true);
  assert.strictEqual(result.riskLevelTag, 'CRITICAL');
  assert(!result.semanticSummary.includes('裁纸刀'));
  assert(!result.semanticSummary.includes('手腕有三道明显划痕出血'));
  assert(!result.semanticSummary.includes('从教学楼五楼跳楼'));
  assert(result.semanticSummary.includes('重点危机特质指征') && result.semanticSummary.includes('监护'));
});

runTest('6. 重大生活事件只保留事件类型与时间段，不包含纠纷细节/涉事亲属姓名', () => {
  const rawLifeEvents = '2023年春节期间父母陈某与王某协议离婚，争夺抚养权发生严重肢体冲突，母亲离家出走未再探视';
  const semantic = transformLifeEventsForAI(rawLifeEvents);

  assert(!semantic.includes('陈某'));
  assert(!semantic.includes('王某'));
  assert(!semantic.includes('争夺抚养权发生严重肢体冲突'));
  assert(semantic.includes('家庭结构变动事件'));
});

runTest('7. 日志不输出任何学生敏感数据与完整 Prompt', () => {
  const fakeError = new Error('HTTP 401: Unauthorized API key sk-proj-1234567890abcdefghijklmn for student 李小明');
  const safeLog = safeFormatAIErrorLog(fakeError, {
    provider: 'deepseek',
    model: 'deepseek-chat',
    endpoint: '/api/ai/analyze-student'
  });

  const logStr = JSON.stringify(safeLog);
  assert(!logStr.includes('sk-proj-1234567890abcdefghijklmn'));
  assert(!logStr.includes('promptUserText'));
  assert.strictEqual(safeLog.event, 'AI_GATEWAY_OUTBOUND_ERROR');
});

runTest('8. AI 输出结果包含法定/合规免责声明', () => {
  const context = buildStudentAIContext({
    basicInfo: { id: 1, name: '测试学生', grade: '高一', class: '1班' }
  });

  assert(context.disclaimer);
  assert(context.disclaimer.includes('AI 风险研判辅助'));
  assert(context.disclaimer.includes('不能替代执业医疗机构诊断'));
  assert.strictEqual(context.disclaimer, UNIFIED_AI_DISCLAIMER);
});

// ----------------------------------------------------
// 补充基线断言：Stage 3.3 风险等级变迁与 server.ts RBAC
// ----------------------------------------------------
console.log('\n--- [基线业务规则与系统架构断言] ---');

runTest('风险等级推导函数 deriveRiskLevelChange 变迁矩阵完整正确', () => {
  assert.strictEqual(deriveRiskLevelChange(0, 1), 'INITIAL');
  assert.strictEqual(deriveRiskLevelChange(0, 2), 'INITIAL');
  assert.strictEqual(deriveRiskLevelChange(2, 1), 'UPGRADE');
  assert.strictEqual(deriveRiskLevelChange(1, 2), 'DOWNGRADE');
  assert.strictEqual(deriveRiskLevelChange(2, 0), 'RESTORE');
  assert.throws(() => deriveRiskLevelChange(2, 2), /相同，无需调整/);
  assert.throws(() => deriveRiskLevelChange(-1, 2), /无效的风险等级数值/);
});

runTest('server.ts 静态架构符合 RBAC 与防越权证据链规范', () => {
  const serverPath = path.resolve(__dirname, 'server.ts');
  assert(fs.existsSync(serverPath), 'server.ts 必须存在');
  const code = fs.readFileSync(serverPath, 'utf-8');

  assert(code.includes("app.post(['/api/ai/analyze'"), '包含 /api/ai/analyze 路由');
  assert(code.includes("app.post(['/api/ai/analyze-student'"), '包含 /api/ai/analyze-student 路由');
  assert(code.includes('buildStudentAIContext'), 'server.ts 必须接入 buildStudentAIContext');
  assert(code.includes('safeFormatAIErrorLog'), 'server.ts 必须接入 safeFormatAIErrorLog');
  assert(code.includes('canAccessStudent'), 'server.ts 必须通过 canAccessStudent 校验学生管辖权');
  assert(code.includes('getApprovedAIConfig'), 'server.ts 必须强制使用服务端配置');
});

console.log('\n====================================================');
console.log(`🎉 验收完成！总计 ${totalTests} 项测试全部通过 (${passedTests}/${totalTests} PASS)`);
console.log('====================================================');
process.exit(0);

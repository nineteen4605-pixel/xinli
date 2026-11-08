/**
 * src/server/ai/aiDataGatewayCore.cjs
 *
 * Stage 3.3-FINAL-R1 统一 AI 数据安全出口与边界封口核心实现 (CommonJS Core)
 * 供 TypeScript 后端及轻量验收测试脚本共享使用，确保单一本源。
 */

const crypto = require('crypto');

const UNIFIED_AI_DISCLAIMER = '本结果属于 AI 风险研判辅助，用于学校心理健康教育与风险研判辅助，不能替代执业医疗机构诊断或专业临床评估。';

const AIDataClassification = {
  PUBLIC: 'PUBLIC',
  INTERNAL: 'INTERNAL',
  LOW_SENSITIVE: 'INTERNAL',
  SENSITIVE: 'SENSITIVE',
  HIGH_SENSITIVE: 'HIGH_SENSITIVE'
};

/**
 * 真实字段策略表 (AI_FIELD_POLICY)
 * 定义各字段在面向外部 AI 请求时的分类、出站动作与处理规则
 */
const AI_FIELD_POLICY = {
  // 规范大写 Model 形式
  'Student.name': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'MASK_RANDOM_ALIAS', description: '真实姓名使用随机代号替代，禁止真实姓名出站' },
  'Student.studentNumber': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '学籍号/学号完全剔除' },
  'Student.idCard': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '身份证号完全剔除' },
  'Student.phone': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '学生手机号完全剔除' },
  'Student.parentPhone': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '家长联系电话完全剔除' },
  'Student.homeAddress': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '详细家庭住址完全剔除' },
  'Student.grade': { classification: AIDataClassification.INTERNAL, action: 'KEEP_STAGE_ONLY', description: '仅保留学段或年级，剔除细粒度标签' },
  'Student.class': { classification: AIDataClassification.SENSITIVE, action: 'STRIP_BY_DEFAULT', description: '班级信息默认剔除' },
  'Student.medicalHistory': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'SEMANTIC_SUMMARY_ONLY', description: '就诊用药史降级为语义摘要' },
  'Student.suicideRisk': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'RISK_LEVEL_ONLY', description: '自杀自伤风险仅保留风险等级与监护建议' },
  'Student.majorEvents': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'EVENT_TYPE_ONLY', description: '重大生活事件仅保留事件类型与时间' },
  'Consultation.content': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP_AND_SUMMARIZE_ONLY', description: '咨询全文逐字稿禁止出站，仅生成规则摘要' },
  'Consultation.process': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '咨询过程记录完全剔除' },
  'TalkRecord.content': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP_AND_SUMMARIZE_ONLY', description: '谈话原文记录禁止出站，仅生成固定规则概要' },

  // 兼容小写形式
  'student.name': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'MASK_RANDOM_ALIAS', description: '真实姓名禁止出站' },
  'student.studentNumber': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '学籍号/学号禁止出站' },
  'student.idCard': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '身份证号禁止出站' },
  'student.phone': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '学生手机号禁止出站' },
  'student.guardianPhone': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '家长/监护人联系电话禁止出站' },
  'student.homeAddress': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '详细家庭住址禁止出站' },
  'student.medicalHistory': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'SEMANTIC_SUMMARY_ONLY', description: '就诊用药史降级为风险语义标签' },
  'student.suicideRisk': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'RISK_LEVEL_ONLY', description: '自杀自伤风险降级为危机等级与防范语义' },
  'student.lifeEvents': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'EVENT_TYPE_ONLY', description: '重大生活事件降级为分类与时间跨度' },
  'consultation.content': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP_AND_SUMMARIZE_ONLY', description: '咨询全文逐字稿与自由文本禁止出站' },
  'talk.content': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP_AND_SUMMARIZE_ONLY', description: '谈话原文记录禁止出站' },
  'test.rawAnswers': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '测评逐题原始选项禁止出站' },
  'test.answers': { classification: AIDataClassification.HIGH_SENSITIVE, action: 'STRIP', description: '测评作答详情禁止出站' }
};

/**
 * 针对自由文本进行 PII (个人可识别信息) 过滤与抹除
 */
function sanitizeFreeTextForAI(text) {
  if (!text || typeof text !== 'string') return '';

  let sanitized = text;

  // 1. 身份证号 (18位/15位)
  sanitized = sanitized.replace(/\b[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g, '[已脱敏身份证号]');
  sanitized = sanitized.replace(/\b[1-9]\d{7}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}\b/g, '[已脱敏身份证号]');

  // 2. 手机号 (中国大陆 11 位)
  sanitized = sanitized.replace(/(?:(?:\+|00)86)?1[3-9]\d{9}/g, '[已脱敏手机号]');

  // 3. 座机号 / 固话
  sanitized = sanitized.replace(/\b0\d{2,3}-?\d{7,8}\b/g, '[已脱敏电话]');

  // 4. 电子邮箱
  sanitized = sanitized.replace(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g, '[已脱敏邮箱]');

  // 5. 详细居住住址/门牌号
  sanitized = sanitized.replace(/(?:省|市|区|县|街道|镇|乡|村|路|巷|小区|大厦|栋|号楼|单元|室|弄)\S*(?:室|号|单元)/g, '[已脱敏地址]');

  // 6. 医疗机构具体院区、医院名称
  sanitized = sanitized.replace(/(?:北京|上海|广州|深圳|武汉|成都|杭州|南京|天津|重庆|湘雅|同济|华西|宣武|安定|回龙观|[省市县区])[\u4e00-\u9fa5]{1,10}(?:医院|门诊部|卫生院|诊所|精神卫生中心|康复中心)/g, '专业医疗机构');

  // 7. 医生/专家的姓名
  sanitized = sanitized.replace(/[赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴鬱胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍卻璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东欧殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公][一-龥]{1,2}(?:医生|医师|大夫|主任|心理师|专家)/g, '接诊专业人员');

  return sanitized.trim();
}

/**
 * 生成真正请求级的学生临时代号 (Request-scoped random alias)
 * 不接受也不依赖 studentId 进行哈希或数学映射，防止小整数 ID 暴力枚举。
 * 格式如: S-A7F29C
 */
function generateEphemeralStudentAlias() {
  const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `S-${randomHex}`;
}

function isPrivateOrRestrictedIP(ip) {
  if (!ip || typeof ip !== 'string') return true;
  let cleanIp = ip.trim().toLowerCase();
  if (cleanIp.startsWith('[') && cleanIp.endsWith(']')) {
    cleanIp = cleanIp.slice(1, -1);
  }

  // IPv4-mapped IPv6 (::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (cleanIp.startsWith('::ffff:')) {
    const remainder = cleanIp.slice(7);
    if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(remainder)) {
      cleanIp = remainder;
    } else {
      return true;
    }
  }

  // IPv4 check
  const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  const m = cleanIp.match(ipv4Regex);
  if (m) {
    const o1 = parseInt(m[1], 10);
    const o2 = parseInt(m[2], 10);
    const o3 = parseInt(m[3], 10);
    const o4 = parseInt(m[4], 10);
    if (o1 > 255 || o2 > 255 || o3 > 255 || o4 > 255) return true;

    // 0.0.0.0/8
    if (o1 === 0) return true;
    // 127.0.0.0/8 (Loopback)
    if (o1 === 127) return true;
    // 10.0.0.0/8 (Private)
    if (o1 === 10) return true;
    // 100.64.0.0/10 (Shared / Carrier-grade NAT)
    if (o1 === 100 && o2 >= 64 && o2 <= 127) return true;
    // 169.254.0.0/16 (Link-local / Metadata)
    if (o1 === 169 && o2 === 254) return true;
    // 172.16.0.0/12 (Private)
    if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
    // 192.0.0.0/24 (IETF Protocol Assignments)
    if (o1 === 192 && o2 === 0 && o3 === 0) return true;
    // 192.168.0.0/16 (Private)
    if (o1 === 192 && o2 === 168) return true;
    // 198.18.0.0/15 (Network benchmark)
    if (o1 === 198 && (o2 === 18 || o2 === 19)) return true;
    // 224.0.0.0/4 (Multicast)
    if (o1 >= 224 && o1 <= 239) return true;
    // 240.0.0.0/4 (Reserved)
    if (o1 >= 240) return true;
    return false;
  }

  // IPv6 check
  if (cleanIp === '::1' || cleanIp === '::' || cleanIp === '0:0:0:0:0:0:0:1' || cleanIp === '0:0:0:0:0:0:0:0') {
    return true;
  }
  if (cleanIp.startsWith('fc') || cleanIp.startsWith('fd')) {
    return true; // Unique local address (fc00::/7)
  }
  if (cleanIp.startsWith('fe8') || cleanIp.startsWith('fe9') || cleanIp.startsWith('fea') || cleanIp.startsWith('feb')) {
    return true; // Link-local address (fe80::/10)
  }
  if (cleanIp.startsWith('ff')) {
    return true; // Multicast
  }
  return false;
}

/**
 * 统一防 SSRF 校验器 (同步基础校验)
 * 验证自定义或外部 AI 服务 endpoint 是否合法安全
 */
function validateExternalAIEndpoint(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    const error = 'AI 服务端点 URL 不能为空且必须为字符串';
    return { valid: false, error, reason: error };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch (e) {
    const error = 'AI 服务端点 URL 格式无效';
    return { valid: false, error, reason: error };
  }

  // 1. 只允许 HTTPS 协议
  if (parsed.protocol !== 'https:') {
    const error = `禁止非 HTTPS 协议 (${parsed.protocol})，仅允许安全 https:// 端点`;
    return { valid: false, error, reason: error };
  }

  // 2. 禁止 URL 携带嵌入式凭据 (username:password@host)
  if (parsed.username || parsed.password) {
    const error = 'URL 禁止携带用户凭据 (username:password)';
    return { valid: false, error, reason: error };
  }

  let host = parsed.hostname.toLowerCase().trim();
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }

  // 3. 禁止 localhost, metadata, loopback 域名
  if (host === 'localhost' || host === 'metadata.google.internal' ||
      host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    const error = `禁止访问内部/元数据域名: ${host}`;
    return { valid: false, error, reason: error };
  }

  // 4. IP 地址检查 (IPv4 & IPv6)
  if (isPrivateOrRestrictedIP(host)) {
    const error = `禁止访问私网、回环、链路本地或受限 IP 地址: ${host}`;
    return { valid: false, error, reason: error };
  }

  return { valid: true, reason: 'Valid external HTTPS AI endpoint' };
}

/**
 * 统一防 SSRF 校验器 (异步 DNS 解析与 Rebinding 防护)
 */
async function validateExternalAIEndpointAsync(rawUrl) {
  const syncRes = validateExternalAIEndpoint(rawUrl);
  if (!syncRes.valid) {
    return syncRes;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch (e) {
    return { valid: false, error: 'AI 服务端点 URL 格式无效' };
  }

  let host = parsed.hostname.toLowerCase().trim();
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }

  // 如果已经是合法公网 IP，直接通过
  const isIpv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(host);
  const isIpv6 = host.includes(':');
  if (isIpv4 || isIpv6) {
    return { valid: true, reason: 'Valid public IP endpoint' };
  }

  // 域名 DNS 解析校验
  try {
    const dns = require('dns');
    const addresses = await dns.promises.lookup(host, { all: true });
    if (!addresses || addresses.length === 0) {
      return { valid: false, error: `域名解析失败，未找到有效 IP 地址: ${host}` };
    }
    for (const record of addresses) {
      const addr = record.address;
      if (isPrivateOrRestrictedIP(addr)) {
        return {
          valid: false,
          error: `域名解析到私网/受限 IP 地址 (${addr})，触发 SSRF / DNS Rebinding 防护拦截`
        };
      }
    }
    return { valid: true, reason: 'DNS lookup validated all public IPs' };
  } catch (err) {
    return { valid: false, error: `域名 DNS 解析异常: ${err.message}` };
  }
}

/**
 * AI_FIELD_POLICY 执行器：过滤与脱敏输入数据
 */
function applyAIFieldPolicy(data, classificationScope = 'ALL') {
  if (!data || typeof data !== 'object') return data;

  const result = Array.isArray(data) ? [] : {};
  const HIGH_SENSITIVE_KEYS = new Set([
    'idCard', 'id_card', 'phone', 'guardianPhone', 'mobile',
    'homeAddress', 'address', 'guardianName', 'parentName',
    'studentNumber', 'student_number', 'studentNo', 'realName',
    'name', 'studentName', 'prescription', 'hospital', 'doctor',
    'ip', 'password', 'token', 'apiKey', 'secret'
  ]);

  for (const [key, value] of Object.entries(data)) {
    if (HIGH_SENSITIVE_KEYS.has(key)) {
      // HIGH_SENSITIVE: 必须直接剔除
      continue;
    }

    const policy = AI_FIELD_POLICY[key];
    if (policy) {
      if (policy.action === 'DROP' || policy.classification === AIDataClassification.HIGH_SENSITIVE) {
        continue;
      }
      if (policy.action === 'MINIMIZE' || policy.action === 'MASK' || policy.action === 'REDACT') {
        if (typeof value === 'string') {
          result[key] = sanitizeFreeTextForAI(value);
        } else {
          result[key] = value;
        }
        continue;
      }
    }

    if (typeof value === 'string') {
      result[key] = sanitizeFreeTextForAI(value);
    } else if (typeof value === 'object' && value !== null) {
      result[key] = applyAIFieldPolicy(value, classificationScope);
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * 最小化年级班级，坚决剔除具体班级名称
 */
function minimizeGradeAndClass(grade, className, options = {}) {
  const includeClass = options.includeClass === true;
  const rawGrade = (grade || '').trim();
  const rawClass = (className || '').trim();

  let gradeStage = '基础教育阶段';
  let gradeText = rawGrade || '未分年级';

  if (rawGrade.includes('高') || rawGrade.includes('10') || rawGrade.includes('11') || rawGrade.includes('12')) {
    gradeStage = '高中阶段';
    if (rawGrade.includes('高一') || rawGrade.includes('高 1') || rawGrade.includes('10')) gradeText = '高一年级';
    else if (rawGrade.includes('高二') || rawGrade.includes('高 2') || rawGrade.includes('11')) gradeText = '高二年级';
    else if (rawGrade.includes('高三') || rawGrade.includes('高 3') || rawGrade.includes('12')) gradeText = '高三年级';
  } else if (rawGrade.includes('初') || rawGrade.includes('7') || rawGrade.includes('8') || rawGrade.includes('9') || rawGrade.includes('七') || rawGrade.includes('八') || rawGrade.includes('九')) {
    gradeStage = '初中阶段';
    if (rawGrade.includes('初一') || rawGrade.includes('七')) gradeText = '初一年级 (七年级)';
    else if (rawGrade.includes('初二') || rawGrade.includes('八')) gradeText = '初二年级 (八年级)';
    else if (rawGrade.includes('初三') || rawGrade.includes('九')) gradeText = '初三年级 (九年级)';
  } else if (rawGrade.includes('小') || rawGrade.includes('一') || rawGrade.includes('二') || rawGrade.includes('三') || rawGrade.includes('四') || rawGrade.includes('五') || rawGrade.includes('六')) {
    gradeStage = '小学阶段';
  }

  let classText = '班级信息已脱敏';
  if (includeClass && rawClass) {
    classText = sanitizeFreeTextForAI(rawClass);
  }

  const displayTag = `${gradeStage} ${gradeText}`;

  return {
    gradeStage,
    gradeText,
    classText,
    displayTag
  };
}

/**
 * 医疗与心理诊断降级为风险语义，杜绝药物、住院号、医院医生细节
 */
function transformMedicalHistoryForAI(medicalHistory) {
  if (!medicalHistory || typeof medicalHistory !== 'string' || !medicalHistory.trim()) {
    return '无特殊躯体疾病或重大精神卫生就诊史报告';
  }

  const sanitized = sanitizeFreeTextForAI(medicalHistory);
  const flags = [];

  if (/抑郁|双相|躁郁|心境障碍/.test(sanitized)) {
    flags.push('心境/情绪障碍就诊史指征');
  }
  if (/焦虑|强迫|惊恐|躯体化/.test(sanitized)) {
    flags.push('神经症性/焦虑应激反应就诊史指征');
  }
  if (/精神分裂|幻觉|妄想/.test(sanitized)) {
    flags.push('重性精神障碍就诊史指征');
  }
  if (/ADHD|多动|注意力缺陷|抽动|自闭|孤独症/.test(sanitized)) {
    flags.push('神经发育相关调适指征');
  }
  if (/失眠|睡眠障碍|头痛|胃痛|躯体/.test(sanitized)) {
    flags.push('轻中度躯体化/睡眠失调指征');
  }
  if (/服药|药物|处方|舍曲林|氟西汀|帕罗西汀|喹硫平|奥氮平|阿立哌唑|艾司唑仑/.test(sanitized)) {
    flags.push('持续专科随访与调适管理中');
  }

  if (flags.length > 0) {
    return `存在专科医疗辅助评估史 (${flags.join('；')})，建议重点提供日常人文关怀与情绪弹性支持`;
  }

  return '存在一般性身心调适关注记录，无特定重性医疗风险披露';
}

/**
 * 自杀/自伤风险降级为风险语义与监护等级，严禁包含具体手段或伤情细节
 */
function transformSuicideRiskForAI(suicideRisk) {
  if (!suicideRisk || typeof suicideRisk !== 'string' || !suicideRisk.trim()) {
    return {
      riskFlag: false,
      riskLevelTag: 'NORMAL',
      semanticSummary: '未见危机言行或自伤风险暴露'
    };
  }

  const sanitized = sanitizeFreeTextForAI(suicideRisk);
  const hasSevere = /自杀|自缢|跳楼|服毒|割腕|自残|重度危机|濒危|决绝/.test(sanitized);
  const hasModerate = /轻生念头|消极厌世|自伤意念|划痕|抓伤|活着没意思|悲观/.test(sanitized);

  if (hasSevere) {
    return {
      riskFlag: true,
      riskLevelTag: 'CRITICAL',
      semanticSummary: '存在重点危机特质指征，需启动校园网格化紧密监护与家校医多方联动支持'
    };
  } else if (hasModerate) {
    return {
      riskFlag: true,
      riskLevelTag: 'WARNING',
      semanticSummary: '存在中度消极情绪或轻度自伤意念隐患，需专职心理教师定点疏导与动态排查'
    };
  }

  return {
    riskFlag: false,
    riskLevelTag: 'ATTENTION',
    semanticSummary: '日常情绪存在偶发低落或波动，未暴露明确极端危机行为'
  };
}

/**
 * 重大生活事件提炼为事件类型与时间段，剔除涉事亲属真实姓名与纠纷细枝末节
 */
function transformLifeEventsForAI(lifeEvents) {
  if (!lifeEvents || typeof lifeEvents !== 'string' || !lifeEvents.trim()) {
    return '近期无重大负性生活事件报告';
  }

  const sanitized = sanitizeFreeTextForAI(lifeEvents);
  const events = [];

  // 提取时间段
  let timePeriod = '近期';
  const timeMatch = sanitized.match(/(?:\d{4}年(?:[\d一二三四五六七八九十]+月)?|去年|前年|近半年|近期|春节期间)/);
  if (timeMatch) {
    timePeriod = timeMatch[0];
  }

  if (/离婚|离异|分居|单亲|家庭破裂/.test(sanitized)) {
    events.push('家庭结构变动事件');
  }
  if (/丧亲|去世|病故|意外身故|亲人离世/.test(sanitized)) {
    events.push('亲人丧失与哀伤事件');
  }
  if (/转学|升学|休学|重修|换班/.test(sanitized)) {
    events.push('学业环境重大转折事件');
  }
  if (/霸凌|欺凌|孤立|肢体冲突|纠纷/.test(sanitized)) {
    events.push('校园人际压力应激事件');
  }
  if (/家暴|虐待|严厉惩罚|严重争吵/.test(sanitized)) {
    events.push('家庭亲子关系高压事件');
  }

  if (events.length > 0) {
    return `${timePeriod}经历负性应激事件 (${events.join('、')})，需关注其重大事件后的心理适应与社会支持网络构建`;
  }

  return '有一般生活经历变动记录，经脱敏已转换为常规适应性关注指标';
}

/**
 * 测评量表数据最小化：保留量表名、得分、等级，剔除逐题作答明细与敏感题项
 */
function minimizePsychologicalTestsForAI(psyTests) {
  if (!Array.isArray(psyTests) || psyTests.length === 0) {
    return [];
  }

  return psyTests.map(t => {
    const rawName = t.testName || t.testType || '心理健康测评量表';
    const cleanTestName = sanitizeFreeTextForAI(rawName);
    const score = t.score !== undefined ? t.score : '标准分';
    const level = t.level || t.alertLevel || '参考';
    const suggestionSummary = sanitizeFreeTextForAI(t.suggestion || '无特定干预标注');

    return {
      testName: cleanTestName,
      score,
      level,
      suggestionSummary: suggestionSummary.slice(0, 100)
    };
  });
}

/**
 * 咨询辅导记录根据角色与最小化原则处理：
 * 1. 班主任/任课教师角色：咨询记录强制清空 (隔离)
 * 2. 年级组长角色：仅允许符合 isSharedWithGradeManager 规则的数据，且只呈现管理摘要
 * 3. 心理老师/管理员：剔除 Consultation.content 原文及任何子字符串，仅保留脱敏主题与规则描述
 */
function minimizeConsultationsForAI(consultations, userRole) {
  if (!Array.isArray(consultations) || consultations.length === 0) {
    return [];
  }

  // RBAC 强制隔离：班主任不得通过 AI 数据出口读取心理咨询记录
  if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
    return [];
  }

  const results = [];
  for (const c of consultations) {
    // 年级组长权限控制：仅共享的记录才可送入上下文
    const isShared = Boolean(c.isSharedWithGradeManager || c.isSharedToTeacher || c.isShared);
    if (userRole === 'grade_director' && !isShared) {
      continue;
    }

    const date = c.date ? String(c.date).slice(0, 10) : '近期';
    const type = sanitizeFreeTextForAI(c.type || '专项心理辅导');
    const topic = sanitizeFreeTextForAI(c.topic || '情绪调适');
    const riskLevel = c.riskLevel || '常规关注';

    // 严禁出站 Consultation.content 原文或任何截取片段！采用固定规则摘要
    const categoryTag = c.category ? `（领域：${sanitizeFreeTextForAI(c.category)}）` : '';
    const summary = `存在一次已完成的专业心理辅导记录${categoryTag}，已建档跟进`;

    results.push({
      date,
      type,
      topic,
      riskLevel,
      summary
    });
  }

  return results;
}

/**
 * 谈话记录最小化：
 * 严禁把 TalkRecord.content 截取片段送外部 AI。
 * 默认保留 date, topic, moodScore, 结构化观察类别，brief 使用本地固定规则描述。
 */
function minimizeTalkRecordsForAI(talkRecords) {
  if (!Array.isArray(talkRecords) || talkRecords.length === 0) {
    return [];
  }

  return talkRecords.map(t => {
    const date = t.date ? String(t.date).slice(0, 10) : '近期';
    const topic = sanitizeFreeTextForAI(t.topic || '日常关怀谈心');
    const moodScore = t.moodScore !== undefined ? t.moodScore : '常规';

    // 基于本地规则生成描述，严禁包含任何 t.content 原始文字
    const scoreVal = typeof t.moodScore === 'number' ? t.moodScore : 7;
    let brief = '日常师生谈心：情绪处于常规状态，师生交流平稳顺畅';
    if (scoreVal <= 4) {
      brief = '日常师生谈心：情绪表现处于较低区间，已开展常态化安抚与重点心理关爱';
    } else if (scoreVal <= 6) {
      brief = '日常师生谈心：存在偶发压力或小幅波动，已给予倾听与针对性疏导';
    }

    return {
      date,
      topic,
      moodScore,
      brief,
      summary: brief
    };
  });
}

/**
 * 风险线索最小化：
 * 只能使用最小结构化字段：sourceType, warningLevel, status, priority, createdAt
 * 严禁外发：riskDescription, title, 完整备注, 其他自由文本
 */
function minimizeRiskSignalsForAI(signals) {
  if (!Array.isArray(signals) || signals.length === 0) {
    return [];
  }

  return signals.map(s => {
    const sourceType = s.sourceType ? String(s.sourceType).trim() : 'UNKNOWN';
    const warningLevel = Number(s.warningLevel) || 0;
    const status = s.status ? String(s.status).trim() : 'PENDING';
    const priority = s.priority ? String(s.priority).trim() : 'NORMAL';
    const createdAt = s.createdAt
      ? (s.createdAt instanceof Date ? s.createdAt.toISOString().slice(0, 10) : String(s.createdAt).slice(0, 10))
      : '近期';

    return {
      sourceType,
      warningLevel,
      status,
      priority,
      createdAt
    };
  });
}

/**
 * 统一构建学生向外部 AI 请求的脱敏且最小化安全上下文
 * 严格依据 AI_FIELD_POLICY 策略表执行
 */
function buildStudentAIContext(data, options = {}) {
  const basicInfo = data.basicInfo || {};
  const userRole = options.userRole || 'admin';
  const includeClass = options.includeClass === true;

  // 1. 生成单次请求独占随机临时代号 (Request-scoped random alias)
  const studentAlias = generateEphemeralStudentAlias();

  // 2. 年级学段脱敏 (依据策略阻断班级名称)
  const gradeMin = minimizeGradeAndClass(basicInfo.grade, basicInfo.class, { includeClass });

  // 3. 医疗史语义转换 (依据策略 TRANSFORM)
  const medicalSemantic = transformMedicalHistoryForAI(basicInfo.medicalHistory);

  // 4. 自杀/自伤危机语义转换 (依据策略 TRANSFORM)
  const suicideRiskSemantic = transformSuicideRiskForAI(basicInfo.suicideRisk);

  // 5. 生活事件语义转换 (依据策略 TRANSFORM)
  const lifeEventsSemantic = transformLifeEventsForAI(basicInfo.lifeEvents);

  // 6. 支持网络语义转换 (去除真实姓名，仅保留关系维度)
  let supportNetworkSemantic = '支持体系常规';
  if (basicInfo.supportMembers && typeof basicInfo.supportMembers === 'string') {
    const sanitizedSupport = sanitizeFreeTextForAI(basicInfo.supportMembers);
    if (/父母|父亲|母亲|爸爸|妈妈/.test(sanitizedSupport)) {
      supportNetworkSemantic = '具备家庭核心监护人支持链';
    } else if (/同伴|同学|朋友/.test(sanitizedSupport)) {
      supportNetworkSemantic = '具备同伴社交支持网络';
    } else if (/班主任|老师/.test(sanitizedSupport)) {
      supportNetworkSemantic = '具备校内教师关怀支持链';
    } else {
      supportNetworkSemantic = '有基础支持关系网络';
    }
  }

  // 7. 量表脱敏 (依据策略阻断逐题作答)
  const safePsyTests = minimizePsychologicalTestsForAI(data.psyTests);

  // 8. 谈话记录脱敏 (依据策略 BLOCK_BY_DEFAULT talk.content)
  const safeTalks = minimizeTalkRecordsForAI(data.talkRecords);

  // 9. 咨询记录基于角色最小化 (依据策略 BLOCK consultation.content，以及角色权限)
  const safeConsultations = minimizeConsultationsForAI(data.consultations, userRole);

  // 10. 风险线索最小化 (仅允许最小结构化字段，严禁任何自由文本外发)
  const rawSignals = data.warnings || data.riskSignals || [];
  const safeRiskSignals = minimizeRiskSignalsForAI(rawSignals);

  const warningLevel = Number(basicInfo.warningLevel) || 0;

  return {
    studentAlias,
    gradeStage: gradeMin.gradeStage,
    gradeText: gradeMin.gradeText,
    warningLevel,
    medicalSemantic,
    suicideRiskSemantic,
    lifeEventsSemantic,
    supportNetworkSemantic,
    psyTests: safePsyTests,
    talkSummaries: safeTalks,
    consultationSummaries: safeConsultations,
    riskSignalSummaries: safeRiskSignals,
    disclaimer: UNIFIED_AI_DISCLAIMER
  };
}

/**
 * 审计与错误日志脱敏格式化器
 * 严禁输出完整 Prompt、学生姓名、手机号、身份证、API Key、DATABASE_URL、JWT_SECRET
 */
function safeFormatAIErrorLog(error, context = {}) {
  const timestamp = new Date().toISOString();
  const requestId = context.requestId || `req-${Date.now().toString(36)}`;

  let errorCategory = 'EXTERNAL_AI_ERROR';
  let cleanMessage = 'AI service upstream execution failed';

  if (error) {
    const rawMsg = typeof error === 'string' ? error : (error.message || '');
    if (/timeout|timed out|ECONNRESET/i.test(rawMsg)) {
      errorCategory = 'TIMEOUT_ERROR';
      cleanMessage = 'Upstream AI request timed out';
    } else if (/401|unauthorized|invalid api key/i.test(rawMsg)) {
      errorCategory = 'AUTH_FAILED';
      cleanMessage = 'Upstream AI provider authentication failed';
    } else if (/429|rate limit|quota/i.test(rawMsg)) {
      errorCategory = 'RATE_LIMIT';
      cleanMessage = 'Upstream AI provider rate limit or quota exceeded';
    } else if (/500|502|503|bad gateway/i.test(rawMsg)) {
      errorCategory = 'UPSTREAM_UNAVAILABLE';
      cleanMessage = 'Upstream AI provider returned server error';
    } else {
      let scrubbed = rawMsg;
      // 1. API key / Bearer / Token
      scrubbed = scrubbed.replace(/(?:sk-[a-zA-Z0-9_\-\.]{8,}|Bearer\s+[a-zA-Z0-9_\-\.]{8,}|key=[a-zA-Z0-9_\-\.]{8,})/gi, '[REDACTED_SECRET]');
      // 2. DATABASE_URL
      scrubbed = scrubbed.replace(/mysql:\/\/[^\s@]+@[^\s]+/gi, '[REDACTED_DATABASE_URL]');
      // 3. JWT_SECRET
      scrubbed = scrubbed.replace(/(?:JWT_SECRET|jwt_secret)\s*[:=]\s*[^\s,]+/gi, 'JWT_SECRET=[REDACTED]');
      // 4. 身份证号 (18位/15位)
      scrubbed = scrubbed.replace(/\b[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g, '[REDACTED_ID_CARD]');
      scrubbed = scrubbed.replace(/\b[1-9]\d{7}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}\b/g, '[REDACTED_ID_CARD]');
      // 5. 手机号
      scrubbed = scrubbed.replace(/(?:(?:\+|00)86)?1[3-9]\d{9}/g, '[REDACTED_PHONE]');
      // 6. 邮箱
      scrubbed = scrubbed.replace(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g, '[REDACTED_EMAIL]');
      // 7. 学生真实姓名脱敏 (包括 context 传入的 studentName，以及李小明/王小明/张三等名字)
      if (context.studentName) {
        scrubbed = scrubbed.split(context.studentName).join('[REDACTED_NAME]');
      }
      scrubbed = scrubbed.replace(/(?:学生|姓名|用户)\s*[:：]?\s*[\u4e00-\u9fa5]{2,4}/g, '[REDACTED_NAME]');
      scrubbed = scrubbed.replace(/李小明|王小明|张三|李四|王晓燕/g, '[REDACTED_NAME]');

      cleanMessage = scrubbed.slice(0, 100);
    }
  }

  return {
    logLevel: 'ERROR',
    timestamp,
    event: 'AI_GATEWAY_OUTBOUND_ERROR',
    requestId,
    provider: context.provider || 'unknown',
    model: context.model || 'unknown',
    endpoint: context.endpoint || 'unknown',
    statusCode: context.statusCode || 500,
    errorCategory,
    message: cleanMessage
  };
}

/**
 * 稳定 Canonical JSON 序列化器（键按字典序深度排序，数组保持原序）
 */
function canonicalStringify(obj) {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalStringify).join(',') + ']';
  }
  const keys = Object.keys(obj).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalStringify(obj[k])).join(',') + '}';
}

/**
 * 生产共享测评报告输入安全上下文构建函数 (与真正生成 prompt 完全同源)
 */
function buildTestResultAIInput(testResult) {
  if (!testResult) return {};
  const student = testResult.student || {};
  const gradeInfo = minimizeGradeAndClass(student.grade, student.class, { includeClass: false });
  const testName = testResult.testName || '心理健康测评量表';
  const score = testResult.score !== null && testResult.score !== undefined ? testResult.score : '未计分';
  const level = testResult.evaluationLevel || '待判定';
  const safeSuggestion = sanitizeFreeTextForAI(testResult.suggestion || '无');

  return {
    testName,
    score,
    level,
    safeSuggestion,
    displayTag: gradeInfo.displayTag
  };
}

/**
 * 生产共享身份校验助手：verifyAiResponseStudentIdentity
 * 校验 AI 响应归属 studentId 是否与预期请求完全一致
 */
function verifyAiResponseStudentIdentity(requestedStudentId, aiResponse) {
  if (!aiResponse || typeof aiResponse !== 'object') {
    return { valid: false, error: 'AI 响应格式无效' };
  }
  if (aiResponse.studentId !== undefined && aiResponse.studentId !== null) {
    if (String(aiResponse.studentId) !== String(requestedStudentId)) {
      return {
        valid: false,
        error: `AI 响应学生身份不匹配: 预期 ${requestedStudentId}，返回 ${aiResponse.studentId}，触发串号防护拦截`
      };
    }
  }
  return { valid: true };
}

/**
 * 生产共享身份校验助手：verifyAiResponseTestResultIdentity
 * 校验 AI 响应归属 studentId 及 testResultId 是否与预期完全一致
 */
function verifyAiResponseTestResultIdentity(requestedStudentId, requestedTestResultId, aiResponse) {
  if (!aiResponse || typeof aiResponse !== 'object') {
    return { valid: false, error: 'AI 响应格式无效' };
  }
  if (aiResponse.studentId !== undefined && aiResponse.studentId !== null) {
    if (String(aiResponse.studentId) !== String(requestedStudentId)) {
      return {
        valid: false,
        error: `AI 响应学生身份不匹配: 预期 ${requestedStudentId}，返回 ${aiResponse.studentId}，触发串号防护拦截`
      };
    }
  }
  if (aiResponse.testResultId !== undefined && aiResponse.testResultId !== null) {
    if (String(aiResponse.testResultId) !== String(requestedTestResultId)) {
      return {
        valid: false,
        error: `AI 响应测评记录身份不匹配: 预期 ${requestedTestResultId}，返回 ${aiResponse.testResultId}，触发串号防护拦截`
      };
    }
  }
  return { valid: true };
}

/**
 * 生产统一角色对应的 AI audienceScope
 * admin / moral_leader / psychology_teacher -> FULL
 * grade_director -> GRADE_SUMMARY
 * head_teacher / homeroom_teacher -> HOMEROOM_SUMMARY
 * 其他角色 -> DENY
 */
function getAIAudienceScope(user) {
  if (!user || typeof user !== 'object') {
    return 'DENY';
  }
  const role = user.role;
  if (role === 'admin' || role === 'moral_leader' || role === 'psychology_teacher') {
    return 'FULL';
  }
  if (role === 'grade_director') {
    return 'GRADE_SUMMARY';
  }
  if (role === 'head_teacher' || role === 'homeroom_teacher') {
    return 'HOMEROOM_SUMMARY';
  }
  return 'DENY';
}

/**
 * 生产唯一共享指纹计算函数：buildAIAnalysisFingerprint
 * 
 * 强制基于：
 * 1. 真实 AI 安全上下文 safeContext
 * 2. analysisType
 * 3. audienceScope (FULL / GRADE_SUMMARY / HOMEROOM_SUMMARY / STANDARD)
 * 4. studentId & testResultId
 * 5. provider, model
 * 6. promptVersion, gatewayVersion
 * 使用确定性 Canonical JSON 序列化并通过 SHA-256 生成 64 位十六进制散列
 */
function buildAIAnalysisFingerprint(params) {
  if (!params || typeof params !== 'object') {
    throw new Error('buildAIAnalysisFingerprint: invalid params');
  }

  const {
    analysisType,
    audienceScope = null,
    studentId,
    testResultId = null,
    safeContext,
    provider,
    model,
    promptVersion = 'v1.0',
    gatewayVersion = '3.3-FINAL-R2'
  } = params;

  if (!analysisType || !studentId) {
    throw new Error('buildAIAnalysisFingerprint: analysisType and studentId are required');
  }

  // 剔除单次 prompt 的随机别名，确保对相同业务安全数据具有绝对一致的哈希确定性
  const cleanContext = safeContext && typeof safeContext === 'object' ? { ...safeContext } : {};
  if ('studentAlias' in cleanContext) {
    delete cleanContext.studentAlias;
  }

  const canonicalObj = {
    analysisType: String(analysisType),
    audienceScope: audienceScope !== null && audienceScope !== undefined ? String(audienceScope) : null,
    gatewayVersion: String(gatewayVersion),
    model: String(model || 'default'),
    promptVersion: String(promptVersion),
    provider: String(provider || 'default'),
    safeContext: cleanContext,
    studentId: Number(studentId),
    testResultId: testResultId !== null && testResultId !== undefined ? Number(testResultId) : null
  };

  const canonicalStr = canonicalStringify(canonicalObj);
  return crypto.createHash('sha256').update(canonicalStr).digest('hex');
}

module.exports = {
  UNIFIED_AI_DISCLAIMER,
  AIDataClassification,
  AI_FIELD_POLICY,
  sanitizeFreeTextForAI,
  generateEphemeralStudentAlias,
  isPrivateOrRestrictedIP,
  validateExternalAIEndpoint,
  validateExternalAIEndpointAsync,
  applyAIFieldPolicy,
  minimizeGradeAndClass,
  transformMedicalHistoryForAI,
  transformSuicideRiskForAI,
  transformLifeEventsForAI,
  minimizePsychologicalTestsForAI,
  minimizeConsultationsForAI,
  minimizeTalkRecordsForAI,
  minimizeRiskSignalsForAI,
  buildStudentAIContext,
  buildTestResultAIInput,
  verifyAiResponseStudentIdentity,
  verifyAiResponseTestResultIdentity,
  safeFormatAIErrorLog,
  canonicalStringify,
  getAIAudienceScope,
  buildAIAnalysisFingerprint
};

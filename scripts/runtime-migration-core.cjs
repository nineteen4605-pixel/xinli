/**
 * scripts/runtime-migration-core.cjs
 *
 * Stage 3.3-FINAL-R2-B2-FINAL: 运行时数据迁移核心逻辑共享模块
 * 供 migrate-runtime-data-to-mysql.ts 与 test_runtime_migration.cjs 共同引用。
 */

const crypto = require('crypto');
const path = require('path');
const { validateExternalAIEndpoint } = require('../src/server/ai/aiDataGatewayCore.cjs');

/**
 * 规范的学生身份解析函数
 * 规则固定：
 * A. 如果 legacy studentId 是严格正整数：先尝试 Student.id (允许 isDeleted=true)。
 * B. 如果未匹配：用完整原字符串匹配 Student.studentNumber (允许 isDeleted=true)。
 * C. 如果原值格式为 Sxxxx：只允许去掉一个 S 后匹配 Student.studentNumber (禁止当 Student.id，允许 isDeleted=true)。
 * D. 姓名 fallback 只有 studentName, grade, className 三个字段全部非空时才能执行。
 *    必须严格：s.name === studentName && s.grade === grade && s.class === className。
 * 结果只能：RESOLVED, UNRESOLVED, AMBIGUOUS。
 */
function resolveLegacyObservationStudent(legacy, students) {
  if (!legacy || !Array.isArray(students)) {
    return { status: 'UNRESOLVED', studentId: null, matchedCount: 0 };
  }

  // 历史数据迁移允许匹配已归档或软删除学生
  const allStudents = students;
  const rawStudentId = legacy.studentId != null ? String(legacy.studentId).trim() : '';

  // A. 严格正整数格式，先尝试 Student.id 精确匹配
  if (/^\d+$/.test(rawStudentId)) {
    const numericId = Number(rawStudentId);
    if (Number.isInteger(numericId) && numericId > 0) {
      const matchById = allStudents.find(s => s.id === numericId);
      if (matchById) {
        return {
          status: 'RESOLVED',
          studentId: matchById.id,
          matchedCount: 1,
          matchedStudent: matchById,
          reason: 'Matched by Student.id'
        };
      }
    }
  }

  // B. 未匹配时，用完整原字符串匹配 Student.studentNumber
  if (rawStudentId) {
    const matchesByNumber = allStudents.filter(s => s.studentNumber === rawStudentId);
    if (matchesByNumber.length === 1) {
      return {
        status: 'RESOLVED',
        studentId: matchesByNumber[0].id,
        matchedCount: 1,
        matchedStudent: matchesByNumber[0],
        reason: 'Matched by exact Student.studentNumber'
      };
    } else if (matchesByNumber.length > 1) {
      return {
        status: 'AMBIGUOUS',
        studentId: null,
        matchedCount: matchesByNumber.length,
        reason: 'Multiple students match studentNumber'
      };
    }
  }

  // C. 如果原值格式为 Sxxxx：只允许去掉一个 S 后匹配 Student.studentNumber (禁止当 Student.id)
  if (/^[sS].+$/.test(rawStudentId)) {
    const strippedNumber = rawStudentId.slice(1).trim();
    if (strippedNumber) {
      const matchesByStrippedNumber = allStudents.filter(s => s.studentNumber === strippedNumber);
      if (matchesByStrippedNumber.length === 1) {
        return {
          status: 'RESOLVED',
          studentId: matchesByStrippedNumber[0].id,
          matchedCount: 1,
          matchedStudent: matchesByStrippedNumber[0],
          reason: 'Matched by S-stripped Student.studentNumber'
        };
      } else if (matchesByStrippedNumber.length > 1) {
        return {
          status: 'AMBIGUOUS',
          studentId: null,
          matchedCount: matchesByStrippedNumber.length,
          reason: 'Multiple students match S-stripped studentNumber'
        };
      }
    }
  }

  // D. 姓名 fallback 只有 studentName, grade, className 三个字段全部非空时才能执行
  const targetName = (legacy.studentName || '').trim();
  const targetClass = (legacy.className || legacy.class || '').trim();
  const targetGrade = (legacy.grade || '').trim();

  // 必须三者全部非空，严禁缺项 fallback
  if (targetName && targetClass && targetGrade) {
    const matchesByNameAndClass = allStudents.filter(s => {
      return s.name === targetName && s.grade === targetGrade && s.class === targetClass;
    });

    if (matchesByNameAndClass.length === 1) {
      return {
        status: 'RESOLVED',
        studentId: matchesByNameAndClass[0].id,
        matchedCount: 1,
        matchedStudent: matchesByNameAndClass[0],
        reason: 'Matched by studentName and grade and class'
      };
    } else if (matchesByNameAndClass.length > 1) {
      return {
        status: 'AMBIGUOUS',
        studentId: null,
        matchedCount: matchesByNameAndClass.length,
        reason: `Ambiguous match: found ${matchesByNameAndClass.length} students with same name, grade and class`
      };
    }
  }

  return {
    status: 'UNRESOLVED',
    studentId: null,
    matchedCount: 0,
    reason: 'No matching student found or missing required grade/class for fallback'
  };
}

/**
 * 日期解析函数 (Fail-Closed)
 * 禁止 || new Date()，禁止三元运算符伪造当前时间
 */
function parseRequiredLegacyDate(value) {
  if (value == null || value === '') {
    return { valid: false, status: 'INVALID_DATE', error: 'MISSING_DATE', date: null };
  }
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) {
    return { valid: false, status: 'INVALID_DATE', error: 'INVALID_DATE', date: null };
  }
  return { valid: true, status: 'VALID', date: d };
}

/**
 * observations.json 源文件解析
 */
function parseLegacyObservationsJson(content) {
  if (typeof content !== 'string') {
    return { valid: false, error: 'NOT_STRING', data: null };
  }
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch (err) {
    return { valid: false, error: 'JSON_PARSE_ERROR', data: null };
  }
  if (!Array.isArray(parsed)) {
    return { valid: false, error: 'NOT_ARRAY', data: null };
  }
  return { valid: true, data: parsed };
}

/**
 * Student.observationLogs 解析
 */
function parseStudentObservationLogs(content) {
  if (typeof content !== 'string') {
    return { valid: false, error: 'INVALID_LOGS', data: null };
  }
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch (err) {
    return { valid: false, error: 'INVALID_LOGS', data: null };
  }
  if (!Array.isArray(parsed)) {
    return { valid: false, error: 'INVALID_LOGS', data: null };
  }
  return { valid: true, data: parsed };
}

/**
 * 确定性 Observation legacyId 派生 (完全幂等，禁止 randomBytes 与运行时时间)
 */
function generateDeterministicObservationLegacyId(input) {
  const reportedAtIso = input.reportedAt instanceof Date
    ? input.reportedAt.toISOString()
    : new Date(input.reportedAt).toISOString();

  const sortedTags = Array.isArray(input.tags)
    ? [...input.tags].sort().join(',')
    : String(input.tags || '');

  const payload = [
    input.source || 'OBSERVATION',
    String(input.studentIdentity || ''),
    reportedAtIso,
    sortedTags,
    input.remark || ''
  ].join(':::');

  const hash = crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);
  return `obs-import-${hash}`;
}

/**
 * 确定性 FollowUp legacyId 派生 (完全幂等，禁止 randomBytes 与运行时时间)
 */
function generateDeterministicFollowUpLegacyId(input) {
  const timeIso = input.timestamp instanceof Date
    ? input.timestamp.toISOString()
    : new Date(input.timestamp).toISOString();

  const payload = [
    input.parentLegacyId,
    timeIso,
    String(input.author || ''),
    input.content || ''
  ].join(':::');

  const hash = crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);
  return `fol-import-${hash}`;
}

/**
 * 外键预检 (reporterId / authorId)
 */
function resolveForeignKeyId(rawId, validUserIds) {
  if (rawId == null || rawId === '') return null;
  const num = Number(rawId);
  if (Number.isInteger(num) && num > 0 && validUserIds.has(num)) {
    return num;
  }
  return null;
}

/**
 * 完整 Observation 冲突比较
 * 必须严格比较 12 个字段，标准化 ISO 时间，严禁 60 秒误差
 * 返回 'DUPLICATE' | 'CONFLICTING_DUPLICATE'
 */
function checkObservationDuplicate(existing, incoming) {
  const normalizeStr = (v) => (v == null ? null : String(v));
  const normalizeBool = (v) => Boolean(v);

  if (existing.studentId !== incoming.studentId) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.studentNameSnapshot) !== normalizeStr(incoming.studentNameSnapshot)) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.gradeSnapshot) !== normalizeStr(incoming.gradeSnapshot)) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.classNameSnapshot) !== normalizeStr(incoming.classNameSnapshot)) return 'CONFLICTING_DUPLICATE';
  if (existing.reporterId !== incoming.reporterId) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.reporterNameSnapshot) !== normalizeStr(incoming.reporterNameSnapshot)) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.tagsJson) !== normalizeStr(incoming.tagsJson)) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.remark) !== normalizeStr(incoming.remark)) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.status) !== normalizeStr(incoming.status)) return 'CONFLICTING_DUPLICATE';

  const t1 = existing.reportedAt instanceof Date ? existing.reportedAt.toISOString() : new Date(existing.reportedAt).toISOString();
  const t2 = incoming.reportedAt instanceof Date ? incoming.reportedAt.toISOString() : new Date(incoming.reportedAt).toISOString();
  if (t1 !== t2) return 'CONFLICTING_DUPLICATE';

  if (normalizeBool(existing.isAnonymous) !== normalizeBool(incoming.isAnonymous)) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.sourceType) !== normalizeStr(incoming.sourceType)) return 'CONFLICTING_DUPLICATE';

  return 'DUPLICATE';
}

/**
 * R2-B2-FINAL: FollowUp 冲突比较
 * 必须先比较父级 Observation legacyId（如果两者都提供了 parentLegacyId）
 * 比较 authorId, authorNameSnapshot, content, createdAt (标准化 ISO)
 * 只要 parentLegacyId 不同，或者任一字段不同，返回 'CONFLICTING_DUPLICATE'
 * 全部相同返回 'DUPLICATE'
 */
function checkFollowUpDuplicate(existing, incoming) {
  const normalizeStr = (v) => (v == null ? null : String(v));

  // 校验父 Observation 关联
  if (existing.parentLegacyId && incoming.parentLegacyId) {
    if (normalizeStr(existing.parentLegacyId) !== normalizeStr(incoming.parentLegacyId)) {
      return 'CONFLICTING_DUPLICATE';
    }
  }

  if (existing.authorId !== incoming.authorId) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.authorNameSnapshot) !== normalizeStr(incoming.authorNameSnapshot)) return 'CONFLICTING_DUPLICATE';
  if (normalizeStr(existing.content) !== normalizeStr(incoming.content)) return 'CONFLICTING_DUPLICATE';

  const t1 = existing.createdAt instanceof Date ? existing.createdAt.toISOString() : new Date(existing.createdAt).toISOString();
  const t2 = incoming.createdAt instanceof Date ? incoming.createdAt.toISOString() : new Date(incoming.createdAt).toISOString();
  if (t1 !== t2) return 'CONFLICTING_DUPLICATE';

  return 'DUPLICATE';
}

/**
 * R2-B2-FINAL: FollowUp 必须全局绑定唯一父 Observation
 * 记录与校验映射关系：
 * 返回 'NEW' | 'MATCH' | 'FOLLOWUP_PARENT_CONFLICT'
 */
function trackFollowUpParent(map, followUpLegacyId, parentObservationLegacyId) {
  if (!followUpLegacyId || !parentObservationLegacyId) return 'INVALID';
  if (map.has(followUpLegacyId)) {
    const existingParent = map.get(followUpLegacyId);
    if (existingParent !== parentObservationLegacyId) {
      return 'FOLLOWUP_PARENT_CONFLICT';
    }
    return 'MATCH';
  }
  map.set(followUpLegacyId, parentObservationLegacyId);
  return 'NEW';
}

/**
 * ai_config.json 数据校验与缺项防伪造检查 (Fail-Closed)
 * 缺少 provider、selectedModel、baseUrl 任意必要字段必须拒绝，不得补默认值。
 */
function validateAiConfigContent(rawJson, options) {
  const hasEncryptionKey = Boolean(options && options.hasEncryptionKey);

  if (!rawJson || typeof rawJson !== 'object') {
    return {
      valid: false,
      fileFound: false,
      hasKey: false,
      encryptionReady: hasEncryptionKey,
      endpointValid: true,
      status: 'INVALID_JSON_OBJECT',
      error: 'ai_config.json 内容必须是非空 JSON 对象'
    };
  }

  // 必须明确检查必要字段，禁止自动补 deepseek / deepseek-chat
  if (typeof rawJson.provider !== 'string' || !rawJson.provider.trim()) {
    return {
      valid: false,
      fileFound: true,
      hasKey: false,
      encryptionReady: hasEncryptionKey,
      endpointValid: true,
      status: 'MISSING_PROVIDER',
      error: 'ai_config.json 缺少必要字段 provider'
    };
  }

  if (typeof rawJson.selectedModel !== 'string' || !rawJson.selectedModel.trim()) {
    return {
      valid: false,
      fileFound: true,
      hasKey: false,
      encryptionReady: hasEncryptionKey,
      endpointValid: true,
      status: 'MISSING_MODEL',
      error: 'ai_config.json 缺少必要字段 selectedModel'
    };
  }

  if (typeof rawJson.baseUrl !== 'string' || !rawJson.baseUrl.trim()) {
    return {
      valid: false,
      fileFound: true,
      hasKey: false,
      encryptionReady: hasEncryptionKey,
      endpointValid: true,
      status: 'MISSING_BASE_URL',
      error: 'ai_config.json 缺少必要字段 baseUrl'
    };
  }

  const provider = rawJson.provider.trim();
  const selectedModel = rawJson.selectedModel.trim();
  const baseUrl = rawJson.baseUrl.trim();
  const systemPrompt = typeof rawJson.systemPrompt === 'string' ? rawJson.systemPrompt.trim() : '';
  const apiKey = typeof rawJson.apiKey === 'string' ? rawJson.apiKey.trim() : '';
  const hasKey = Boolean(apiKey);

  // 检查加密密钥配置 (Fail-Closed)
  if (hasKey && !hasEncryptionKey) {
    return {
      valid: false,
      fileFound: true,
      hasKey: true,
      encryptionReady: false,
      endpointValid: true,
      status: 'BLOCKED_MISSING_ENCRYPTION_KEY',
      error: '旧配置包含 apiKey，但缺少 AI_CONFIG_ENCRYPTION_KEY 环境变量，阻止写入空密文'
    };
  }

  // 校验 baseUrl
  const endpointCheck = validateExternalAIEndpoint(baseUrl);
  if (!endpointCheck.valid) {
    return {
      valid: false,
      fileFound: true,
      hasKey,
      encryptionReady: hasEncryptionKey,
      endpointValid: false,
      status: 'INVALID_ENDPOINT',
      error: `baseUrl 校验未通过: ${endpointCheck.error}`
    };
  }

  return {
    valid: true,
    fileFound: true,
    hasKey,
    encryptionReady: hasEncryptionKey,
    endpointValid: true,
    status: 'READY',
    config: {
      provider,
      selectedModel,
      baseUrl,
      systemPrompt,
      apiKey
    }
  };
}

/**
 * R2-B2-FINAL: 对 ai_config.json 原始文件字符串做统一安全校验 (Fail-Closed)
 * 空字符串或纯空白字符串必须返回 EMPTY_AI_CONFIG_FILE 状态阻断！
 */
function validateAiConfigFileContent(rawString, options) {
  if (typeof rawString !== 'string') {
    return {
      valid: false,
      status: 'EMPTY_AI_CONFIG_FILE',
      error: 'ai_config.json 内容必须为字符串'
    };
  }
  const trimmed = rawString.trim();
  if (!trimmed) {
    return {
      valid: false,
      status: 'EMPTY_AI_CONFIG_FILE',
      error: 'ai_config.json 内容为空或只有空白字符'
    };
  }
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (e) {
    return {
      valid: false,
      status: 'JSON_PARSE_ERROR',
      error: `ai_config.json JSON 解析失败: ${e.message}`
    };
  }
  return validateAiConfigContent(parsed, options);
}

/**
 * R2-B2-LAST-FIX: 合并具有相同 legacyId 的 Observation 记录
 * 规则：
 * 1. 先校验 Observation 主体是否重复/冲突 (checkObservationDuplicate)
 * 2. 若主体冲突 ('CONFLICTING_DUPLICATE')：
 *    - 禁止合并 FollowUp
 *    - 返回 observationStatus: 'CONFLICTING_DUPLICATE', followUpConflicts: 0, mergedFollowUps: existing.followUps
 * 3. 若主体完全一致 ('DUPLICATE')：
 *    - 遍历 incoming.followUps
 *    - 若 existing 中不存在同 legacyId 的 FollowUp，则推入合并列表
 *    - 若已存在同 legacyId 的 FollowUp，调用 checkFollowUpDuplicate 比较：
 *      - 若 CONFLICTING_DUPLICATE，计数 followUpConflicts++，不覆盖原记录
 *      - 若 DUPLICATE，仅保留一份，不产生重复记录
 *    - 返回 observationStatus: 'DUPLICATE', followUpConflicts, mergedFollowUps
 */
function mergeDuplicateObservation(existing, incoming) {
  const observationStatus = checkObservationDuplicate(existing, incoming);
  if (observationStatus === 'CONFLICTING_DUPLICATE') {
    return {
      observationStatus,
      followUpConflicts: 0,
      mergedFollowUps: Array.isArray(existing.followUps) ? [...existing.followUps] : []
    };
  }

  let followUpConflicts = 0;
  const mergedFollowUps = Array.isArray(existing.followUps) ? [...existing.followUps] : [];

  if (Array.isArray(incoming.followUps)) {
    for (const fu of incoming.followUps) {
      const existingFu = mergedFollowUps.find(f => f.legacyId === fu.legacyId);
      if (!existingFu) {
        mergedFollowUps.push(fu);
      } else {
        const fuStatus = checkFollowUpDuplicate(existingFu, fu);
        if (fuStatus === 'CONFLICTING_DUPLICATE') {
          followUpConflicts++;
        }
      }
    }
  }

  return {
    observationStatus: 'DUPLICATE',
    followUpConflicts,
    mergedFollowUps
  };
}

module.exports = {
  resolveLegacyObservationStudent,
  parseRequiredLegacyDate,
  parseLegacyObservationsJson,
  parseStudentObservationLogs,
  generateDeterministicObservationLegacyId,
  generateDeterministicFollowUpLegacyId,
  resolveForeignKeyId,
  checkObservationDuplicate,
  checkFollowUpDuplicate,
  trackFollowUpParent,
  validateAiConfigContent,
  validateAiConfigFileContent,
  mergeDuplicateObservation
};

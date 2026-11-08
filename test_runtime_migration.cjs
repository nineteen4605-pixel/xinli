/**
 * test_runtime_migration.cjs
 *
 * Stage 3.3-FINAL-R2-B2-FINAL: 运行时数据迁移共享核心函数专项测试
 * 严格直接 require scripts/runtime-migration-core.cjs，禁止在测试中复制生产算法。
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const {
  resolveLegacyObservationStudent,
  generateDeterministicObservationLegacyId,
  generateDeterministicFollowUpLegacyId,
  resolveForeignKeyId,
  checkObservationDuplicate,
  checkFollowUpDuplicate,
  trackFollowUpParent,
  validateAiConfigContent,
  validateAiConfigFileContent,
  parseRequiredLegacyDate,
  parseLegacyObservationsJson,
  parseStudentObservationLogs,
  mergeDuplicateObservation
} = require('./scripts/runtime-migration-core.cjs');

console.log('====================================================');
console.log('🧪 启动 Stage 3.3-FINAL-R2-B2-FINAL: 数据迁移核心逻辑真实测试');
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

// 模拟学生数据集
const mockStudents = [
  { id: 16, studentNumber: '20260016', name: '张小明', grade: '高一', class: '1班', isDeleted: false },
  { id: 101, studentNumber: '20260101', name: '李华', grade: '高一', class: '2班', isDeleted: false },
  { id: 202, studentNumber: '17865791709555409', name: '王强', grade: '高二', class: '3班', isDeleted: false },
  { id: 301, studentNumber: '20260301', name: '赵同名', grade: '高三', class: '1班', isDeleted: false },
  { id: 302, studentNumber: '20260302', name: '赵同名', grade: '高三', class: '1班', isDeleted: false },
  { id: 401, studentNumber: '20260401', name: '单名唯一', grade: '高一', class: '5班', isDeleted: false },
  { id: 505, studentNumber: '20260505', name: '已删除学生', grade: '高一', class: '8班', isDeleted: true },
  { id: 606, studentNumber: '20260606', name: '无班级学生', grade: '高二', class: null, isDeleted: false }
];

// 基础原有测试 1-13
runTest('基础-1: DB id=16, legacy=16 -> RESOLVED id16', () => {
  const res = resolveLegacyObservationStudent({ studentId: 16 }, mockStudents);
  assert.strictEqual(res.status, 'RESOLVED');
  assert.strictEqual(res.studentId, 16);
  assert.strictEqual(res.matchedStudent?.name, '张小明');
});

runTest('基础-2: studentNumber=20260101, legacy="20260101", DB id不存在20260101 -> studentNumber匹配', () => {
  const res = resolveLegacyObservationStudent({ studentId: '20260101' }, mockStudents);
  assert.strictEqual(res.status, 'RESOLVED');
  assert.strictEqual(res.studentId, 101);
  assert.strictEqual(res.matchedStudent?.studentNumber, '20260101');
});

runTest('基础-3: studentNumber=178657..., legacy="S178657..." -> studentNumber匹配', () => {
  const res = resolveLegacyObservationStudent({ studentId: 'S17865791709555409' }, mockStudents);
  assert.strictEqual(res.status, 'RESOLVED');
  assert.strictEqual(res.studentId, 202);
  assert.strictEqual(res.matchedStudent?.name, '王强');
});

runTest('基础-4: 姓名+年级+班级唯一 -> RESOLVED', () => {
  const res = resolveLegacyObservationStudent({
    studentName: '单名唯一',
    grade: '高一',
    className: '5班'
  }, mockStudents);
  assert.strictEqual(res.status, 'RESOLVED');
  assert.strictEqual(res.studentId, 401);
});

runTest('基础-5: 存在两名相同候选 -> AMBIGUOUS', () => {
  const res = resolveLegacyObservationStudent({
    studentName: '赵同名',
    grade: '高三',
    className: '1班'
  }, mockStudents);
  assert.strictEqual(res.status, 'AMBIGUOUS');
  assert.strictEqual(res.studentId, null);
  assert.strictEqual(res.matchedCount, 2);
});

runTest('基础-6: 完全找不到 -> UNRESOLVED', () => {
  const res = resolveLegacyObservationStudent({
    studentName: '不存在的学生',
    grade: '高一',
    className: '9班'
  }, mockStudents);
  assert.strictEqual(res.status, 'UNRESOLVED');
  assert.strictEqual(res.studentId, null);
});

runTest('基础-7: Observation无ID: 执行两次ID相同', () => {
  const input = {
    source: 'FILE_OBSERVATION',
    studentIdentity: '张小明',
    reportedAt: '2026-03-01T10:00:00.000Z',
    tags: ['情绪波动', '人际关系'],
    remark: '测试观察内容'
  };
  const id1 = generateDeterministicObservationLegacyId(input);
  const id2 = generateDeterministicObservationLegacyId(input);
  assert.ok(id1.startsWith('obs-import-'));
  assert.strictEqual(id1, id2);
  for (let i = 0; i < 100; i++) {
    assert.strictEqual(generateDeterministicObservationLegacyId(input), id1);
  }
});

runTest('基础-8: FollowUp无ID: 执行两次ID相同', () => {
  const fuInput = {
    parentLegacyId: 'obs-import-12345678',
    timestamp: '2026-03-02T14:30:00.000Z',
    author: 1,
    content: '已跟进反馈'
  };
  const fuId1 = generateDeterministicFollowUpLegacyId(fuInput);
  const fuId2 = generateDeterministicFollowUpLegacyId(fuInput);
  assert.ok(fuId1.startsWith('fol-import-'));
  assert.strictEqual(fuId1, fuId2);
  for (let i = 0; i < 100; i++) {
    assert.strictEqual(generateDeterministicFollowUpLegacyId(fuInput), fuId1);
  }
});

runTest('基础-9: 不存在的reporterId -> null', () => {
  const validUserIds = new Set([1, 2, 5]);
  assert.strictEqual(resolveForeignKeyId(1, validUserIds), 1);
  assert.strictEqual(resolveForeignKeyId(999, validUserIds), null);
  assert.strictEqual(resolveForeignKeyId('invalid', validUserIds), null);
});

runTest('基础-10: 不存在的authorId -> null', () => {
  const validUserIds = new Set([1, 2, 5]);
  assert.strictEqual(resolveForeignKeyId(2, validUserIds), 2);
  assert.strictEqual(resolveForeignKeyId(888, validUserIds), null);
  assert.strictEqual(resolveForeignKeyId(null, validUserIds), null);
});

runTest('基础-11: 相同legacyId相同内容 -> DUPLICATE', () => {
  const rec1 = {
    studentId: 16,
    studentNameSnapshot: '张小明',
    gradeSnapshot: '高一',
    classNameSnapshot: '1班',
    reporterId: 1,
    reporterNameSnapshot: '王老师',
    tagsJson: '["情绪波动"]',
    remark: '课堂表现正常',
    status: 'REPORTED',
    reportedAt: new Date('2026-03-01T10:00:00.000Z'),
    isAnonymous: false,
    sourceType: 'FILE_IMPORT'
  };
  const rec2Same = {
    ...rec1,
    reportedAt: new Date('2026-03-01T10:00:00.000Z')
  };
  const result = checkObservationDuplicate(rec1, rec2Same);
  assert.strictEqual(result, 'DUPLICATE');
});

runTest('基础-12: 相同legacyId不同内容 -> CONFLICTING_DUPLICATE', () => {
  const rec1 = {
    studentId: 16,
    studentNameSnapshot: '张小明',
    gradeSnapshot: '高一',
    classNameSnapshot: '1班',
    reporterId: 1,
    reporterNameSnapshot: '王老师',
    tagsJson: '["情绪波动"]',
    remark: '课堂表现正常',
    status: 'REPORTED',
    reportedAt: new Date('2026-03-01T10:00:00.000Z'),
    isAnonymous: false,
    sourceType: 'FILE_IMPORT'
  };
  const rec3DifferentStudent = {
    ...rec1,
    studentId: 101
  };
  const result = checkObservationDuplicate(rec1, rec3DifferentStudent);
  assert.strictEqual(result, 'CONFLICTING_DUPLICATE');
});

runTest('基础-13: 旧apiKey有值但缺encryption key -> BLOCKED', () => {
  const rawAiConfig = {
    provider: 'deepseek',
    selectedModel: 'deepseek-chat',
    baseUrl: 'https://api.deepseek.com',
    apiKey: 'sk-test1234567890'
  };
  const res = validateAiConfigContent(rawAiConfig, { hasEncryptionKey: false });
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.status, 'BLOCKED_MISSING_ENCRYPTION_KEY');
});

// ====================================================
// FIX2 历史新增测试 14-27
// ====================================================

// 14. 只有 studentName，没有 grade/class -> UNRESOLVED
runTest('新增-1: 只有 studentName，没有 grade/class -> UNRESOLVED', () => {
  const res = resolveLegacyObservationStudent({
    studentName: '单名唯一'
  }, mockStudents);
  assert.strictEqual(res.status, 'UNRESOLVED');
  assert.strictEqual(res.studentId, null);
});

// 15. 源有 studentName+grade+class，候选 Student.class=null -> UNRESOLVED
runTest('新增-2: 源有 studentName+grade+class，候选 Student.class=null -> UNRESOLVED', () => {
  const res = resolveLegacyObservationStudent({
    studentName: '无班级学生',
    grade: '高二',
    className: '1班'
  }, mockStudents);
  assert.strictEqual(res.status, 'UNRESOLVED');
  assert.strictEqual(res.studentId, null);
});

// 16. isDeleted=true 的 Student，legacy 使用精确 Student.id -> RESOLVED
runTest('新增-3: isDeleted=true 的 Student，legacy 使用精确 Student.id -> RESOLVED', () => {
  const res = resolveLegacyObservationStudent({ studentId: 505 }, mockStudents);
  assert.strictEqual(res.status, 'RESOLVED');
  assert.strictEqual(res.studentId, 505);
  assert.strictEqual(res.matchedStudent?.name, '已删除学生');
});

// 17. 缺 reportedAt -> INVALID_DATE
runTest('新增-4: 缺 reportedAt -> INVALID_DATE', () => {
  const resNull = parseRequiredLegacyDate(null);
  assert.strictEqual(resNull.status, 'INVALID_DATE');
  assert.strictEqual(resNull.valid, false);

  const resUndefined = parseRequiredLegacyDate(undefined);
  assert.strictEqual(resUndefined.status, 'INVALID_DATE');
  assert.strictEqual(resUndefined.valid, false);

  const resEmpty = parseRequiredLegacyDate('');
  assert.strictEqual(resEmpty.status, 'INVALID_DATE');
  assert.strictEqual(resEmpty.valid, false);
});

// 18. 非法 reportedAt -> INVALID_DATE
runTest('新增-5: 非法 reportedAt -> INVALID_DATE', () => {
  const res = parseRequiredLegacyDate('not-a-valid-date-string');
  assert.strictEqual(res.status, 'INVALID_DATE');
  assert.strictEqual(res.valid, false);

  const resValid = parseRequiredLegacyDate('2026-03-01T10:00:00.000Z');
  assert.strictEqual(resValid.status, 'VALID');
  assert.strictEqual(resValid.valid, true);
  assert.ok(resValid.date instanceof Date);
});

// 19. 相同 Observation legacyId，只修改 status -> CONFLICTING_DUPLICATE
runTest('新增-6: 相同 Observation legacyId，只修改 status -> CONFLICTING_DUPLICATE', () => {
  const base = {
    studentId: 16,
    studentNameSnapshot: '张小明',
    gradeSnapshot: '高一',
    classNameSnapshot: '1班',
    reporterId: 1,
    reporterNameSnapshot: '王老师',
    tagsJson: '["情绪波动"]',
    remark: '课堂表现正常',
    status: 'REPORTED',
    reportedAt: new Date('2026-03-01T10:00:00.000Z'),
    isAnonymous: false,
    sourceType: 'FILE_IMPORT'
  };
  const diffStatus = { ...base, status: 'FOLLOWED_UP' };
  assert.strictEqual(checkObservationDuplicate(base, diffStatus), 'CONFLICTING_DUPLICATE');
});

// 20. 只修改 reporterId -> CONFLICTING_DUPLICATE
runTest('新增-7: 只修改 reporterId -> CONFLICTING_DUPLICATE', () => {
  const base = {
    studentId: 16,
    studentNameSnapshot: '张小明',
    gradeSnapshot: '高一',
    classNameSnapshot: '1班',
    reporterId: 1,
    reporterNameSnapshot: '王老师',
    tagsJson: '["情绪波动"]',
    remark: '课堂表现正常',
    status: 'REPORTED',
    reportedAt: new Date('2026-03-01T10:00:00.000Z'),
    isAnonymous: false,
    sourceType: 'FILE_IMPORT'
  };
  const diffReporter = { ...base, reporterId: 2 };
  assert.strictEqual(checkObservationDuplicate(base, diffReporter), 'CONFLICTING_DUPLICATE');
});

// 21. 只修改 isAnonymous -> CONFLICTING_DUPLICATE
runTest('新增-8: 只修改 isAnonymous -> CONFLICTING_DUPLICATE', () => {
  const base = {
    studentId: 16,
    studentNameSnapshot: '张小明',
    gradeSnapshot: '高一',
    classNameSnapshot: '1班',
    reporterId: 1,
    reporterNameSnapshot: '王老师',
    tagsJson: '["情绪波动"]',
    remark: '课堂表现正常',
    status: 'REPORTED',
    reportedAt: new Date('2026-03-01T10:00:00.000Z'),
    isAnonymous: false,
    sourceType: 'FILE_IMPORT'
  };
  const diffAnon = { ...base, isAnonymous: true };
  assert.strictEqual(checkObservationDuplicate(base, diffAnon), 'CONFLICTING_DUPLICATE');
});

// 22. 只修改 sourceType -> CONFLICTING_DUPLICATE
runTest('新增-9: 只修改 sourceType -> CONFLICTING_DUPLICATE', () => {
  const base = {
    studentId: 16,
    studentNameSnapshot: '张小明',
    gradeSnapshot: '高一',
    classNameSnapshot: '1班',
    reporterId: 1,
    reporterNameSnapshot: '王老师',
    tagsJson: '["情绪波动"]',
    remark: '课堂表现正常',
    status: 'REPORTED',
    reportedAt: new Date('2026-03-01T10:00:00.000Z'),
    isAnonymous: false,
    sourceType: 'FILE_IMPORT'
  };
  const diffSource = { ...base, sourceType: 'STUDENT_LEGACY_LOGS' };
  assert.strictEqual(checkObservationDuplicate(base, diffSource), 'CONFLICTING_DUPLICATE');
});

// 23. FollowUp 相同 legacyId，content不同 -> CONFLICTING_DUPLICATE
runTest('新增-10: FollowUp 相同 legacyId，content不同 -> CONFLICTING_DUPLICATE', () => {
  const fu1 = {
    authorId: 1,
    authorNameSnapshot: '王老师',
    content: '已开展个别交流',
    createdAt: new Date('2026-03-02T10:00:00.000Z')
  };
  const fu2Same = { ...fu1 };
  assert.strictEqual(checkFollowUpDuplicate(fu1, fu2Same), 'DUPLICATE');

  const fu3DiffContent = { ...fu1, content: '已通知家长到校沟通' };
  assert.strictEqual(checkFollowUpDuplicate(fu1, fu3DiffContent), 'CONFLICTING_DUPLICATE');
});

// 24. observations.json JSON损坏 -> blocker
runTest('新增-11: observations.json JSON损坏 -> blocker', () => {
  const res = parseLegacyObservationsJson('invalid json {[');
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.error, 'JSON_PARSE_ERROR');
});

// 25. observations.json 根节点不是数组 -> blocker
runTest('新增-12: observations.json 根节点不是数组 -> blocker', () => {
  const res = parseLegacyObservationsJson('{"someKey": "not an array"}');
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.error, 'NOT_ARRAY');

  const resOk = parseLegacyObservationsJson('[{"id": 1, "studentId": 16}]');
  assert.strictEqual(resOk.valid, true);
  assert.ok(Array.isArray(resOk.data));
});

// 26. Student.observationLogs JSON损坏 -> blocker
runTest('新增-13: Student.observationLogs JSON损坏 -> blocker', () => {
  const resBad = parseStudentObservationLogs('{ bad json');
  assert.strictEqual(resBad.valid, false);
  assert.strictEqual(resBad.error, 'INVALID_LOGS');

  const resNotArr = parseStudentObservationLogs('{"type": "object_not_array"}');
  assert.strictEqual(resNotArr.valid, false);
  assert.strictEqual(resNotArr.error, 'INVALID_LOGS');

  const resOk = parseStudentObservationLogs('[{"remark": "表现良好"}]');
  assert.strictEqual(resOk.valid, true);
  assert.ok(Array.isArray(resOk.data));
});

// 27. 模拟数据库已有相同 legacyId，但内容不同 -> EXISTING_DB_CONFLICT
runTest('新增-14: 模拟数据库已有相同 legacyId，但内容不同 -> EXISTING_DB_CONFLICT', () => {
  const dbExistingRecord = {
    legacyId: 'obs-001',
    studentId: 16,
    studentNameSnapshot: '张小明',
    gradeSnapshot: '高一',
    classNameSnapshot: '1班',
    reporterId: 1,
    reporterNameSnapshot: '王老师',
    tagsJson: '["情绪波动"]',
    remark: '数据库已有原始记录',
    status: 'REPORTED',
    reportedAt: new Date('2026-03-01T10:00:00.000Z'),
    isAnonymous: false,
    sourceType: 'FILE_IMPORT'
  };

  const incomingConflicting = {
    legacyId: 'obs-001',
    studentId: 16,
    studentNameSnapshot: '张小明',
    gradeSnapshot: '高一',
    classNameSnapshot: '1班',
    reporterId: 1,
    reporterNameSnapshot: '王老师',
    tagsJson: '["学业压力"]',
    remark: '待导入的不同记录',
    status: 'REPORTED',
    reportedAt: new Date('2026-03-01T10:00:00.000Z'),
    isAnonymous: false,
    sourceType: 'FILE_IMPORT'
  };

  const dupCheck = checkObservationDuplicate(dbExistingRecord, incomingConflicting);
  assert.strictEqual(dupCheck, 'CONFLICTING_DUPLICATE');
});

// ====================================================
// R2-B2-FINAL 必须增加的真实测试 (A, B, C, D, E)
// ====================================================

// A. ai_config 内容为空 -> BLOCKED
runTest('R2-B2-FINAL-A: ai_config 内容为空 -> BLOCKED', () => {
  const emptyStr = '';
  const res = validateAiConfigFileContent(emptyStr, { hasEncryptionKey: true });
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.status, 'EMPTY_AI_CONFIG_FILE');
});

// B. ai_config 只有空格/换行 -> BLOCKED
runTest('R2-B2-FINAL-B: ai_config 只有空格/换行 -> BLOCKED', () => {
  const whitespaceStr = '   \n  \t  \r\n  ';
  const res = validateAiConfigFileContent(whitespaceStr, { hasEncryptionKey: true });
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.status, 'EMPTY_AI_CONFIG_FILE');
});

// C. Observation A: fu-1, Observation B: fu-1, 即使内容完全相同 -> FOLLOWUP_PARENT_CONFLICT
runTest('R2-B2-FINAL-C: 跨 Observation 出现相同 fu-1 -> FOLLOWUP_PARENT_CONFLICT', () => {
  const parentMap = new Map();
  const res1 = trackFollowUpParent(parentMap, 'fu-1', 'obs-A');
  assert.strictEqual(res1, 'NEW');

  // 同一个 Observation A 再次出现同一 fu-1 -> MATCH (允许同一 Observation 内去重)
  const resSame = trackFollowUpParent(parentMap, 'fu-1', 'obs-A');
  assert.strictEqual(resSame, 'MATCH');

  // 出现在不同的 Observation B -> FOLLOWUP_PARENT_CONFLICT
  const resConflict = trackFollowUpParent(parentMap, 'fu-1', 'obs-B');
  assert.strictEqual(resConflict, 'FOLLOWUP_PARENT_CONFLICT');
});

// D. 数据库已有: fu-1 -> Observation A, incoming: fu-1 -> Observation B, 其他字段完全相同 -> EXISTING_DB_CONFLICT
runTest('R2-B2-FINAL-D: 数据库已有 fu-1 挂在 A，incoming 挂在 B，其他相同 -> EXISTING_DB_CONFLICT', () => {
  const dbExistingFu = {
    legacyId: 'fu-1',
    parentLegacyId: 'obs-A',
    authorId: 1,
    authorNameSnapshot: '王老师',
    content: '相同跟进内容',
    createdAt: new Date('2026-03-02T10:00:00.000Z')
  };

  const incomingFuDiffParent = {
    legacyId: 'fu-1',
    parentLegacyId: 'obs-B', // 父 Observation 不同
    authorId: 1,
    authorNameSnapshot: '王老师',
    content: '相同跟进内容',
    createdAt: new Date('2026-03-02T10:00:00.000Z')
  };

  // 必须返回 CONFLICTING_DUPLICATE
  const dupCheck = checkFollowUpDuplicate(dbExistingFu, incomingFuDiffParent);
  assert.strictEqual(dupCheck, 'CONFLICTING_DUPLICATE');
});

// E. 数据库已有: fu-1 -> Observation A, incoming: fu-1 -> Observation A, 字段全部相同 -> DUPLICATE
runTest('R2-B2-FINAL-E: 数据库已有 fu-1 挂在 A，incoming 挂在 A，字段全同 -> DUPLICATE', () => {
  const dbExistingFu = {
    legacyId: 'fu-1',
    parentLegacyId: 'obs-A',
    authorId: 1,
    authorNameSnapshot: '王老师',
    content: '相同跟进内容',
    createdAt: new Date('2026-03-02T10:00:00.000Z')
  };

  const incomingFuSameParent = {
    legacyId: 'fu-1',
    parentLegacyId: 'obs-A', // 父 Observation 相同
    authorId: 1,
    authorNameSnapshot: '王老师',
    content: '相同跟进内容',
    createdAt: new Date('2026-03-02T10:00:00.000Z')
  };

  const dupCheck = checkFollowUpDuplicate(dbExistingFu, incomingFuSameParent);
  assert.strictEqual(dupCheck, 'DUPLICATE');
});

// ====================================================
// R2-B2-LAST-FIX 必须增加的真实测试 (A, B, C, D)
// ====================================================

// 基准 Observation 对象
const baseObsForMerge = {
  legacyId: 'obs-1',
  studentId: 16,
  studentNameSnapshot: '张小明',
  gradeSnapshot: '高一',
  classNameSnapshot: '1班',
  reporterId: 1,
  reporterNameSnapshot: '王老师',
  tagsJson: '["情绪波动"]',
  remark: '课堂表现正常',
  status: 'REPORTED',
  reportedAt: new Date('2026-03-01T10:00:00.000Z'),
  isAnonymous: false,
  sourceType: 'FILE_IMPORT',
  followUps: [
    {
      legacyId: 'fu-A',
      parentLegacyId: 'obs-1',
      authorId: 1,
      authorNameSnapshot: '王老师',
      content: '跟进A内容',
      createdAt: new Date('2026-03-02T10:00:00.000Z')
    }
  ]
};

// A. 同一 observations.json 来源: Observation obs-1 + fu-A, 第二条 obs-1 + fu-B -> 必须同时包含 fu-A 与 fu-B
runTest('R2-B2-LAST-FIX-A: 同一来源主体相同两条记录分别带 fu-A 和 fu-B -> 同时包含 fu-A 与 fu-B', () => {
  const incomingSecondObs = {
    ...baseObsForMerge,
    followUps: [
      {
        legacyId: 'fu-B',
        parentLegacyId: 'obs-1',
        authorId: 1,
        authorNameSnapshot: '王老师',
        content: '跟进B内容',
        createdAt: new Date('2026-03-03T10:00:00.000Z')
      }
    ]
  };

  const mergeRes = mergeDuplicateObservation(baseObsForMerge, incomingSecondObs);
  assert.strictEqual(mergeRes.observationStatus, 'DUPLICATE');
  assert.strictEqual(mergeRes.followUpConflicts, 0);
  assert.strictEqual(mergeRes.mergedFollowUps.length, 2);

  const ids = mergeRes.mergedFollowUps.map(f => f.legacyId);
  assert.ok(ids.includes('fu-A'), '不得丢失 fu-A');
  assert.ok(ids.includes('fu-B'), '不得丢失 fu-B');
});

// B. 同一 obs-1: 第一条 fu-A content="内容1", 第二条仍是 fu-A 但 content="内容2" -> CONFLICTING_DUPLICATE
runTest('R2-B2-LAST-FIX-B: 同一 obs-1 出现相同 fu-A 但内容冲突 -> CONFLICTING_DUPLICATE 并阻断', () => {
  const obsWithFuA1 = {
    ...baseObsForMerge,
    followUps: [
      {
        legacyId: 'fu-A',
        parentLegacyId: 'obs-1',
        authorId: 1,
        authorNameSnapshot: '王老师',
        content: '内容1',
        createdAt: new Date('2026-03-02T10:00:00.000Z')
      }
    ]
  };

  const obsWithFuA2 = {
    ...baseObsForMerge,
    followUps: [
      {
        legacyId: 'fu-A',
        parentLegacyId: 'obs-1',
        authorId: 1,
        authorNameSnapshot: '王老师',
        content: '内容2',
        createdAt: new Date('2026-03-02T10:00:00.000Z')
      }
    ]
  };

  const mergeRes = mergeDuplicateObservation(obsWithFuA1, obsWithFuA2);
  assert.strictEqual(mergeRes.observationStatus, 'DUPLICATE');
  assert.strictEqual(mergeRes.followUpConflicts, 1, '必须检测到 FollowUp 冲突');
});

// C. 同一个 Observation legacyId，主体字段不同，第二条带 fu-B -> Observation 主体 CONFLICTING_DUPLICATE，不得把 fu-B 合并进第一条
runTest('R2-B2-LAST-FIX-C: Observation 主体冲突时带 fu-B -> CONFLICTING_DUPLICATE 且不得合并 fu-B', () => {
  const obsConflictSubject = {
    ...baseObsForMerge,
    remark: '冲突的观察主体内容',
    followUps: [
      {
        legacyId: 'fu-B',
        parentLegacyId: 'obs-1',
        authorId: 1,
        authorNameSnapshot: '王老师',
        content: '跟进B内容',
        createdAt: new Date('2026-03-03T10:00:00.000Z')
      }
    ]
  };

  const mergeRes = mergeDuplicateObservation(baseObsForMerge, obsConflictSubject);
  assert.strictEqual(mergeRes.observationStatus, 'CONFLICTING_DUPLICATE');
  assert.strictEqual(mergeRes.mergedFollowUps.length, 1);
  assert.strictEqual(mergeRes.mergedFollowUps[0].legacyId, 'fu-A');
  assert.ok(!mergeRes.mergedFollowUps.some(f => f.legacyId === 'fu-B'), '绝对不得将 fu-B 合并进第一条');
});

// D. 同一个 Observation legacyId，主体相同，两条都带完全相同的 fu-A -> 只保留一条 fu-A，不得产生重复 FollowUp
runTest('R2-B2-LAST-FIX-D: 主体相同两条记录带完全相同 fu-A -> 只保留一条 fu-A 不产生重复', () => {
  const obsSameFuA = {
    ...baseObsForMerge,
    followUps: [
      {
        legacyId: 'fu-A',
        parentLegacyId: 'obs-1',
        authorId: 1,
        authorNameSnapshot: '王老师',
        content: '跟进A内容',
        createdAt: new Date('2026-03-02T10:00:00.000Z')
      }
    ]
  };

  const mergeRes = mergeDuplicateObservation(baseObsForMerge, obsSameFuA);
  assert.strictEqual(mergeRes.observationStatus, 'DUPLICATE');
  assert.strictEqual(mergeRes.followUpConflicts, 0);
  assert.strictEqual(mergeRes.mergedFollowUps.length, 1);
  assert.strictEqual(mergeRes.mergedFollowUps[0].legacyId, 'fu-A');
});

// 静态代码审查断言：验证 migrate-runtime-data-to-mysql.ts 安全纪律
runTest('代码审计: migrate-runtime-data-to-mysql.ts 安全纪律', () => {
  const scriptPath = path.resolve(__dirname, 'scripts/migrate-runtime-data-to-mysql.ts');
  const code = fs.readFileSync(scriptPath, 'utf-8');

  // 1. 默认 DRY RUN
  assert.ok(code.includes("args.includes('--apply')"), '必须解析 --apply');
  assert.ok(code.includes("args.includes('--cleanup')"), '必须解析 --cleanup');

  // 2. 必须引入 runtime-migration-core.cjs
  assert.ok(code.includes('runtime-migration-core.cjs'), '必须引入 runtime-migration-core.cjs');

  // 3. 必须在事务中写入 ObservationRecord 与 FollowUp
  assert.ok(code.includes('prisma.$transaction'), '必须使用 Prisma 事务写入');

  // 4. 禁止使用数据库总数判断 cleanup
  assert.ok(!code.includes('dbObsCount < uniqueRecordsToImport'), '严禁使用 count 总数判断 cleanup');

  // 5. 必须保留 Student.observationLogs
  assert.ok(code.includes('保留 Student.observationLogs'), '必须声明保留 Student.observationLogs');

  // 6. R2-B2-FINAL: 必须检查 FOLLOWUP_PARENT_CONFLICTS 并阻断
  assert.ok(code.includes('followUpParentConflicts > 0'), '必须阻断跨父 Observation 冲突');
  assert.ok(code.includes('FOLLOWUP_PARENT_CONFLICTS'), '必须输出 FOLLOWUP_PARENT_CONFLICTS 计数');

  // 7. R2-B2-FINAL: 必须通过 validateAiConfigFileContent 校验空 ai_config 并阻断
  assert.ok(code.includes('validateAiConfigFileContent'), '必须使用 validateAiConfigFileContent 严格校验');
  assert.ok(code.includes('aiConfigBlockReason'), '存在 aiConfigBlockReason 必须阻断写入与 cleanup');

  // 8. R2-B2-LAST-FIX: 迁移脚本必须使用 mergeDuplicateObservation 合并记录
  assert.ok(code.includes('mergeDuplicateObservation'), '迁移脚本必须引入并使用 mergeDuplicateObservation');
});

console.log('====================================================');
console.log(`✅ [SUCCESS] 全部 ${passedTests}/${totalTests} 项测试通过！`);
console.log('====================================================\n');

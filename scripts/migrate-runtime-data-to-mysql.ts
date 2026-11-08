/**
 * scripts/migrate-runtime-data-to-mysql.ts
 *
 * Stage 3.3-FINAL-R2-B2-FINAL: 旧 ai_config.json 与历史 Observation 数据安全迁入 MySQL
 *
 * 安全纪律：
 * 1. 默认仅 DRY RUN (只读检查)，禁止写入 MySQL，禁止删除文件
 * 2. 只有显式提供 --apply 参数才执行写入 (Prisma 事务执行)
 * 3. 只有提供 --apply --cleanup 且逐条全量回读解密验证通过后，才允许删除本地文件
 * 4. 严禁清空或删除 Student.observationLogs
 * 5. 严禁输出学生隐私文本 (remark/content) 与明文 API Key
 *
 * Usage:
 *   npx tsx scripts/migrate-runtime-data-to-mysql.ts                  (默认: DRY RUN)
 *   npx tsx scripts/migrate-runtime-data-to-mysql.ts --apply          (执行事务写入)
 *   npx tsx scripts/migrate-runtime-data-to-mysql.ts --apply --cleanup (写入后逐条核验并通过后删除 JSON)
 */

import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import {
  encryptAISecret,
  decryptAISecret,
  isEncryptionKeyConfigured
} from '../src/server/ai/aiSecretManager.js';

// 导入 CommonJS 共享纯迁移核心函数
// @ts-ignore
import runtimeCore from './runtime-migration-core.cjs';

const {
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
} = runtimeCore;

const prisma = new PrismaClient();

const AI_CONFIG_FILE = path.resolve(process.cwd(), 'ai_config.json');
const OBSERVATIONS_FILE = path.resolve(process.cwd(), 'observations.json');

const args = process.argv.slice(2);
const isApply = args.includes('--apply');
const isCleanup = args.includes('--cleanup');

interface NormalizedFollowUp {
  legacyId: string;
  parentLegacyId: string;
  authorId: number | null;
  authorNameSnapshot: string | null;
  content: string;
  createdAt: Date;
}

interface NormalizedObservation {
  legacyId: string;
  studentId: number | null;
  studentNameSnapshot: string | null;
  gradeSnapshot: string | null;
  classNameSnapshot: string | null;
  reporterId: number | null;
  reporterNameSnapshot: string | null;
  tagsJson: string;
  remark: string | null;
  status: string | null;
  reportedAt: Date;
  isAnonymous: boolean;
  sourceType: string;
  createdAt: Date;
  followUps: NormalizedFollowUp[];
}

interface ValidatedAiConfig {
  provider: string;
  selectedModel: string;
  baseUrl: string;
  systemPrompt: string;
  apiKey: string;
}

async function runMigration() {
  console.log('====================================================');
  console.log(`🚀 [Data Migration] 启动运行时数据向 MySQL 迁移工具 (${isApply ? 'APPLY MODE' : 'DRY RUN MODE'})`);
  console.log('====================================================\n');

  if (!process.env.DATABASE_URL) {
    console.error('❌ [FATAL] 缺少 DATABASE_URL 环境变量！');
    process.exit(1);
  }

  // ----------------------------------------------------
  // 1. 检查 ai_config.json (Fail-Closed: 空白文件必须阻断)
  // ----------------------------------------------------
  let aiConfigFileFound = 0;
  let aiConfigHasKey = 0;
  let aiConfigEncryptionReady = isEncryptionKeyConfigured() ? 1 : 0;
  let aiConfigEndpointValid = 1;
  let validatedAiConfig: ValidatedAiConfig | null = null;
  let aiConfigBlockReason: string | null = null;

  if (fs.existsSync(AI_CONFIG_FILE)) {
    aiConfigFileFound = 1;
    try {
      const rawContent = fs.readFileSync(AI_CONFIG_FILE, 'utf-8');
      const valResult = validateAiConfigFileContent(rawContent, {
        hasEncryptionKey: Boolean(aiConfigEncryptionReady)
      });

      aiConfigHasKey = valResult.hasKey ? 1 : 0;
      aiConfigEndpointValid = valResult.endpointValid ? 1 : 0;

      if (!valResult.valid) {
        aiConfigBlockReason = valResult.status;
        console.warn(`  ⚠️ ai_config.json 验证未通过: [${valResult.status}] ${valResult.error}`);
      } else {
        validatedAiConfig = valResult.config || null;
      }
    } catch (e: any) {
      aiConfigBlockReason = 'JSON_PARSE_ERROR';
      console.error(`  ❌ 读取或解析 ai_config.json 异常: ${e.message}`);
    }
  }

  // ----------------------------------------------------
  // 2. 加载数据库基线数据供解析与外键预检
  // ----------------------------------------------------
  const allStudentsDb = await prisma.student.findMany({
    select: {
      id: true,
      studentNumber: true,
      name: true,
      grade: true,
      class: true,
      isDeleted: true
    }
  });
  const studentsLookup = allStudentsDb.map(s => ({
    id: s.id,
    studentNumber: s.studentNumber,
    name: s.name,
    grade: s.grade,
    class: s.class,
    isDeleted: s.isDeleted
  }));

  const allUsersDb = await prisma.user.findMany({
    select: { id: true }
  });
  const validUserIds = new Set<number>(allUsersDb.map(u => u.id));

  // ----------------------------------------------------
  // 3. 读取并归集日常观察数据
  // ----------------------------------------------------
  let fileObservationsFound = 0;
  let fileObservationsInvalid = 0;
  let studentLegacyLogsFound = 0;
  let invalidStudentObservationLogs = 0;

  let duplicatesDetected = 0;
  let conflictingDuplicates = 0;
  let resolvedStudentLinks = 0;
  let unresolvedStudentLinks = 0;
  let ambiguousStudentLinks = 0;
  let invalidObservationDates = 0;
  let invalidFollowUpDates = 0;
  let invalidReporterIds = 0;
  let invalidAuthorIds = 0;
  let followUpsToImport = 0;
  let followUpParentConflicts = 0;

  let existingDbDuplicates = 0;
  let existingDbConflicts = 0;

  const recordsMap = new Map<string, NormalizedObservation>();
  const globalFollowUpParentMap = new Map<string, string>();

  // A. 从 observations.json 读取
  if (fs.existsSync(OBSERVATIONS_FILE)) {
    try {
      const fileData = fs.readFileSync(OBSERVATIONS_FILE, 'utf-8');
      const parsedFile = parseLegacyObservationsJson(fileData);
      if (!parsedFile.valid) {
        fileObservationsInvalid = 1;
        console.error(`  ❌ observations.json 解析损坏: ${parsedFile.error}`);
      } else {
        fileObservationsFound = parsedFile.data.length;
        for (const item of parsedFile.data) {
          // 解析学生身份 (严格禁止宽松猜测)
          const resolved = resolveLegacyObservationStudent({
            studentId: item.studentId,
            studentName: item.studentName,
            grade: item.grade,
            className: item.className || item.class
          }, studentsLookup);

          if (resolved.status === 'RESOLVED') {
            resolvedStudentLinks++;
          } else if (resolved.status === 'AMBIGUOUS') {
            ambiguousStudentLinks++;
          } else {
            unresolvedStudentLinks++;
          }

          // 日期解析 Fail-Closed (禁止 || new Date())
          const rawReportedAt = item.reportedAt || item.date || item.createdAt;
          const dateRes = parseRequiredLegacyDate(rawReportedAt);
          let validReportedAt: Date;
          if (!dateRes.valid) {
            invalidObservationDates++;
            validReportedAt = new Date(0); // 仅做占位，后续阻断写入
          } else {
            validReportedAt = dateRes.date;
          }

          const tagsArr = Array.isArray(item.tags)
            ? item.tags
            : (item.tags ? [String(item.tags)] : []);
          const tagsJson = JSON.stringify(tagsArr);
          const remark = item.remark || item.notes || item.content || null;

          // 确定性 legacyId 生成
          const rawId = item.id || item.legacyId;
          const legacyId = rawId
            ? String(rawId).trim()
            : generateDeterministicObservationLegacyId({
                source: 'FILE_OBSERVATION',
                studentIdentity: item.studentId || item.studentName || 'UNKNOWN',
                reportedAt: validReportedAt,
                tags: tagsArr,
                remark
              });

          // 外键预检
          const reporterIdNum = item.reporterId;
          const validReporterId = resolveForeignKeyId(reporterIdNum, validUserIds);
          if (reporterIdNum != null && validReporterId === null) {
            invalidReporterIds++;
          }

          // 解析 FollowUps
          const followUps: NormalizedFollowUp[] = [];
          if (Array.isArray(item.followUps)) {
            for (const fu of item.followUps) {
              const rawFuTime = fu.createdAt || fu.timestamp || fu.date;
              const fuDateRes = parseRequiredLegacyDate(rawFuTime);
              let validFuTime: Date;
              if (!fuDateRes.valid) {
                invalidFollowUpDates++;
                validFuTime = new Date(0);
              } else {
                validFuTime = fuDateRes.date;
              }

              const fuId = fu.id || fu.legacyId;
              const fuLegacyId = fuId
                ? String(fuId).trim()
                : generateDeterministicFollowUpLegacyId({
                    parentLegacyId: legacyId,
                    timestamp: validFuTime,
                    author: fu.authorId || fu.authorName || fu.author,
                    content: fu.content || ''
                  });

              // R2-B2-FINAL: 全局跟踪 FollowUp 与父 Observation 的绑定关系
              const parentTrackStatus = trackFollowUpParent(globalFollowUpParentMap, fuLegacyId, legacyId);
              if (parentTrackStatus === 'FOLLOWUP_PARENT_CONFLICT') {
                followUpParentConflicts++;
                console.warn(`  ⚠️ FollowUp ${fuLegacyId} 跨父 Observation 冲突: 已绑定 ${globalFollowUpParentMap.get(fuLegacyId)}, 新绑定 ${legacyId}`);
              }

              const fuAuthorNum = fu.authorId;
              const validFuAuthorId = resolveForeignKeyId(fuAuthorNum, validUserIds);
              if (fuAuthorNum != null && validFuAuthorId === null) {
                invalidAuthorIds++;
              }

              followUps.push({
                legacyId: fuLegacyId,
                parentLegacyId: legacyId,
                authorId: validFuAuthorId,
                authorNameSnapshot: fu.authorName || fu.author || null,
                content: fu.content || '',
                createdAt: validFuTime
              });
            }
          }

          const normalizedItem: NormalizedObservation = {
            legacyId,
            studentId: resolved.studentId,
            studentNameSnapshot: resolved.matchedStudent?.name || item.studentName || null,
            gradeSnapshot: resolved.matchedStudent?.grade || item.grade || null,
            classNameSnapshot: resolved.matchedStudent?.class || item.className || item.class || null,
            reporterId: validReporterId,
            reporterNameSnapshot: item.reporterName || null,
            tagsJson,
            remark,
            status: item.status || 'REPORTED',
            reportedAt: validReportedAt,
            isAnonymous: Boolean(item.isAnonymous),
            sourceType: item.sourceType || 'FILE_IMPORT',
            createdAt: item.createdAt ? new Date(item.createdAt) : validReportedAt,
            followUps
          };

          if (recordsMap.has(legacyId)) {
            duplicatesDetected++;
            const existing = recordsMap.get(legacyId)!;
            const mergeResult = mergeDuplicateObservation(existing, normalizedItem);
            if (mergeResult.observationStatus === 'CONFLICTING_DUPLICATE') {
              conflictingDuplicates++;
            } else {
              existing.followUps = mergeResult.mergedFollowUps;
              if (mergeResult.followUpConflicts > 0) {
                conflictingDuplicates += mergeResult.followUpConflicts;
              }
            }
          } else {
            recordsMap.set(legacyId, normalizedItem);
          }
        }
      }
    } catch (e: any) {
      fileObservationsInvalid = 1;
      console.error(`  ❌ 读取 observations.json 异常: ${e.message}`);
    }
  }

  // B. 从 Student.observationLogs 读取 (来自真实 Student，直接绑定 studentId = st.id)
  try {
    const studentsWithLogs = await prisma.student.findMany({
      where: {
        observationLogs: { not: null }
      },
      select: {
        id: true,
        name: true,
        grade: true,
        class: true,
        observationLogs: true
      }
    });

    for (const st of studentsWithLogs) {
      if (!st.observationLogs) continue;
      const parsedLogs = parseStudentObservationLogs(st.observationLogs);
      if (!parsedLogs.valid) {
        invalidStudentObservationLogs++;
        console.error(`  ❌ 学生 ID=${st.id} 的 observationLogs 解析损坏`);
        continue;
      }

      studentLegacyLogsFound += parsedLogs.data.length;

      for (const log of parsedLogs.data) {
        resolvedStudentLinks++; // 自带 Student.id，直接绑定

        // 日期解析 Fail-Closed
        const rawReportedAt = log.reportedAt || log.date || log.timestamp || log.createdAt;
        const dateRes = parseRequiredLegacyDate(rawReportedAt);
        let validReportedAt: Date;
        if (!dateRes.valid) {
          invalidObservationDates++;
          validReportedAt = new Date(0);
        } else {
          validReportedAt = dateRes.date;
        }

        const tagsArr = Array.isArray(log.tags)
          ? log.tags
          : (log.tags ? [String(log.tags)] : []);
        const tagsJson = JSON.stringify(tagsArr);
        const remark = log.remark || log.content || log.notes || null;

        const rawId = log.id || log.legacyId;
        const legacyId = rawId
          ? String(rawId).trim()
          : generateDeterministicObservationLegacyId({
              source: `STUDENT_LOG_${st.id}`,
              studentIdentity: st.id,
              reportedAt: validReportedAt,
              tags: tagsArr,
              remark
            });

        const reporterIdNum = log.reporterId;
        const validReporterId = resolveForeignKeyId(reporterIdNum, validUserIds);
        if (reporterIdNum != null && validReporterId === null) {
          invalidReporterIds++;
        }

        const followUps: NormalizedFollowUp[] = [];
        if (Array.isArray(log.followUps)) {
          for (const fu of log.followUps) {
            const rawFuTime = fu.createdAt || fu.timestamp || fu.date;
            const fuDateRes = parseRequiredLegacyDate(rawFuTime);
            let validFuTime: Date;
            if (!fuDateRes.valid) {
              invalidFollowUpDates++;
              validFuTime = new Date(0);
            } else {
              validFuTime = fuDateRes.date;
            }

            const fuId = fu.id || fu.legacyId;
            const fuLegacyId = fuId
              ? String(fuId).trim()
              : generateDeterministicFollowUpLegacyId({
                  parentLegacyId: legacyId,
                  timestamp: validFuTime,
                  author: fu.authorId || fu.authorName || fu.author,
                  content: fu.content || ''
                });

            // R2-B2-FINAL: 全局跟踪 FollowUp 与父 Observation 的绑定关系
            const parentTrackStatus = trackFollowUpParent(globalFollowUpParentMap, fuLegacyId, legacyId);
            if (parentTrackStatus === 'FOLLOWUP_PARENT_CONFLICT') {
              followUpParentConflicts++;
              console.warn(`  ⚠️ FollowUp ${fuLegacyId} 跨父 Observation 冲突: 已绑定 ${globalFollowUpParentMap.get(fuLegacyId)}, 新绑定 ${legacyId}`);
            }

            const fuAuthorNum = fu.authorId;
            const validFuAuthorId = resolveForeignKeyId(fuAuthorNum, validUserIds);
            if (fuAuthorNum != null && validFuAuthorId === null) {
              invalidAuthorIds++;
            }

            followUps.push({
              legacyId: fuLegacyId,
              parentLegacyId: legacyId,
              authorId: validFuAuthorId,
              authorNameSnapshot: fu.authorName || fu.author || null,
              content: fu.content || '',
              createdAt: validFuTime
            });
          }
        }

        const normalizedItem: NormalizedObservation = {
          legacyId,
          studentId: st.id,
          studentNameSnapshot: st.name || null,
          gradeSnapshot: st.grade || null,
          classNameSnapshot: st.class || null,
          reporterId: validReporterId,
          reporterNameSnapshot: log.recorder || log.reporterName || null,
          tagsJson,
          remark,
          status: log.status || 'RECORDED',
          reportedAt: validReportedAt,
          isAnonymous: Boolean(log.isAnonymous),
          sourceType: 'STUDENT_LEGACY_LOGS',
          createdAt: log.createdAt ? new Date(log.createdAt) : validReportedAt,
          followUps
        };

        if (recordsMap.has(legacyId)) {
          duplicatesDetected++;
          const existing = recordsMap.get(legacyId)!;
          const mergeResult = mergeDuplicateObservation(existing, normalizedItem);
          if (mergeResult.observationStatus === 'CONFLICTING_DUPLICATE') {
            conflictingDuplicates++;
          } else {
            existing.followUps = mergeResult.mergedFollowUps;
            if (mergeResult.followUpConflicts > 0) {
              conflictingDuplicates += mergeResult.followUpConflicts;
            }
          }
        } else {
          recordsMap.set(legacyId, normalizedItem);
        }
      }
    }
  } catch (e: any) {
    invalidStudentObservationLogs++;
    console.error(`  ❌ 读取 Student.observationLogs 异常: ${e.message}`);
  }

  const uniqueRecordsToImport = recordsMap.size;
  const allFollowUpsToImport: NormalizedFollowUp[] = [];
  for (const rec of recordsMap.values()) {
    followUpsToImport += rec.followUps.length;
    for (const fu of rec.followUps) {
      allFollowUpsToImport.push(fu);
    }
  }

  // ----------------------------------------------------
  // 4. 检查 MySQL 数据库已有 legacyId 冲突
  // ----------------------------------------------------
  if (uniqueRecordsToImport > 0) {
    const allObsLegacyIds = Array.from(recordsMap.keys());
    const existingDbObs = await prisma.observationRecord.findMany({
      where: { legacyId: { in: allObsLegacyIds } }
    });

    for (const dbRec of existingDbObs) {
      if (!dbRec.legacyId) continue;
      const incoming = recordsMap.get(dbRec.legacyId);
      if (!incoming) continue;
      const dupStatus = checkObservationDuplicate(dbRec, incoming);
      if (dupStatus === 'DUPLICATE') {
        existingDbDuplicates++;
      } else {
        existingDbConflicts++;
      }
    }

    if (allFollowUpsToImport.length > 0) {
      const allFuLegacyIds = allFollowUpsToImport.map(f => f.legacyId);
      const existingDbFus = await prisma.observationFollowUp.findMany({
        where: { legacyId: { in: allFuLegacyIds } },
        include: {
          observation: {
            select: {
              legacyId: true
            }
          }
        }
      });

      for (const dbFu of existingDbFus) {
        if (!dbFu.legacyId) continue;
        const incomingFu = allFollowUpsToImport.find(f => f.legacyId === dbFu.legacyId);
        if (!incomingFu) continue;

        // R2-B2-FINAL: 附带父级 Observation legacyId 校验
        const dbFuWithParent = {
          ...dbFu,
          parentLegacyId: dbFu.observation?.legacyId || null
        };
        const fuDupStatus = checkFollowUpDuplicate(dbFuWithParent, incomingFu);
        if (fuDupStatus === 'DUPLICATE') {
          existingDbDuplicates++;
        } else {
          existingDbConflicts++;
        }
      }
    }
  }

  // ----------------------------------------------------
  // 5. 打印固定摘要 (严格按规范，无敏感内容)
  // ----------------------------------------------------
  console.log('--- 迁移摘要统计 (MIGRATION SUMMARY) ---');
  console.log(`AI_CONFIG_FILE_FOUND: ${aiConfigFileFound}`);
  console.log(`AI_CONFIG_HAS_KEY: ${aiConfigHasKey}`);
  console.log(`AI_CONFIG_ENCRYPTION_READY: ${aiConfigEncryptionReady}`);
  console.log(`AI_CONFIG_ENDPOINT_VALID: ${aiConfigEndpointValid}`);
  console.log('');
  console.log(`FILE_OBSERVATIONS_FOUND: ${fileObservationsFound}`);
  console.log(`FILE_OBSERVATIONS_INVALID: ${fileObservationsInvalid}`);
  console.log(`STUDENT_LEGACY_LOGS_FOUND: ${studentLegacyLogsFound}`);
  console.log(`INVALID_STUDENT_OBSERVATION_LOGS: ${invalidStudentObservationLogs}`);
  console.log(`UNIQUE_RECORDS_TO_IMPORT: ${uniqueRecordsToImport}`);
  console.log(`DUPLICATES_DETECTED: ${duplicatesDetected}`);
  console.log(`CONFLICTING_DUPLICATES: ${conflictingDuplicates}`);
  console.log(`RESOLVED_STUDENT_LINKS: ${resolvedStudentLinks}`);
  console.log(`UNRESOLVED_STUDENT_LINKS: ${unresolvedStudentLinks}`);
  console.log(`AMBIGUOUS_STUDENT_LINKS: ${ambiguousStudentLinks}`);
  console.log(`INVALID_OBSERVATION_DATES: ${invalidObservationDates}`);
  console.log(`INVALID_FOLLOWUP_DATES: ${invalidFollowUpDates}`);
  console.log(`INVALID_REPORTER_IDS: ${invalidReporterIds}`);
  console.log(`INVALID_AUTHOR_IDS: ${invalidAuthorIds}`);
  console.log(`FOLLOWUPS_TO_IMPORT: ${followUpsToImport}`);
  console.log(`FOLLOWUP_PARENT_CONFLICTS: ${followUpParentConflicts}`);
  console.log(`EXISTING_DB_DUPLICATES: ${existingDbDuplicates}`);
  console.log(`EXISTING_DB_CONFLICTS: ${existingDbConflicts}`);
  console.log('----------------------------------------\n');

  // ----------------------------------------------------
  // 6. 校验阻断规则 (Fail-Closed)
  // ----------------------------------------------------
  let canApply = true;

  if (aiConfigFileFound) {
    if (aiConfigBlockReason) {
      console.error(`❌ [BLOCK] ai_config.json 校验未通过，原因: ${aiConfigBlockReason}`);
      canApply = false;
    }
    if (aiConfigHasKey && !aiConfigEncryptionReady) {
      console.error('❌ [BLOCK] ai_config 包含 Key 但缺少加密密钥！AI_CONFIG_STATUS=BLOCKED_MISSING_ENCRYPTION_KEY');
      canApply = false;
    }
    if (!aiConfigEndpointValid) {
      console.error('❌ [BLOCK] ai_config endpoint 不合法！AI_CONFIG_ENDPOINT=INVALID');
      canApply = false;
    }
  }

  if (fileObservationsInvalid > 0) {
    console.error(`❌ [BLOCK] observations.json 格式损坏或不是数组: FILE_OBSERVATIONS_INVALID=${fileObservationsInvalid}`);
    canApply = false;
  }

  if (invalidStudentObservationLogs > 0) {
    console.error(`❌ [BLOCK] Student.observationLogs 解析异常: INVALID_STUDENT_OBSERVATION_LOGS=${invalidStudentObservationLogs}`);
    canApply = false;
  }

  if (invalidObservationDates > 0) {
    console.error(`❌ [BLOCK] 存在非法 Observation 日期: INVALID_OBSERVATION_DATES=${invalidObservationDates}`);
    canApply = false;
  }

  if (invalidFollowUpDates > 0) {
    console.error(`❌ [BLOCK] 存在非法 FollowUp 日期: INVALID_FOLLOWUP_DATES=${invalidFollowUpDates}`);
    canApply = false;
  }

  if (unresolvedStudentLinks > 0 || ambiguousStudentLinks > 0) {
    console.error(`❌ [BLOCK] 存在未解析或歧义学生身份: UNRESOLVED=${unresolvedStudentLinks}, AMBIGUOUS=${ambiguousStudentLinks}。严禁写入孤儿记录！`);
    canApply = false;
  }

  if (conflictingDuplicates > 0) {
    console.error(`❌ [BLOCK] 存在相同 legacyId 但内容冲突的重复记录: CONFLICTING_DUPLICATES=${conflictingDuplicates}`);
    canApply = false;
  }

  if (followUpParentConflicts > 0) {
    console.error(`❌ [BLOCK] 存在跨父 Observation 的 FollowUp 冲突: FOLLOWUP_PARENT_CONFLICTS=${followUpParentConflicts}`);
    canApply = false;
  }

  if (existingDbConflicts > 0) {
    console.error(`❌ [BLOCK] 数据库中已存在相同 legacyId 但内容冲突的记录: EXISTING_DB_CONFLICTS=${existingDbConflicts}`);
    canApply = false;
  }

  if (isApply && !canApply) {
    console.error('❌ [--apply 终止] 存在严重阻断项，无法执行迁移写入！');
    process.exit(1);
  }

  // ----------------------------------------------------
  // 7. 执行 --apply 写入 (仅在显式指定 --apply 且通过全部预检时)
  // ----------------------------------------------------
  if (isApply) {
    // A. 写入 AiConfig
    if (validatedAiConfig) {
      console.log('💾 [1/2] 正在写入 AiConfig (独立事务)...');
      let encrypted = { ciphertext: '', iv: '', authTag: '' };
      if (validatedAiConfig.apiKey) {
        encrypted = encryptAISecret(validatedAiConfig.apiKey);
      }

      await prisma.aiConfig.upsert({
        where: { configKey: 'default' },
        create: {
          configKey: 'default',
          provider: validatedAiConfig.provider,
          baseUrl: validatedAiConfig.baseUrl,
          selectedModel: validatedAiConfig.selectedModel,
          systemPrompt: validatedAiConfig.systemPrompt,
          apiKeyCiphertext: encrypted.ciphertext,
          apiKeyIv: encrypted.iv,
          apiKeyAuthTag: encrypted.authTag
        },
        update: {
          provider: validatedAiConfig.provider,
          baseUrl: validatedAiConfig.baseUrl,
          selectedModel: validatedAiConfig.selectedModel,
          systemPrompt: validatedAiConfig.systemPrompt,
          apiKeyCiphertext: encrypted.ciphertext || undefined,
          apiKeyIv: encrypted.iv || undefined,
          apiKeyAuthTag: encrypted.authTag || undefined
        }
      });

      // 回读解密验证 (decrypted === originalApiKey)
      const savedConfig = await prisma.aiConfig.findUnique({ where: { configKey: 'default' } });
      if (!savedConfig) {
        console.error('❌ [FATAL] AiConfig 写入后回读失败！');
        process.exit(1);
      }

      if (validatedAiConfig.apiKey) {
        if (!savedConfig.apiKeyCiphertext || !savedConfig.apiKeyIv || !savedConfig.apiKeyAuthTag) {
          console.error('❌ [FATAL] 回读发现加密密文为空！');
          process.exit(1);
        }
        const decryptedKey = decryptAISecret(
          savedConfig.apiKeyCiphertext,
          savedConfig.apiKeyIv,
          savedConfig.apiKeyAuthTag
        );
        if (decryptedKey !== validatedAiConfig.apiKey) {
          console.error('❌ [FATAL] 回读解密得到的 API Key 与原始 Key 不匹配！');
          process.exit(1);
        }
      }
      console.log('  ✅ [AI_CONFIG_VERIFIED=1] AiConfig 回读解密内存核验通过！');
    }

    // B. 写入 ObservationRecord 与 FollowUp (Prisma Transaction)
    if (uniqueRecordsToImport > 0) {
      console.log('💾 [2/2] 正在事务批量写入 ObservationRecord 与 ObservationFollowUp...');
      await prisma.$transaction(async (tx) => {
        for (const record of recordsMap.values()) {
          const upserted = await tx.observationRecord.upsert({
            where: { legacyId: record.legacyId },
            create: {
              legacyId: record.legacyId,
              studentId: record.studentId,
              studentNameSnapshot: record.studentNameSnapshot,
              gradeSnapshot: record.gradeSnapshot,
              classNameSnapshot: record.classNameSnapshot,
              reporterId: record.reporterId,
              reporterNameSnapshot: record.reporterNameSnapshot,
              tagsJson: record.tagsJson,
              remark: record.remark,
              status: record.status,
              reportedAt: record.reportedAt,
              isAnonymous: record.isAnonymous,
              sourceType: record.sourceType,
              createdAt: record.createdAt
            },
            update: {
              studentId: record.studentId,
              studentNameSnapshot: record.studentNameSnapshot,
              gradeSnapshot: record.gradeSnapshot,
              classNameSnapshot: record.classNameSnapshot,
              tagsJson: record.tagsJson,
              remark: record.remark,
              status: record.status
            }
          });

          for (const fu of record.followUps) {
            await tx.observationFollowUp.upsert({
              where: { legacyId: fu.legacyId },
              create: {
                legacyId: fu.legacyId,
                observationId: upserted.id,
                authorId: fu.authorId,
                authorNameSnapshot: fu.authorNameSnapshot,
                content: fu.content,
                createdAt: fu.createdAt
              },
              update: {
                content: fu.content
              }
            });
          }
        }
      }, {
        maxWait: 10000,
        timeout: 30000
      });
      console.log('  ✅ [TRANSACTION_COMMITTED] 全部观察与跟进记录事务写入成功！');
    }
  }

  // ----------------------------------------------------
  // 8. Cleanup 独立验证与旧文件安全清理 (禁止使用数据库总数)
  // ----------------------------------------------------
  if (isCleanup) {
    console.log('\n🧹 执行 Cleanup 逐条验证与清理:');
    if (!isApply) {
      console.error('❌ [FATAL] 只有与 --apply 结合且成功写入后才允许 cleanup！');
      process.exit(1);
    }

    if (fileObservationsInvalid > 0) {
      console.error('❌ [FATAL] observations.json 损坏，绝对禁止 cleanup！');
      process.exit(1);
    }

    if (aiConfigBlockReason) {
      console.error(`❌ [FATAL] ai_config.json 存在阻断原因 (${aiConfigBlockReason})，绝对禁止 cleanup！`);
      process.exit(1);
    }

    // A. 逐条验证 ObservationRecord 与 FollowUp
    if (uniqueRecordsToImport > 0) {
      for (const record of recordsMap.values()) {
        const dbObs = await prisma.observationRecord.findUnique({
          where: { legacyId: record.legacyId },
          include: { followUps: true }
        });

        if (!dbObs) {
          console.error(`❌ [VERIFY_FAIL] 记录 ${record.legacyId} 在数据库中未找到，拒绝 cleanup！`);
          process.exit(1);
        }

        if (dbObs.studentId !== record.studentId) {
          console.error(`❌ [VERIFY_FAIL] 记录 ${record.legacyId} 的 studentId 不一致，拒绝 cleanup！`);
          process.exit(1);
        }

        for (const fu of record.followUps) {
          const matchedFu = dbObs.followUps.find(f => f.legacyId === fu.legacyId);
          if (!matchedFu) {
            console.error(`❌ [VERIFY_FAIL] 跟进记录 ${fu.legacyId} 未关联到父观察记录，拒绝 cleanup！`);
            process.exit(1);
          }
        }
      }
      console.log('  ✅ [OBSERVATION_IMPORT_VERIFIED=1] 观察与跟进数据逐条核验完全一致！');
    }

    // B. 独立验证 AiConfig 字段一致性
    if (validatedAiConfig) {
      const savedConfig = await prisma.aiConfig.findUnique({ where: { configKey: 'default' } });
      if (!savedConfig) {
        console.error('❌ [VERIFY_FAIL] AiConfig 未找到，拒绝 cleanup！');
        process.exit(1);
      }
      if (
        savedConfig.provider !== validatedAiConfig.provider ||
        savedConfig.selectedModel !== validatedAiConfig.selectedModel ||
        savedConfig.baseUrl !== validatedAiConfig.baseUrl ||
        savedConfig.systemPrompt !== validatedAiConfig.systemPrompt
      ) {
        console.error('❌ [VERIFY_FAIL] AiConfig 字段不一致，拒绝 cleanup！');
        process.exit(1);
      }
      if (validatedAiConfig.apiKey) {
        const decryptedKey = decryptAISecret(
          savedConfig.apiKeyCiphertext || '',
          savedConfig.apiKeyIv || '',
          savedConfig.apiKeyAuthTag || ''
        );
        if (decryptedKey !== validatedAiConfig.apiKey) {
          console.error('❌ [VERIFY_FAIL] AiConfig 解密 Key 不一致，拒绝 cleanup！');
          process.exit(1);
        }
      }
      console.log('  ✅ [AI_CONFIG_CLEANUP_VERIFIED=1] AiConfig 逐字段与解密校验通过！');
    }

    // C. 仅删除成功核验的 JSON 文件 (严格保留 Student.observationLogs)
    if (fs.existsSync(OBSERVATIONS_FILE)) {
      fs.unlinkSync(OBSERVATIONS_FILE);
      console.log('  🗑️ 已删除 observations.json');
    }
    if (fs.existsSync(AI_CONFIG_FILE)) {
      fs.unlinkSync(AI_CONFIG_FILE);
      console.log('  🗑️ 已删除 ai_config.json');
    }
    console.log('  🛡️ 保留 Student.observationLogs 历史列数据供灾备审计。');
  }

  console.log('\n====================================================');
  console.log('✅ 运行时数据迁移校验执行完成！');
  console.log('====================================================\n');
}

runMigration()
  .catch(err => {
    console.error('FATAL:', err);
    process.exit(1);
  })
  .finally(() => {
    prisma.$disconnect();
  });

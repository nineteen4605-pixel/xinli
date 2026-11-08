import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
dotenv.config();
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'path';
import multer from 'multer';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { getDefaultCampusForGrade, getGradeYearCode, cleanGradeName, resolveCampus, isLegacyGradeNameWithCampus } from './src/utils/gradeCampus';
import { deriveRiskLevelChange } from './src/utils/warningLevels';
import {
  AIDataClassification,
  AI_FIELD_POLICY,
  UNIFIED_AI_DISCLAIMER,
  sanitizeFreeTextForAI,
  generateEphemeralStudentAlias,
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
  buildStudentAIContext,
  buildTestResultAIInput,
  safeFormatAIErrorLog,
  getAIAudienceScope,
  buildAIAnalysisFingerprint
} from './src/server/ai/aiDataGateway';
import {
  encryptAISecret,
  decryptAISecret,
  maskApiKey,
  isEncryptionKeyConfigured
} from './src/server/ai/aiSecretManager';
import {
  canAccessStudent,
  buildConsultationAccessWhere,
  isFullBusinessRole,
  applyAIReportAudienceScope,
  sanitizeRiskTimelineEventForRole,
  getRiskRank,
  compareRiskLevel,
  classifyRiskChange,
  mapTimelineEventToEvidenceCategory,
  mapTimelineEventToSourceGroup,
  computeMultiSourceStatus,
  isFormalEvidence,
  isRiskCaseActive,
  isCaseFollowUpAction,
  detectRapidLevelWorsening,
  detectRepeatedLevelChanges,
  detectEventDensitySpike,
  detectMultiSourceConvergence,
  detectHighRiskWithoutActiveCase,
  detectCaseWithoutRecentFollowup,
  detectProlongedHighRisk,
  detectNewRiskAfterStablePeriod,
  detectStudentRiskAnomalies,
  computeCaseSummaryFingerprint,
  applyAICaseSummaryAudienceScope,
  buildCaseSummaryPrompt,
  UNIFIED_CASE_SUMMARY_LIMITATIONS
} from './src/server/rbac';

export {
  canAccessStudent,
  buildConsultationAccessWhere,
  isFullBusinessRole,
  applyAIReportAudienceScope,
  sanitizeRiskTimelineEventForRole,
  getRiskRank,
  compareRiskLevel,
  classifyRiskChange,
  mapTimelineEventToEvidenceCategory,
  mapTimelineEventToSourceGroup,
  computeMultiSourceStatus,
  isFormalEvidence,
  isRiskCaseActive,
  isCaseFollowUpAction,
  detectRapidLevelWorsening,
  detectRepeatedLevelChanges,
  detectEventDensitySpike,
  detectMultiSourceConvergence,
  detectHighRiskWithoutActiveCase,
  detectCaseWithoutRecentFollowup,
  detectProlongedHighRisk,
  detectNewRiskAfterStablePeriod,
  detectStudentRiskAnomalies,
  computeCaseSummaryFingerprint,
  applyAICaseSummaryAudienceScope,
  buildCaseSummaryPrompt,
  UNIFIED_CASE_SUMMARY_LIMITATIONS
};

const app = express();
const PORT = 3000;

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable is mandatory in production mode.');
  }
  console.warn('⚠️ [Security Warning] JWT_SECRET is not set in environment variables. Using development fallback key for local dev only.');
  jwtSecret = 'dev_fallback_secret_key_never_use_in_prod';
}
const JWT_SECRET: string = jwtSecret;

export const prisma = new PrismaClient();

// Multer memory storage: direct in-memory processing to convert images to Base64 Data URL (stored in MySQL database, no disk writes)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // 15MB file size limit
});

export function fileToBase64DataUrl(file: Express.Multer.File): string {
  const mime = file.mimetype || 'image/jpeg';
  return `data:${mime};base64,${file.buffer.toString('base64')}`;
}

// AI Configuration & System Defaults
const DEFAULT_SYSTEM_PROMPT = `你是一位资深中小学心理健康教育专员与量表评估研判辅助专家。请根据提供的去标识化学生代号、学段年级、测评量表类型、得分为依据，进行客观、温和的心理风险研判辅助分析。

输出结构要求：
1. 风险等级评估与结论 (明确指出：低风险 / 中度关注 / 高危预警)
2. 3个核心心理表现提炼 (如睡眠障碍、情绪低落、学业压力)
3. 2句轻量化干预话术建议 (供心理老师或班主任跟进使用)
4. 结尾包含标准风险研判辅助免责声明`;

/**
 * 从 MySQL ai_config 表异步读取系统 AI 权威配置并执行解密
 */
export async function loadAIConfigFromDatabase() {
  try {
    const row = await prisma.aiConfig.findUnique({
      where: { configKey: 'default' }
    });

    if (row) {
      let decryptedKey = '';
      if (row.apiKeyCiphertext && row.apiKeyIv && row.apiKeyAuthTag) {
        if (isEncryptionKeyConfigured()) {
          try {
            decryptedKey = decryptAISecret(row.apiKeyCiphertext, row.apiKeyIv, row.apiKeyAuthTag);
          } catch (decErr: any) {
            console.error('❌ 解密 AI API Key 失败，请检查 AI_CONFIG_ENCRYPTION_KEY 是否正确:', decErr.message);
          }
        } else {
          console.warn('⚠️ 系统未配置 AI_CONFIG_ENCRYPTION_KEY 环境变量，无法解密数据库中存储的 API Key');
        }
      } else if (!row.apiKeyCiphertext && process.env.GEMINI_API_KEY) {
        decryptedKey = process.env.GEMINI_API_KEY.trim();
      }

      return {
        provider: row.provider || 'deepseek',
        apiKey: decryptedKey,
        baseUrl: row.baseUrl || '',
        selectedModel: row.selectedModel || 'deepseek-chat',
        systemPrompt: row.systemPrompt || DEFAULT_SYSTEM_PROMPT,
        isConfigured: Boolean(decryptedKey && decryptedKey.length > 0)
      };
    }
  } catch (dbErr: any) {
    console.error('Failed to load AI config from MySQL database:', dbErr.message);
  }

  // 冷启动无数据库记录时使用安全默认值
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  return {
    provider: envKey ? 'gemini' : 'deepseek',
    apiKey: envKey,
    baseUrl: envKey ? '' : 'https://api.deepseek.com',
    selectedModel: envKey ? 'gemini-flash-latest' : 'deepseek-chat',
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    isConfigured: Boolean(envKey.length > 0)
  };
}

/**
 * 获取经审核与持久化的高安全服务端 AI 配置（符合基线与 RBAC 要求）
 */
export async function getApprovedAIConfig() {
  return await loadAIConfigFromDatabase();
}

/**
 * 将 AI 配置经校验与加密后安全写入 MySQL ai_config 表
 */
export async function saveAIConfigToDatabase(newConfig: {
  provider?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  baseUrl?: string;
  selectedModel?: string;
  systemPrompt?: string;
}, userId?: number) {
  const current = await loadAIConfigFromDatabase();
  const provider = (newConfig.provider || current.provider || 'deepseek').trim();
  const selectedModel = (newConfig.selectedModel || current.selectedModel || 'deepseek-chat').trim();
  const systemPrompt = (newConfig.systemPrompt || current.systemPrompt || DEFAULT_SYSTEM_PROMPT).trim();
  const rawBaseUrl = newConfig.baseUrl !== undefined ? newConfig.baseUrl.trim() : (current.baseUrl || '').trim();

  if (rawBaseUrl) {
    const endpointCheck = await validateExternalAIEndpointAsync(rawBaseUrl);
    if (!endpointCheck.valid) {
      throw new Error(`AI 服务端点验证失败 (SSRF 防护拦截): ${endpointCheck.error}`);
    }
  }

  let ciphertext: string | undefined = undefined;
  let iv: string | undefined = undefined;
  let authTag: string | undefined = undefined;

  if (newConfig.clearApiKey === true) {
    ciphertext = '';
    iv = '';
    authTag = '';
  } else if (newConfig.apiKey !== undefined && newConfig.apiKey.trim().length > 0) {
    if (!isEncryptionKeyConfigured()) {
      throw new Error('未配置 AI_CONFIG_ENCRYPTION_KEY 环境变量，无法安全存储加密密钥！请在 .env 中设置 32 字节(64位HEX)密钥。');
    }
    const encrypted = encryptAISecret(newConfig.apiKey.trim());
    ciphertext = encrypted.ciphertext;
    iv = encrypted.iv;
    authTag = encrypted.authTag;
  }

  const upserted = await prisma.aiConfig.upsert({
    where: { configKey: 'default' },
    create: {
      configKey: 'default',
      provider,
      baseUrl: rawBaseUrl,
      selectedModel,
      systemPrompt,
      apiKeyCiphertext: ciphertext || '',
      apiKeyIv: iv || '',
      apiKeyAuthTag: authTag || ''
    },
    update: {
      provider,
      baseUrl: rawBaseUrl,
      selectedModel,
      systemPrompt,
      ...(ciphertext !== undefined ? { apiKeyCiphertext: ciphertext } : {}),
      ...(iv !== undefined ? { apiKeyIv: iv } : {}),
      ...(authTag !== undefined ? { apiKeyAuthTag: authTag } : {})
    }
  });

  return upserted;
}

export function normalizeAiModel(provider: string, modelStr?: string): string {
  const raw = (modelStr || '').trim();
  if (provider === 'gemini') {
    if (!raw || raw === 'gemini-1.5-flash' || raw === 'gemini-2.5-flash' || raw === 'gemini-1.5-pro') {
      return 'gemini-flash-latest';
    }
    return raw;
  }
  if (provider === 'deepseek') {
    return raw || 'deepseek-chat';
  }
  if (provider === 'siliconflow') {
    return raw || 'deepseek-ai/DeepSeek-V3';
  }
  return raw || 'gpt-3.5-turbo';
}

/**
 * 生产共享AI指纹计算与受众作用域函数 (遵循角色隔离要求)
 */
export { buildAIAnalysisFingerprint, getAIAudienceScope };

/**
 * 计算测评报告数据指纹 (严禁包含学生真实姓名)
 */
export function computeTestResultFingerprint(params: any): string {
  if (params && params.safeContext) {
    return buildAIAnalysisFingerprint({
      ...params,
      audienceScope: params.audienceScope || 'STANDARD'
    });
  }
  return buildAIAnalysisFingerprint({
    analysisType: 'TEST_INTERPRETATION',
    audienceScope: params.audienceScope || 'STANDARD',
    studentId: params.studentId || params.id || 0,
    testResultId: params.id || params.testResultId,
    safeContext: {
      score: params.score ?? '',
      level: params.level ?? '',
      updatedAt: params.updatedAt instanceof Date ? params.updatedAt.getTime() : (params.updatedAt || 0)
    },
    provider: params.provider || 'default',
    model: params.model || 'default',
    promptVersion: params.promptVersion || 'v1.0',
    gatewayVersion: params.gatewayVersion || '3.3-FINAL-R2'
  });
}

/**
 * 计算学生综合画像数据指纹 (严禁包含学生真实姓名)
 */
export function computeStudentProfileFingerprint(params: any, relatedMaxUpdated?: number): string {
  if (params && params.safeContext) {
    return buildAIAnalysisFingerprint(params);
  }
  return buildAIAnalysisFingerprint({
    analysisType: 'STUDENT_PROFILE',
    audienceScope: params.audienceScope || null,
    studentId: params.id || params.studentId || 0,
    safeContext: {
      warningLevel: params.warningLevel ?? 0,
      updatedAt: params.updatedAt instanceof Date ? params.updatedAt.getTime() : (params.updatedAt || 0),
      relatedMaxUpdated: relatedMaxUpdated || params.relatedMaxUpdated || 0
    },
    provider: params.provider || 'default',
    model: params.model || 'default',
    promptVersion: params.promptVersion || 'v1.0',
    gatewayVersion: params.gatewayVersion || '3.3-FINAL-R2'
  });
}

/**
 * 生产唯一共享：学生综合画像安全上下文提取函数
 * GET 和 POST /api/students/:id/ai-analysis 统一调用，确保构建 safeContext 完全同源
 */
export async function buildStudentAIAnalysisSource(studentId: number, user: any) {
  const studentRecord = await prisma.student.findUnique({
    where: { id: studentId, isDeleted: false }
  });
  if (!studentRecord) return null;

  const userRole = user?.role || 'admin';
  const warningLevel = Number(studentRecord.warningLevel) || 0;

  const psyTestsDb = await prisma.testResult.findMany({
    where: { studentId, isDeleted: false },
    orderBy: { createdAt: 'desc' },
    take: 10
  });

  const talkRecordsDb = await prisma.consultation.findMany({
    where: {
      studentId,
      ...buildConsultationAccessWhere(user, 'talk')
    },
    orderBy: { date: 'desc' },
    take: 10
  });

  const consultationsDb = await prisma.consultation.findMany({
    where: {
      studentId,
      ...buildConsultationAccessWhere(user, 'counseling')
    },
    orderBy: { date: 'desc' },
    take: 10
  });

  const warningsDb = await prisma.riskSignal.findMany({
    where: { studentId },
    orderBy: { createdAt: 'desc' },
    take: 5
  });

  const safeContext = buildStudentAIContext({
    basicInfo: {
      id: studentRecord.id,
      grade: studentRecord.grade,
      class: studentRecord.class,
      warningLevel,
      medicalHistory: studentRecord.medicalHistory,
      suicideRisk: studentRecord.suicideRisk,
      lifeEvents: studentRecord.lifeEvents,
      issueSummary: studentRecord.issueSummary,
      supportMembers: studentRecord.supportMembers
    },
    psyTests: psyTestsDb,
    talkRecords: talkRecordsDb,
    consultations: consultationsDb,
    warnings: warningsDb
  }, {
    userRole,
    includeClass: false
  });

  return {
    studentRecord,
    safeContext,
    psyTestsDb,
    talkRecordsDb,
    consultationsDb,
    warningsDb,
    userRole
  };
}

app.set('trust proxy', 'loopback');
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Request ID middleware (Traceability)
app.use((req: any, res: any, next: any) => {
  const incomingReqId = req.headers['x-request-id'];
  const validReqId = typeof incomingReqId === 'string' && incomingReqId.trim().length > 0 ? incomingReqId.trim() : crypto.randomUUID();
  req.requestId = validReqId;
  res.setHeader('X-Request-ID', validReqId);
  next();
});

// Extend express request
declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: {
        id: number;
        username: string;
        name?: string;
        role: string;
        grade?: string;
        class?: string;
        assignedGrades?: string;
      }
    }
  }
}

export function normalizeGrade(gradeInput?: string | null): string {
  if (!gradeInput) return '26级';
  let str = String(gradeInput).trim();
  
  // Clean off explicit campus names to maintain clean grade field (e.g. '27级高复' -> '27级')
  str = cleanGradeName(str);
  if (!str) return '26级';

  if (str.includes('高一') || str.includes('初一')) return '26级';
  if (str.includes('高二') || str.includes('初二')) return '25级';
  if (str.includes('高三') || str.includes('初三')) return '24级';
  if (str.includes('毕业') || str.includes('复读')) return '23级';

  if (/^\d{2}级$/.test(str)) {
    return str;
  }

  const digitsMatch = str.match(/\d+/);
  if (digitsMatch) {
    let digits = digitsMatch[0];
    if (digits.length === 4) {
      if (digits.startsWith('19') || digits.startsWith('20')) {
        digits = digits.slice(2, 4); // E.g. '2027' -> '27' => '27级'
      } else {
        digits = digits.slice(0, 2); // E.g. '2701' (class code) -> '27' => '27级'
      }
    } else if (digits.length === 1) {
      digits = '0' + digits;
    }
    if (digits.length === 2) {
      return `${digits}级`;
    }
  }

  str = str.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
  if (!str.endsWith('级')) {
    str += '级';
  }
  return str;
}

export function normalizeClass(classInput?: string | null, gradeInput?: string | null): string {
  const normGrade = normalizeGrade(gradeInput);
  const gradeYearPrefix = normGrade.replace(/[^\d]/g, '') || '26';

  if (!classInput) return `${gradeYearPrefix}01班`;
  let str = String(classInput).trim().replace(/^G/i, '');

  const digitsMatch = str.match(/\d+/);
  if (digitsMatch) {
    let digits = digitsMatch[0];
    if (digits.length === 4) {
      return `${digits}班`;
    } else if (digits.length <= 2) {
      const classNum = digits.padStart(2, '0');
      return `${gradeYearPrefix}${classNum}班`;
    }
  }

  if (!str.endsWith('班')) {
    str += '班';
  }
  return str;
}

export function validateGradeAndClassStrict(gradeInput?: string | null, classInput?: string | null): { 
  valid: boolean; 
  error?: string; 
  normalizedGrade: string; 
  normalizedClass: string;
  classCode: string;
} {
  const normGrade = normalizeGrade(gradeInput);
  const gradeDigits = normGrade.replace(/[^\d]/g, '') || '26';

  const trimmedClass = String(classInput || '').trim().replace(/^G/i, '');
  const digitsMatch = trimmedClass.match(/\d+/);

  let classDigits = digitsMatch ? digitsMatch[0] : '';
  if (classDigits.length <= 2 && classDigits.length > 0) {
    classDigits = `${gradeDigits}${classDigits.padStart(2, '0')}`;
  }

  if (classDigits.length === 4) {
    const classPrefix = classDigits.slice(0, 2);
    if (classPrefix !== gradeDigits) {
      return {
        valid: false,
        error: `班级编号(${classInput})与所属年级(${normGrade})前缀错配！${normGrade}下的班级编号前缀必须为“${gradeDigits}”，例如 ${gradeDigits}01 或 ${gradeDigits}01班`,
        normalizedGrade: normGrade,
        normalizedClass: `${classDigits}班`,
        classCode: classDigits
      };
    }
  }

  const normClass = normalizeClass(classInput, normGrade);
  const classCode = normClass.replace(/[^\d]/g, '') || `${gradeDigits}01`;

  return {
    valid: true,
    normalizedGrade: normGrade,
    normalizedClass: normClass,
    classCode
  };
}

export function validateGradeAndClass(gradeInput?: string | null, classInput?: string | null): { valid: boolean; error?: string; normalizedGrade?: string; normalizedClass?: string } {
  const result = validateGradeAndClassStrict(gradeInput, classInput);
  return {
    valid: result.valid,
    error: result.error,
    normalizedGrade: result.normalizedGrade,
    normalizedClass: result.normalizedClass
  };
}

export function parseBusinessDate(dateVal?: any): Date {
  if (!dateVal) return new Date();
  if (dateVal instanceof Date) return dateVal;
  if (typeof dateVal === 'string') {
    const trimmed = dateVal.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      // Use midday UTC to prevent client timezone offset from flipping the business calendar date
      return new Date(`${trimmed}T12:00:00.000Z`);
    }
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) return d;
  }
  return new Date();
}

// Schema managed by Prisma migrations; runtime DDL disabled
export async function ensureDatabaseSchemaTables() {
  console.log('[Database Schema] Schema managed by Prisma migrations; runtime DDL disabled.');
}

export async function ensureGradeAndClassInDb(tx: any, gradeName: string, className: string, campus?: string) {
  const normGrade = normalizeGrade(gradeName);
  const normClass = normalizeClass(className, normGrade);
  const gradeDigits = normGrade.replace(/[^\d]/g, '') || '26';
  const classCode = normClass.replace(/[^\d]/g, '') || `${gradeDigits}01`;

  let existingParentGrade: any = null;
  try {
    existingParentGrade = await tx.grade.findFirst({ where: { name: normGrade } });
    if (!existingParentGrade) {
      existingParentGrade = await tx.customGrade.findFirst({ where: { name: normGrade } });
    }
  } catch {}

  const targetCampus = resolveCampus({
    explicitCampus: campus,
    parentGradeCampus: existingParentGrade?.campus,
    gradeOrClass: normGrade
  });

  let gradeRecord: any = null;
  let classRecord: any = null;

  try {
    // 1. Grade model upsert
    gradeRecord = await tx.grade.upsert({
      where: { name: normGrade },
      update: { isDeleted: false },
      create: {
        name: normGrade,
        year: 2000 + Number(gradeDigits),
        campus: targetCampus
      }
    });
  } catch (dbErr: any) {
    console.warn('[ensureGradeAndClassInDb] Grade query fallback:', dbErr?.message || dbErr);
    try {
      gradeRecord = await tx.grade.findFirst({ where: { name: normGrade } });
    } catch {}
    gradeRecord = gradeRecord || { id: 1, name: normGrade, campus: targetCampus };
  }

  try {
    // 2. Class model upsert
    classRecord = await tx.class.findFirst({
      where: { gradeId: gradeRecord.id, name: normClass }
    });
    if (!classRecord) {
      classRecord = await tx.class.create({
        data: {
          name: normClass,
          code: classCode,
          gradeId: gradeRecord.id,
          campus: targetCampus
        }
      });
    }
  } catch (cErr: any) {
    console.warn('[ensureGradeAndClassInDb] Class query fallback:', cErr?.message || cErr);
    classRecord = classRecord || { id: 1, name: normClass, code: classCode, gradeId: gradeRecord.id || 1, campus: targetCampus };
  }

  // CustomGrade & CustomClass sync safely
  try {
    await tx.customGrade.upsert({
      where: { name: normGrade },
      update: {},
      create: { name: normGrade, campus: targetCampus }
    }).catch(() => {});

    const existingCustomClass = await tx.customClass.findFirst({
      where: { grade: normGrade, name: normClass }
    }).catch(() => null);

    if (!existingCustomClass) {
      await tx.customClass.create({
        data: {
          name: normClass,
          grade: normGrade,
          campus: targetCampus
        }
      }).catch(() => {});
    }
  } catch {}

  return { normGrade, normClass, classCode, gradeRecord, classRecord };
}

export async function auditDatabaseNaming() {
  try {
    const students = await prisma.student.findMany({ where: { isDeleted: false }, select: { id: true, name: true, grade: true, class: true, campus: true } });
    let normalCount = 0;
    let legacyCompatibleCount = 0;
    let campusConflictCount = 0;
    let gradeParseErrorCount = 0;
    let unknownCount = 0;

    for (const s of students) {
      const nGrade = normalizeGrade(s.grade);
      const nClass = normalizeClass(s.class, nGrade);
      if (!nGrade || nGrade === '未设置年级') {
        gradeParseErrorCount++;
      } else if (s.grade === nGrade && s.class === nClass) {
        normalCount++;
      } else if (s.grade && (s.grade.includes('高一') || s.grade.includes('高二') || s.grade.includes('高三') || s.grade.includes('高复'))) {
        legacyCompatibleCount++;
      } else {
        unknownCount++;
      }
    }

    const users = await prisma.user.findMany({ where: { isDeleted: false }, select: { id: true, username: true, role: true, grade: true, class: true } });
    const cGrades = await prisma.customGrade.findMany({ select: { id: true, name: true, campus: true } });
    const cClasses = await prisma.customClass.findMany({ select: { id: true, name: true, grade: true, campus: true } });

    console.log(`[Database Audit] 只读审计完成：学生总数=${students.length} (NORMAL=${normalCount}, LEGACY_COMPATIBLE=${legacyCompatibleCount}, CAMPUS_CONFLICT=${campusConflictCount}, GRADE_PARSE_ERROR=${gradeParseErrorCount}, UNKNOWN=${unknownCount})；用户数=${users.length}；自定义年级数=${cGrades.length}；自定义班级数=${cClasses.length}`);
  } catch (err: any) {
    console.warn('[Database Audit Warning]:', err?.message || err);
  }
}

// Authentication Middleware
const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Auth token missing', errorCode: 'AUTH_REQUIRED' });

  try {
    const decoded: any = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    // 为认证 API 响应增加 Cache-Control: no-store, private，保障未成年人心理数据安全
    res.setHeader('Cache-Control', 'no-store, private');
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token', errorCode: 'AUTH_INVALID' });
  }
};

const optionalAuthMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (token) {
    try {
      const decoded: any = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
    } catch (err) {
      // Ignored for public/optional requests
    }
  }
  next();
};

const asyncHandler = (fn: any) => (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(err => {
        console.error('API Error: ', err);
        if (err.name === 'PrismaClientKnownRequestError' && err.code === 'P2002') {
             return res.status(400).json({ error: '数据已存在(唯一性约束冲突)', details: err.message });
        }
        if (err.name === 'PrismaClientValidationError') {
             return res.status(400).json({ error: '数据格式验证失败，请检查必填项或数据类型', details: err.message });
        }
        res.status(500).json({error: 'Internal Server Error', details: err.message});
    });
};


// Error logging middleware user requested
const errorLogger = (err: any, req: Request, res: Response, next: NextFunction) => {
    console.error(`[Error] IP: ${req.ip}, Path: ${req.path}`, err);
    res.status(500).json({ error: 'Internal Server Error' });
};

// Log action helper (with safe try-catch, foreign key null safety & structured logging)
export const logAction = async (
    userId?: number | string | null,
    action?: string,
    targetType?: string,
    targetId?: number | string | null,
    details?: any,
    ipAddress?: string,
    extra?: {
      actorNameSnapshot?: string | null;
      actorRoleSnapshot?: string | null;
      httpMethod?: string | null;
      requestPath?: string | null;
      requestId?: string | null;
      statusCode?: number | null;
      success?: boolean | null;
      userAgent?: string | null;
      studentId?: number | null;
    }
) => {
    try {
        const parsedUserId = (userId !== undefined && userId !== null && !isNaN(Number(userId)) && Number(userId) > 0) ? Number(userId) : null;
        const parsedTargetId = (targetId !== undefined && targetId !== null && !isNaN(Number(targetId))) ? Number(targetId) : null;
        const detailsStr = typeof details === 'object' ? JSON.stringify(details) : (details !== undefined && details !== null ? String(details) : null);

        await prisma.auditLog.create({
            data: {
                userId: parsedUserId,
                action: action || 'UNKNOWN_ACTION',
                targetType: targetType || 'general',
                targetId: parsedTargetId,
                details: detailsStr,
                ipAddress: ipAddress ? String(ipAddress) : null,
                actorNameSnapshot: extra?.actorNameSnapshot || null,
                actorRoleSnapshot: extra?.actorRoleSnapshot || null,
                httpMethod: extra?.httpMethod || null,
                requestPath: extra?.requestPath || null,
                requestId: extra?.requestId || null,
                statusCode: extra?.statusCode ? Number(extra.statusCode) : null,
                success: extra?.success !== undefined && extra?.success !== null ? Boolean(extra.success) : true,
                userAgent: extra?.userAgent || null,
                studentId: extra?.studentId ? Number(extra.studentId) : (targetType === 'student' && parsedTargetId ? parsedTargetId : null)
            }
        });
    } catch (err: any) {
        console.error('[AuditLog Warning] 审计日志写入失败（已跳过）:', err?.message || err);
    }
};

export const hasActiveArchiveAccess = async (userId: number, studentId: number): Promise<boolean> => {
    if (!userId || !studentId) return false;
    const activeReq = await prisma.archiveAccessRequest.findFirst({
        where: {
            applicantId: Number(userId),
            studentId: Number(studentId),
            status: 'APPROVED',
            expiresAt: { gt: new Date() }
        }
    });
    return Boolean(activeReq);
};

export const createNotification = async (params: {
    recipientUserId: number;
    actorUserId?: number | null;
    studentId?: number | null;
    type: string;
    title: string;
    body: string;
    relatedType?: string | null;
    relatedId?: string | null;
    actionPath?: string | null;
    dedupeKey?: string | null;
}) => {
    try {
        if (params.dedupeKey) {
            return await prisma.notification.upsert({
                where: { dedupeKey: params.dedupeKey },
                update: {},
                create: {
                    recipientUserId: params.recipientUserId,
                    actorUserId: params.actorUserId || null,
                    studentId: params.studentId ? Number(params.studentId) : null,
                    type: params.type,
                    title: params.title,
                    body: params.body,
                    relatedType: params.relatedType || null,
                    relatedId: params.relatedId || null,
                    actionPath: params.actionPath || null,
                    dedupeKey: params.dedupeKey,
                    isRead: false
                }
            });
        }
        return await prisma.notification.create({
            data: {
                recipientUserId: params.recipientUserId,
                actorUserId: params.actorUserId || null,
                studentId: params.studentId ? Number(params.studentId) : null,
                type: params.type,
                title: params.title,
                body: params.body,
                relatedType: params.relatedType || null,
                relatedId: params.relatedId || null,
                actionPath: params.actionPath || null,
                dedupeKey: null,
                isRead: false
            }
        });
    } catch (err: any) {
        console.error('[Notification Warning] 创建通知消息失败:', err?.message || err);
        return null;
    }
};

export const getPsychologyTeachersForGrade = async (grade: string) => {
    const teachers = await prisma.user.findMany({
        where: { role: 'psychology_teacher', isDeleted: false }
    });
    return teachers.filter(t => canAccessGradeClass(t, grade, null));
};

const canAccessGradeClass = (user: any, rawGrade?: string | null, rawClass?: string | null): boolean => {
    if (!user) return false;
    if (isFullBusinessRole(user)) return true;

    const normGrade = rawGrade ? normalizeGrade(rawGrade) : undefined;
    const normClass = rawClass ? normalizeClass(rawClass, normGrade) : undefined;

    if (user.role === 'head_teacher' || user.role === 'homeroom_teacher') {
        if (!user.class || !rawClass) return false;
        if (user.grade && normGrade) {
            const normUserGrade = normalizeGrade(user.grade);
            const ugDigits = normUserGrade.replace(/[^\d]/g, '');
            const sgDigits = normGrade.replace(/[^\d]/g, '');
            if (ugDigits && sgDigits && ugDigits !== sgDigits) return false;
            if (normUserGrade !== normGrade && !normGrade.includes(normUserGrade) && !normUserGrade.includes(normGrade)) {
                return false;
            }
        }
        const normUserClass = normalizeClass(user.class, user.grade);
        const userDigits = user.class.replace(/[^\d]/g, '');
        const targetDigits = (rawClass || '').replace(/[^\d]/g, '');
        if (normClass === normUserClass || rawClass === user.class) return true;
        if (userDigits && targetDigits && userDigits === targetDigits) {
            if (!user.grade || !normGrade) return true;
            const normUserGrade = normalizeGrade(user.grade);
            const ugDigits = normUserGrade.replace(/[^\d]/g, '');
            const sgDigits = normGrade.replace(/[^\d]/g, '');
            return Boolean(ugDigits && sgDigits && ugDigits === sgDigits);
        }
        return false;
    }

    if (user.role === 'psychology_teacher') {
        if (!user.grade) return true;
        const userGrades = user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
        if (userGrades.length === 0) return true;
        if (!rawGrade) return false;
        return userGrades.some((ug: string) => {
            if (normGrade === ug) return true;
            if (normGrade && (normGrade.includes(ug) || ug.includes(normGrade))) return true;
            const ugDigits = ug.replace(/[^\d]/g, '');
            const targetDigits = (rawGrade || '').replace(/[^\d]/g, '');
            if (ugDigits && targetDigits && ugDigits === targetDigits) return true;
            return false;
        });
    }

    if (user.role === 'grade_director') {
        if (!user.grade) return false;
        const userGrades = user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
        if (!rawGrade) return false;
        return userGrades.some((ug: string) => {
            if (normGrade === ug) return true;
            if (normGrade && (normGrade.includes(ug) || ug.includes(normGrade))) return true;
            const ugDigits = ug.replace(/[^\d]/g, '');
            const targetDigits = (rawGrade || '').replace(/[^\d]/g, '');
            if (ugDigits && targetDigits && ugDigits === targetDigits) return true;
            return false;
        });
    }

    return false;
};

// --- UPLOAD API (Base64 Mode - Direct DB Storage, No Disk Dependency) ---
app.post('/api/upload', authMiddleware, upload.single('file'), (req: Request, res: Response) => {
    if (!req.file) return res.status(400).json({ error: '请选择需要上传的图片文件' });
    const base64DataUrl = fileToBase64DataUrl(req.file);
    res.json({
        url: base64DataUrl,
        avatar: base64DataUrl,
        photoUrl: base64DataUrl
    });
});

// --- STUDENT AVATAR UPLOAD & UPDATE API (Base64 Mode) ---
const handleStudentAvatarUpdate = asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: '学生档案不存在' });

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限越界：无权修改非管辖范围学生头像照片' });
    }

    let avatarDataUrl = '';
    if (req.file) {
        avatarDataUrl = fileToBase64DataUrl(req.file);
    } else if (req.body.avatar || req.body.photoUrl || req.body.url) {
        avatarDataUrl = req.body.avatar || req.body.photoUrl || req.body.url;
    }

    if (!avatarDataUrl) {
        return res.status(400).json({ error: '未获取到上传的图片文件或有效Base64图片数据' });
    }

    const updated = await prisma.student.update({
        where: { id: studentId },
        data: {
            avatar: avatarDataUrl,
            photoUrl: avatarDataUrl
        }
    });

    await logAction(req.user!.id, 'UPDATE', 'student', studentId, `更新了学生 ${student.name} 的Base64头像照片`, req.ip);

    res.json({
        success: true,
        message: '学生头像上传并存入数据库成功',
        avatar: avatarDataUrl,
        photoUrl: avatarDataUrl,
        url: avatarDataUrl,
        student: updated
    });
});

app.post('/api/students/:id/avatar', authMiddleware, upload.single('file'), handleStudentAvatarUpdate);
app.put('/api/students/:id/avatar', authMiddleware, upload.single('file'), handleStudentAvatarUpdate);

// --- HEALTH CHECK API ---
app.get('/health/liveliness', (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    status: "ok"
  });
});

app.get('/health/readiness', async (req: Request, res: Response) => {
  try {
    // 1. Prisma SELECT 1
    await prisma.$queryRaw`SELECT 1`;
    // 2. User 表可读
    await prisma.user.findFirst({ select: { id: true } });
    // 3. Student 表可读
    await prisma.student.findFirst({ select: { id: true } });
    // 4. Consultation 表可读 (验证审计字段)
    await prisma.consultation.findFirst({ select: { id: true, lastModifiedById: true, lastModifiedByName: true } });
    // 5. RiskLevelHistory 表可读
    await prisma.riskLevelHistory.findFirst({ select: { id: true } });

    return res.status(200).json({
      success: true,
      status: "ready",
      database: "ok",
      schema: "ok"
    });
  } catch (err: any) {
    console.error('[Health Readiness Check Failed]:', err?.message || err);
    return res.status(503).json({
      success: false,
      status: "degraded",
      database: "error",
      schema: "error",
      error: err?.message || String(err)
    });
  }
});

app.get(['/api/health', '/health'], async (req: Request, res: Response) => {
  let dbStatus = 'ok';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    dbStatus = 'error';
  }

  const isOk = dbStatus === 'ok';
  res.status(isOk ? 200 : 503).json({
    ok: isOk,
    status: isOk ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    database: dbStatus,
  });
});

// --- AUTH API ---
app.post('/api/auth/login', asyncHandler(async (req: Request, res: Response) => {
  const { username, password } = req.body;
  const user = await prisma.user.findUnique({ where: { username } });
  
  if (!user || user.isDeleted || user.isLocked) {
    return res.status(401).json({ error: '用户不存在或已被锁定' });
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) return res.status(401).json({ error: '密码错误' });

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, grade: user.grade, class: user.class },
    JWT_SECRET,
    { expiresIn: '1d' }
  );

  const assignedGrades = user.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : [];

  res.json({ token, user: { id: user.id, username: user.username, name: user.name, role: user.role, grade: user.grade, class: user.class, assignedGrades } });
}));

// --- STUDENTS API ---
app.get('/api/students', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const { grade, className, campus } = req.query; // 'class' is a reserved word, using className
  
  let where: any = { isDeleted: false };
  
  // ROLE-BASED FILTERING
  if (req.user?.role === 'head_teacher') {
      where.class = req.user.class;
      // If user queries a different class, they cannot access it -> return empty
      if (className && className !== req.user.class && normalizeClass(String(className)) !== normalizeClass(req.user.class)) {
          return res.json([]);
      }
  } else if (req.user?.role === 'grade_director' || req.user?.role === 'psychology_teacher') {
      if (req.user.grade) {
          const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
          if (grade) {
              const targetGrade = normalizeGrade(String(grade));
              if (!userGrades.some((ug: string) => targetGrade === ug || targetGrade.includes(ug) || ug.includes(targetGrade))) {
                  return res.json([]);
              }
              where.grade = targetGrade;
          } else {
              if (userGrades.length === 1) where.grade = userGrades[0];
              else if (userGrades.length > 1) where.grade = { in: userGrades };
          }
      }
      if (className) where.class = className;
  } else if (isFullBusinessRole(req.user)) {
      if (grade) where.grade = grade;
      if (className) where.class = className;
  }

  if (campus) where.campus = campus;

  try {
    const students = await prisma.student.findMany({ 
        where, 
        orderBy: { studentNumber: 'asc' },
        include: {
            _count: {
                select: {
                    tests: true,
                    consultations: true,
                    incidents: true,
                    trackings: true
                }
            }
        }
    });
    const formatStudent = (s: any) => {
      if (!s) return s;
      const rawClass = s.class || '';
      const digits = rawClass.replace(/[^\d]/g, '');
      const classCode = digits || rawClass;
      const className = rawClass ? (rawClass.endsWith('班') ? rawClass : `${rawClass}班`) : '';
      const avatarUrl = s.avatar || s.photoUrl || null;
      return {
        ...s,
        avatar: avatarUrl,
        photoUrl: avatarUrl,
        classCode,
        className
      };
    };

    res.json(students.map(formatStudent));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch students' });
  }
}));

app.get('/api/students/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const student = await prisma.student.findUnique({
        where: { id: Number(req.params.id) },
        include: {
            consultations: { where: { isDeleted: false } },
            trackings: { where: { isDeleted: false } },
            incidents: { where: { isDeleted: false } },
            tests: { where: { isDeleted: false } },
        }
    });

    if (!student) return res.status(404).json({ error: 'Student not found' });
    
    // RBAC: Verify natural access vs active approved archive access
    const naturalAccess = canAccessStudent(req.user, student);
    let activeAccess = false;
    let accessExpiresAt: Date | null = null;

    if (!naturalAccess) {
        if (req.user?.id) {
            const approvedReq = await prisma.archiveAccessRequest.findFirst({
                where: {
                    applicantId: req.user.id,
                    studentId: student.id,
                    status: 'APPROVED',
                    expiresAt: { gt: new Date() }
                }
            });
            if (approvedReq) {
                activeAccess = true;
                accessExpiresAt = approvedReq.expiresAt;
            }
        }
    } else {
        activeAccess = true;
    }

    const hasFullAccess = naturalAccess || activeAccess;

    // Create Structured Audit Log
    await logAction(
        req.user?.id,
        hasFullAccess ? 'VIEW_ARCHIVE' : 'VIEW_DESENSITIZED_PROFILE',
        'student',
        student.id,
        `查看学生档案: ${student.name} (${hasFullAccess ? '完整明文授权' : '脱敏受限模式'})`,
        req.ip,
        {
            actorNameSnapshot: req.user?.name,
            actorRoleSnapshot: req.user?.role,
            httpMethod: req.method,
            requestPath: req.originalUrl || req.path,
            requestId: (req as any).requestId,
            statusCode: 200,
            success: true,
            userAgent: req.headers['user-agent'] as string,
            studentId: student.id
        }
    );

    // Fail-Closed: Strict Server-Side Desensitization when user has neither natural access nor approved request
    if (!hasFullAccess) {
        const MASK_TEXT = '【敏感隐私信息已封存，请通过合规调阅申请流程获取授权】';
        student.issueSummary = student.issueSummary ? MASK_TEXT : null;
        student.suicideRisk = student.suicideRisk ? MASK_TEXT : null;
        student.supportMembers = student.supportMembers ? MASK_TEXT : null;
        student.familyMembers = student.familyMembers ? MASK_TEXT : null;
        student.parentsMarriage = student.parentsMarriage ? MASK_TEXT : null;
        student.livingCondition = student.livingCondition ? MASK_TEXT : null;
        student.medicalHistory = student.medicalHistory ? MASK_TEXT : null;
        student.psychiatricHistory = student.psychiatricHistory ? MASK_TEXT : null;
        student.familyPsychiatricHistory = student.familyPsychiatricHistory ? MASK_TEXT : null;
        student.lifeEvents = student.lifeEvents ? MASK_TEXT : null;
        student.overallImpression = student.overallImpression ? MASK_TEXT : null;
        student.schoolPerformance = student.schoolPerformance ? MASK_TEXT : null;
        student.crisisPerformance = student.crisisPerformance ? MASK_TEXT : null;
        student.psychologicalTests = student.psychologicalTests ? MASK_TEXT : null;
        student.medicalTreatment = student.medicalTreatment ? MASK_TEXT : null;
        student.observationLogs = student.observationLogs ? MASK_TEXT : null;

        student.consultations = (student.consultations || []).map((c: any) => ({
            ...c,
            topic: MASK_TEXT,
            content: MASK_TEXT,
            behavior: MASK_TEXT,
            assessment: MASK_TEXT,
            intervention: MASK_TEXT,
            suggestion: MASK_TEXT,
            teacherSuggestion: MASK_TEXT,
            parentSuggestion: MASK_TEXT,
            crisisRisk: MASK_TEXT
        }));
    } else {
        // Role-based privacy filtering for consultations when user has natural access
        if (req.user?.role === 'head_teacher') {
            student.consultations = student.consultations.filter((c: any) => c.isSharedWithHeadTeacher);
        } else if (req.user?.role === 'grade_director') {
            student.consultations = student.consultations.filter((c: any) => c.isSharedWithGradeManager);
        }
    }

    const rawClass = student.class || '';
    const digits = rawClass.replace(/[^\d]/g, '');
    const classCode = digits || rawClass;
    const className = rawClass ? (rawClass.endsWith('班') ? rawClass : `${rawClass}班`) : '';
    const avatarUrl = student.avatar || student.photoUrl || null;

    res.json({
        ...student,
        avatar: avatarUrl,
        photoUrl: avatarUrl,
        classCode,
        className,
        hasArchiveAccess: hasFullAccess,
        accessExpiresAt
    });
}));

// Add observation log to student profile (writes to MySQL ObservationRecord, Student.observationLogs is read-only)
app.post('/api/students/:id/observations', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Student not found' });

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限越界：无权为非管辖范围学生添加日常观察记录' });
    }

    const { date, reporter, tags, status, notes } = req.body;
    const tagsArr = Array.isArray(tags) ? tags : (tags ? [tags] : []);
    const legacyId = 'obs-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
    const reporterName = reporter || (req.user?.name ? `${req.user.role === 'head_teacher' ? '班主任' : ''}${req.user.name}` : '老师');
    const reportedAtDate = date ? new Date(date) : new Date();

    const createdRecord = await prisma.observationRecord.create({
        data: {
            legacyId,
            studentId: student.id,
            studentNameSnapshot: student.name,
            gradeSnapshot: student.grade,
            classNameSnapshot: student.class,
            reporterId: req.user?.id || null,
            reporterNameSnapshot: reporterName,
            tagsJson: JSON.stringify(tagsArr),
            remark: notes || '无附加说明',
            status: status || '心理老师已关注',
            reportedAt: isNaN(reportedAtDate.getTime()) ? new Date() : reportedAtDate,
            isAnonymous: false,
            sourceType: 'STUDENT_PROFILE_ADD'
        }
    });

    // Stage 3.1: If observation contains risk or concern tags, automatically generate a RiskSignal for buffer center
    const hasRiskKeywords = tagsArr.some((t: string) => /自伤|自杀|低落|孤立|冲突|失联|哭泣|异常|请假|厌学|波动|关注|危险|介入/.test(t)) ||
                           /自伤|自杀|低落|孤立|冲突|失联|哭泣|异常|厌学|波动|危险|求助|介入/.test(notes || '');
    if (hasRiskKeywords) {
        try {
            const isCrisis = tagsArr.some((t: string) => /自伤|自杀|危|重大变故/.test(t)) || /自伤|自杀/.test(notes || '');
            const warningLevel = isCrisis ? 1 : 2;
            const signalNo = generateSignalNo();
            await prisma.riskSignal.create({
                data: {
                    signalNo,
                    studentId: student.id,
                    sourceType: 'TEACHER_OBSERVATION',
                    sourceId: createdRecord.legacyId,
                    title: `班主任日常观察线索 - ${tagsArr.join('、') || '异常关注'}`,
                    riskDescription: `【班主任观察上报】上报人：${reporterName}。\n重点标签：${tagsArr.join('、') || '行为异常'}。\n观察详情：${notes || '无'}。\n线索已转入心理风险线索中心，等待专职心理教师专业研判。`,
                    warningLevel,
                    status: 'PENDING',
                    priority: isCrisis ? 'URGENT' : 'HIGH',
                    createdBy: `${reporterName} (班主任微上报)`
                }
            });
        } catch (signalErr) {
            console.error('[Observation Submit] Failed to create risk signal:', signalErr);
        }
    }

    // 3-Sec Micro-Reporting: Real notification flow to ALL psychology teachers of the same grade
    try {
        const sameGradePsychTeachers = await getPsychologyTeachersForGrade(student.grade);
        for (const pt of sameGradePsychTeachers) {
            await createNotification({
                recipientUserId: pt.id,
                actorUserId: req.user?.id || null,
                studentId: student.id,
                type: 'MICRO_REPORT',
                title: `【3秒微上报】${student.name} (${student.class || student.grade})`,
                body: `班主任 ${reporterName} 提交微上报观察: ${tagsArr.join(', ')}。${notes ? '说明: ' + notes : ''}`,
                relatedType: 'OBSERVATION',
                relatedId: String(createdRecord.id),
                actionPath: `/students/${student.id}`,
                dedupeKey: `micro_report:${student.id}:${createdRecord.id}:${pt.id}`
            });
        }
    } catch (notifErr) {
        console.error('[Micro-Report Notification Warning]:', notifErr);
    }

    await logAction(req.user!.id, 'CREATE', 'student_observation', studentId, `Added observation log for student ${student.name}`, req.ip);

    // 动态组装该学生全部 observationLogs 返回给前端（只读兼容，绝不写回 student.observationLogs 字段）
    const studentRecords = await prisma.observationRecord.findMany({
        where: { studentId: student.id },
        include: { followUps: { orderBy: { createdAt: 'asc' } } },
        orderBy: { reportedAt: 'desc' }
    });

    const logs = studentRecords.map(r => {
        let parsedTags: string[] = [];
        try { parsedTags = JSON.parse(r.tagsJson); } catch { parsedTags = []; }
        return {
            id: r.legacyId,
            date: r.reportedAt.toLocaleString('zh-CN', { hour12: false }),
            reporter: r.reporterNameSnapshot || '老师',
            tags: parsedTags,
            status: r.status || '心理老师已关注',
            notes: r.remark || '',
            followUpNotes: r.followUps.map(f => ({
                id: f.legacyId,
                date: f.createdAt.toLocaleString('zh-CN', { hour12: false }),
                author: f.authorNameSnapshot || '心理老师',
                content: f.content
            }))
        };
    });

    res.json({
        success: true,
        observationLogs: logs,
        newLog: {
            id: createdRecord.legacyId,
            date: createdRecord.reportedAt.toLocaleString('zh-CN', { hour12: false }),
            reporter: reporterName,
            tags: tagsArr,
            status: createdRecord.status,
            notes: createdRecord.remark
        }
    });
}));

// Update observation log status or append follow-up note (operates on ObservationRecord & ObservationFollowUp)
app.put('/api/students/:id/observations/:logId', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const logId = req.params.logId;
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Student not found' });

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限越界：无权修改非管辖范围学生日常观察记录' });
    }

    const { status, newFollowUpNote } = req.body;

    let targetRecord = await prisma.observationRecord.findFirst({
        where: {
            studentId,
            OR: [
                { legacyId: logId },
                { id: String(logId) }
            ]
        }
    });

    if (!targetRecord) {
        // 若在 ObservationRecord 未找到（可能属于旧数据直接被调起），立即原地建立新 ObservationRecord 承接
        targetRecord = await prisma.observationRecord.create({
            data: {
                legacyId: logId,
                studentId,
                studentNameSnapshot: student.name,
                gradeSnapshot: student.grade,
                classNameSnapshot: student.class,
                reporterId: req.user?.id || null,
                reporterNameSnapshot: req.user?.name || '教师',
                tagsJson: JSON.stringify(['跟进记录']),
                remark: newFollowUpNote?.content || '跟进小结',
                status: status || '已跟进关怀',
                reportedAt: new Date(),
                isAnonymous: false,
                sourceType: 'INLINE_FOLLOWUP_CREATE'
            }
        });
    } else {
        if (status) {
            await prisma.observationRecord.update({
                where: { id: targetRecord.id },
                data: { status }
            });
        }
    }

    if (newFollowUpNote && newFollowUpNote.content) {
        const fnLegacyId = 'fn-' + Date.now();
        const noteDate = newFollowUpNote.date ? new Date(newFollowUpNote.date) : new Date();
        await prisma.observationFollowUp.create({
            data: {
                observationId: targetRecord.id,
                legacyId: fnLegacyId,
                authorId: req.user?.id || null,
                authorNameSnapshot: newFollowUpNote.author || req.user?.name || '心理老师',
                content: newFollowUpNote.content,
                createdAt: isNaN(noteDate.getTime()) ? new Date() : noteDate
            }
        });
    }

    await logAction(req.user!.id, 'UPDATE', 'student_observation', studentId, `Updated observation log ${logId} for student ${student.name}`, req.ip);

    // 重新查出所有 ObservationRecord 组装返回前端
    const studentRecords = await prisma.observationRecord.findMany({
        where: { studentId: student.id },
        include: { followUps: { orderBy: { createdAt: 'asc' } } },
        orderBy: { reportedAt: 'desc' }
    });

    const logs = studentRecords.map(r => {
        let parsedTags: string[] = [];
        try { parsedTags = JSON.parse(r.tagsJson); } catch { parsedTags = []; }
        return {
            id: r.legacyId,
            date: r.reportedAt.toLocaleString('zh-CN', { hour12: false }),
            reporter: r.reporterNameSnapshot || '老师',
            tags: parsedTags,
            status: r.status || '心理老师已关注',
            notes: r.remark || '',
            followUpNotes: r.followUps.map(f => ({
                id: f.legacyId,
                date: f.createdAt.toLocaleString('zh-CN', { hour12: false }),
                author: f.authorNameSnapshot || '心理老师',
                content: f.content
            }))
        };
    });

    res.json({ success: true, observationLogs: logs });
}));

// Top-level Student Observation Quick Report API (persists to MySQL ObservationRecord)
app.post(['/api/observations', '/api/api/observations', '/observations'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const { studentId, studentName, className, tags, remark, reportedAt, isAnonymous } = req.body;

    if (!tags || !Array.isArray(tags) || tags.length === 0) {
        return res.status(400).json({ error: '请选择观察学生及至少一个观察标签！' });
    }

    // studentId 必须是必填数据库主键
    const numericStudentId = Number(studentId);
    if (!Number.isInteger(numericStudentId) || numericStudentId <= 0) {
        return res.status(400).json({ error: 'INVALID_STUDENT_ID' });
    }

    // 只允许按数据库主键查询，禁止任何 fallback
    const student = await prisma.student.findFirst({
        where: {
            id: numericStudentId,
            isDeleted: false
        }
    });

    if (!student) {
        return res.status(404).json({ error: 'STUDENT_NOT_FOUND' });
    }

    // 权限校验
    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限越界：无权为非管辖范围学生提交日常观察记录' });
    }

    const legacyId = 'obs-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
    const reporterName = req.user?.name || '班主任';
    const reportedAtDate = reportedAt ? new Date(reportedAt) : new Date();

    const createdRecord = await prisma.observationRecord.create({
        data: {
            legacyId,
            studentId: student.id,
            studentNameSnapshot: student.name,
            gradeSnapshot: student.grade,
            classNameSnapshot: student.class,
            reporterId: req.user?.id || null,
            reporterNameSnapshot: reporterName,
            tagsJson: JSON.stringify(tags),
            remark: remark || '',
            status: 'REPORTED',
            reportedAt: isNaN(reportedAtDate.getTime()) ? new Date() : reportedAtDate,
            isAnonymous: typeof isAnonymous === 'boolean' ? isAnonymous : true,
            sourceType: 'OBSERVATIONS_QUICK_REPORT'
        }
    });

    // If observation contains crisis/risk keywords, automatically buffer to RiskSignal
    const hasRiskKeywords = tags.some((t: string) => /自伤|自杀|低落|孤立|冲突|失联|哭泣|异常|请假|厌学|波动|关注|危险|介入/.test(t)) ||
                           /自伤|自杀|低落|孤立|冲突|失联|哭泣|异常|厌学|波动|危险|求助|介入/.test(remark || '');
    if (hasRiskKeywords) {
        try {
            const isCrisis = tags.some((t: string) => /自伤|自杀|危|重大变故/.test(t)) || /自伤|自杀/.test(remark || '');
            const warningLevel = isCrisis ? 1 : 2;
            const signalNo = generateSignalNo();
            await prisma.riskSignal.create({
                data: {
                    signalNo,
                    studentId: student.id,
                    sourceType: 'TEACHER_OBSERVATION',
                    sourceId: createdRecord.legacyId,
                    title: `日常微观察线索 - ${tags.join('、') || '异常关注'}`,
                    riskDescription: `【日常观察上报】上报人：${reporterName}。\n重点标签：${tags.join('、') || '行为异常'}。\n观察详情：${remark || '无'}。\n线索已转入心理风险线索中心，等待专职心理教师专业研判。`,
                    warningLevel,
                    status: 'PENDING',
                    priority: isCrisis ? 'URGENT' : 'HIGH',
                    createdBy: `${reporterName} (日常微观察)`
                }
            });
        } catch (signalErr) {
            console.error('[Observation Submit] Failed to create risk signal:', signalErr);
        }
    }

    // 3-Sec Micro-Reporting: Real notification flow to ALL psychology teachers of the same grade
    try {
        const sameGradePsychTeachers = await getPsychologyTeachersForGrade(student.grade);
        for (const pt of sameGradePsychTeachers) {
            await createNotification({
                recipientUserId: pt.id,
                actorUserId: req.user?.id || null,
                studentId: student.id,
                type: 'MICRO_REPORT',
                title: `【3秒微上报】${student.name} (${student.class || student.grade})`,
                body: `班主任 ${reporterName} 提交微上报观察: ${tags.join(', ')}。${remark ? '说明: ' + remark : ''}`,
                relatedType: 'OBSERVATION',
                relatedId: String(createdRecord.id),
                actionPath: `/students/${student.id}`,
                dedupeKey: `micro_report:${student.id}:${createdRecord.id}:${pt.id}`
            });
        }
    } catch (notifErr) {
        console.error('[Micro-Report Notification Warning]:', notifErr);
    }

    await logAction(req.user!.id, 'CREATE', 'observation', student.id, `Reported observation for student ${student.name}`, req.ip);

    res.json({
        success: true,
        message: '日常观察记录已成功提交至心理老师端！',
        data: {
            id: createdRecord.legacyId,
            studentId: createdRecord.studentId,
            studentName: createdRecord.studentNameSnapshot,
            className: createdRecord.classNameSnapshot,
            tags,
            remark: createdRecord.remark,
            reportedAt: createdRecord.reportedAt.toISOString(),
            isAnonymous: createdRecord.isAnonymous,
            createdAt: createdRecord.createdAt.toISOString(),
            reporterId: createdRecord.reporterId,
            reporterName: createdRecord.reporterNameSnapshot
        }
    });
}));

// GET /api/observations (Queries MySQL ObservationRecord with RBAC filtering)
app.get(['/api/observations', '/api/api/observations', '/observations'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let where: any = {};

    if (req.user?.role === 'head_teacher') {
        const userClass = req.user.class ? normalizeClass(req.user.class) : '';
        where.OR = [
            { reporterId: req.user.id },
            ...(userClass ? [{ classNameSnapshot: userClass }] : [])
        ];
    } else if (req.user?.role === 'grade_director') {
        if (req.user?.grade) {
            const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
            where.OR = [
                { reporterId: req.user.id },
                { gradeSnapshot: { in: userGrades } }
            ];
        }
    }
    // psychology_teacher and admin have full access

    const records = await prisma.observationRecord.findMany({
        where,
        include: {
            followUps: { orderBy: { createdAt: 'asc' } },
            student: {
                select: {
                    id: true,
                    name: true,
                    grade: true,
                    class: true,
                    warningLevel: true
                }
            }
        },
        orderBy: { reportedAt: 'desc' },
        take: 200
    });

    const responseData = records.map(r => {
        let parsedTags: string[] = [];
        try { parsedTags = JSON.parse(r.tagsJson); } catch { parsedTags = []; }
        return {
            id: r.legacyId,
            numericId: r.id,
            studentId: r.studentId || undefined,
            studentName: r.student?.name || r.studentNameSnapshot || '未名学生',
            grade: r.student?.grade || r.gradeSnapshot || '',
            className: r.student?.class || r.classNameSnapshot || '',
            tags: parsedTags,
            remark: r.remark || '',
            status: r.status || 'REPORTED',
            reportedAt: r.reportedAt.toISOString(),
            isAnonymous: r.isAnonymous,
            createdAt: r.createdAt.toISOString(),
            reporterId: r.reporterId,
            reporterName: r.reporterNameSnapshot || '老师',
            followUps: r.followUps.map(f => ({
                id: f.legacyId,
                date: f.createdAt.toLocaleString('zh-CN', { hour12: false }),
                author: f.authorNameSnapshot || '心理老师',
                content: f.content
            }))
        };
    });

    res.json(responseData);
}));

// --- OBSERVATION MICRO-REPORTING REAL QUEUE API ---
app.get(['/api/observations/pending-queue', '/api/api/observations/pending-queue'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'psychology_teacher' && !isFullBusinessRole(req.user)) {
        return res.status(403).json({ error: '权限不足：仅专职心理老师及管理员可查看微上报工作队列' });
    }

    const rawRecords = await prisma.observationRecord.findMany({
        where: {
            status: { notIn: ['已跟进关闭', 'COMPLETED', 'CLOSED'] }
        },
        include: {
            student: {
                select: {
                    id: true,
                    name: true,
                    grade: true,
                    class: true,
                    warningLevel: true,
                    studentNumber: true
                }
            },
            followUps: { orderBy: { createdAt: 'desc' } }
        },
        orderBy: { reportedAt: 'desc' },
        take: 100
    });

    const filtered = rawRecords.filter(r => {
        const studentGrade = r.student?.grade || r.gradeSnapshot;
        return canAccessGradeClass(req.user, studentGrade, null);
    });

    const queue = filtered.map(r => {
        let tags: string[] = [];
        try { tags = JSON.parse(r.tagsJson); } catch { tags = []; }
        return {
            id: r.id,
            legacyId: r.legacyId,
            studentId: r.studentId,
            studentName: r.student?.name || r.studentNameSnapshot,
            grade: r.student?.grade || r.gradeSnapshot,
            class: r.student?.class || r.classNameSnapshot,
            warningLevel: r.student?.warningLevel ?? 0,
            tags,
            remark: r.remark,
            status: r.status,
            reporterName: r.reporterNameSnapshot || '班主任',
            reportedAt: r.reportedAt.toISOString(),
            followUps: r.followUps.map(f => ({
                id: f.legacyId,
                author: f.authorNameSnapshot,
                content: f.content,
                createdAt: f.createdAt.toISOString()
            }))
        };
    });

    res.json({ queue, total: queue.length });
}));

app.post('/api/observations/:id/convert-to-case', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const obsId = String(req.params.id);
    const obs = await prisma.observationRecord.findFirst({
        where: {
            OR: [
                { id: obsId },
                { legacyId: obsId }
            ]
        },
        include: { student: true }
    });
    if (!obs) return res.status(404).json({ error: '日常观察记录不存在' });
    if (!obs.studentId || !obs.student) return res.status(400).json({ error: '该微上报未关联有效学生档案' });

    if (!canAccessStudent(req.user, obs.student)) {
        return res.status(403).json({ error: '权限越界：无权操作非管辖范围学生的微上报' });
    }

    let targetCase = await prisma.riskCase.findFirst({
        where: { studentId: obs.studentId, status: { not: 'CLOSED' } }
    });

    if (!targetCase) {
        const caseNo = 'CASE-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
        targetCase = await prisma.riskCase.create({
            data: {
                caseNo,
                title: `【个案】${obs.student.name} - 微上报转入介入`,
                studentId: obs.studentId,
                sourceType: 'TEACHER_REPORT',
                warningLevel: obs.student.warningLevel || 2,
                status: 'ASSESSING',
                responsibleUserId: req.user!.id,
                riskSummary: `由日常微上报观察转为正式心理个案介入 (上报人: ${obs.reporterNameSnapshot || '教师'})`,
                triggerReason: obs.remark || '日常微上报观察异常',
                createdBy: req.user!.id
            }
        });
    }

    await prisma.observationRecord.update({
        where: { id: obs.id },
        data: { status: '已转咨询个案' }
    });

    await prisma.observationFollowUp.create({
        data: {
            legacyId: 'flw-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            observationId: obs.id,
            authorId: req.user!.id,
            authorNameSnapshot: req.user?.name || req.user?.username || '心理老师',
            content: `心理老师已将此观察记录转入正式咨询个案 [${targetCase.caseNo}]`
        }
    });

    await logAction(
        req.user!.id,
        'OBSERVATION_CONVERT_TO_CASE',
        'observation_record',
        obs.id,
        `微上报转咨询个案: 学生 ${obs.studentNameSnapshot} -> 个案 ${targetCase.caseNo}`,
        req.ip,
        {
            actorNameSnapshot: req.user?.name,
            actorRoleSnapshot: req.user?.role,
            httpMethod: req.method,
            requestPath: req.originalUrl,
            requestId: (req as any).requestId,
            statusCode: 200,
            success: true,
            studentId: obs.studentId
        }
    );

    res.json({ success: true, caseId: targetCase.id, caseNo: targetCase.caseNo });
}));

app.post('/api/observations/:id/convert-to-task', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const obsId = String(req.params.id);
    const obs = await prisma.observationRecord.findFirst({
        where: {
            OR: [
                { id: obsId },
                { legacyId: obsId }
            ]
        },
        include: { student: true }
    });
    if (!obs) return res.status(404).json({ error: '日常观察记录不存在' });
    if (!obs.studentId || !obs.student) return res.status(400).json({ error: '该微上报未关联有效学生档案' });

    if (!canAccessStudent(req.user, obs.student)) {
        return res.status(403).json({ error: '权限越界：无权操作非管辖范围学生的微上报' });
    }

    const { taskDescription } = req.body;

    await prisma.observationRecord.update({
        where: { id: obs.id },
        data: { status: '已转干预任务' }
    });

    await prisma.observationFollowUp.create({
        data: {
            legacyId: 'flw-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            observationId: obs.id,
            authorId: req.user!.id,
            authorNameSnapshot: req.user?.name || req.user?.username || '心理老师',
            content: `心理老师已转为专项干预任务: ${taskDescription || '安排课后心理疏导与教学环境观察'}`
        }
    });

    await logAction(
        req.user!.id,
        'OBSERVATION_CONVERT_TO_TASK',
        'observation_record',
        obs.id,
        `微上报转干预任务: 学生 ${obs.studentNameSnapshot}`,
        req.ip,
        {
            actorNameSnapshot: req.user?.name,
            actorRoleSnapshot: req.user?.role,
            httpMethod: req.method,
            requestPath: req.originalUrl,
            requestId: (req as any).requestId,
            statusCode: 200,
            success: true,
            studentId: obs.studentId
        }
    );

    res.json({ success: true });
}));

app.post('/api/observations/:id/close', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const obsId = String(req.params.id);
    const obs = await prisma.observationRecord.findFirst({
        where: {
            OR: [
                { id: obsId },
                { legacyId: obsId }
            ]
        },
        include: { student: true }
    });
    if (!obs) return res.status(404).json({ error: '日常观察记录不存在' });

    if (!canAccessStudent(req.user, obs.student)) {
        return res.status(403).json({ error: '权限越界：无权操作非管辖范围学生的微上报' });
    }

    const { closeReason } = req.body;

    await prisma.observationRecord.update({
        where: { id: obs.id },
        data: { status: '已跟进关闭' }
    });

    await prisma.observationFollowUp.create({
        data: {
            legacyId: 'flw-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            observationId: obs.id,
            authorId: req.user!.id,
            authorNameSnapshot: req.user?.name || req.user?.username || '心理老师',
            content: `心理老师已完成跟进并关闭: ${closeReason || '经了解沟通，学生状态良好平稳，恢复日常观察'}`
        }
    });

    await logAction(
        req.user!.id,
        'OBSERVATION_CLOSE',
        'observation_record',
        obs.id,
        `微上报已跟进关闭: 学生 ${obs.studentNameSnapshot}，说明: ${closeReason || '正常关闭'}`,
        req.ip,
        {
            actorNameSnapshot: req.user?.name,
            actorRoleSnapshot: req.user?.role,
            httpMethod: req.method,
            requestPath: req.originalUrl,
            requestId: (req as any).requestId,
            statusCode: 200,
            success: true,
            studentId: obs.studentId
        }
    );

    res.json({ success: true });
}));

// --- NOTIFICATION APIs ---
app.get(['/api/notifications', '/api/api/notifications'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const isReadParam = req.query.isRead;
    let where: any = { recipientUserId: userId };
    if (isReadParam !== undefined && isReadParam !== '') {
        where.isRead = isReadParam === 'true';
    }
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 20)));

    const [list, total, unreadCount] = await Promise.all([
        prisma.notification.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize
        }),
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { recipientUserId: userId, isRead: false } })
    ]);

    res.json({ list, total, unreadCount, page, pageSize });
}));

app.get(['/api/notifications/unread-count', '/api/api/notifications/unread-count'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const unreadCount = await prisma.notification.count({
        where: { recipientUserId: userId, isRead: false }
    });
    res.json({ unreadCount });
}));

app.post(['/api/notifications/:id/read', '/api/api/notifications/:id/read'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const notifId = String(req.params.id);
    const userId = req.user!.id;
    const notif = await prisma.notification.findUnique({ where: { id: notifId } });
    if (!notif) return res.status(404).json({ error: '消息未找到' });
    if (notif.recipientUserId !== userId) {
        return res.status(403).json({ error: '权限不足：不可操作他人消息' });
    }
    const updated = await prisma.notification.update({
        where: { id: notifId },
        data: { isRead: true, readAt: new Date() }
    });
    res.json({ success: true, notification: updated });
}));

app.post(['/api/notifications/read-all', '/api/api/notifications/read-all'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    await prisma.notification.updateMany({
        where: { recipientUserId: userId, isRead: false },
        data: { isRead: true, readAt: new Date() }
    });
    res.json({ success: true });
}));

// --- ARCHIVE ACCESS APPROVAL WORKFLOW APIs (2-Level Approval) ---
app.post('/api/students/:id/archive-access-requests', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: '学生不存在' });

    const { reason } = req.body;
    if (!reason || !String(reason).trim()) {
        return res.status(400).json({ error: '申请调阅完整档案的理由不能为空' });
    }

    const existingPending = await prisma.archiveAccessRequest.findFirst({
        where: {
            studentId,
            applicantId: req.user!.id,
            status: { in: ['PENDING_PSYCHOLOGY', 'PENDING_ADMIN'] }
        }
    });
    if (existingPending) {
        return res.status(400).json({ error: '该生尚有处于两级审批流中的档案调阅申请，请勿重复提交' });
    }

    const newRequest = await prisma.archiveAccessRequest.create({
        data: {
            studentId,
            applicantId: req.user!.id,
            applicantNameSnapshot: req.user?.name || req.user?.username || '教师',
            applicantRoleSnapshot: req.user?.role || 'head_teacher',
            reason: String(reason).trim(),
            status: 'PENDING_PSYCHOLOGY'
        }
    });

    const psychTeachers = await getPsychologyTeachersForGrade(student.grade);
    for (const pt of psychTeachers) {
        await createNotification({
            recipientUserId: pt.id,
            actorUserId: req.user!.id,
            studentId,
            type: 'ARCHIVE_REQUEST_STAGE1',
            title: `【档案调阅初审待办】${student.name} (${student.class || student.grade})`,
            body: `${req.user?.name || '班主任'} 提交了对学生 ${student.name} 的档案调阅申请，待专职心理老师初审。事由: ${reason}`,
            relatedType: 'ARCHIVE_ACCESS_REQUEST',
            relatedId: String(newRequest.id),
            actionPath: '/decryption-flow',
            dedupeKey: `archive_req:${newRequest.id}:STAGE1:${pt.id}`
        });
    }

    await logAction(
        req.user!.id,
        'ARCHIVE_ACCESS_REQUEST_SUBMIT',
        'archive_access_request',
        newRequest.id,
        `提交档案调阅申请: 学生 ${student.name} (#${student.id})，事由: ${reason}`,
        req.ip,
        {
            actorNameSnapshot: req.user?.name,
            actorRoleSnapshot: req.user?.role,
            httpMethod: req.method,
            requestPath: req.originalUrl,
            requestId: (req as any).requestId,
            statusCode: 200,
            success: true,
            studentId: student.id
        }
    );

    res.json({ success: true, request: newRequest });
}));

app.get(['/api/archive-access-requests/pending', '/api/api/archive-access-requests/pending'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    let pendingStage1: any[] = [];
    let pendingStage2: any[] = [];

    if (userRole === 'psychology_teacher') {
        const rawList = await prisma.archiveAccessRequest.findMany({
            where: { status: 'PENDING_PSYCHOLOGY' },
            include: {
                student: { select: { id: true, name: true, grade: true, class: true, studentNumber: true } },
                applicant: { select: { id: true, name: true, username: true, role: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
        pendingStage1 = rawList.filter(r => canAccessGradeClass(req.user, r.student?.grade, null));
    } else if (isFullBusinessRole(req.user)) {
        pendingStage2 = await prisma.archiveAccessRequest.findMany({
            where: { status: 'PENDING_ADMIN' },
            include: {
                student: { select: { id: true, name: true, grade: true, class: true, studentNumber: true } },
                applicant: { select: { id: true, name: true, username: true, role: true } },
                psychologyReviewer: { select: { id: true, name: true, username: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
        pendingStage1 = await prisma.archiveAccessRequest.findMany({
            where: { status: 'PENDING_PSYCHOLOGY' },
            include: {
                student: { select: { id: true, name: true, grade: true, class: true, studentNumber: true } },
                applicant: { select: { id: true, name: true, username: true, role: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
    }

    const myRequests = await prisma.archiveAccessRequest.findMany({
        where: { applicantId: req.user!.id },
        include: {
            student: { select: { id: true, name: true, grade: true, class: true, studentNumber: true } },
            psychologyReviewer: { select: { id: true, name: true, username: true } },
            adminReviewer: { select: { id: true, name: true, username: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 50
    });

    const allHistory = isFullBusinessRole(req.user) ? await prisma.archiveAccessRequest.findMany({
        include: {
            student: { select: { id: true, name: true, grade: true, class: true, studentNumber: true } },
            applicant: { select: { id: true, name: true, username: true, role: true } },
            psychologyReviewer: { select: { id: true, name: true, username: true } },
            adminReviewer: { select: { id: true, name: true, username: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 100
    }) : [];

    res.json({
        pendingStage1,
        pendingStage2,
        myRequests,
        allHistory
    });
}));

app.post('/api/archive-access-requests/:id/psychology-review', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'psychology_teacher' && !isFullBusinessRole(req.user)) {
        return res.status(403).json({ error: '权限不足：仅专职心理老师可执行第一级初审' });
    }
    const requestId = String(req.params.id);
    const { action, notes } = req.body;
    if (!['approve', 'reject'].includes(action)) {
        return res.status(400).json({ error: '初审动作必须为 approve 或 reject' });
    }

    const request = await prisma.archiveAccessRequest.findUnique({
        where: { id: requestId },
        include: { student: true, applicant: true }
    });
    if (!request) return res.status(404).json({ error: '调阅申请记录不存在' });
    if (request.status !== 'PENDING_PSYCHOLOGY') {
        return res.status(400).json({ error: `该申请状态为 ${request.status}，非初审待办状态` });
    }

    if (req.user.role === 'psychology_teacher' && !canAccessGradeClass(req.user, request.student.grade, null)) {
        return res.status(403).json({ error: '权限越界：无权初审非管辖年级学生的调阅申请' });
    }

    const isApproved = action === 'approve';
    const updatedStatus = isApproved ? 'PENDING_ADMIN' : 'REJECTED_PSYCHOLOGY';

    const updated = await prisma.archiveAccessRequest.update({
        where: { id: requestId },
        data: {
            status: updatedStatus,
            psychologyReviewerId: req.user.id,
            psychologyReviewerNameSnapshot: req.user.name || req.user.username,
            psychologyReviewNotes: notes || (isApproved ? '心理老师初审通过，流转中心主任终审' : '心理老师初审驳回'),
            psychologyReviewedAt: new Date()
        }
    });

    if (isApproved) {
        const admins = await prisma.user.findMany({
            where: { role: { in: ['admin', 'moral_leader'] }, isDeleted: false }
        });
        for (const admin of admins) {
            await createNotification({
                recipientUserId: admin.id,
                actorUserId: req.user.id,
                studentId: request.studentId,
                type: 'ARCHIVE_REQUEST_STAGE2',
                title: `【档案调阅终审待办】${request.student.name}`,
                body: `心理老师 ${req.user.name || ''} 初审通过了 ${request.applicantNameSnapshot} 对学生 ${request.student.name} 的档案调阅申请，待主任终审。`,
                relatedType: 'ARCHIVE_ACCESS_REQUEST',
                relatedId: String(request.id),
                actionPath: '/decryption-flow',
                dedupeKey: `archive_req:${request.id}:STAGE2:${admin.id}`
            });
        }
    } else {
        await createNotification({
            recipientUserId: request.applicantId,
            actorUserId: req.user.id,
            studentId: request.studentId,
            type: 'ARCHIVE_REQUEST_REJECTED',
            title: `【档案调阅初审未通过】${request.student.name}`,
            body: `您对学生 ${request.student.name} 的档案调阅申请未通过专职心理老师初审。意见: ${notes || '不符合调阅规范'}`,
            relatedType: 'ARCHIVE_ACCESS_REQUEST',
            relatedId: String(request.id),
            actionPath: '/decryption-flow'
        });
    }

    await logAction(
        req.user.id,
        'ARCHIVE_ACCESS_REQUEST_PSYCHOLOGY_REVIEW',
        'archive_access_request',
        request.id,
        `档案调阅初审: ${isApproved ? '初审通过流转终审' : '初审驳回'}，学生: ${request.student.name}`,
        req.ip,
        {
            actorNameSnapshot: req.user?.name,
            actorRoleSnapshot: req.user?.role,
            httpMethod: req.method,
            requestPath: req.originalUrl,
            requestId: (req as any).requestId,
            statusCode: 200,
            success: true,
            studentId: request.studentId
        }
    );

    res.json({ success: true, request: updated });
}));

app.post('/api/archive-access-requests/:id/admin-review', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user)) {
        return res.status(403).json({ error: '权限不足：仅系统超级管理员或德育处/中心主任可执行终审' });
    }
    const requestId = String(req.params.id);
    const { action, notes } = req.body;
    if (!['approve', 'reject'].includes(action)) {
        return res.status(400).json({ error: '终审动作必须为 approve 或 reject' });
    }

    const request = await prisma.archiveAccessRequest.findUnique({
        where: { id: requestId },
        include: { student: true, applicant: true }
    });
    if (!request) return res.status(404).json({ error: '调阅申请记录不存在' });
    if (request.status !== 'PENDING_ADMIN') {
        return res.status(400).json({ error: `该申请状态为 ${request.status}，非待终审状态` });
    }

    const isApproved = action === 'approve';
    const updatedStatus = isApproved ? 'APPROVED' : 'REJECTED_ADMIN';
    const expiresAt = isApproved ? new Date(Date.now() + 7 * 24 * 3600 * 1000) : null;

    const updated = await prisma.archiveAccessRequest.update({
        where: { id: requestId },
        data: {
            status: updatedStatus,
            adminReviewerId: req.user.id,
            adminReviewerNameSnapshot: req.user.name || req.user.username,
            adminReviewNotes: notes || (isApproved ? '中心主任终审批准，开启 7 天限时完整调阅权限' : '中心主任终审驳回'),
            adminReviewedAt: new Date(),
            approvedAt: isApproved ? new Date() : null,
            expiresAt
        }
    });

    if (isApproved) {
        await createNotification({
            recipientUserId: request.applicantId,
            actorUserId: req.user.id,
            studentId: request.studentId,
            type: 'ARCHIVE_ACCESS_APPROVED',
            title: `【档案调阅终审通过】${request.student.name}`,
            body: `您申请调阅学生 ${request.student.name} 的档案已通过两级审核，系统已开启 7 天限时解密调阅权限。`,
            relatedType: 'ARCHIVE_ACCESS_REQUEST',
            relatedId: String(request.id),
            actionPath: `/students/${request.studentId}`,
            dedupeKey: `archive_req:${request.id}:APPROVED:${request.applicantId}`
        });
    } else {
        await createNotification({
            recipientUserId: request.applicantId,
            actorUserId: req.user.id,
            studentId: request.studentId,
            type: 'ARCHIVE_REQUEST_REJECTED',
            title: `【档案调阅终审未通过】${request.student.name}`,
            body: `您对学生 ${request.student.name} 的档案调阅申请未通过中心主任终审。意见: ${notes || '未予批准'}`,
            relatedType: 'ARCHIVE_ACCESS_REQUEST',
            relatedId: String(request.id),
            actionPath: '/decryption-flow'
        });
    }

    await logAction(
        req.user.id,
        'ARCHIVE_ACCESS_REQUEST_ADMIN_REVIEW',
        'archive_access_request',
        request.id,
        `档案调阅终审: ${isApproved ? '终审通过(开启7天解密)' : '终审驳回'}，学生: ${request.student.name}`,
        req.ip,
        {
            actorNameSnapshot: req.user?.name,
            actorRoleSnapshot: req.user?.role,
            httpMethod: req.method,
            requestPath: req.originalUrl,
            requestId: (req as any).requestId,
            statusCode: 200,
            success: true,
            studentId: request.studentId
        }
    );

    res.json({ success: true, request: updated });
}));

// --- AUDIT LOG QUERY & EXPORT APIs ---
app.get(['/api/audit-logs', '/api/api/audit-logs'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user)) return res.status(403).json({ error: 'Forbidden' });

    const { action, actorName, targetType, requestId, success, startDate, endDate } = req.query;
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize || 20)));

    let where: any = {};
    if (action && typeof action === 'string' && action !== 'ALL') {
        where.action = action;
    }
    if (targetType && typeof targetType === 'string' && targetType !== 'ALL') {
        where.targetType = targetType;
    }
    if (requestId && typeof requestId === 'string') {
        where.requestId = { contains: requestId.trim() };
    }
    if (actorName && typeof actorName === 'string') {
        where.OR = [
            { actorNameSnapshot: { contains: actorName.trim() } },
            { user: { name: { contains: actorName.trim() } } }
        ];
    }
    if (success !== undefined && success !== '' && success !== 'ALL') {
        where.success = success === 'true';
    }
    if (startDate || endDate) {
        where.timestamp = {};
        if (startDate) where.timestamp.gte = new Date(String(startDate));
        if (endDate) where.timestamp.lte = new Date(String(endDate));
    }

    const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
            where,
            include: { user: { select: { id: true, name: true, username: true, role: true } } },
            orderBy: { timestamp: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize
        }),
        prisma.auditLog.count({ where })
    ]);

    res.json({ logs, total, page, pageSize });
}));

app.get(['/api/audit-logs/export', '/api/api/audit-logs/export'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user)) return res.status(403).json({ error: 'Forbidden' });

    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const logs = await prisma.auditLog.findMany({
        include: { user: { select: { name: true, username: true, role: true } } },
        orderBy: { timestamp: 'desc' },
        take: 2000
    });

    await logAction(
        req.user!.id,
        'AUDIT_LOG_EXPORT',
        'audit_log',
        null,
        `导出安全审计日志 (格式: ${format.toUpperCase()}，共 ${logs.length} 条)`,
        req.ip,
        {
            actorNameSnapshot: req.user?.name,
            actorRoleSnapshot: req.user?.role,
            httpMethod: req.method,
            requestPath: req.originalUrl,
            requestId: (req as any).requestId,
            statusCode: 200,
            success: true
        }
    );

    if (format === 'json') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename="audit_logs.json"');
        return res.json(logs);
    } else {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="audit_logs.csv"');
        const header = '\uFEFFID,时间,请求ID,操作人,角色,操作动作,目标对象,目标ID,状态码,成功,IP地址,详细说明\n';
        const rows = logs.map(l => [
            l.id,
            `"${l.timestamp.toISOString()}"`,
            `"${l.requestId || ''}"`,
            `"${l.actorNameSnapshot || l.user?.name || l.user?.username || ''}"`,
            `"${l.actorRoleSnapshot || l.user?.role || ''}"`,
            `"${l.action}"`,
            `"${l.targetType}"`,
            l.targetId || '',
            l.statusCode || '',
            l.success ? '成功' : '失败',
            `"${l.ipAddress || ''}"`,
            `"${(l.details || '').replace(/"/g, '""')}"`
        ].join(',')).join('\n');
        return res.send(header + rows);
    }
}));

// Create/Update Student (Strict full-data persistence with MySQL compatibility & Base64 image support)
const handleSaveStudent = asyncHandler(async (req: Request, res: Response) => {
    // Only head teachers and admins can create/update mostly
    try {
        const data = cleanupPayload({...req.body});
        if (req.params?.id && !data.id) {
            data.id = Number(req.params.id);
        }
        // Strip out relations if any
        delete data.trackings;
        delete data.tests;
        delete data.consultations;
        delete data.incidents;
        delete data._count;
        delete data.createdAt;
        delete data.updatedAt;
        delete data.isDeleted;

        // Synchronize avatar and photoUrl fields to ensure full data consistency
        if (data.avatar && !data.photoUrl) {
            data.photoUrl = data.avatar;
        } else if (data.photoUrl && !data.avatar) {
            data.avatar = data.photoUrl;
        }

        if (data.grade || data.class) {
            const check = validateGradeAndClass(data.grade, data.class);
            if (!check.valid) {
                return res.status(400).json({ error: check.error });
            }
            if (check.normalizedGrade) data.grade = check.normalizedGrade;
            if (check.normalizedClass) data.class = check.normalizedClass;

            const existingParentGrade = await prisma.customGrade.findFirst({ where: { name: data.grade } })
                || await prisma.grade.findFirst({ where: { name: data.grade } });

            data.campus = resolveCampus({
                explicitCampus: data.campus,
                parentGradeCampus: existingParentGrade?.campus,
                gradeOrClass: data.grade || data.class
            });
        }
        if (!data.id) {
            if (!data.studentNumber) {
                data.studentNumber = `S${Date.now()}${Math.floor(Math.random()*10000)}`;
            }
            if (!data.gender) data.gender = '男';
        }

        if (data.grade && data.class) {
            const gradeCampus = data.campus;
            const existingGrade = await prisma.customGrade.findFirst({ where: { name: data.grade } });
            if (!existingGrade) {
                try {
                    await prisma.customGrade.create({ data: { name: data.grade, campus: gradeCampus } });
                } catch(e) {}
            }

            const existingClass = await prisma.customClass.findFirst({ where: { grade: data.grade, name: data.class } });
            if (!existingClass) {
                try {
                    await prisma.customClass.create({ data: { grade: data.grade, name: data.class, campus: gradeCampus } });
                } catch(e) {}
            }
        }

        if (data.id) {
            const studentId = Number(data.id);
            delete data.id;

            const prevStudent = await prisma.student.findUnique({ where: { id: studentId } });
            if (!prevStudent) return res.status(404).json({ error: '学生档案不存在' });

            // RBAC: Verify access scope for updating existing student
            if (!canAccessStudent(req.user, prevStudent)) {
                return res.status(403).json({ error: '权限越界：无权修改非管辖范围学生档案' });
            }

            // RBAC: Verify target grade and class
            if ((data.grade || data.class) && !canAccessGradeClass(req.user, data.grade || prevStudent.grade, data.class || prevStudent.class)) {
                return res.status(403).json({ error: '权限越界：不能将学生调整至非管辖年级或班级' });
            }

            // RBAC: 普通档案编辑不再直接承载 warningLevel 调整，强制收紧入口
            if (data.warningLevel !== undefined && data.warningLevel !== null && Number(data.warningLevel) !== prevStudent.warningLevel) {
                return res.status(400).json({
                    error: '普通档案编辑不再直接承载预警等级调整，请使用正式风险等级调整流程 (POST /api/students/:id/risk-level-change)'
                });
            }
            // 严禁在直接 update 中包含 warningLevel 字段，必须通过统一服务修改
            delete data.warningLevel;

            if (req.user?.role === 'head_teacher' || req.user?.role === 'homeroom_teacher' || req.user?.role === 'grade_director') {
                delete data.psychiatricHistory;
                delete data.familyPsychiatricHistory;
                delete data.suicideRisk;
                delete data.medicalHistory;
                delete data.riskFactors;
            }

            const targetGrade = data.grade || prevStudent.grade;
            const targetClass = data.class || prevStudent.class;
            const isGradeOrClassChanged = (targetGrade !== prevStudent.grade || targetClass !== prevStudent.class);

            let updated: any;

            if (isGradeOrClassChanged) {
                const transferReason = (data.transferReason || '学生档案管理/班级调整').trim();
                const operatorName = req.user?.name || req.user?.username || '系统操作员';

                updated = await prisma.$transaction(async (tx) => {
                    const { updatedStudent, transferLog } = await executeClassTransferCore(tx, {
                        studentId,
                        toGrade: targetGrade,
                        toClass: targetClass,
                        reason: transferReason,
                        operatorId: req.user!.id,
                        operatorName,
                        ip: req.ip
                    });

                    // Remove transfer-specific keys before updating other fields
                    const otherData = { ...data };
                    delete otherData.grade;
                    delete otherData.class;
                    delete otherData.transferReason;

                    if (Object.keys(otherData).length > 0) {
                        return await tx.student.update({
                            where: { id: studentId },
                            data: otherData
                        });
                    }
                    return updatedStudent;
                });
            } else {
                delete data.transferReason;
                updated = await prisma.student.update({ where: { id: studentId }, data });
            }

            await logAction(req.user!.id, isGradeOrClassChanged ? 'TRANSFER' : 'UPDATE', 'student', updated.id, isGradeOrClassChanged ? `Transferred student ${prevStudent.name} from ${prevStudent.grade} ${prevStudent.class} to ${targetGrade} ${targetClass}` : 'Updated student record', req.ip);
            res.json(updated);
        } else {
            // RBAC: Check permission to create student in specified grade/class
            if (!canAccessGradeClass(req.user, data.grade, data.class)) {
                return res.status(403).json({ error: '权限越界：无权在非管辖年级/班级创建学生档案' });
            }

            // Prevent duplicates
            let existingStudent = null;
            if (data.name && data.class) {
                existingStudent = await prisma.student.findFirst({
                    where: { name: data.name, class: data.class, isDeleted: false }
                });
            }

            const canModifyRiskLevel = isFullBusinessRole(req.user) || req.user?.role === 'psychology_teacher';
            let initialTargetLevel = 0;
            if (data.warningLevel !== undefined && data.warningLevel !== null) {
                initialTargetLevel = Number(data.warningLevel);
            }
            // 创建时一律先以 warningLevel = 0 创建，不得直接写入大于0的等级
            data.warningLevel = 0;

            if (initialTargetLevel > 0 && !data.riskFactors) {
                const parts = [data.issueSummary, data.crisisPerformance, data.suicideRisk && data.suicideRisk !== '无风险' ? `危机风险: ${data.suicideRisk}` : ''].filter(Boolean);
                data.riskFactors = parts.length > 0 ? parts.join('；') : `${initialTargetLevel}级预警 (建档联动预警)`;
            }

            if (existingStudent) {
                if (!canAccessStudent(req.user, existingStudent)) {
                    return res.status(403).json({ error: '权限越界：无权更新该已存在的学生档案' });
                }
                // 普通档案编辑已存在学生时禁止直接改等级
                if (data.warningLevel !== undefined && data.warningLevel !== null && Number(data.warningLevel) !== existingStudent.warningLevel) {
                    return res.status(400).json({
                        error: '普通档案编辑不再直接承载预警等级调整，请使用正式风险等级调整流程 (POST /api/students/:id/risk-level-change)'
                    });
                }
                delete data.id;
                delete data.warningLevel;
                const updated = await prisma.student.update({ where: { id: existingStudent.id }, data });
                res.json(updated);
            } else {
                delete data.id;
                const created = await prisma.student.create({ data });
                // 若提交了 initialTargetLevel > 0，由 admin/psychology_teacher 通过统一服务生成首条 INITIAL 历史记录
                if (initialTargetLevel > 0) {
                    if (!canModifyRiskLevel) {
                        return res.status(403).json({ error: '权限不足：只有专职心理教师或管理员可以设定学生初始预警等级' });
                    }
                    try {
                        await changeOfficialStudentWarningLevel({
                            studentId: created.id,
                            fromLevel: 0,
                            toLevel: initialTargetLevel,
                            reason: (data.riskFactors || '学生初次建档设定初始心理风险等级').trim(),
                            sourceType: 'INITIAL',
                            sourceId: null,
                            operatorId: req.user!.id,
                            approvedBy: null
                        });
                        created.warningLevel = initialTargetLevel;
                    } catch (riskErr: any) {
                        // 统一服务调用失败时严禁静默吞错，必须把明确失败原因告知调用方
                        return res.status(400).json({
                            error: `学生档案基础信息创建成功，但初始风险等级(${initialTargetLevel}级)设定失败: ${riskErr?.message || riskErr}，请在档案建好后通过正式风险等级调整流程设定。`,
                            student: created
                        });
                    }
                }
                await logAction(req.user!.id, 'CREATE', 'student', created.id, 'Created student record', req.ip);
                res.json(created);
            }
        }
    } catch(err: any) {
        console.error('Save student error:', err);
        res.status(500).json({ error: '保存学生档案失败：数据格式验证失败，请检查必填项或数据类型', msg: err?.message });
    }
});

app.post('/api/students', authMiddleware, handleSaveStudent);
app.put('/api/students/:id', authMiddleware, handleSaveStudent);
app.patch('/api/students/:id', authMiddleware, handleSaveStudent);
app.put('/api/students', authMiddleware, handleSaveStudent);
app.patch('/api/students', authMiddleware, handleSaveStudent);

// Soft Delete Student (Admin & Moral Leader Only)
app.delete('/api/students/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    // RBAC: Only full business role is allowed to delete student records
    if (!isFullBusinessRole(req.user)) {
        return res.status(403).json({ error: '权限不足：仅管理员拥有删除学生档案的权限' });
    }

    const student = await prisma.student.findUnique({ where: { id: Number(req.params.id) } });
    if (!student || student.isDeleted) return res.status(404).json({ error: '未找到该学生档案' });

    try {
        await prisma.student.update({ where: { id: Number(req.params.id) }, data: { isDeleted: true } });
        await logAction(req.user!.id, 'DELETE', 'student', Number(req.params.id), `删除学生档案: ${student.name} (学号: ${student.studentNumber || '-'})`, req.ip);
        res.json({ success: true, message: '学生档案已删除' });
    } catch(err) {
        res.status(500).json({ error: '删除学生档案失败' });
    }
}));

// Export Student Profile Audit Logging API (Single)
app.post('/api/students/:id/export-log', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student || student.isDeleted) return res.status(404).json({ error: '学生档案不存在' });
    
    // RBAC check
    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限越界：无权导出非管辖范围学生档案' });
    }

    await logAction(
        req.user!.id,
        'EXPORT',
        'student',
        student.id,
        `导出学生心理档案: ${student.name} (学号: ${student.studentNumber || '-'}, 班级: ${student.grade || ''}${student.class || ''})`,
        req.ip
    );

    res.json({ success: true, message: '导出操作已录入系统审计日志' });
}));

// Batch Export Students Audit Logging API
app.post('/api/students/export-log', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const { studentIds, count, grade, className } = req.body;
    
    let validCount = count || 0;
    if (Array.isArray(studentIds) && studentIds.length > 0) {
        const students = await prisma.student.findMany({
            where: { id: { in: studentIds.map(Number) }, isDeleted: false }
        });
        const unauthorized = students.some(s => !canAccessStudent(req.user, s));
        if (unauthorized) {
            return res.status(403).json({ error: '权限越界：导出列表中包含非管辖范围学生' });
        }
        validCount = students.length;
    } else {
        if (!canAccessGradeClass(req.user, grade, className)) {
            return res.status(403).json({ error: '权限越界：无权批量导出非管辖年级或班级的学生档案' });
        }
    }

    const scopeDesc = [grade, className].filter(Boolean).join(' ') || (req.user?.role === 'head_teacher' ? req.user.class : (req.user?.grade || '全校'));
    await logAction(
        req.user!.id,
        'EXPORT',
        'student',
        0,
        `批量导出学生档案，共 ${validCount} 名学生 (范围: ${scopeDesc})`,
        req.ip
    );

    res.json({ success: true, message: '批量导出操作已录入系统审计日志' });
}));

// --- CORE STUDENT TRANSFER TRANSACTION HELPER ---
interface TransferParams {
    studentId: number;
    toGrade?: string;
    toClass?: string;
    reason?: string;
    operatorId: number;
    operatorName?: string;
    ip?: string;
}

async function executeClassTransferCore(
    tx: any,
    params: TransferParams
): Promise<{ updatedStudent: any; transferLog: any | null }> {
    const { studentId, toGrade, toClass, reason, operatorId, operatorName } = params;

    // 1. Fetch current student from DB within transaction as trustworthy source
    const student = await tx.student.findUnique({ where: { id: studentId } });
    if (!student) {
        throw new Error('学生档案不存在');
    }

    const fromGrade = student.grade;
    const fromClass = student.class;

    const targetG = toGrade || fromGrade;
    const targetC = toClass || fromClass;

    const check = validateGradeAndClass(targetG, targetC);
    if (!check.valid) {
        throw new Error(check.error || '目标年级或班级格式校验失败');
    }

    const newGrade = check.normalizedGrade || targetG;
    const newClass = check.normalizedClass || targetC;

    // If grade and class did not actually change, no-op transfer
    if (newGrade === fromGrade && newClass === fromClass) {
        return { updatedStudent: student, transferLog: null };
    }

    const transferReason = (reason || '学籍/选课走班异动').trim();
    const finalOperatorName = operatorName || '系统操作员';

    // 2. Create ClassTransferLog record
    const transferLog = await tx.classTransferLog.create({
        data: {
            studentId,
            fromGrade,
            fromClass,
            toGrade: newGrade,
            toClass: newClass,
            reason: transferReason,
            operatorId,
            operatorName: finalOperatorName
        }
    });

    // 3. Append to student.transferHistory
    const dateStr = new Date().toISOString().split('T')[0];
    const newHistoryItem = `[${dateStr}] 从 ${fromGrade} ${fromClass} 调至 ${newGrade} ${newClass} (原因: ${transferReason})`;
    const updatedTransferHistory = student.transferHistory 
        ? `${student.transferHistory}\n${newHistoryItem}`
        : newHistoryItem;

    // 4. Ensure customGrade and customClass exist
    try {
        const existingGrade = await tx.customGrade.findFirst({ where: { name: newGrade } })
            || await tx.grade.findFirst({ where: { name: newGrade } });
        const targetCampus = resolveCampus({
            explicitCampus: student.campus,
            parentGradeCampus: existingGrade?.campus,
            gradeOrClass: newGrade
        });
        if (!existingGrade) await tx.customGrade.create({ data: { name: newGrade, campus: targetCampus } });
        const existingClass = await tx.customClass.findFirst({ where: { grade: newGrade, name: newClass } });
        if (!existingClass) await tx.customClass.create({ data: { grade: newGrade, name: newClass, campus: targetCampus } });
    } catch(e) {}

    // 5. Update student record
    const updatedStudent = await tx.student.update({
        where: { id: studentId },
        data: {
            grade: newGrade,
            class: newClass,
            transferHistory: updatedTransferHistory
        }
    });

    return { updatedStudent, transferLog };
}

// --- SINGLE STUDENT TRANSFER API ---
app.post('/api/students/:id/transfer', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    let { toGrade, toClass, reason } = req.body;
    
    if (!toGrade && !toClass) {
        return res.status(400).json({ error: '请选择或输入新班级信息' });
    }

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: '学生不存在' });

    // RBAC: Verify access scope
    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限越界：无权操作该学生的学籍调动' });
    }

    // RBAC: Role restriction on class reallocations
    if (req.user?.role === 'head_teacher') {
        return res.status(403).json({ error: '权限受限：班主任无权直接跨班调配学生，请联系年级主任或管理员' });
    }
    if (req.user?.role === 'grade_director' || req.user?.role === 'grade_admin') {
        if (req.user.grade && !req.user.grade.split(',').map((g: string) => g.trim()).includes(student.grade)) {
            return res.status(403).json({ error: '权限越界：年级管理员仅能办理本年级的学籍异动与调班' });
        }
    }

    const operatorName = req.user?.name || req.user?.username || '管理员';

    try {
        const result = await prisma.$transaction(async (tx) => {
            return await executeClassTransferCore(tx, {
                studentId,
                toGrade,
                toClass,
                reason,
                operatorId: req.user!.id,
                operatorName,
                ip: req.ip
            });
        });

        if (result.transferLog) {
            await logAction(
                req.user!.id,
                'TRANSFER',
                'student',
                studentId,
                `Transferred ${student.name} from ${result.transferLog.fromGrade} ${result.transferLog.fromClass} to ${result.transferLog.toGrade} ${result.transferLog.toClass} (原因: ${result.transferLog.reason})`,
                req.ip
            );
        }

        res.json({ success: true, student: result.updatedStudent, log: result.transferLog });
    } catch (err: any) {
        res.status(400).json({ error: err.message || '办理调班失败' });
    }
}));

// --- TRANSFER LOGS QUERY API ---
app.get('/api/transfer-logs', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let where: any = {};
    
    // RBAC: Filter transfer logs based on student's grade/class
    if (req.user?.role === 'head_teacher') {
        if (req.user?.class) {
            where.OR = [
                { fromClass: req.user.class },
                { toClass: req.user.class }
            ];
        }
    } else if (req.user?.role === 'grade_director' || req.user?.role === 'grade_admin') {
        if (req.user?.grade) {
            const grades = req.user.grade.split(',').map((g: string) => g.trim());
            where.OR = [
                { fromGrade: { in: grades } },
                { toGrade: { in: grades } }
            ];
        }
    } else if (req.user?.role === 'psychology_teacher') {
        if (req.user?.assignedGrades) {
            try {
                const assigned = JSON.parse(req.user.assignedGrades);
                if (Array.isArray(assigned) && assigned.length > 0) {
                    where.OR = [
                        { fromGrade: { in: assigned } },
                        { toGrade: { in: assigned } }
                    ];
                }
            } catch(e) {}
        }
    }

    const logs = await prisma.classTransferLog.findMany({
        where,
        include: {
            student: {
                select: { id: true, name: true, studentNumber: true, grade: true, class: true }
            }
        },
        orderBy: { createdAt: 'desc' },
        take: 200
    });
    res.json(logs);
}));

app.get('/api/students/:id/transfer-logs', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: '学生不存在' });

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限越界：无权查看非管辖范围学生调班记录' });
    }

    const logs = await prisma.classTransferLog.findMany({
        where: { studentId },
        orderBy: { createdAt: 'desc' }
    });
    res.json(logs);
}));

// --- BATCH CLASS DIVISION & TRANSFER API ---
app.post('/api/students/batch-transfer', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user) && req.user?.role !== 'grade_director' && req.user?.role !== 'grade_admin') {
        return res.status(403).json({ error: '仅管理员与年级主任拥有批量调班权限' });
    }

    let { sourceGrade, sourceClass, targetGrade, targetClass, studentsList, reason } = req.body;
    
    if (req.user?.role === 'grade_director' || req.user?.role === 'grade_admin') {
        if (sourceGrade && !canAccessGradeClass(req.user, sourceGrade, null)) {
            return res.status(403).json({ error: '权限越界：年级主任仅能调整所属年级的班级学生' });
        }
    }

    const transferReason = reason || '选课走班批量分班调整';
    const operatorName = req.user?.name || req.user?.username || '系统管理员';

    let successCount = 0;

    if (Array.isArray(studentsList) && studentsList.length > 0) {
        const transferTasks: { stu: any; toG: string; toC: string; itemReason: string }[] = [];

        for (const item of studentsList) {
            let stu = null;
            if (item.id) {
                stu = await prisma.student.findUnique({ where: { id: Number(item.id) } });
            } else if (item.studentNumber) {
                stu = await prisma.student.findUnique({ where: { studentNumber: String(item.studentNumber) } });
            } else if (item.name && item.fromClass) {
                stu = await prisma.student.findFirst({
                    where: { name: item.name, class: normalizeClass(item.fromClass), isDeleted: false }
                });
            } else if (item.name) {
                stu = await prisma.student.findFirst({
                    where: { name: item.name, isDeleted: false }
                });
            }

            if (stu) {
                // Check access
                if (!canAccessStudent(req.user, stu)) {
                    return res.status(403).json({ error: `权限越界：无权操作学生【${stu.name}】的班级异动` });
                }

                const toGInput = item.toGrade || targetGrade || stu.grade;
                const toCInput = item.toClass || targetClass || stu.class;

                const check = validateGradeAndClass(toGInput, toCInput);
                if (!check.valid) {
                    return res.status(400).json({ error: `批量分班失败：学生【${stu.name}】目标 ${check.error}` });
                }

                const toG = check.normalizedGrade!;
                const toC = check.normalizedClass!;

                if (toG !== stu.grade || toC !== stu.class) {
                    transferTasks.push({
                        stu,
                        toG,
                        toC,
                        itemReason: item.reason || transferReason
                    });
                }
            }
        }

        if (transferTasks.length > 0) {
            await prisma.$transaction(async (tx) => {
                for (const task of transferTasks) {
                    await executeClassTransferCore(tx, {
                        studentId: task.stu.id,
                        toGrade: task.toG,
                        toClass: task.toC,
                        reason: task.itemReason,
                        operatorId: req.user!.id,
                        operatorName,
                        ip: req.ip
                    });
                }
            });
            successCount = transferTasks.length;
        }
    } else {
        if (sourceGrade) sourceGrade = normalizeGrade(sourceGrade);
        if (sourceClass) sourceClass = normalizeClass(sourceClass, sourceGrade);
        if (targetGrade) targetGrade = normalizeGrade(targetGrade);
        if (targetClass) targetClass = normalizeClass(targetClass, targetGrade);

        const whereClause: any = { isDeleted: false };
        if (sourceGrade) whereClause.grade = sourceGrade;
        if (sourceClass) whereClause.class = sourceClass;

        const students = await prisma.student.findMany({ where: whereClause });
        const transferTasks: { stu: any; toG: string; toC: string }[] = [];

        for (const stu of students) {
            if (!canAccessStudent(req.user, stu)) {
                return res.status(403).json({ error: `权限越界：无权操作学生【${stu.name}】的班级异动` });
            }

            const toG = targetGrade || stu.grade;
            const toC = targetClass ? normalizeClass(targetClass, toG) : stu.class;

            if (toG !== stu.grade || toC !== stu.class) {
                transferTasks.push({ stu, toG, toC });
            }
        }

        if (transferTasks.length > 0) {
            await prisma.$transaction(async (tx) => {
                for (const task of transferTasks) {
                    await executeClassTransferCore(tx, {
                        studentId: task.stu.id,
                        toGrade: task.toG,
                        toClass: task.toC,
                        reason: transferReason,
                        operatorId: req.user!.id,
                        operatorName,
                        ip: req.ip
                    });
                }
            });
            successCount = transferTasks.length;
        }
    }

    await logAction(req.user!.id, 'BATCH_TRANSFER', 'student', 0, `Batch transferred ${successCount} students`, req.ip);
    res.json({ success: true, count: successCount });
}));

// --- SECONDARY APIs (Consultations, Trackings, Incidents, Tests) ---

const genericGet = (modelStr: any) => async (req: Request, res: Response) => {
    let { grade, className } = req.query;
    if (grade) grade = normalizeGrade(grade as string);
    if (className) className = normalizeClass(className as string, grade as string);

    let where: any = { isDeleted: false };
    
    // role-based scope can be complex because these models belong to students
    // We will join via student
    const studentWhere: any = {};
    if (req.user?.role === 'head_teacher') {
        if (req.user?.class) studentWhere.class = req.user.class;
        if (className && className !== req.user.class && normalizeClass(String(className)) !== normalizeClass(req.user.class)) {
            return res.json([]);
        }
    } else if (['grade_director', 'psychology_teacher'].includes(req.user?.role || '')) {
        if (req.user?.grade) {
            const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
            if (grade) {
                const targetGrade = normalizeGrade(String(grade));
                if (!userGrades.some((ug: string) => targetGrade === ug || targetGrade.includes(ug) || ug.includes(targetGrade))) {
                    return res.json([]);
                }
                studentWhere.grade = targetGrade;
            } else {
                if (userGrades.length === 1) studentWhere.grade = userGrades[0];
                else if (userGrades.length > 1) studentWhere.grade = { in: userGrades };
            }
        }
        if (className) studentWhere.class = className as string;
    } else if (isFullBusinessRole(req.user)) {
        if (grade) studentWhere.grade = grade as string;
        if (className) studentWhere.class = className as string;
    }

    if (Object.keys(studentWhere).length > 0) {
        where.student = studentWhere;
    }

    if (modelStr === 'consultation') {
        if (req.user?.role === 'head_teacher') {
            where.isSharedWithHeadTeacher = true;
        } else if (req.user?.role === 'grade_director') {
            where.isSharedWithGradeManager = true;
        }
    }

    try {
        const data = await (prisma as any)[modelStr].findMany({
            where,
            include: { student: { select: { name: true, grade: true, class: true } } },
            orderBy: { createdAt: 'desc' }
        });
        res.json(data);
    } catch(e) {
        res.status(500).json({ error: 'Failed to fetch data' });
    }
};


const cleanupPayload = (data: any) => {
    delete data.fileUpload;
    delete data.student;
    delete data.teacher;
    delete data.uploader;
    delete data.user;
    delete data._count;
    delete data.trackings;
    delete data.tests;
    delete data.consultations;
    delete data.incidents;
    delete data.auditLogs;
    delete data.createdAt;
    delete data.updatedAt;
    delete data.isDeleted;

    for (const key in data) {
        if (data[key] === '') {
            data[key] = null;
        } else if ((key === 'date' || key === 'createdAt' || key === 'updatedAt') && data[key]) {
            const d = new Date(data[key]);
            if (!isNaN(d.getTime())) {
                data[key] = d;
            } else {
                delete data[key];
            }
        } else if (['studentId', 'gradeId', 'duration', 'count', 'moodScore', 'teacherId', 'userId', 'uploaderId', 'warningLevel'].includes(key) && data[key] !== null && data[key] !== undefined) {
            const num = Number(data[key]);
            if (!isNaN(num)) {
                data[key] = num;
            }
        } else if (key === 'score' && data[key] !== null && data[key] !== undefined) {
            const num = Number(data[key]);
            if (!isNaN(num)) {
                data[key] = num;
            }
        } else if (['notifiedGrade', 'notifiedParent', 'isSharedWithHeadTeacher', 'isSharedWithGradeManager', 'isSharedWithForm', 'hasLeave', 'isOnlyChild', 'isLocked', 'isDeleted'].includes(key)) {
            if (typeof data[key] === 'string') {
                data[key] = data[key] === 'true';
            } else {
                data[key] = Boolean(data[key]);
            }
        }
    }
    if (data.grade) {
        data.grade = normalizeGrade(data.grade);
    }
    if (data.class) {
        data.class = normalizeClass(data.class, data.grade);
    }
    return data;
};

const handleStudentAndUserLinking = async (modelStr: string, payload: any, req: Request) => {
    if (payload.grade) payload.grade = normalizeGrade(payload.grade);
    if (payload.class) payload.class = normalizeClass(payload.class, payload.grade);

    // Auto-link or auto-create student if studentId is missing but name & class are provided
    if (!payload.studentId && payload.name && payload.class) {
        const targetGrade = payload.grade || normalizeGrade(payload.class);
        if (!canAccessGradeClass(req.user, targetGrade, payload.class)) {
            throw new Error('权限越界：无权为非管辖范围班级创建或关联学生');
        }

        let student = await prisma.student.findFirst({
            where: { name: payload.name, class: payload.class, isDeleted: false }
        });
        if (!student) {
            const randomNum = 'STU' + Math.floor(Math.random() * 100000000).toString();
            student = await prisma.student.create({
                data: {
                    name: payload.name,
                    class: payload.class,
                    grade: targetGrade,
                    gender: '未知',
                    studentNumber: randomNum
                }
            });
        }
        if (!canAccessStudent(req.user, student)) {
            throw new Error('权限越界：无权操作非管辖范围学生');
        }
        payload.studentId = student.id;
    }

    if (req.user?.id) {
        // Enforce authentic user ID to prevent client forging
        if (modelStr === 'tracking' || modelStr === 'incident') {
            payload.uploaderId = req.user.id;
        }
        if (modelStr === 'tracking' && !payload.recorder) {
            payload.recorder = req.user.name || '教师';
        }
        if (modelStr === 'consultation') {
            payload.teacherId = req.user.id;
            delete payload.teacherName;
            delete payload.teacher;
        }
    }

    // Default dates & Business Date formatting
    if (payload.date) {
        payload.date = parseBusinessDate(payload.date);
    } else if (['tracking', 'incident', 'consultation', 'testResult'].includes(modelStr)) {
        payload.date = new Date();
    }

    // Default required model-specific fields
    if (modelStr === 'incident') {
        delete payload.recorder;
        if (payload.warningLevel === undefined || payload.warningLevel === null) payload.warningLevel = 1;
        if (!payload.location) payload.location = '校内';
        if (!payload.description) payload.description = '无描述';
        if (!payload.process) payload.process = '处理中';
        if (!payload.result) payload.result = '跟进中';
        if (!payload.type) payload.type = '危机事件';
    } else if (modelStr === 'tracking') {
        if (!payload.type) payload.type = '常规追踪';
        if (!payload.description) payload.description = '无';
    } else if (modelStr === 'testResult') {
        if (!payload.testName) payload.testName = '心理测评';
        if (payload.score === undefined || payload.score === null) payload.score = 0;
        if (!payload.suggestion) payload.suggestion = '暂无';
    } else if (modelStr === 'consultation') {
        if (!payload.type) payload.type = '面谈';
        if (!payload.topic) payload.topic = '日常谈心';
        if (!payload.content) payload.content = '无';
    }

    // Strip virtual/non-model fields
    delete payload.name;
    delete payload.class;
    delete payload.grade;
    delete payload.student;
    delete payload.id;

    return payload;
};

const syncStudentArchive = async (studentId: number, modelStr: string, payload: any) => {
    if (!studentId) return;
    try {
        // 核心规范：Incident / Test / Tracking / AI / RiskSignal 等记录严禁直接自动更新 Student.warningLevel！
        // 官方预警等级必须由专职心理教师经严密评估研判流程、通过统一风险等级服务变更。
        // 此处仅记录审计跟踪日志，严禁修改学生官方等级。
        console.log(`[Archive Sync] Recorded ${modelStr} activity for student #${studentId}, preserving official student warningLevel.`);
    } catch (e) {
        console.error('Failed to log student archive activity:', e);
    }
};

const genericCreate = (modelStr: any) => asyncHandler(async (req: Request, res: Response) => {
    let payload = cleanupPayload({...req.body});
    payload = await handleStudentAndUserLinking(modelStr, payload, req);

    if (payload.studentId) {
        const student = await prisma.student.findUnique({ where: { id: payload.studentId } });
        if (!student) return res.status(404).json({ error: '关联学生不存在' });
        if (!canAccessStudent(req.user, student)) {
            return res.status(403).json({ error: `权限越界：无权为非管辖范围学生创建${modelStr}记录` });
        }
    }

    const created = await (prisma as any)[modelStr].create({ data: payload });
    if (payload.studentId) {
        await syncStudentArchive(payload.studentId, modelStr, payload);
    }
    await logAction(req.user!.id, 'CREATE', modelStr, created.id, `Created ${modelStr}`, req.ip);
    res.json(created);
});

const genericUpdate = (modelStr: any) => asyncHandler(async (req: Request, res: Response) => {
    const existing = await (prisma as any)[modelStr].findUnique({ 
        where: { id: Number(req.params.id) },
        include: { student: true }
    });
    if (!existing || existing.isDeleted) {
        return res.status(404).json({ error: '记录不存在' });
    }

    // Verify access to existing student
    let existingStudent = existing.student;
    if (!existingStudent && existing.studentId) {
        existingStudent = await prisma.student.findUnique({ where: { id: existing.studentId } });
    }
    if (existingStudent && !canAccessStudent(req.user, existingStudent)) {
        return res.status(403).json({ error: `权限越界：无权修改非管辖范围的${modelStr}记录` });
    }

    let payload = cleanupPayload({...req.body});
    
    delete payload.name;
    delete payload.class;
    delete payload.grade;
    delete payload.student;
    delete payload.id;
    delete payload.uploaderId;
    delete payload.teacherId;
    delete payload.applicantId;
    delete payload.createdAt;
    delete payload.updatedAt;
    delete payload.isDeleted;

    if (payload.studentId && payload.studentId !== existing.studentId) {
        const newStudent = await prisma.student.findUnique({ where: { id: payload.studentId } });
        if (!newStudent || newStudent.isDeleted) {
            return res.status(404).json({ error: '目标学生档案不存在' });
        }
        if (!canAccessStudent(req.user, newStudent)) {
            return res.status(403).json({ error: '权限越界：不能将记录指派给非管辖范围学生' });
        }
    }

    const updated = await (prisma as any)[modelStr].update({ 
        where: { id: Number(req.params.id) }, 
        data: payload 
    });
    if (updated.studentId) {
        await syncStudentArchive(updated.studentId, modelStr, payload);
    }
    await logAction(req.user!.id, 'UPDATE', modelStr, updated.id, `Updated ${modelStr}`, req.ip);
    res.json(updated);
});

const genericSoftDelete = (modelStr: any) => async (req: Request, res: Response) => {
    try {
        const existing = await (prisma as any)[modelStr].findUnique({ 
            where: { id: Number(req.params.id) },
            include: { student: true }
        });
        if (!existing || existing.isDeleted) {
            return res.status(404).json({ error: '记录不存在' });
        }

        let existingStudent = existing.student;
        if (!existingStudent && existing.studentId) {
            existingStudent = await prisma.student.findUnique({ where: { id: existing.studentId } });
        }
        if (existingStudent && !canAccessStudent(req.user, existingStudent)) {
            return res.status(403).json({ error: `权限越界：无权删除非管辖范围的${modelStr}记录` });
        }

        await (prisma as any)[modelStr].update({ where: { id: Number(req.params.id) }, data: { isDeleted: true } });
        await logAction(req.user!.id, 'DELETE', modelStr, Number(req.params.id), `Deleted ${modelStr}`, req.ip);
        res.json({ success: true });
    } catch(e) {
        res.status(500).json({ error: 'Failed to delete' });
    }
};

app.get('/api/consultations', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let { grade, className, gradeId, studentId, search } = req.query;
    if (grade) grade = normalizeGrade(grade as string);
    if (className) className = normalizeClass(className as string, grade as string);

    let where: any = { isDeleted: false };
    
    // Role-based scope
    const studentWhere: any = {};
    if (req.user?.role === 'head_teacher') {
        if (req.user?.class) studentWhere.class = req.user.class;
        if (className && className !== req.user.class && normalizeClass(String(className)) !== normalizeClass(req.user.class)) {
            return res.json([]);
        }
        where.isSharedWithHeadTeacher = true;
    } else if (req.user?.role === 'grade_director') {
        if (req.user?.grade) {
            const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
            if (grade) {
                const targetGrade = normalizeGrade(String(grade));
                if (!userGrades.some((ug: string) => targetGrade === ug || targetGrade.includes(ug) || ug.includes(targetGrade))) {
                    return res.json([]);
                }
                studentWhere.grade = targetGrade;
            } else {
                if (userGrades.length === 1) studentWhere.grade = userGrades[0];
                else if (userGrades.length > 1) studentWhere.grade = { in: userGrades };
            }
        }
        if (className) studentWhere.class = className as string;
        where.isSharedWithGradeManager = true;
    } else if (req.user?.role === 'psychology_teacher') {
        if (req.user?.grade) {
            const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
            if (grade) {
                const targetGrade = normalizeGrade(String(grade));
                if (!userGrades.some((ug: string) => targetGrade === ug || targetGrade.includes(ug) || ug.includes(targetGrade))) {
                    return res.json([]);
                }
                studentWhere.grade = targetGrade;
            } else {
                if (userGrades.length === 1) studentWhere.grade = userGrades[0];
                else if (userGrades.length > 1) studentWhere.grade = { in: userGrades };
            }
        }
        if (className) studentWhere.class = className as string;
    } else if (isFullBusinessRole(req.user)) {
        if (grade) studentWhere.grade = grade as string;
        if (className) studentWhere.class = className as string;
    }

    if (studentId) {
        where.studentId = Number(studentId);
    }
    if (gradeId) {
        where.gradeId = Number(gradeId);
    }
    if (search) {
        const s = String(search).trim();
        where.OR = [
            { topic: { contains: s } },
            { content: { contains: s } },
            { student: { name: { contains: s } } }
        ];
    }

    if (Object.keys(studentWhere).length > 0) {
        where.student = { ...(where.student || {}), ...studentWhere };
    }

    try {
        const data = await prisma.consultation.findMany({
            where,
            include: {
                grade: true,
                student: {
                    select: {
                        id: true,
                        name: true,
                        grade: true,
                        class: true,
                        studentNumber: true,
                        gender: true,
                        warningLevel: true,
                        avatar: true,
                        photoUrl: true
                    }
                }
            },
            orderBy: { date: 'desc' }
        });
        const users = await prisma.user.findMany({
            select: { id: true, name: true, username: true }
        });
        const userMap = new Map(users.map(u => [u.id, u.name || u.username]));
        const enriched = data.map((item: any) => ({
            ...item,
            teacherName: userMap.get(item.teacherId) || (item.teacherId ? `老师 (ID:${item.teacherId})` : '未知')
        }));
        res.json(enriched);
    } catch (e: any) {
        console.error('Failed to get consultations:', e);
        res.status(500).json({ error: 'Failed to fetch consultations', msg: e?.message });
    }
}));

app.post('/api/consultations', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    try {
        const payload = cleanupPayload({...req.body});
        payload.teacherId = req.user!.id;
        
        let gradeName = req.body.grade || req.body.studentGrade ? normalizeGrade(req.body.grade || req.body.studentGrade) : undefined;
        let className = req.body.class || req.body.studentClass ? normalizeClass(req.body.class || req.body.studentClass, gradeName) : undefined;
        const studentName = req.body.name || req.body.studentName;

        // Exact student matching logic by name and class
        if (!payload.studentId && studentName && className) {
            const targetGrade = gradeName || normalizeGrade(className);
            if (!canAccessGradeClass(req.user, targetGrade, className)) {
                return res.status(403).json({ error: '权限越界：无权为非管辖范围班级创建或关联学生' });
            }

            let student = await prisma.student.findFirst({
                where: { name: studentName, class: className, isDeleted: false }
            });
            if (!student) {
                const randomNum = 'STU' + Math.floor(Math.random() * 100000000).toString();
                student = await prisma.student.create({
                    data: {
                        name: studentName,
                        class: className,
                        grade: targetGrade,
                        gender: '未知',
                        studentNumber: randomNum
                    }
                });
            }
            payload.studentId = student.id;
            if (!gradeName && student.grade) {
                gradeName = student.grade;
            }
        }

        if (payload.studentId) {
            const student = await prisma.student.findUnique({ where: { id: payload.studentId } });
            if (!student) return res.status(404).json({ error: '学生档案不存在' });
            if (!canAccessStudent(req.user, student)) {
                return res.status(403).json({ error: '权限越界：无权为非管辖范围学生添加谈心咨询记录' });
            }
        }

        // Resolve gradeId
        if (req.body.gradeId && !isNaN(Number(req.body.gradeId))) {
            payload.gradeId = Number(req.body.gradeId);
        } else if (gradeName) {
            let gRecord = await prisma.grade.findFirst({ where: { name: gradeName, isDeleted: false } });
            if (!gRecord) {
                try {
                    gRecord = await prisma.grade.create({
                        data: { name: gradeName, campus: getDefaultCampusForGrade(gradeName) }
                    });
                } catch(e) {}
            }
            if (gRecord) {
                payload.gradeId = gRecord.id;
            }
        } else if (payload.studentId) {
            const student = await prisma.student.findUnique({ where: { id: payload.studentId } });
            if (student?.grade) {
                let gRecord = await prisma.grade.findFirst({ where: { name: student.grade, isDeleted: false } });
                if (!gRecord) {
                    try {
                        gRecord = await prisma.grade.create({
                            data: { name: student.grade, campus: student.campus || getDefaultCampusForGrade(student.grade) }
                        });
                    } catch(e) {}
                }
                if (gRecord) {
                    payload.gradeId = gRecord.id;
                }
            }
        }

        payload.teacherId = req.user!.id;

        delete payload.name;
        delete payload.class;
        delete payload.grade;
        delete payload.student;
        delete payload.studentName;
        delete payload.studentClass;
        delete payload.studentGrade;
        delete payload.teacherName;
        delete payload.teacher;
        delete payload.riskLevel;
        delete payload.status;
        delete payload.uploaderId;
        delete payload.applicantId;
        delete payload.createdAt;
        delete payload.updatedAt;
        delete payload.isDeleted;

        payload.date = payload.date ? parseBusinessDate(payload.date) : new Date();
        if (!payload.type) payload.type = '面谈';
        if (!payload.topic) payload.topic = '日常谈话';
        if (!payload.content) payload.content = '无';

        const created = await prisma.consultation.create({
            data: payload,
            include: {
                grade: true,
                student: true
            }
        });
        if (payload.studentId) {
            await syncStudentArchive(payload.studentId, 'consultation', payload);
        }
        await logAction(req.user!.id, 'CREATE', 'consultation', created.id, `Created consultation`, req.ip);
        res.json(created);
    } catch(e: any) {
        console.error(e); res.status(500).json({ error: 'Failed to create', msg: e?.message });
    }
}));

app.put('/api/consultations/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    try {
        const id = Number(req.params.id);
        const existing = await prisma.consultation.findUnique({
            where: { id },
            include: { student: true, grade: true }
        });
        if (!existing || existing.isDeleted) {
            return res.status(404).json({ error: '咨询记录不存在' });
        }

        // 1. 严格检查角色: 只有 role === 'psychology_teacher' 的用户允许编辑咨询记录
        if (req.user?.role !== 'psychology_teacher') {
            return res.status(403).json({ error: '权限不足：仅专职心理老师允许编辑咨询记录' });
        }

        // 2. 严格检查创建人: 只有“创建这条咨询记录的心理老师本人”允许编辑
        if (existing.teacherId !== req.user.id) {
            return res.status(403).json({ error: '权限不足：仅创建本条记录的心理老师本人允许编辑' });
        }

        // 3. 构建允许修改的咨询记录字段，严格禁止修改学生身份与创建人字段
        const raw = req.body || {};
        const updateData: any = {};

        if (raw.date !== undefined) {
            updateData.date = new Date(raw.date);
        }
        if (raw.type !== undefined) updateData.type = String(raw.type || '面谈');
        if (raw.topic !== undefined) updateData.topic = String(raw.topic || '');
        if (raw.content !== undefined) updateData.content = String(raw.content || '');
        if (raw.duration !== undefined) updateData.duration = raw.duration !== null && raw.duration !== '' ? Number(raw.duration) : null;
        if (raw.count !== undefined) updateData.count = raw.count !== null && raw.count !== '' ? Number(raw.count) : null;
        if (raw.behavior !== undefined) updateData.behavior = raw.behavior ? String(raw.behavior) : null;
        if (raw.assessment !== undefined) updateData.assessment = raw.assessment ? String(raw.assessment) : null;
        if (raw.intervention !== undefined) updateData.intervention = raw.intervention ? String(raw.intervention) : null;
        if (raw.suggestion !== undefined) updateData.suggestion = raw.suggestion ? String(raw.suggestion) : null;
        if (raw.teacherSuggestion !== undefined) updateData.teacherSuggestion = raw.teacherSuggestion ? String(raw.teacherSuggestion) : null;
        if (raw.parentSuggestion !== undefined) updateData.parentSuggestion = raw.parentSuggestion ? String(raw.parentSuggestion) : null;
        if (raw.crisisRisk !== undefined) updateData.crisisRisk = raw.crisisRisk ? String(raw.crisisRisk) : null;
        if (raw.recordType !== undefined) updateData.recordType = String(raw.recordType || 'counseling');
        if (raw.category !== undefined) updateData.category = raw.category ? String(raw.category) : null;
        if (raw.moodScore !== undefined) updateData.moodScore = raw.moodScore !== null && raw.moodScore !== '' ? Number(raw.moodScore) : null;
        if (raw.moodEmoji !== undefined) updateData.moodEmoji = raw.moodEmoji ? String(raw.moodEmoji) : null;
        if (raw.isSharedWithHeadTeacher !== undefined) updateData.isSharedWithHeadTeacher = Boolean(raw.isSharedWithHeadTeacher);
        if (raw.isSharedWithGradeManager !== undefined) updateData.isSharedWithGradeManager = Boolean(raw.isSharedWithGradeManager);
        if (raw.isSharedWithForm !== undefined) updateData.isSharedWithForm = Boolean(raw.isSharedWithForm);

        // 记录修改人信息
        updateData.lastModifiedById = req.user.id;
        updateData.lastModifiedByName = req.user.name || req.user.username;

        const updated = await prisma.consultation.update({ 
            where: { id }, 
            data: updateData,
            include: {
                grade: true,
                student: true
            }
        });

        if (updated.studentId) {
            await syncStudentArchive(updated.studentId, 'consultation', updateData);
        }

        await logAction(req.user.id, 'UPDATE', 'consultation', updated.id, '心理老师本人修改咨询记录', req.ip);

        const creator = await prisma.user.findUnique({
            where: { id: updated.teacherId },
            select: { id: true, name: true, username: true }
        });

        const result = {
            ...updated,
            teacherName: creator ? (creator.name || creator.username) : `老师 (ID:${updated.teacherId})`
        };

        res.json(result);
    } catch(e: any) {
        console.error('Failed to update consultation:', e);
        res.status(500).json({ error: 'Failed to update consultation', msg: e?.message });
    }
}));
app.delete('/api/consultations/:id', authMiddleware, genericSoftDelete('consultation'));

// --- TRACKINGS (高危跟踪与家访记录) API ---
app.get('/api/trackings', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let { grade, className, studentId } = req.query;
    if (grade) grade = normalizeGrade(grade as string);
    if (className) className = normalizeClass(className as string, grade as string);

    let where: any = { isDeleted: false };
    const studentWhere: any = {};

    if (studentId) {
        where.studentId = Number(studentId);
    }
    if (req.user?.role === 'head_teacher') {
        if (req.user?.class) studentWhere.class = req.user.class;
        if (className && className !== req.user.class && normalizeClass(String(className)) !== normalizeClass(req.user.class)) {
            return res.json([]);
        }
    } else if (['grade_director', 'psychology_teacher'].includes(req.user?.role || '')) {
        if (req.user?.grade) {
            const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
            if (grade) {
                const targetGrade = normalizeGrade(String(grade));
                if (!userGrades.some((ug: string) => targetGrade === ug || targetGrade.includes(ug) || ug.includes(targetGrade))) {
                    return res.json([]);
                }
                studentWhere.grade = targetGrade;
            } else {
                if (userGrades.length === 1) studentWhere.grade = userGrades[0];
                else if (userGrades.length > 1) studentWhere.grade = { in: userGrades };
            }
        }
        if (className) studentWhere.class = className as string;
    } else if (isFullBusinessRole(req.user)) {
        if (grade) studentWhere.grade = grade as string;
        if (className) studentWhere.class = className as string;
    }

    if (Object.keys(studentWhere).length > 0) {
        where.student = { ...(where.student || {}), ...studentWhere };
    }

    try {
        const data = await prisma.tracking.findMany({
            where,
            include: { 
                student: { 
                    select: { 
                        id: true, 
                        name: true, 
                        grade: true, 
                        class: true, 
                        studentNumber: true, 
                        warningLevel: true, 
                        avatar: true, 
                        photoUrl: true 
                    } 
                } 
            },
            orderBy: { date: 'desc' }
        });
        res.json(data);
    } catch (e: any) {
        console.error('Error fetching trackings:', e);
        res.status(500).json({ error: 'Failed to fetch tracking records', msg: e?.message });
    }
}));

app.post('/api/trackings', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    try {
        const raw = cleanupPayload({ ...req.body });
        let studentId = raw.studentId ? Number(raw.studentId) : null;

        // Auto-match or create student if studentId is not supplied or invalid
        if (!studentId && raw.name && raw.class) {
            const normalizedGrade = raw.grade ? normalizeGrade(raw.grade) : normalizeGrade(raw.class);
            const normalizedClassName = normalizeClass(raw.class, normalizedGrade);
            if (!canAccessGradeClass(req.user, normalizedGrade, normalizedClassName)) {
                return res.status(403).json({ error: '权限越界：无权为非管辖范围班级创建或关联学生' });
            }

            let student = await prisma.student.findFirst({
                where: { name: raw.name, class: normalizedClassName, isDeleted: false }
            });
            if (!student) {
                const randomNum = 'STU' + Math.floor(10000000 + Math.random() * 90000000).toString();
                student = await prisma.student.create({
                    data: {
                        name: raw.name,
                        class: normalizedClassName,
                        grade: normalizedGrade,
                        gender: '未知',
                        studentNumber: randomNum
                    }
                });
            }
            studentId = student.id;
        }

        if (!studentId || isNaN(studentId)) {
            return res.status(400).json({ error: '保存跟踪记录失败：缺少关联学生 (studentId 或 学生姓名与班级)' });
        }

        // Verify student existence in database to prevent foreign key violation
        let targetStudent = await prisma.student.findUnique({ where: { id: studentId } });
        if (!targetStudent) {
            // Try lookup by name and class if provided
            if (raw.name && raw.class) {
                const normalizedGrade = raw.grade ? normalizeGrade(raw.grade) : normalizeGrade(raw.class);
                const normalizedClassName = normalizeClass(raw.class, normalizedGrade);
                targetStudent = await prisma.student.findFirst({
                    where: { name: raw.name, class: normalizedClassName, isDeleted: false }
                });
                if (targetStudent) {
                    studentId = targetStudent.id;
                }
            }
        }

        if (!targetStudent) {
            return res.status(404).json({ error: `保存失败：未找到 ID 为 ${studentId} 的学生档案` });
        }

        // RBAC check
        if (!canAccessStudent(req.user, targetStudent)) {
            return res.status(403).json({ error: '权限越界：无权为非管辖范围学生创建跟踪记录' });
        }

        // Parse and validate date using parseBusinessDate
        let recordDate = raw.date ? parseBusinessDate(raw.date) : new Date();

        // Complete field mapping with clean fallback values
        const trackingData: any = {
            studentId: studentId,
            date: recordDate,
            type: raw.type || '家访记录',
            title: raw.title || raw.type || '跟踪记录',
            description: raw.description || raw.content || raw.notes || raw.title || '无详细记录',
            content: raw.content || raw.description || raw.notes || '无详细记录',
            recorder: raw.recorder || req.user?.name || '班主任',
            notes: raw.notes || raw.description || null,
            status: raw.status || '跟进中',
            plan: raw.plan || null,
            riskLevel: raw.riskLevel || (raw.type && (raw.type.includes('高危') || raw.type.includes('紧急')) ? '一级预警' : null),
            attachments: raw.attachments || raw.attachment || null,
            uploaderId: req.user!.id
        };

        const created = await prisma.tracking.create({
            data: trackingData,
            include: {
                student: {
                    select: {
                        id: true,
                        name: true,
                        grade: true,
                        class: true,
                        studentNumber: true,
                        warningLevel: true
                    }
                }
            }
        });

        // Sync student archive & warning level
        await syncStudentArchive(studentId, 'tracking', trackingData);
        await logAction(req.user!.id, 'CREATE', 'tracking', created.id, `Created tracking for student ${targetStudent.name}`, req.ip);

        res.json(created);
    } catch (e: any) {
        console.error('Save tracking error:', e);
        res.status(500).json({ error: '保存高危跟踪记录失败', msg: e?.message });
    }
}));

app.put('/api/trackings/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    try {
        const id = Number(req.params.id);
        const existing = await prisma.tracking.findUnique({
            where: { id },
            include: { student: true }
        });
        if (!existing || existing.isDeleted) {
            return res.status(404).json({ error: '跟踪记录不存在' });
        }

        let existingStudent = existing.student;
        if (!existingStudent && existing.studentId) {
            existingStudent = await prisma.student.findUnique({ where: { id: existing.studentId } });
        }
        if (existingStudent && !canAccessStudent(req.user, existingStudent)) {
            return res.status(403).json({ error: '权限越界：无权修改非管辖范围的跟踪记录' });
        }

        const raw = cleanupPayload({ ...req.body });
        delete raw.id;
        delete raw.student;
        delete raw.name;
        delete raw.class;
        delete raw.grade;
        delete raw.uploaderId;
        delete raw.createdAt;
        delete raw.updatedAt;
        delete raw.isDeleted;

        if (raw.studentId) {
            raw.studentId = Number(raw.studentId);
            if (raw.studentId !== existing.studentId) {
                const newStudent = await prisma.student.findUnique({ where: { id: raw.studentId } });
                if (!newStudent || newStudent.isDeleted) {
                    return res.status(404).json({ error: '目标学生档案不存在' });
                }
                if (!canAccessStudent(req.user, newStudent)) {
                    return res.status(403).json({ error: '权限越界：不能将跟踪记录指派给非管辖范围学生' });
                }
            }
        }

        if (raw.date) {
            raw.date = parseBusinessDate(raw.date);
        }

        const updated = await prisma.tracking.update({
            where: { id },
            data: raw,
            include: {
                student: {
                    select: {
                        id: true,
                        name: true,
                        grade: true,
                        class: true,
                        studentNumber: true,
                        warningLevel: true
                    }
                }
            }
        });

        if (updated.studentId) {
            await syncStudentArchive(updated.studentId, 'tracking', updated);
        }
        await logAction(req.user!.id, 'UPDATE', 'tracking', updated.id, `Updated tracking #${updated.id}`, req.ip);

        res.json(updated);
    } catch (e: any) {
        console.error('Update tracking error:', e);
        res.status(500).json({ error: '更新高危跟踪记录失败', msg: e?.message });
    }
}));

app.delete('/api/trackings/:id', authMiddleware, genericSoftDelete('tracking'));

app.get('/api/incidents', authMiddleware, genericGet('incident'));
app.post('/api/incidents', authMiddleware, genericCreate('incident'));
app.put('/api/incidents/:id', authMiddleware, genericUpdate('incident'));
app.delete('/api/incidents/:id', authMiddleware, genericSoftDelete('incident'));

// --- ASSESSMENTS & PSYCHOLOGICAL TESTS API ---
const handleAssessmentSubmission = async (req: Request, res: Response) => {
    try {
        const body = req.body || {};
        console.log('[Assessment Submit] Incoming payload:', {
            studentId: body.studentId,
            studentNumber: body.studentNumber,
            studentName: body.studentName || body.name,
            gradeName: body.gradeName || body.grade || body.studentGrade,
            className: body.className || body.class || body.studentClass,
            testName: body.testName,
            scaleId: body.scaleId,
            score: body.score,
            alertScore: body.alertScore
        });

        const rawStudentName = (body.studentName || body.name || '').trim();
        const rawGradeName = (body.gradeName || body.grade || body.studentGrade || '').trim();
        const rawClassName = (body.className || body.class || body.studentClass || '').trim();
        const rawStudentNumber = (body.studentNumber || '').trim();
        const rawIdCard = (body.idCard || '').trim();
        const rawGender = (body.gender || '未知').trim();
        const rawCampus = (body.campus || '普高').trim();

        // 1. Student matching priority: studentId -> studentNumber -> (Name + Grade + Class)
        let existingStudent: any = null;
        const parsedStudentId = body.studentId ? Number(body.studentId) : null;

        if (parsedStudentId && !isNaN(parsedStudentId)) {
            existingStudent = await prisma.student.findUnique({ where: { id: parsedStudentId } });
        }

        if (!existingStudent && rawStudentNumber) {
            existingStudent = await prisma.student.findFirst({
                where: { studentNumber: rawStudentNumber, isDeleted: false }
            });
        }

        let targetGrade = '';
        let targetClass = '';
        let classCode = '';
        const finalStudentName = rawStudentName || (existingStudent ? existingStudent.name : (body.studentId ? `学生#${body.studentId}` : '未知学生'));

        if (existingStudent) {
            targetGrade = existingStudent.grade;
            targetClass = existingStudent.class;
            classCode = targetClass.replace(/[^\d]/g, '') || '2601';
            
            // Check access if authenticated user is submitting
            if (req.user && !canAccessStudent(req.user, existingStudent)) {
                return res.status(403).json({ error: '权限越界：无权为非管辖范围学生提交测评' });
            }
        } else {
            // Must have grade and class to match or create student
            if (!rawGradeName || !rawClassName) {
                return res.status(400).json({
                    error: '缺少有效的年级或班级信息',
                    message: '建立或匹配学生测评档案必须提供有效的年级与班级（如：26级 2601班）'
                });
            }

            const validation = validateGradeAndClassStrict(rawGradeName, rawClassName);
            if (!validation.valid) {
                return res.status(400).json({
                    error: '年级与班级前缀校验失败',
                    message: validation.error
                });
            }

            targetGrade = validation.normalizedGrade;
            targetClass = validation.normalizedClass;
            classCode = validation.classCode;

            // Safe match: Name + Grade + Class
            if (finalStudentName && targetGrade && targetClass) {
                existingStudent = await prisma.student.findFirst({
                    where: {
                        name: finalStudentName,
                        grade: targetGrade,
                        class: targetClass,
                        isDeleted: false
                    }
                });
            }

            if (existingStudent) {
                if (req.user && !canAccessStudent(req.user, existingStudent)) {
                    return res.status(403).json({ error: '权限越界：无权为非管辖范围学生提交测评' });
                }
            } else {
                if (req.user && !canAccessGradeClass(req.user, targetGrade, targetClass)) {
                    return res.status(403).json({ error: '权限越界：无权在非管辖范围年级/班级中创建学生档案' });
                }
            }
        }

        // Execute chain-upsert within Prisma Transaction
        const transactionResult = await prisma.$transaction(async (tx) => {
            // Step A & Step B: Grade and Class chain check/provision
            const { gradeRecord } = await ensureGradeAndClassInDb(
                tx,
                targetGrade,
                targetClass,
                rawCampus
            );

            // Step C: Student Profile check / dynamic auto-provision
            let targetStudent = existingStudent;

            if (!targetStudent) {
                const autoStudentNumber = rawStudentNumber || `STU${classCode}${Date.now().toString().slice(-4)}`;
                targetStudent = await tx.student.create({
                    data: {
                        studentNumber: autoStudentNumber,
                        name: finalStudentName,
                        gender: rawGender,
                        grade: targetGrade,
                        class: targetClass,
                        campus: rawCampus || gradeRecord.campus || '普高',
                        idCard: rawIdCard || null,
                        warningLevel: 0,
                        issueSummary: '心理测评端自动建档',
                    }
                });
                console.log('[Assessment Submit] Dynamic auto-created student profile:', targetStudent.id, targetStudent.name, targetStudent.grade, targetStudent.class);
            }

            // Step D: Format test result & Bind to student
            const testName = String(body.testName || '心理健康测评').trim();
            const scaleId = body.scaleId ? String(body.scaleId).trim() : null;
            const numScore = typeof body.score === 'number' ? body.score : Number(body.score || 0);
            const suggestion = String(body.suggestion || body.tip || '测评已完成').trim();

            const safeStringify = (val: any) => {
                if (val === undefined || val === null) return null;
                if (typeof val === 'string') return val;
                try {
                    return JSON.stringify(val);
                } catch {
                    return String(val);
                }
            };

            const answersStr = safeStringify(body.answers);
            const detailReportStr = safeStringify(body.detailReport || body.report);
            const scoresStr = safeStringify(body.scores || body.dimensionScores);
            const dimensionsStr = safeStringify(body.dimensions || body.factors);
            const rawAnswersStr = safeStringify(body.rawAnswers || body.rawValues);
            const evaluationLevel = body.evaluationLevel || body.level ? String(body.evaluationLevel || body.level) : null;
            const alertScore = typeof body.alertScore === 'number' ? body.alertScore : Number(body.alertScore || 0);
            const scaleType = body.scaleType ? String(body.scaleType) : (scaleId || 'STANDARDIZED');
            const scaleName = body.scaleName ? String(body.scaleName) : testName;
            const normVersion = body.normVersion ? String(body.normVersion) : (body.norm ? String(body.norm) : '2024_NATIONAL_NORM');
            const standardScore = typeof body.standardScore === 'number' ? body.standardScore : (body.tScore ? Number(body.tScore) : null);
            const percentile = typeof body.percentile === 'number' ? body.percentile : (body.percentileRank ? Number(body.percentileRank) : null);

            const createdTest = await tx.testResult.create({
                data: {
                    studentId: targetStudent.id,
                    testName,
                    scaleId,
                    score: isNaN(numScore) ? 0 : numScore,
                    suggestion,
                    answers: answersStr,
                    detailReport: detailReportStr,
                    scores: scoresStr,
                    dimensions: dimensionsStr,
                    rawAnswers: rawAnswersStr,
                    evaluationLevel,
                    alertScore: isNaN(alertScore) ? 0 : alertScore,
                    createdById: req.user?.id,
                    createdByNameSnapshot: req.user?.name || req.user?.username,
                    createdByRoleSnapshot: req.user?.role,
                    sourceChannel: 'WEB_TEST_SUBMIT',
                    date: body.date ? new Date(body.date) : new Date(),
                    isDeleted: false
                }
            });

            // Step E: Record risk clue tracking entry and RiskSignal if test indicates risk (without overriding official student warningLevel)
            if (alertScore > 0 && alertScore <= 3) {
                try {
                    await tx.tracking.create({
                        data: {
                            studentId: targetStudent.id,
                            date: new Date(),
                            type: `测评风险线索 (${alertScore === 1 ? '一级高危' : alertScore === 2 ? '二级重点' : '三级关注'}线索·待复核)`,
                            description: `【测评预警线索】学生完成【${testName}】测评，测评初筛风险判定为 ${alertScore} 级(${evaluationLevel || '需复核'})。请专职心理教师及时组织面谈复核研判，复核前保留原档案预警状态。`,
                            uploaderId: req.user?.id || 1,
                            isDeleted: false
                        }
                    });

                    // Stage 3.1: Automatically buffer into RiskSignalCenter as PENDING risk signal (never auto-create RiskCase)
                    const signalNo = generateSignalNo();
                    await tx.riskSignal.create({
                        data: {
                            signalNo,
                            studentId: targetStudent.id,
                            sourceType: 'ASSESSMENT',
                            sourceId: String(createdTest.id),
                            title: `测评初筛异常线索 - ${testName}`,
                            riskDescription: `学生完成【${testName}】心理测评，得分 ${numScore}，初筛评定为：${evaluationLevel || '异常预警'} (参考预警: ${alertScore}级)。系统已自动汇入风险线索池，等待专职心理教师专业研判。`,
                            warningLevel: alertScore,
                            status: 'PENDING',
                            priority: alertScore === 1 ? 'URGENT' : (alertScore === 2 ? 'HIGH' : 'MEDIUM'),
                            createdBy: req.user?.name ? `${req.user.name} (测评初筛引擎)` : '系统测评初筛引擎'
                        }
                    });
                } catch (trackErr) {
                    console.error('[Assessment Submit] Failed to create risk clue tracking or signal:', trackErr);
                }
            }

            // Append to student's psychologicalTests JSON history
            try {
                let currentTests: any[] = [];
                if (targetStudent.psychologicalTests) {
                    try {
                        currentTests = JSON.parse(targetStudent.psychologicalTests);
                        if (!Array.isArray(currentTests)) currentTests = [];
                    } catch {
                        currentTests = [];
                    }
                }
                currentTests.unshift({
                    id: createdTest.id,
                    testName,
                    score: numScore,
                    level: evaluationLevel || '完成',
                    alertScore,
                    date: new Date().toISOString()
                });
                await tx.student.update({
                    where: { id: targetStudent.id },
                    data: {
                        psychologicalTests: JSON.stringify(currentTests.slice(0, 20))
                    }
                });
            } catch (syncErr) {
                console.error('[Assessment Submit] Failed to update student.psychologicalTests archive:', syncErr);
            }

            return { targetStudent, createdTest };
        });

        const { targetStudent, createdTest } = transactionResult;

        // Synchronize Student '一生一策'
        await syncStudentArchive(targetStudent.id, 'testResult', {
            ...createdTest,
            score: createdTest.score,
            alertScore: createdTest.alertScore
        });

        // Audit Log (if user session exists)
        if (req.user?.id) {
            await logAction(req.user.id, 'CREATE', 'testResult', createdTest.id, `提交测评结果: ${createdTest.testName}`, req.ip);
        }

        console.log('[Assessment Submit] Successfully saved testResult #', createdTest.id, 'for student #', targetStudent.id);

        res.status(200).json({
            success: true,
            result: createdTest,
            student: {
                id: targetStudent.id,
                name: targetStudent.name,
                studentNumber: targetStudent.studentNumber,
                grade: targetStudent.grade,
                class: targetStudent.class,
                warningLevel: targetStudent.warningLevel
            },
            message: '测评结果提交成功并已完成动态建档归档'
        });
    } catch (err: any) {
        console.error('[Assessment Submit] Error during submission:', err);
        res.status(500).json({
            error: '测评结果提交入库失败',
            message: err?.message || '未知服务器错误',
            stack: process.env.NODE_ENV === 'development' ? err?.stack : undefined
        });
    }
};

app.post('/api/assessments/submit', optionalAuthMiddleware, asyncHandler(handleAssessmentSubmission));
app.post('/api/tests/submit', optionalAuthMiddleware, asyncHandler(handleAssessmentSubmission));
app.post('/api/tests', optionalAuthMiddleware, asyncHandler(handleAssessmentSubmission));

app.get('/api/tests', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const { studentId, grade, className, testName, scaleId, keyword } = req.query;
    let where: any = { isDeleted: false };

    if (studentId) {
        where.studentId = Number(studentId);
    }
    if (testName) {
        where.testName = { contains: String(testName) };
    }
    if (scaleId) {
        where.scaleId = String(scaleId);
    }

    // Strict Role-based scoping for teacher accounts
    const studentCondition: any = { isDeleted: false };

    if (req.user?.role === 'head_teacher') {
        if (!req.user.class) {
            return res.json([]);
        }
        studentCondition.class = req.user.class;
        if (className && className !== req.user.class && normalizeClass(String(className)) !== normalizeClass(req.user.class)) {
            return res.json([]);
        }
        if (grade && req.user.grade) {
            const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
            const targetGrade = normalizeGrade(String(grade));
            if (!userGrades.some((ug: string) => targetGrade === ug || targetGrade.includes(ug) || ug.includes(targetGrade))) {
                return res.json([]);
            }
            studentCondition.grade = targetGrade;
        }
    } else if (req.user?.role === 'grade_director' || req.user?.role === 'psychology_teacher') {
        if (!req.user.grade) {
            return res.json([]);
        }
        const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
        if (userGrades.length === 0) {
            return res.json([]);
        }

        if (grade) {
            const targetGrade = normalizeGrade(String(grade));
            const hasAccess = userGrades.some((ug: string) => targetGrade === ug || targetGrade.includes(ug) || ug.includes(targetGrade));
            if (!hasAccess) {
                return res.json([]);
            }
            studentCondition.grade = targetGrade;
        } else {
            if (userGrades.length === 1) {
                studentCondition.grade = userGrades[0];
            } else {
                studentCondition.grade = { in: userGrades };
            }
        }
        if (className) {
            studentCondition.class = String(className);
        }
    } else if (isFullBusinessRole(req.user)) {
        if (grade) {
            studentCondition.grade = normalizeGrade(String(grade));
        }
        if (className) {
            studentCondition.class = String(className);
        }
    } else {
        // Unknown role or unauthorized
        return res.json([]);
    }

    where.student = studentCondition;

    if (keyword) {
        where.OR = [
            { testName: { contains: String(keyword) } },
            { suggestion: { contains: String(keyword) } },
            { student: { name: { contains: String(keyword) } } },
            { student: { studentNumber: { contains: String(keyword) } } }
        ];
    }

    const tests = await prisma.testResult.findMany({
        where,
        include: {
            student: {
                select: {
                    id: true,
                    studentNumber: true,
                    name: true,
                    grade: true,
                    class: true,
                    campus: true,
                    warningLevel: true,
                    avatar: true,
                    photoUrl: true
                }
            }
        },
        orderBy: { date: 'desc' },
        take: 200
    });

    res.json(tests);
}));

app.get('/api/tests/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const test = await prisma.testResult.findUnique({
        where: { id },
        include: { student: true }
    });
    if (!test || test.isDeleted) {
        return res.status(404).json({ error: '测评记录不存在' });
    }

    if (!canAccessStudent(req.user, test.student)) {
        return res.status(403).json({ error: '权限越界：无权查看非管辖范围学生的测评记录' });
    }

    res.json(test);
}));

app.put('/api/tests/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const existing = await prisma.testResult.findUnique({
        where: { id },
        include: { student: true }
    });
    if (!existing || existing.isDeleted) {
        return res.status(404).json({ error: '测评记录不存在' });
    }

    if (!canAccessStudent(req.user, existing.student)) {
        return res.status(403).json({ error: '权限越界：无权修改非管辖范围学生的测评记录' });
    }

    const body = { ...req.body };
    delete body.id;
    delete body.student;

    if (body.answers && typeof body.answers === 'object') body.answers = JSON.stringify(body.answers);
    if (body.detailReport && typeof body.detailReport === 'object') body.detailReport = JSON.stringify(body.detailReport);
    if (body.scores && typeof body.scores === 'object') body.scores = JSON.stringify(body.scores);
    if (body.dimensions && typeof body.dimensions === 'object') body.dimensions = JSON.stringify(body.dimensions);

    const updated = await prisma.testResult.update({
        where: { id },
        data: body
    });

    if (updated.studentId) {
        await syncStudentArchive(updated.studentId, 'testResult', updated);
    }
    await logAction(req.user!.id, 'UPDATE', 'testResult', updated.id, `更新测评记录 #${updated.id}`, req.ip);

    res.json(updated);
}));

app.delete('/api/tests/:id', authMiddleware, genericSoftDelete('testResult'));


// --- USERS API ---
app.get('/api/users/psychologists', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const psychologists = await prisma.user.findMany({
        where: { role: 'psychology_teacher', isDeleted: false },
        select: { id: true, name: true, username: true, grade: true }
    });
    const formatted = psychologists.map(u => ({
        ...u,
        assignedGrades: u.grade ? u.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []
    }));
    res.json(formatted);
}));

app.get('/api/users', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user)) return res.status(403).json({ error: 'Forbidden' });
    const users = await prisma.user.findMany({ where: { isDeleted: false } });
    const formatted = users.map(u => ({
        ...u,
        assignedGrades: u.grade ? u.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []
    }));
    res.json(formatted);
}));

app.post('/api/users', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user)) return res.status(403).json({ error: 'Forbidden' });
    const data = cleanupPayload({...req.body});
    if (Array.isArray(data.grade)) {
        data.grade = data.grade.join(',');
    }
    delete data.assignedGrades;

    if (data.password) data.password = await bcrypt.hash(data.password, 10);
    else data.password = await bcrypt.hash('123456', 10);

    const user = await prisma.user.create({ data });
    res.json({
        ...user,
        assignedGrades: user.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []
    });
}));

app.put('/api/users/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const targetUserId = Number(req.params.id);
    const isSelf = req.user?.id === targetUserId;
    const isAdmin = isFullBusinessRole(req.user);

    if (!isAdmin && !isSelf) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    const data = cleanupPayload({...req.body});
    delete data.id;
    delete data.assignedGrades;

    // Strict security check: non-admin users editing self MUST NOT modify privileged fields
    if (!isAdmin && isSelf) {
        delete data.role;
        delete data.isAdmin;
        delete data.permissions;
        delete data.grade;
        delete data.class;
        delete data.campus;
        delete data.isLocked;
        delete data.isDeleted;
    }

    if (Array.isArray(data.grade)) {
        data.grade = data.grade.join(',');
    }

    if (data.password) {
        data.password = await bcrypt.hash(data.password, 10);
    } else {
        delete data.password;
    }
    if (data.role && isAdmin) {
        if (data.role === 'admin') {
            data.grade = null;
            data.class = null;
        } else if (data.role === 'psychology_teacher') {
            data.class = null;
        } else if (data.role === 'grade_director') {
            data.class = null;
        }
    }

    const user = await prisma.user.update({ where: { id: targetUserId }, data });
    res.json({
        ...user,
        assignedGrades: user.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []
    });
}));

app.delete('/api/users/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user)) return res.status(403).json({ error: 'Forbidden' });
    const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) }});
    if (user) {
        await prisma.user.update({ 
            where: { id: Number(req.params.id) }, 
            data: { 
                isDeleted: true, 
                username: `deleted_${Date.now()}_${user.username}` 
            } 
        });
    }
    res.json({ success: true });
}));



// --- GRADES API ---
app.get('/api/grades', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let dbGrades = await prisma.grade.findMany({
        where: { isDeleted: false },
        include: { classes: { where: { isDeleted: false } } },
        orderBy: { name: 'asc' }
    });

    // Auto-seed/sync from existing student records and custom grades if Grade table is empty
    if (dbGrades.length === 0) {
        const studentGrades = await prisma.student.groupBy({ by: ['grade'], where: { isDeleted: false } });
        const customGrades = await prisma.customGrade.findMany();
        const allGradeNames = new Set<string>();
        studentGrades.forEach(g => { if (g.grade) allGradeNames.add(g.grade); });
        customGrades.forEach(g => { if (g.name) allGradeNames.add(g.name); });
        const currentYear = new Date().getFullYear();
        const currentYearCode = `${currentYear % 100}级`;
        const nextYearCode = `${(currentYear + 1) % 100}级`;
        const dynamicGradeNames = ['23级', '24级', '25级', currentYearCode, nextYearCode];
        dynamicGradeNames.forEach(g => allGradeNames.add(g));

        for (const name of allGradeNames) {
            try {
                await prisma.grade.upsert({
                    where: { name },
                    update: {},
                    create: { name, campus: getDefaultCampusForGrade(name) }
                });
            } catch (e) {}
        }
        dbGrades = await prisma.grade.findMany({
            where: { isDeleted: false },
            include: { classes: { where: { isDeleted: false } } },
            orderBy: { name: 'asc' }
        });
    }

    res.json(dbGrades);
}));

// --- STRUCTURE API ---
app.get('/api/structure', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    // Return unique grades and classes + warning counts + campus info
    const students = await prisma.student.findMany({
        where: { isDeleted: false },
        select: { grade: true, class: true, warningLevel: true, campus: true },
    });
    
    const gradesMap: any = {};
    const campusMap: any = {};
    const conflicts: Array<{ grade: string; dbCampus: string; defaultCampus: string; message: string }> = [];

    const customGrades = await prisma.customGrade.findMany();
    const customClasses = await prisma.customClass.findMany();

    // 1. First populate campusMap from explicit customGrade entries
    customGrades.forEach(g => {
        if (g.name) {
            const explicitCampus = g.campus;
            const defCampus = getDefaultCampusForGrade(g.name);
            campusMap[g.name] = explicitCampus || defCampus;
            
            // Check for conflict with dynamic default rule
            if (explicitCampus && explicitCampus !== defCampus) {
                conflicts.push({
                    grade: g.name,
                    dbCampus: explicitCampus,
                    defaultCampus: defCampus,
                    message: `年级 [${g.name}] 数据库中已明确记录为 [${explicitCampus}]，与当前年份动态默认规则 [${defCampus}] 存在差异（保留数据库历史设定）`
                });
            }
        }
    });

    students.forEach(s => {
        const c = s.campus || campusMap[s.grade] || getDefaultCampusForGrade(s.grade);
        campusMap[s.grade] = c;

        if (!gradesMap[s.grade]) gradesMap[s.grade] = { classes: {}, totalWarnings: 0, totalStudents: 0, campus: c };
        if (!gradesMap[s.grade].classes[s.class]) gradesMap[s.grade].classes[s.class] = { warningCount: 0, studentCount: 0, campus: c };
        
        gradesMap[s.grade].totalStudents++;
        gradesMap[s.grade].classes[s.class].studentCount++;

        if (s.warningLevel > 0) {
            gradesMap[s.grade].totalWarnings++;
            gradesMap[s.grade].classes[s.class].warningCount++;
        }
    });

    const teachers = await prisma.user.findMany({
        where: { role: 'head_teacher', isDeleted: false },
        select: { grade: true, class: true }
    });

    teachers.forEach(t => {
        if (t.grade && t.class) {
            const c = campusMap[t.grade] || getDefaultCampusForGrade(t.grade);
            if (!gradesMap[t.grade]) gradesMap[t.grade] = { classes: {}, totalWarnings: 0, totalStudents: 0, campus: c };
            if (!gradesMap[t.grade].classes[t.class]) gradesMap[t.grade].classes[t.class] = { warningCount: 0, studentCount: 0, campus: c };
        }
    });

    customGrades.forEach(g => {
        const c = g.campus || campusMap[g.name] || getDefaultCampusForGrade(g.name);
        if (!gradesMap[g.name]) gradesMap[g.name] = { classes: {}, totalWarnings: 0, totalStudents: 0, campus: c };
    });

    customClasses.forEach(c => {
        const camp = c.campus || campusMap[c.grade] || getDefaultCampusForGrade(c.grade);
        if (!gradesMap[c.grade]) gradesMap[c.grade] = { classes: {}, totalWarnings: 0, totalStudents: 0, campus: camp };
        if (!gradesMap[c.grade].classes[c.name]) gradesMap[c.grade].classes[c.name] = { warningCount: 0, studentCount: 0, campus: camp };
    });

    if (conflicts.length > 0) {
        console.info(`[Structure API] 发现 ${conflicts.length} 条与当前动态规则存在差异的历史年级记录:`, conflicts);
    }

    const result = Object.keys(gradesMap).map(grade => ({
        grade,
        campus: gradesMap[grade].campus || campusMap[grade] || getDefaultCampusForGrade(grade),
        totalStudents: gradesMap[grade].totalStudents,
        totalWarnings: gradesMap[grade].totalWarnings,
        classes: Object.keys(gradesMap[grade].classes).map(cls => ({
            name: cls,
            warningCount: gradesMap[grade].classes[cls].warningCount,
            studentCount: gradesMap[grade].classes[cls].studentCount,
            campus: gradesMap[grade].classes[cls].campus || gradesMap[grade].campus || getDefaultCampusForGrade(grade)
        })).sort((a,b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true })) // natural sort
    })).sort((a,b) => a.grade.localeCompare(b.grade, 'zh-CN', { numeric: true }));
    
    res.json(result);
}));



// --- STRUCTURE WRITE APIs ---
app.post('/api/structure/grade', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user) && req.user?.role !== 'grade_director') return res.status(403).json({ error: '仅系统管理员和年级主任拥有新建年级权限' });
    let { name, campus } = req.body;
    if (!name) return res.status(400).json({ error: 'Grade name is required' });
    name = normalizeGrade(name);
    
    // Grade director can only manage their own grade
    if (req.user?.role === 'grade_director' && req.user?.grade && !req.user.grade.includes(name) && !name.includes(req.user.grade)) {
        return res.status(403).json({ error: `年级主任只能管理本年级(${req.user.grade})，无权创建其他年级` });
    }

    const targetCampus = campus || getDefaultCampusForGrade(name);
    try {
        await prisma.customGrade.create({ data: { name, campus: targetCampus } });
        try {
            const gradeDigits = name.replace(/[^\d]/g, '') || '26';
            await prisma.grade.upsert({
                where: { name },
                update: { campus: targetCampus, isDeleted: false },
                create: { name, year: 2000 + Number(gradeDigits), campus: targetCampus }
            });
        } catch (ge) {}
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '可能年级已存在' });
    }
}));

app.delete('/api/structure/grade', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user) && req.user?.role !== 'grade_director') return res.status(403).json({ error: '仅管理员和年级主任拥有删除年级权限' });
    let { name } = req.query;
    if (name) name = normalizeGrade(String(name));
    
    if (req.user?.role === 'grade_director' && req.user?.grade && !req.user.grade.includes(String(name)) && !String(name).includes(req.user.grade)) {
        return res.status(403).json({ error: `年级主任仅拥有本年级(${req.user.grade})的重构权限` });
    }

    try {
        await prisma.customClass.deleteMany({ where: { grade: String(name) } });
        await prisma.customGrade.deleteMany({ where: { name: String(name) } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '删除失败' });
    }
}));

app.delete('/api/structure/class', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user) && req.user?.role !== 'grade_director') return res.status(403).json({ error: '仅管理员和年级主任拥有删除班级权限' });
    let { grade, name } = req.query;
    if (grade) grade = normalizeGrade(String(grade));
    if (name) name = normalizeClass(String(name), String(grade));
    
    if (req.user?.role === 'grade_director' && req.user?.grade && !req.user.grade.includes(String(grade)) && !String(grade).includes(req.user.grade)) {
        return res.status(403).json({ error: `年级主任仅拥有本年级(${req.user.grade})的架构配置权限` });
    }

    try {
        await prisma.customClass.deleteMany({ where: { grade: String(grade), name: String(name) } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '删除失败' });
    }
}));

app.post('/api/structure/class/batch', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user) && req.user?.role !== 'grade_director') return res.status(403).json({ error: '仅管理员和年级主任拥有批量新建班级权限' });
    let { grade, count, startClass, endClass, campus } = req.body;
    
    if (!grade) return res.status(400).json({ error: '年级为必填项' });
    grade = normalizeGrade(grade);

    if (req.user?.role === 'grade_director' && req.user?.grade && !req.user.grade.includes(grade) && !grade.includes(req.user.grade)) {
        return res.status(403).json({ error: `年级主任仅拥有本年级(${req.user.grade})的班级建制扩展权限` });
    }

    let start = 1;
    let end = 0;

    if (startClass && endClass) {
        start = parseInt(startClass);
        end = parseInt(endClass);
        if (isNaN(start) || isNaN(end) || start > end) return res.status(400).json({ error: '起始和结束班级序号无效' });
    } else if (count > 0) {
        end = count;
    } else {
        return res.status(400).json({ error: '请提供班级数量或起止序号' });
    }

    const existingParentGrade = await prisma.customGrade.findFirst({ where: { name: grade } })
        || await prisma.grade.findFirst({ where: { name: grade } });

    const targetCampus = resolveCampus({
        explicitCampus: campus,
        parentGradeCampus: existingParentGrade?.campus,
        gradeOrClass: grade
    });
    const yearPrefix = grade.replace(/[^\d]/g, '');

    try {
        const createOps = [];
        let skipped = 0;
        for (let i = start; i <= end; i++) {
            const numStr = i < 10 ? '0' + i : String(i);
            const className = `${yearPrefix}${numStr}班`;
            const existing = await prisma.customClass.findFirst({ where: { grade, name: className } });
            if (!existing) {
                createOps.push({ grade, name: className, campus: targetCampus });
            } else {
                skipped++;
            }
        }
        if (createOps.length > 0) {
            await prisma.customClass.createMany({ data: createOps });
        }
        res.json({ success: true, count: createOps.length, skipped });
    } catch(e) {
        res.status(400).json({ error: '批量创建失败' });
    }
}));

app.post('/api/structure/class', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user) && req.user?.role !== 'grade_director') return res.status(403).json({ error: '仅管理员和年级主任拥有新建班级权限' });
    let { grade, name, campus } = req.body;
    if (!grade || !name) return res.status(400).json({ error: 'Grade and Class name are required' });
    grade = normalizeGrade(grade);
    name = normalizeClass(name, grade);

    const existingParentGrade = await prisma.customGrade.findFirst({ where: { name: grade } })
        || await prisma.grade.findFirst({ where: { name: grade } });

    const targetCampus = resolveCampus({
        explicitCampus: campus,
        parentGradeCampus: existingParentGrade?.campus,
        gradeOrClass: grade
    });

    if (req.user?.role === 'grade_director' && req.user?.grade && !req.user.grade.includes(grade) && !grade.includes(req.user.grade)) {
        return res.status(403).json({ error: `年级主任仅拥有本年级(${req.user.grade})的班级配置权限` });
    }

    try {
        await prisma.customClass.create({ data: { grade, name, campus: targetCampus } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '创建失败' });
    }
}));

// --- APPOINTMENT APIs (排班与约访管理) ---
app.get('/api/appointments', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let where: any = { isDeleted: false };

    if (req.user?.role === 'head_teacher') {
        const userClass = req.user.class;
        where.OR = [
            { studentClass: userClass },
            { applicantId: req.user.id },
            { status: 'open' }
        ];
    } else if (req.user?.role === 'grade_director') {
        if (req.user.grade) {
            const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
            where.OR = [
                { studentGrade: { in: userGrades } },
                { applicantId: req.user.id },
                { status: 'open' }
            ];
        }
    } else if (req.user?.role === 'psychology_teacher') {
        if (req.user.grade) {
            const userGrades = req.user.grade.split(',').map((g: string) => normalizeGrade(g.trim())).filter(Boolean);
            where.OR = [
                { studentGrade: { in: userGrades } },
                { teacherId: req.user.id },
                { applicantId: req.user.id },
                { status: 'open' },
                { isEmergency: true }
            ];
        }
    }

    const appointments = await prisma.appointment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
    });
    res.json(appointments);
}));

app.post('/api/appointments', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const { studentId, studentName, studentGrade, studentClass, date, timeSlot, type, isEmergency, notes, teacherId } = req.body;
    
    // RBAC validation on target student
    let validStudentId: number | null = null;
    let normGrade = studentGrade ? normalizeGrade(studentGrade) : null;
    let normClass = studentClass ? normalizeClass(studentClass, normGrade || undefined) : null;

    if (studentId) {
        validStudentId = Number(studentId);
        const student = await prisma.student.findUnique({ where: { id: validStudentId } });
        if (!student || student.isDeleted) {
            return res.status(404).json({ error: '关联学生档案不存在' });
        }
        if (!canAccessStudent(req.user, student)) {
            return res.status(403).json({ error: '权限越界：无权为非管辖范围学生发起预约' });
        }
        normGrade = student.grade;
        normClass = student.class;
    } else if (normGrade || normClass) {
        if (!canAccessGradeClass(req.user, normGrade || undefined, normClass || undefined)) {
            return res.status(403).json({ error: '权限越界：无权为非管辖范围班级/年级发起预约' });
        }
    }

    // Default values
    const appointmentType = type || (isEmergency ? '紧急介入' : '普通咨询');
    const emergencyFlag = Boolean(isEmergency);
    
    // Status logic:
    // If emergency -> 'confirmed' (locked immediately)
    // If open slot (no student) -> 'open'
    // If normal request from head_teacher / grade_director -> 'pending' (pending counselor review)
    let initialStatus = 'confirmed';
    if (!validStudentId && !studentName) {
        initialStatus = 'open';
    } else if (!emergencyFlag && (req.user?.role === 'head_teacher' || req.user?.role === 'grade_director')) {
        initialStatus = 'pending';
    }

    const created = await prisma.appointment.create({
        data: {
            studentId: validStudentId,
            studentName: studentName || null,
            studentGrade: normGrade,
            studentClass: normClass,
            applicantId: req.user!.id,
            applicantName: req.user!.name || '用户',
            applicantRole: req.user!.role || 'head_teacher',
            teacherId: teacherId ? Number(teacherId) : null,
            date: date || new Date().toISOString().split('T')[0],
            timeSlot: timeSlot || '09:00 - 09:40',
            type: appointmentType,
            isEmergency: emergencyFlag,
            status: initialStatus,
            notes: notes || null,
        }
    });

    // If emergency appointment with valid student, also generate RiskSignal for RiskSignalCenter
    if (emergencyFlag && validStudentId) {
        try {
            const signalNo = generateSignalNo();
            await prisma.riskSignal.create({
                data: {
                    signalNo,
                    studentId: validStudentId,
                    sourceType: req.user?.role === 'head_teacher' ? 'TEACHER_OBSERVATION' : 'STUDENT_SELF_REPORT',
                    sourceId: String(created.id),
                    title: `【紧急介入预约】${studentName || '学生'} - ${appointmentType}`,
                    riskDescription: `发起人：${req.user?.name || '未知'}(${req.user?.role})。\n预约时段：${date || ''} ${timeSlot || ''}。\n紧急备注：${notes || '突发心理异常，需专职心理教师紧急介入'}。\n已汇入心理风险线索池待研判。`,
                    warningLevel: 1,
                    status: 'PENDING',
                    priority: 'URGENT',
                    createdBy: `${req.user?.name || '用户'} (紧急约访)`
                }
            });
        } catch (signalErr) {
            console.error('[Appointment Submit] Failed to create risk signal:', signalErr);
        }
    }

    // Write audit log
    await logAction(
        req.user!.id,
        emergencyFlag ? 'EMERGENCY_APPOINTMENT_CREATED' : 'CREATE',
        'appointment',
        created.id,
        `${emergencyFlag ? '发起紧急介入辅导预约' : '创建预约'}: 学生【${studentName || '未定'}】，时段【${date || ''} ${timeSlot || ''}】`,
        req.ip
    );

    res.json(created);
}));

app.put('/api/appointments/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const existing = await prisma.appointment.findUnique({ where: { id } });
    if (!existing || existing.isDeleted) return res.status(404).json({ error: '排班记录不存在' });

    // Validate access to existing record
    if (!isFullBusinessRole(req.user) && req.user?.role !== 'psychology_teacher' && existing.applicantId !== req.user?.id) {
        if (existing.studentId) {
            const stu = await prisma.student.findUnique({ where: { id: existing.studentId } });
            if (!stu || !canAccessStudent(req.user, stu)) {
                return res.status(403).json({ error: '权限越界：无权修改该排班记录' });
            }
        } else if (existing.studentGrade || existing.studentClass) {
            if (!canAccessGradeClass(req.user, existing.studentGrade || undefined, existing.studentClass || undefined)) {
                return res.status(403).json({ error: '权限越界：无权修改该排班记录' });
            }
        }
    }

    const { studentId, studentName, studentGrade, studentClass, date, timeSlot, status, notes, teacherId } = req.body;

    // Check emergency constraint: Psychology teacher cannot modify time for emergency appointments
    if (existing.isEmergency) {
        if ((date && date !== existing.date) || (timeSlot && timeSlot !== existing.timeSlot)) {
            return res.status(400).json({ error: '【紧急介入】排班已锁定，心理老师不可修改预约时间！' });
        }
    }

    let targetStudentId = studentId !== undefined ? (studentId ? Number(studentId) : null) : existing.studentId;
    let targetGrade = studentGrade !== undefined ? (studentGrade ? normalizeGrade(studentGrade) : null) : existing.studentGrade;
    let targetClass = studentClass !== undefined ? (studentClass ? normalizeClass(studentClass, targetGrade || undefined) : null) : existing.studentClass;

    if (targetStudentId && targetStudentId !== existing.studentId) {
        const newStu = await prisma.student.findUnique({ where: { id: targetStudentId } });
        if (!newStu || newStu.isDeleted) return res.status(404).json({ error: '目标学生不存在' });
        if (!canAccessStudent(req.user, newStu)) {
            return res.status(403).json({ error: '权限越界：无权指派非管辖范围学生' });
        }
        targetGrade = newStu.grade;
        targetClass = newStu.class;
    }

    const updated = await prisma.appointment.update({
        where: { id },
        data: {
            studentId: targetStudentId,
            studentName: studentName !== undefined ? studentName : existing.studentName,
            studentGrade: targetGrade,
            studentClass: targetClass,
            date: date || existing.date,
            timeSlot: timeSlot || existing.timeSlot,
            status: status || existing.status,
            notes: notes !== undefined ? notes : existing.notes,
            teacherId: teacherId !== undefined ? (teacherId ? Number(teacherId) : null) : existing.teacherId,
        }
    });

    await logAction(req.user!.id, 'UPDATE', 'appointment', updated.id, `Updated appointment #${updated.id}`, req.ip);

    res.json(updated);
}));

app.delete('/api/appointments/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const existing = await prisma.appointment.findUnique({ where: { id } });
    if (!existing || existing.isDeleted) return res.status(404).json({ error: '排班记录不存在' });

    if (!isFullBusinessRole(req.user) && req.user?.role !== 'psychology_teacher' && existing.applicantId !== req.user?.id) {
        if (existing.studentId) {
            const stu = await prisma.student.findUnique({ where: { id: existing.studentId } });
            if (!stu || !canAccessStudent(req.user, stu)) {
                return res.status(403).json({ error: '权限越界：无权取消/删除该排班记录' });
            }
        }
    }

    await prisma.appointment.update({
        where: { id },
        data: { isDeleted: true }
    });

    await logAction(req.user!.id, 'DELETE', 'appointment', id, `Cancelled/Deleted appointment #${id}`, req.ip);

    res.json({ success: true });
}));

// --- GRADUATED CLASSES ARCHIVE API (毕业班历史档案调阅) ---
app.get('/api/graduated-archives', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    // Only psychology teacher or full business role can access
    if (req.user?.role !== 'psychology_teacher' && !isFullBusinessRole(req.user)) {
        return res.status(403).json({ error: '仅心理老师与管理员拥有调阅往年毕业班级历史心理档案的权限' });
    }

    // Record audit log
    await logAction(
        req.user.id,
        'VIEW_GRADUATED_ARCHIVES',
        'student',
        null,
        `心理老师【${req.user.name}】发起调阅往年毕业班级历史心理档案系统查验`,
        req.ip
    );

    // Fetch graduated students (grade contains '毕业' or '毕业库')
    const graduatedStudents = await prisma.student.findMany({
        where: {
            isDeleted: false,
            OR: [
                { grade: { contains: '毕业' } },
                { grade: { contains: '届' } },
                { evaluations: { contains: '已毕业' } }
            ]
        },
        include: {
            _count: {
                select: { consultations: true, tests: true, trackings: true, incidents: true }
            }
        },
        orderBy: { updatedAt: 'desc' }
    });

    res.json(graduatedStudents);
}));


// --- AUDIT API ---
app.get('/api/audit', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (!isFullBusinessRole(req.user)) return res.status(403).json({ error: 'Forbidden' });
    const logs = await prisma.auditLog.findMany({
        include: { user: { select: { name: true, username: true } } },
        orderBy: { timestamp: 'desc' },
        take: 100 // limit to recent 100 for simplicity
    });
    res.json(logs);
}));

// --- DASHBOARD AGGREGATE API ---
app.get('/api/stats', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let where: any = { isDeleted: false };
    if (req.user?.role === 'head_teacher') {
        where.class = req.user.class;
    } else if (req.user?.role === 'grade_director' || req.user?.role === 'psychology_teacher') {
        if (req.user.grade) where.grade = req.user.grade;
    }

    const totalStudents = await prisma.student.count({ where });
    // Unified rule: highRiskCount represents 1-level crisis students (warningLevel === 1)
    const highRiskCount = await prisma.student.count({
        where: { ...where, warningLevel: 1 }
    });

    // Determine current month start and end
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);

    const incidentsThisMonth = await prisma.incident.count({
        where: { 
           isDeleted: false, 
           date: { gte: firstDay },
           student: where
        }
    });

    let consultationWhere: any = { isDeleted: false, student: where };
    if (req.user?.role === 'head_teacher') {
        consultationWhere.isSharedWithHeadTeacher = true;
    } else if (req.user?.role === 'grade_director') {
        consultationWhere.isSharedWithGradeManager = true;
    } else if (req.user?.role === 'psychology_teacher' && req.user?.grade) {
        consultationWhere.student = { grade: req.user.grade };
    }

    const totalConsultations = await prisma.consultation.count({
        where: consultationWhere
    });

    // Recent alerts: combine recent high-risk trackings and incidents
    const recentTrackings = await prisma.tracking.findMany({
        where: { isDeleted: false, student: where },
        orderBy: { date: 'desc' },
        take: 5,
        include: { student: { select: { name: true, class: true } } }
    });
    
    const recentIncidentsQuery = await prisma.incident.findMany({
        where: { isDeleted: false, student: where },
        orderBy: { date: 'desc' },
        take: 5,
        include: { student: { select: { name: true, class: true } } }
    });

    const recentAlerts = [
      ...recentTrackings.map(t => ({ type: '预警', studentName: t.student.name, class: t.student.class, desc: t.type, date: t.date })),
      ...recentIncidentsQuery.map(i => ({ type: '事件', studentName: i.student.name, class: i.student.class, desc: i.location, date: i.date }))
    ].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const monthConsultations = await prisma.consultation.count({
        where: { ...consultationWhere, date: { gte: startOfMonth } }
    });

    // Real aggregate calculation for past 6 months (no Math.random)
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const trackingHistory = await prisma.tracking.findMany({
        where: {
            isDeleted: false,
            student: where,
            date: { gte: sixMonthsAgo }
        },
        select: { date: true, type: true }
    });

    const incidentHistory = await prisma.incident.findMany({
        where: {
            isDeleted: false,
            student: where,
            date: { gte: sixMonthsAgo }
        },
        select: { date: true }
    });

    const monthlyData = Array.from({ length: 6 }).map((_, i) => {
        const dStart = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
        const dEnd = new Date(now.getFullYear(), now.getMonth() - 4 + i, 1);
        const monthLabel = `${dStart.getMonth() + 1}月`;

        const alertCount = trackingHistory.filter(t => {
            const tDate = new Date(t.date);
            return tDate >= dStart && tDate < dEnd;
        }).length;

        const incCount = incidentHistory.filter(inc => {
            const incDate = new Date(inc.date);
            return incDate >= dStart && incDate < dEnd;
        }).length;

        return {
            name: monthLabel,
            '预警': alertCount,
            '事件': incCount
        };
    });

    res.json({ totalStudents, highRiskCount, incidentsThisMonth, totalConsultations, monthConsultations, recentAlerts, monthlyData });
}));

// --- AI CONFIGURATION & PERSISTENT ASSESSMENT INTERPRETATION API ---

// GET /api/ai-config
app.get(['/api/ai-config', '/api/api/ai-config'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'moral_leader') {
        return res.status(403).json({ error: '权限不足：仅管理员或德育处主任可查看 AI 配置状态' });
    }
    const config = await loadAIConfigFromDatabase();
    if (req.user?.role === 'admin') {
        res.json({
            provider: config.provider,
            baseUrl: config.baseUrl,
            selectedModel: config.selectedModel,
            systemPrompt: config.systemPrompt,
            isConfigured: config.isConfigured,
            apiKeyMasked: maskApiKey(config.apiKey),
            hasKey: Boolean(config.apiKey && config.apiKey.length > 0)
        });
    } else {
        res.json({
            provider: config.provider,
            selectedModel: config.selectedModel,
            isConfigured: config.isConfigured
        });
    }
}));

// POST /api/ai-config (Admin only)
app.post(['/api/ai-config', '/api/api/ai-config'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin') {
        return res.status(403).json({ error: '仅限系统超级管理员可以修改 AI 密钥与配置！' });
    }
    const { provider, apiKey, clearApiKey, baseUrl, selectedModel, systemPrompt } = req.body;

    try {
        await saveAIConfigToDatabase({
            provider,
            apiKey,
            clearApiKey,
            baseUrl,
            selectedModel,
            systemPrompt
        }, req.user?.id);

        await logAction(req.user!.id, 'UPDATE', 'ai_config', null, 'Updated AI configuration and credentials in MySQL', req.ip);
        res.json({ success: true, message: 'AI 参数配置保存成功' });
    } catch (err: any) {
        res.status(400).json({ error: err.message || '保存 AI 配置失败' });
    }
}));

// POST /api/ai/test (Test API Connectivity - Admin Only)
app.post(['/api/ai/test', '/api/api/ai/test'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin') {
        return res.status(403).json({ success: false, error: '权限不足：仅限系统超级管理员执行 AI 连通性测试' });
    }

    const { provider, apiKey, baseUrl, selectedModel } = req.body;
    const current = await loadAIConfigFromDatabase();
    const effectiveKey = (apiKey !== undefined && apiKey.trim().length > 0 ? apiKey : current.apiKey).trim();
    const effectiveProvider = provider || current.provider || 'deepseek';
    const effectiveRawModel = selectedModel || current.selectedModel || 'deepseek-chat';
    const effectiveModel = normalizeAiModel(effectiveProvider, effectiveRawModel);
    const effectiveBaseUrl = (baseUrl !== undefined ? baseUrl : current.baseUrl || '').trim();

    if (effectiveBaseUrl) {
        const endpointCheck = await validateExternalAIEndpointAsync(effectiveBaseUrl);
        if (!endpointCheck.valid) {
            return res.status(400).json({ success: false, error: `端点地址不安全 (防 SSRF 拦截): ${endpointCheck.error}` });
        }
    }

    if (!effectiveKey) {
        return res.status(400).json({ success: false, error: '密钥无效或未填入，请填入 API Key！' });
    }

    const requestId = `test-${Date.now().toString(36)}`;

    try {
        const isStandardGeminiSdk = effectiveProvider === 'gemini' && (!effectiveBaseUrl || (!effectiveBaseUrl.includes('/openai') && effectiveBaseUrl.includes('generativelanguage.googleapis.com')));

        if (isStandardGeminiSdk) {
            const ai = new GoogleGenAI({ apiKey: effectiveKey });
            const response = await ai.models.generateContent({
                model: effectiveModel,
                contents: '请简单回复 OK',
            });
            if (response && response.text) {
                return res.json({ success: true, message: 'API 连接成功！' });
            } else {
                return res.status(502).json({ success: false, error: 'AI 服务未返回有效响应', statusCode: 502 });
            }
        } else {
            const cleanBaseUrl = (effectiveBaseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
            const targetUrl = cleanBaseUrl.endsWith('/chat/completions') || cleanBaseUrl.endsWith('/completions')
                ? cleanBaseUrl
                : `${cleanBaseUrl}/chat/completions`;

            const resp = await fetch(targetUrl, {
                method: 'POST',
                redirect: 'error',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${effectiveKey}`
                },
                body: JSON.stringify({
                    model: effectiveModel,
                    messages: [{ role: 'user', content: '测试连通性，请回复OK' }]
                })
            });

            if (resp.ok) {
                return res.json({ success: true, message: 'API 连接成功！' });
            } else {
                console.error(JSON.stringify(safeFormatAIErrorLog(new Error(`Upstream HTTP ${resp.status}`), {
                    requestId,
                    provider: effectiveProvider,
                    model: effectiveModel,
                    endpoint: '/api/ai/test',
                    statusCode: resp.status
                })));
                const errorMsg =
                    resp.status === 401 || resp.status === 403
                        ? 'AI 服务认证失败，请检查 API Key 或服务权限'
                        : resp.status === 429
                            ? 'AI 服务请求过于频繁或额度不足'
                            : 'AI 外部服务连接失败';
                return res.status(502).json({
                    success: false,
                    error: errorMsg,
                    errorCode: 'AI_PROVIDER_ERROR',
                    upstreamStatus: resp.status
                });
            }
        }
    } catch (e: any) {
        console.error(JSON.stringify(safeFormatAIErrorLog(e, {
            requestId,
            provider: effectiveProvider,
            model: effectiveModel,
            endpoint: '/api/ai/test'
        })));
        let upstreamStatus = e?.status || e?.statusCode || 502;
        let errorMsg = 'AI 外部服务连接异常';
        if (upstreamStatus === 401 || upstreamStatus === 403 || e?.message?.includes('401') || e?.message?.includes('403') || e?.message?.includes('API key')) {
            errorMsg = 'AI 服务认证失败，请检查 API Key 或服务权限';
            upstreamStatus = 401;
        } else if (upstreamStatus === 429 || e?.message?.includes('429') || e?.message?.includes('quota')) {
            errorMsg = 'AI 服务请求过于频繁或额度不足';
            upstreamStatus = 429;
        }
        res.status(502).json({
            success: false,
            error: errorMsg,
            errorCode: 'AI_PROVIDER_ERROR',
            upstreamStatus: typeof upstreamStatus === 'number' ? upstreamStatus : 502
        });
    }
}));

// GET /api/test-results/:id/ai-analysis (Fetch cached or status of Test Result AI Analysis)
app.get('/api/test-results/:id/ai-analysis', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const testId = Number(req.params.id);
    const testResult = await prisma.testResult.findUnique({
        where: { id: testId, isDeleted: false },
        include: { student: true }
    });
    if (!testResult) return res.status(404).json({ error: '测评记录不存在或已删除' });
    if (!canAccessStudent(req.user, testResult.student)) {
        return res.status(403).json({ error: '无权查看该学生的测评分析记录' });
    }

    const approvedConfig = await loadAIConfigFromDatabase();
    const safeContext = buildTestResultAIInput(testResult);
    const currentFingerprint = buildAIAnalysisFingerprint({
        analysisType: 'TEST_INTERPRETATION',
        audienceScope: 'STANDARD',
        studentId: testResult.studentId,
        testResultId: testResult.id,
        safeContext,
        provider: approvedConfig.provider,
        model: approvedConfig.selectedModel,
        promptVersion: 'v1.0',
        gatewayVersion: '3.3-FINAL-R2'
    });

    const latestRecord = await prisma.aiAnalysisRecord.findFirst({
        where: { testResultId: testResult.id, analysisType: 'TEST_INTERPRETATION', audienceScope: 'STANDARD' },
        orderBy: { generatedAt: 'desc' }
    });

    if (!latestRecord) {
        return res.json({ cached: false, studentId: testResult.studentId, testResultId: testResult.id, report: null });
    }

    const isStale = latestRecord.sourceFingerprint !== currentFingerprint;
    let parsedReport: any = null;
    try {
        parsedReport = JSON.parse(latestRecord.reportJson);
        parsedReport.studentName = testResult.student.name;
        parsedReport.studentId = testResult.student.id;
    } catch {
        parsedReport = null;
    }

    res.json({
        cached: true,
        stale: isStale,
        recordId: latestRecord.id,
        studentId: testResult.studentId,
        testResultId: testResult.id,
        provider: latestRecord.provider,
        model: latestRecord.model,
        generatedAt: latestRecord.generatedAt.toLocaleString('zh-CN', { hour12: false }),
        report: parsedReport
    });
}));

// POST /api/test-results/:id/ai-analysis (Generate persistent AI analysis for Test Result)
app.post('/api/test-results/:id/ai-analysis', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const testId = Number(req.params.id);
    const forceRefresh = Boolean(req.body.forceRefresh);
    const testResult = await prisma.testResult.findUnique({
        where: { id: testId, isDeleted: false },
        include: { student: true }
    });
    if (!testResult) return res.status(404).json({ error: '测评记录不存在或已删除' });
    if (!canAccessStudent(req.user, testResult.student)) {
        return res.status(403).json({ error: '无权分析该学生的测评结果' });
    }

    const approvedConfig = await loadAIConfigFromDatabase();
    const safeContext = buildTestResultAIInput(testResult);
    const currentFingerprint = buildAIAnalysisFingerprint({
        analysisType: 'TEST_INTERPRETATION',
        audienceScope: 'STANDARD',
        studentId: testResult.studentId,
        testResultId: testResult.id,
        safeContext,
        provider: approvedConfig.provider,
        model: approvedConfig.selectedModel,
        promptVersion: 'v1.0',
        gatewayVersion: '3.3-FINAL-R2'
    });

    if (!forceRefresh) {
        const existingRecord = await prisma.aiAnalysisRecord.findFirst({
            where: { testResultId: testResult.id, analysisType: 'TEST_INTERPRETATION', audienceScope: 'STANDARD' },
            orderBy: { generatedAt: 'desc' }
        });
        if (existingRecord && existingRecord.audienceScope === 'STANDARD' && existingRecord.sourceFingerprint === currentFingerprint) {
            let parsedReport: any = null;
            try {
                parsedReport = JSON.parse(existingRecord.reportJson);
                parsedReport.studentName = testResult.student.name;
                parsedReport.studentId = testResult.student.id;
            } catch {}
            return res.json({
                success: true,
                cached: true,
                stale: false,
                recordId: existingRecord.id,
                studentId: testResult.studentId,
                testResultId: testResult.id,
                message: '使用现有有效分析报告',
                report: parsedReport
            });
        }
    }

    if (!approvedConfig.apiKey) {
        return res.status(400).json({ error: 'AI_SERVICE_NOT_CONFIGURED', message: '系统尚未配置有效 AI 密钥，请在系统设置中完成配置。' });
    }

    const studentAlias = generateEphemeralStudentAlias();
    const promptUserText = `
请分析学生代号【${studentAlias}】（${safeContext.displayTag}）的【${safeContext.testName}】测评结果：
- 量表得分：${safeContext.score} 分
- 初步预警等级：${safeContext.level}
- 筛查备注与背景摘要：${safeContext.safeSuggestion}

请按照要求生成规范 JSON 格式解读，字段严格为：
{
  "riskLevel": "低风险" | "中度关注" | "高危预警",
  "riskLevelBadge": "green" | "orange" | "red",
  "coreDimensions": [
    "核心表现维度简析1...",
    "核心表现维度简析2...",
    "核心表现维度简析3..."
  ],
  "interventions": [
    "给心理老师/班主任的切入话术建议1...",
    "给心理老师/班主任的切入话术建议2..."
  ],
  "summaryAnalysis": "完整专业评估解读总结（200字以内）..."
}`;

    const requestId = `test-ana-${Date.now().toString(36)}`;
    let aiOutputText = '';

    try {
        const isStandardGeminiSdk = approvedConfig.provider === 'gemini' && (!approvedConfig.baseUrl || (!approvedConfig.baseUrl.includes('/openai') && approvedConfig.baseUrl.includes('generativelanguage.googleapis.com')));

        if (isStandardGeminiSdk) {
            const ai = new GoogleGenAI({ apiKey: approvedConfig.apiKey });
            const response = await ai.models.generateContent({
                model: approvedConfig.selectedModel,
                contents: `${approvedConfig.systemPrompt}\n\n${promptUserText}`,
            });
            aiOutputText = response.text || '';
        } else {
            const cleanBaseUrl = (approvedConfig.baseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
            const targetUrl = cleanBaseUrl.endsWith('/chat/completions') || cleanBaseUrl.endsWith('/completions')
                ? cleanBaseUrl
                : `${cleanBaseUrl}/chat/completions`;

            const resp = await fetch(targetUrl, {
                method: 'POST',
                redirect: 'error',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${approvedConfig.apiKey}`
                },
                body: JSON.stringify({
                    model: approvedConfig.selectedModel,
                    messages: [
                        { role: 'system', content: approvedConfig.systemPrompt },
                        { role: 'user', content: promptUserText }
                    ]
                })
            });

            if (!resp.ok) {
                console.error(JSON.stringify(safeFormatAIErrorLog(new Error(`Upstream HTTP ${resp.status}`), {
                    requestId,
                    provider: approvedConfig.provider,
                    model: approvedConfig.selectedModel,
                    endpoint: `/api/test-results/${testId}/ai-analysis`,
                    statusCode: resp.status
                })));
                return res.status(502).json({ error: 'AI_SERVICE_UNAVAILABLE', message: 'AI 研判辅助服务响应异常，请稍后重试', requestId });
            }

            const data = await resp.json();
            aiOutputText = data?.choices?.[0]?.message?.content || '';
        }

        let parsedReport: any = null;
        if (aiOutputText) {
            const jsonMatch = aiOutputText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                try { parsedReport = JSON.parse(jsonMatch[0]); } catch {}
            }
        }

        if (!parsedReport || !parsedReport.riskLevel || !parsedReport.coreDimensions) {
            return res.status(502).json({ error: 'AI_RESPONSE_INVALID', message: 'AI 模型未能返回有效结构化报告', requestId });
        }

        parsedReport.disclaimer = UNIFIED_AI_DISCLAIMER;

        const savedRecord = await prisma.aiAnalysisRecord.create({
            data: {
                studentId: testResult.studentId,
                testResultId: testResult.id,
                analysisType: 'TEST_INTERPRETATION',
                audienceScope: 'STANDARD',
                provider: approvedConfig.provider,
                model: approvedConfig.selectedModel,
                promptVersion: 'v1.0',
                gatewayVersion: '3.3-FINAL-R2',
                sourceFingerprint: currentFingerprint,
                reportJson: JSON.stringify(parsedReport),
                generatedById: req.user?.id || null
            }
        });

        parsedReport.studentName = testResult.student.name;
        parsedReport.studentId = testResult.student.id;

        res.json({
            success: true,
            cached: false,
            stale: false,
            recordId: savedRecord.id,
            studentId: testResult.studentId,
            testResultId: testResult.id,
            provider: approvedConfig.provider,
            model: approvedConfig.selectedModel,
            generatedAt: savedRecord.generatedAt.toLocaleString('zh-CN', { hour12: false }),
            report: parsedReport
        });
    } catch (err: any) {
        console.error(JSON.stringify(safeFormatAIErrorLog(err, {
            requestId,
            provider: approvedConfig.provider,
            model: approvedConfig.selectedModel,
            endpoint: `/api/test-results/${testId}/ai-analysis`
        })));
        res.status(502).json({ error: 'AI_SERVICE_UNAVAILABLE', message: 'AI 研判辅助服务连接异常', requestId });
    }
}));

// POST /api/ai/analyze (Psychological Assessment AI Interpretation - backward compatibility)
app.post(['/api/ai/analyze', '/api/api/ai/analyze'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const { scaleData } = req.body;
    if (!scaleData) {
        return res.status(400).json({ error: '缺失测评量表数据！' });
    }

    const approvedConfig = await loadAIConfigFromDatabase();
    const effectiveKey = approvedConfig.apiKey;
    const effectiveProvider = approvedConfig.provider;
    const effectiveModel = approvedConfig.selectedModel;
    const effectiveBaseUrl = approvedConfig.baseUrl;
    const effectiveSystemPrompt = approvedConfig.systemPrompt;

    if (!effectiveKey) {
        return res.status(400).json({ error: 'AI_SERVICE_NOT_CONFIGURED', message: '系统尚未配置有效 AI 密钥，请在系统设置中完成配置。' });
    }

    let realStudentName = scaleData.studentName || scaleData.name || '同学';
    let targetStudent: any = null;

    if (scaleData.studentId) {
        targetStudent = await prisma.student.findUnique({
            where: { id: Number(scaleData.studentId), isDeleted: false }
        });
        if (!targetStudent) {
            return res.status(404).json({ error: '关联学生档案不存在或已被删除' });
        }
        if (!canAccessStudent((req as any).user, targetStudent)) {
            return res.status(403).json({ error: '无权查看或分析该学生的测评结果' });
        }
        realStudentName = targetStudent.name;
    }

    const studentAlias = generateEphemeralStudentAlias();
    const gradeInfo = minimizeGradeAndClass(scaleData.grade, scaleData.class, { includeClass: false });
    const testName = scaleData.testName || scaleData.testType || '心理健康测评量表';
    const score = scaleData.score !== undefined ? scaleData.score : '未计分';
    const level = scaleData.level || scaleData.alertLevel || '待判定';
    const safeSuggestion = sanitizeFreeTextForAI(scaleData.suggestion || '无');

    const promptUserText = `
请分析学生代号【${studentAlias}】（${gradeInfo.displayTag}）的【${testName}】测评结果：
- 量表得分：${score} 分
- 初步预警等级：${level}
- 筛查备注与背景摘要：${safeSuggestion}

请按照要求生成规范 JSON 格式解读，字段严格为：
{
  "riskLevel": "低风险" | "中度关注" | "高危预警",
  "riskLevelBadge": "green" | "orange" | "red",
  "coreDimensions": [
    "核心表现维度简析1...",
    "核心表现维度简析2...",
    "核心表现维度简析3..."
  ],
  "interventions": [
    "给心理老师/班主任的切入话术建议1...",
    "给心理老师/班主任的切入话术建议2..."
  ],
  "summaryAnalysis": "完整专业评估解读总结（200字以内）..."
}`;

    let aiOutputText = '';
    const requestId = `req-${Date.now().toString(36)}`;

    try {
        const isStandardGeminiSdk = effectiveProvider === 'gemini' && (!effectiveBaseUrl || (!effectiveBaseUrl.includes('/openai') && effectiveBaseUrl.includes('generativelanguage.googleapis.com')));

        if (isStandardGeminiSdk) {
            const ai = new GoogleGenAI({ apiKey: effectiveKey });
            const response = await ai.models.generateContent({
                model: effectiveModel,
                contents: `${effectiveSystemPrompt}\n\n${promptUserText}`,
            });
            aiOutputText = response.text || '';
        } else {
            const cleanBaseUrl = (effectiveBaseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
            const targetUrl = cleanBaseUrl.endsWith('/chat/completions') || cleanBaseUrl.endsWith('/completions')
                ? cleanBaseUrl
                : `${cleanBaseUrl}/chat/completions`;

            const resp = await fetch(targetUrl, {
                method: 'POST',
                redirect: 'error',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${effectiveKey}`
                },
                body: JSON.stringify({
                    model: effectiveModel,
                    messages: [
                        { role: 'system', content: effectiveSystemPrompt },
                        { role: 'user', content: promptUserText }
                    ]
                })
            });

            if (!resp.ok) {
                console.error(JSON.stringify(safeFormatAIErrorLog(new Error(`Upstream HTTP ${resp.status}`), {
                    requestId,
                    provider: effectiveProvider,
                    model: effectiveModel,
                    endpoint: '/api/ai/analyze',
                    statusCode: resp.status
                })));
                return res.status(502).json({ error: 'AI_SERVICE_UNAVAILABLE', message: 'AI 研判辅助服务响应异常，请稍后重试', requestId });
            }

            const data = await resp.json();
            aiOutputText = data?.choices?.[0]?.message?.content || '';
        }

        let parsedReport: any = null;
        if (aiOutputText) {
            const jsonMatch = aiOutputText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                try { parsedReport = JSON.parse(jsonMatch[0]); } catch {}
            }
        }

        if (!parsedReport || !parsedReport.riskLevel || !parsedReport.coreDimensions) {
            return res.status(502).json({ error: 'AI_RESPONSE_INVALID', message: 'AI 模型未能返回有效结构化报告', requestId });
        }

        parsedReport.disclaimer = UNIFIED_AI_DISCLAIMER;

        if (targetStudent) {
            const fingerprint = computeTestResultFingerprint({
                id: scaleData.testId || 0,
                score,
                level,
                updatedAt: new Date()
            });
            await prisma.aiAnalysisRecord.create({
                data: {
                    studentId: targetStudent.id,
                    testResultId: scaleData.testId ? Number(scaleData.testId) : null,
                    analysisType: 'TEST_INTERPRETATION',
                    audienceScope: 'STANDARD',
                    provider: effectiveProvider,
                    model: effectiveModel,
                    promptVersion: 'v1.0',
                    gatewayVersion: '3.3-FINAL-R2',
                    sourceFingerprint: fingerprint,
                    reportJson: JSON.stringify(parsedReport),
                    generatedById: req.user?.id || null
                }
            });
        }

        parsedReport.studentName = realStudentName;
        if (targetStudent) parsedReport.studentId = targetStudent.id;

        res.json({
            success: true,
            report: parsedReport
        });
    } catch (err: any) {
        console.error(JSON.stringify(safeFormatAIErrorLog(err, {
            requestId,
            provider: effectiveProvider,
            model: effectiveModel,
            endpoint: '/api/ai/analyze'
        })));
        res.status(502).json({ error: 'AI_SERVICE_UNAVAILABLE', message: 'AI 研判辅助服务连接异常', requestId });
    }
}));

// GET /api/students/:id/ai-analysis (Fetch cached or status of Student Profile AI Analysis)
app.get('/api/students/:id/ai-analysis', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const audienceScope = getAIAudienceScope(req.user);
    if (audienceScope === 'DENY') {
        return res.status(403).json({ error: '权限不足：当前角色无权访问学生画像 AI 研判服务' });
    }

    const studentId = Number(req.params.id);
    const sourceData = await buildStudentAIAnalysisSource(studentId, req.user);
    if (!sourceData) return res.status(404).json({ error: '学生档案不存在或已被删除' });
    const { studentRecord, safeContext } = sourceData;
    if (!canAccessStudent(req.user, studentRecord)) {
        return res.status(403).json({ error: '无权查看该学生的心理综合画像分析' });
    }

    const approvedConfig = await loadAIConfigFromDatabase();
    const currentFingerprint = buildAIAnalysisFingerprint({
        analysisType: 'STUDENT_PROFILE',
        audienceScope,
        studentId: studentRecord.id,
        safeContext,
        provider: approvedConfig.provider,
        model: approvedConfig.selectedModel,
        promptVersion: 'v1.0',
        gatewayVersion: '3.3-FINAL-R2'
    });

    const latestRecord = await prisma.aiAnalysisRecord.findFirst({
        where: { studentId, analysisType: 'STUDENT_PROFILE', audienceScope },
        orderBy: { generatedAt: 'desc' }
    });

    if (!latestRecord) {
        return res.json({ cached: false, studentId: studentRecord.id, report: null });
    }

    const isStale = latestRecord.audienceScope !== audienceScope || latestRecord.sourceFingerprint !== currentFingerprint;
    let parsedReport: any = null;
    try {
        parsedReport = JSON.parse(latestRecord.reportJson);
        parsedReport = applyAIReportAudienceScope(parsedReport, audienceScope);
        parsedReport.studentName = studentRecord.name;
        parsedReport.studentId = studentRecord.id;
        parsedReport.gender = studentRecord.gender;
        parsedReport.grade = studentRecord.grade;
        parsedReport.className = studentRecord.class;
        parsedReport.generatedAt = latestRecord.generatedAt.toLocaleString('zh-CN', { hour12: false });
    } catch {
        parsedReport = null;
    }

    res.json({
        cached: true,
        stale: isStale,
        recordId: latestRecord.id,
        studentId: studentRecord.id,
        audienceScope: latestRecord.audienceScope,
        provider: latestRecord.provider,
        model: latestRecord.model,
        generatedAt: latestRecord.generatedAt.toLocaleString('zh-CN', { hour12: false }),
        report: parsedReport,
        ...parsedReport
    });
}));

// POST /api/students/:id/ai-analysis (Generate persistent AI analysis for Student Profile)
app.post('/api/students/:id/ai-analysis', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const audienceScope = getAIAudienceScope(req.user);
    if (audienceScope === 'DENY') {
        return res.status(403).json({ error: '权限不足：当前角色无权访问学生画像 AI 研判服务' });
    }

    const studentId = Number(req.params.id);
    const forceRefresh = Boolean(req.body.forceRefresh);

    const sourceData = await buildStudentAIAnalysisSource(studentId, req.user);
    if (!sourceData) return res.status(404).json({ error: '学生档案不存在或已被删除' });
    const { studentRecord, safeContext, userRole } = sourceData;
    if (!canAccessStudent(req.user, studentRecord)) {
        return res.status(403).json({ error: '无权查看或分析该学生的心理健康数据' });
    }

    const approvedConfig = await loadAIConfigFromDatabase();
    const effectiveKey = approvedConfig.apiKey;
    const effectiveProvider = approvedConfig.provider;
    const effectiveModel = approvedConfig.selectedModel;
    const effectiveBaseUrl = approvedConfig.baseUrl;

    if (!effectiveKey) {
        return res.status(400).json({ error: 'AI_SERVICE_NOT_CONFIGURED', message: '系统尚未配置有效 AI 密钥，请在系统设置中完成配置。' });
    }

    const currentFingerprint = buildAIAnalysisFingerprint({
        analysisType: 'STUDENT_PROFILE',
        audienceScope,
        studentId: studentRecord.id,
        safeContext,
        provider: approvedConfig.provider,
        model: approvedConfig.selectedModel,
        promptVersion: 'v1.0',
        gatewayVersion: '3.3-FINAL-R2'
    });

    if (!forceRefresh) {
        const existingRecord = await prisma.aiAnalysisRecord.findFirst({
            where: { studentId, analysisType: 'STUDENT_PROFILE', audienceScope },
            orderBy: { generatedAt: 'desc' }
        });
        if (existingRecord && existingRecord.audienceScope === audienceScope && existingRecord.sourceFingerprint === currentFingerprint) {
            let parsedReport: any = null;
            try {
                parsedReport = JSON.parse(existingRecord.reportJson);
                parsedReport = applyAIReportAudienceScope(parsedReport, audienceScope);
                parsedReport.studentName = studentRecord.name;
                parsedReport.studentId = studentRecord.id;
                parsedReport.gender = studentRecord.gender;
                parsedReport.grade = studentRecord.grade;
                parsedReport.className = studentRecord.class;
            } catch {}
            return res.json({
                success: true,
                cached: true,
                stale: false,
                recordId: existingRecord.id,
                studentId: studentRecord.id,
                audienceScope: existingRecord.audienceScope,
                message: '使用现有有效分析画像',
                report: parsedReport,
                ...parsedReport
            });
        }
    }

    const testsSummary = safeContext.psyTests.length > 0
        ? safeContext.psyTests.map((t, idx) => `${idx + 1}. 量表【${t.testName}】得分: ${t.score} (${t.level}), 建议摘要: ${t.suggestionSummary}`).join('\n')
        : '近期无量表记录';

    const talksSummary = safeContext.talkSummaries.length > 0
        ? safeContext.talkSummaries.map((t, idx) => `${idx + 1}. (${t.date}) 主题【${t.topic}】情绪表现: ${t.moodScore} 记录摘要: ${t.brief}`).join('\n')
        : '暂无班主任日常谈话记录';

    const consultsSummary = safeContext.consultationSummaries.length > 0
        ? safeContext.consultationSummaries.map((c, idx) => `${idx + 1}. (${c.date}) 类型【${c.type}】主题【${c.topic}】风险等级: ${c.riskLevel} 摘要: ${c.summary}`).join('\n')
        : (userRole === 'head_teacher' || userRole === 'homeroom_teacher' ? '按照权限隔离原则，心理辅导专项明细不向班主任工作流展示' : '暂无专项心理辅导记录');

    const riskSignalsSummary = (safeContext.riskSignalSummaries && safeContext.riskSignalSummaries.length > 0)
        ? safeContext.riskSignalSummaries.map((s, idx) => `${idx + 1}. [${s.createdAt}] 来源类别: ${s.sourceType}, 预警等级: ${s.warningLevel}级, 状态: ${s.status}, 优先级: ${s.priority}`).join('\n')
        : '暂无异常风险线索';

    const promptUserText = `
请作为学校心理健康教育与学生风险研判辅助系统，对学生代号【${safeContext.studentAlias}】(${safeContext.gradeStage} ${safeContext.gradeText}) 进行心理与行为风险研判辅助推演：
【1. 档案基础】
- 预警等级：${safeContext.warningLevel} 级
- 医疗与躯体表现：${safeContext.medicalSemantic}
- 支持系统：${safeContext.supportNetworkSemantic}
- 生活事件指征：${safeContext.lifeEventsSemantic}
- 危机指征评估：${safeContext.suicideRiskSemantic.semanticSummary}

【近期风险线索】
${riskSignalsSummary}

【2. 心理测评记录 (${safeContext.psyTests.length} 条)】
${testsSummary}

【3. 班主任谈心谈话 (${safeContext.talkSummaries.length} 条)】
${talksSummary}

【4. 专业心理辅导记录 (${safeContext.consultationSummaries.length} 条)】
${consultsSummary}

请严格输出且仅输出合法 JSON 格式，结构如下：
{
  "riskOverallLevel": "低风险" | "关注级 (三级)" | "预警级 (二级)" | "高危级 (一级)",
  "riskLevelBadge": "green" | "blue" | "orange" | "red",
  "overallSummary": "结合上述多源数据生成的200字以内综合全景研判推演...",
  "dimensions": {
    "emotionAndStress": {
      "title": "情绪与压力适应性",
      "score": 85,
      "level": "normal" | "attention" | "warning",
      "levelText": "调适良好" | "存在中度波动" | "压力过载/易波动",
      "description": "维度简析...",
      "evidence": ["事实依据1", "事实依据2"]
    },
    "interpersonalAndSupport": {
      "title": "人际交往与支持系统",
      "score": 75,
      "level": "normal" | "attention" | "warning",
      "levelText": "社会支持链完备" | "支持系统偏薄弱",
      "description": "维度简析...",
      "evidence": ["事实依据1", "事实依据2"]
    },
    "academicAndBehavior": {
      "title": "学习与日常行为表现",
      "score": 80,
      "level": "normal" | "attention" | "warning",
      "levelText": "作息行为规律" | "偶有注意力涣散",
      "description": "维度简析...",
      "evidence": ["事实依据1", "事实依据2"]
    },
    "crisisFactors": {
      "title": "危机特质与极端风险因子",
      "score": 90,
      "level": "normal" | "warning" | "high_risk",
      "levelText": "未见极端倾向" | "需重点排查" | "需严密防范",
      "description": "维度简析...",
      "evidence": ["事实依据1", "事实依据2"]
    }
  },
  "homeroomTeacherAdvice": {
    "dailyObservation": ["日常观察要点1", "日常观察要点2"],
    "conversationSkills": ["话术建议1", "话术建议2"],
    "familyCooperation": "家校协同策略..."
  },
  "psyTeacherAdvice": {
    "clinicalAssessment": "重点心理状态关注与研判分析...",
    "interventionPlan": ["干预路径规划1", "干预路径规划2"],
    "trackingFrequency": "每周1次" | "每两周1次" | "每月1次"
  }
}`;

    const requestId = `prof-${Date.now().toString(36)}`;
    let aiOutputText = '';

    try {
        const isStandardGeminiSdk = effectiveProvider === 'gemini' && (!effectiveBaseUrl || (!effectiveBaseUrl.includes('/openai') && effectiveBaseUrl.includes('generativelanguage.googleapis.com')));

        if (isStandardGeminiSdk) {
            const ai = new GoogleGenAI({ apiKey: effectiveKey });
            const response = await ai.models.generateContent({
                model: effectiveModel,
                contents: promptUserText,
            });
            aiOutputText = response.text || '';
        } else {
            const cleanBaseUrl = (effectiveBaseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
            const targetUrl = cleanBaseUrl.endsWith('/chat/completions') || cleanBaseUrl.endsWith('/completions')
                ? cleanBaseUrl
                : `${cleanBaseUrl}/chat/completions`;

            const resp = await fetch(targetUrl, {
                method: 'POST',
                redirect: 'error',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${effectiveKey}`
                },
                body: JSON.stringify({
                    model: effectiveModel,
                    messages: [
                        { role: 'system', content: '你是一位资深青少年心理健康教育专家与学校心理健康研判辅助系统。' },
                        { role: 'user', content: promptUserText }
                    ]
                })
            });

            if (!resp.ok) {
                console.error(JSON.stringify(safeFormatAIErrorLog(new Error(`Upstream HTTP ${resp.status}`), {
                    requestId,
                    provider: effectiveProvider,
                    model: effectiveModel,
                    endpoint: `/api/students/${studentId}/ai-analysis`,
                    statusCode: resp.status
                })));
                return res.status(502).json({ error: 'AI_SERVICE_UNAVAILABLE', message: 'AI 研判辅助服务响应异常，请稍后重试', requestId });
            }

            const data = await resp.json();
            aiOutputText = data?.choices?.[0]?.message?.content || '';
        }

        let parsedReport: any = null;
        if (aiOutputText) {
            const jsonMatch = aiOutputText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                try { parsedReport = JSON.parse(jsonMatch[0]); } catch {}
            }
        }

        if (!parsedReport || !parsedReport.dimensions) {
            return res.status(502).json({ error: 'AI_RESPONSE_INVALID', message: 'AI 模型未能返回有效结构化画像报告', requestId });
        }

        parsedReport.disclaimer = UNIFIED_AI_DISCLAIMER;

        const savedRecord = await prisma.aiAnalysisRecord.create({
            data: {
                studentId: studentRecord.id,
                testResultId: null,
                analysisType: 'STUDENT_PROFILE',
                audienceScope,
                provider: effectiveProvider,
                model: effectiveModel,
                promptVersion: 'v1.0',
                gatewayVersion: '3.3-FINAL-R2',
                sourceFingerprint: currentFingerprint,
                reportJson: JSON.stringify(parsedReport),
                generatedById: req.user?.id || null
            }
        });

        parsedReport = applyAIReportAudienceScope(parsedReport, audienceScope);
        parsedReport.studentId = studentRecord.id;
        parsedReport.studentName = studentRecord.name;
        parsedReport.gender = studentRecord.gender;
        parsedReport.grade = studentRecord.grade;
        parsedReport.className = studentRecord.class;
        parsedReport.generatedAt = new Date().toLocaleString('zh-CN', { hour12: false });

        res.json({
            success: true,
            cached: false,
            stale: false,
            recordId: savedRecord.id,
            studentId: studentRecord.id,
            audienceScope: savedRecord.audienceScope,
            report: parsedReport,
            ...parsedReport
        });
    } catch (err: any) {
        console.error(JSON.stringify(safeFormatAIErrorLog(err, {
            requestId,
            provider: effectiveProvider,
            model: effectiveModel,
            endpoint: `/api/students/${studentId}/ai-analysis`
        })));
        return res.status(502).json({ error: 'AI_SERVICE_UNAVAILABLE', message: 'AI 研判辅助服务异常，请稍后重试', requestId });
    }
}));

// POST /api/ai/analyze-student (Student Comprehensive AI Profile & Behavioral Analysis - backward compatibility)
app.post(['/api/ai/analyze-student', '/api/api/ai/analyze-student'], authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const audienceScope = getAIAudienceScope((req as any).user);
    if (audienceScope === 'DENY') {
        return res.status(403).json({ error: '权限不足：当前角色无权访问学生画像 AI 研判服务' });
    }

    const rawStudentId = req.body.studentId || req.body.basicInfo?.id;
    if (!rawStudentId) {
        return res.status(400).json({ error: '缺失有效学生档案ID' });
    }

    const studentId = Number(rawStudentId);
    if (!studentId || isNaN(studentId)) {
        return res.status(400).json({ error: '缺失有效学生档案ID' });
    }

    // Forward to persistent student AI analysis handler
    req.params.id = String(studentId);
    const approvedConfig = await loadAIConfigFromDatabase();
    if (!approvedConfig.apiKey) {
        return res.status(400).json({ error: 'AI_SERVICE_NOT_CONFIGURED', message: '系统尚未配置有效 AI 密钥，请在系统设置中完成配置。' });
    }

    const studentRecord = await prisma.student.findUnique({
        where: { id: studentId, isDeleted: false }
    });
    if (!studentRecord) {
        return res.status(404).json({ error: '学生档案不存在或已被删除' });
    }
    if (!canAccessStudent((req as any).user, studentRecord)) {
        return res.status(403).json({ error: '无权查看或分析该学生的心理健康数据' });
    }

    const userRole = (req as any).user?.role || 'admin';
    const effectiveKey = approvedConfig.apiKey;
    const effectiveProvider = approvedConfig.provider;
    const effectiveModel = approvedConfig.selectedModel;
    const effectiveBaseUrl = approvedConfig.baseUrl;

    const warningLevel = Number(studentRecord.warningLevel) || 0;

    const psyTestsDb = await prisma.testResult.findMany({
        where: { studentId, isDeleted: false },
        orderBy: { createdAt: 'desc' },
        take: 10
    });

    const talkRecordsDb = await prisma.consultation.findMany({
        where: {
            studentId,
            ...buildConsultationAccessWhere((req as any).user, 'talk')
        },
        orderBy: { date: 'desc' },
        take: 10
    });

    const consultationsDb = await prisma.consultation.findMany({
        where: {
            studentId,
            ...buildConsultationAccessWhere((req as any).user, 'counseling')
        },
        orderBy: { date: 'desc' },
        take: 10
    });

    const warningsDb = await prisma.riskSignal.findMany({
        where: { studentId },
        orderBy: { createdAt: 'desc' },
        take: 5
    });

    const safeContext = buildStudentAIContext({
        basicInfo: {
            id: studentRecord.id,
            grade: studentRecord.grade,
            class: studentRecord.class,
            warningLevel,
            medicalHistory: studentRecord.medicalHistory,
            suicideRisk: studentRecord.suicideRisk,
            lifeEvents: studentRecord.lifeEvents,
            issueSummary: studentRecord.issueSummary,
            supportMembers: studentRecord.supportMembers
        },
        psyTests: psyTestsDb,
        talkRecords: talkRecordsDb,
        consultations: consultationsDb,
        warnings: warningsDb
    }, {
        userRole,
        includeClass: false
    });

    const testsSummary = safeContext.psyTests.length > 0
        ? safeContext.psyTests.map((t, idx) => `${idx + 1}. 量表【${t.testName}】得分: ${t.score} (${t.level}), 建议摘要: ${t.suggestionSummary}`).join('\n')
        : '近期无量表记录';

    const talksSummary = safeContext.talkSummaries.length > 0
        ? safeContext.talkSummaries.map((t, idx) => `${idx + 1}. (${t.date}) 主题【${t.topic}】情绪表现: ${t.moodScore} 记录摘要: ${t.brief}`).join('\n')
        : '暂无班主任日常谈话记录';

    const consultsSummary = safeContext.consultationSummaries.length > 0
        ? safeContext.consultationSummaries.map((c, idx) => `${idx + 1}. (${c.date}) 类型【${c.type}】主题【${c.topic}】风险等级: ${c.riskLevel} 摘要: ${c.summary}`).join('\n')
        : (userRole === 'head_teacher' || userRole === 'homeroom_teacher' ? '按照权限隔离原则，心理辅导专项明细不向班主任工作流展示' : '暂无专项心理辅导记录');

    const riskSignalsSummary = (safeContext.riskSignalSummaries && safeContext.riskSignalSummaries.length > 0)
        ? safeContext.riskSignalSummaries.map((s, idx) => `${idx + 1}. [${s.createdAt}] 来源类别: ${s.sourceType}, 预警等级: ${s.warningLevel}级, 状态: ${s.status}, 优先级: ${s.priority}`).join('\n')
        : '暂无异常风险线索';

    const promptUserText = `
请作为学校心理健康教育与学生风险研判辅助系统，对学生代号【${safeContext.studentAlias}】(${safeContext.gradeStage} ${safeContext.gradeText}) 进行心理与行为风险研判辅助推演：
【1. 档案基础】
- 预警等级：${safeContext.warningLevel} 级
- 医疗与躯体表现：${safeContext.medicalSemantic}
- 支持系统：${safeContext.supportNetworkSemantic}
- 生活事件指征：${safeContext.lifeEventsSemantic}
- 危机指征评估：${safeContext.suicideRiskSemantic.semanticSummary}

【近期风险线索】
${riskSignalsSummary}

【2. 心理测评记录 (${safeContext.psyTests.length} 条)】
${testsSummary}

【3. 班主任谈心谈话 (${safeContext.talkSummaries.length} 条)】
${talksSummary}

【4. 专业心理辅导记录 (${safeContext.consultationSummaries.length} 条)】
${consultsSummary}

请严格输出且仅输出合法 JSON 格式，结构如下：
{
  "riskOverallLevel": "低风险" | "关注级 (三级)" | "预警级 (二级)" | "高危级 (一级)",
  "riskLevelBadge": "green" | "blue" | "orange" | "red",
  "overallSummary": "结合上述多源数据生成的200字以内综合全景研判推演...",
  "dimensions": {
    "emotionAndStress": {
      "title": "情绪与压力适应性",
      "score": 85,
      "level": "normal" | "attention" | "warning",
      "levelText": "调适良好" | "存在中度波动" | "压力过载/易波动",
      "description": "维度简析...",
      "evidence": ["事实依据1", "事实依据2"]
    },
    "interpersonalAndSupport": {
      "title": "人际交往与支持系统",
      "score": 75,
      "level": "normal" | "attention" | "warning",
      "levelText": "社会支持链完备" | "支持系统偏薄弱",
      "description": "维度简析...",
      "evidence": ["事实依据1", "事实依据2"]
    },
    "academicAndBehavior": {
      "title": "学习与日常行为表现",
      "score": 80,
      "level": "normal" | "attention" | "warning",
      "levelText": "作息行为规律" | "偶有注意力涣散",
      "description": "维度简析...",
      "evidence": ["事实依据1", "事实依据2"]
    },
    "crisisFactors": {
      "title": "危机特质与极端风险因子",
      "score": 90,
      "level": "normal" | "warning" | "high_risk",
      "levelText": "未见极端倾向" | "需重点排查" | "需严密防范",
      "description": "维度简析...",
      "evidence": ["事实依据1", "事实依据2"]
    }
  },
  "homeroomTeacherAdvice": {
    "dailyObservation": ["日常观察要点1", "日常观察要点2"],
    "conversationSkills": ["话术建议1", "话术建议2"],
    "familyCooperation": "家校协同策略..."
  },
  "psyTeacherAdvice": {
    "clinicalAssessment": "重点心理状态关注与研判分析...",
    "interventionPlan": ["干预路径规划1", "干预路径规划2"],
    "trackingFrequency": "每周1次" | "每两周1次" | "每月1次"
  }
}`;

    const requestId = `prof-${Date.now().toString(36)}`;
    let aiOutputText = '';

    try {
        const isStandardGeminiSdk = effectiveProvider === 'gemini' && (!effectiveBaseUrl || (!effectiveBaseUrl.includes('/openai') && effectiveBaseUrl.includes('generativelanguage.googleapis.com')));

        if (isStandardGeminiSdk) {
            const ai = new GoogleGenAI({ apiKey: effectiveKey });
            const response = await ai.models.generateContent({
                model: effectiveModel,
                contents: promptUserText,
            });
            aiOutputText = response.text || '';
        } else {
            const cleanBaseUrl = (effectiveBaseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
            const targetUrl = cleanBaseUrl.endsWith('/chat/completions') || cleanBaseUrl.endsWith('/completions')
                ? cleanBaseUrl
                : `${cleanBaseUrl}/chat/completions`;

            const resp = await fetch(targetUrl, {
                method: 'POST',
                redirect: 'error',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${effectiveKey}`
                },
                body: JSON.stringify({
                    model: effectiveModel,
                    messages: [
                        { role: 'system', content: '你是一位资深青少年心理健康教育专家与学校心理健康研判辅助系统。' },
                        { role: 'user', content: promptUserText }
                    ]
                })
            });

            if (!resp.ok) {
                console.error(JSON.stringify(safeFormatAIErrorLog(new Error(`Upstream HTTP ${resp.status}`), {
                    requestId,
                    provider: effectiveProvider,
                    model: effectiveModel,
                    endpoint: '/api/ai/analyze-student',
                    statusCode: resp.status
                })));
                return res.status(502).json({ error: 'AI_SERVICE_UNAVAILABLE', message: 'AI 研判辅助服务响应异常，请稍后重试', requestId });
            }

            const data = await resp.json();
            aiOutputText = data?.choices?.[0]?.message?.content || '';
        }

        let parsedReport: any = null;
        if (aiOutputText) {
            const jsonMatch = aiOutputText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                try { parsedReport = JSON.parse(jsonMatch[0]); } catch {}
            }
        }

        if (!parsedReport || !parsedReport.dimensions) {
            return res.status(502).json({ error: 'AI_RESPONSE_INVALID', message: 'AI 模型未能返回有效结构化画像报告', requestId });
        }

        parsedReport.disclaimer = UNIFIED_AI_DISCLAIMER;

        const latestTest = await prisma.testResult.findFirst({
            where: { studentId, isDeleted: false },
            orderBy: { updatedAt: 'desc' }
        });
        const latestConsult = await prisma.consultation.findFirst({
            where: { studentId, isDeleted: false },
            orderBy: { updatedAt: 'desc' }
        });
        const relatedMaxUpdated = Math.max(
            latestTest?.updatedAt?.getTime() || 0,
            latestConsult?.updatedAt?.getTime() || 0
        );
        const currentFingerprint = computeStudentProfileFingerprint({
            ...studentRecord,
            audienceScope
        }, relatedMaxUpdated);

        await prisma.aiAnalysisRecord.create({
            data: {
                studentId: studentRecord.id,
                testResultId: null,
                analysisType: 'STUDENT_PROFILE',
                audienceScope,
                provider: effectiveProvider,
                model: effectiveModel,
                promptVersion: 'v1.0',
                gatewayVersion: '3.3-FINAL-R2',
                sourceFingerprint: currentFingerprint,
                reportJson: JSON.stringify(parsedReport),
                generatedById: req.user?.id || null
            }
        });

        parsedReport = applyAIReportAudienceScope(parsedReport, audienceScope);
        parsedReport.studentId = studentRecord.id;
        parsedReport.studentName = studentRecord.name;
        parsedReport.gender = studentRecord.gender;
        parsedReport.grade = studentRecord.grade;
        parsedReport.className = studentRecord.class;
        parsedReport.generatedAt = new Date().toLocaleString('zh-CN', { hour12: false });

        return res.json({ success: true, ...parsedReport });
    } catch (err: any) {
        console.error(JSON.stringify(safeFormatAIErrorLog(err, {
            requestId,
            provider: effectiveProvider,
            model: effectiveModel,
            endpoint: '/api/ai/analyze-student'
        })));
        return res.status(502).json({ error: 'AI_SERVICE_UNAVAILABLE', message: 'AI 研判辅助服务异常，请稍后重试', requestId });
    }
}));

// ============================================================================
// PHASE 2: RISK CASE & INTERVENTION TASK MANAGEMENT MODULE
// ============================================================================

// Helper: Generate unique Case Number
function generateCaseNo(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `CASE-${y}${m}${d}-${rand}`;
}

// Helper: Generate unique Risk Signal Number
export function generateSignalNo(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `SIG-${y}${m}${d}-${rand}`;
}

// Default Task Templates by WarningLevel
export function getDefaultTaskTemplates(warningLevel: number) {
    const now = new Date();
    const addDays = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    if (warningLevel === 1) {
        return [
            {
                taskType: 'PSYCHOLOGICAL_COUNSELING',
                title: '【危机干预】专职心理教师紧急面谈与危象研判',
                description: '组织一对一专业心理危机干预，评估自杀自伤风险指征与现实诱因，建立危机防护契约。',
                priority: 'HIGH',
                dueDate: addDays(1)
            },
            {
                taskType: 'FAMILY_COMMUNICATION',
                title: '【家校协同】监护人家校紧急面谈与监护告知',
                description: '立即联络直系监护人到校，书面通报危机指征，签署家校协同监护安全告知书并落实24小时看护。',
                priority: 'HIGH',
                dueDate: addDays(1)
            },
            {
                taskType: 'HOMEROOM_OBSERVATION',
                title: '【网格化关怀】班主任与班级安全员在校重点关照',
                description: '全天候密切关注学生在校课堂出勤、就餐、午休及课间情绪波动，如有异常立即报告。',
                priority: 'HIGH',
                dueDate: addDays(3)
            },
            {
                taskType: 'MEDICAL_REFERRAL',
                title: '【医疗转介】评估专科医疗就诊/转介必要性',
                description: '对接校医室或建议家长陪同前往精神专科医院进行临床诊断与医学干预评估。',
                priority: 'MEDIUM',
                dueDate: addDays(2)
            },
            {
                taskType: 'REASSESSMENT',
                title: '【阶段复评】7日内阶段性危机风险等级复评',
                description: '专职心理教师联合班主任、德育干部开展首期危机风险评估复盘，决定后续干预策略。',
                priority: 'HIGH',
                dueDate: addDays(7)
            }
        ];
    } else if (warningLevel === 2) {
        return [
            {
                taskType: 'PSYCHOLOGICAL_COUNSELING',
                title: '【心理辅导】专职心理教师开展深度个案辅导',
                description: '针对情绪抑郁焦虑或适应不良开展认知重塑辅导，建立定期面谈机制。',
                priority: 'HIGH',
                dueDate: addDays(3)
            },
            {
                taskType: 'HOMEROOM_OBSERVATION',
                title: '【日常观察】班主任每周情绪行为与作息观察记录',
                description: '记录学生在班级的人际互动、作业完成及精神状态，周五前完成阶段反馈。',
                priority: 'MEDIUM',
                dueDate: addDays(7)
            },
            {
                taskType: 'FAMILY_COMMUNICATION',
                title: '【家校沟通】同步在校调适策略与家庭支持建议',
                description: '电话或面谈与家长沟通，指导家长营造温和包容的家庭氛围，避免过度学业施压。',
                priority: 'MEDIUM',
                dueDate: addDays(5)
            },
            {
                taskType: 'REASSESSMENT',
                title: '【双周复评】双周心理状态与干预成效复核',
                description: '跟进学生近期状态，研判是否具备降级或调整干预方案条件。',
                priority: 'MEDIUM',
                dueDate: addDays(14)
            }
        ];
    } else if (warningLevel === 3) {
        return [
            {
                taskType: 'HOMEROOM_OBSERVATION',
                title: '【日常谈心】班主任开展常规暖心谈心谈话',
                description: '倾听学生近期学习生活困扰，给予积极正面引导与同理心支持。',
                priority: 'MEDIUM',
                dueDate: addDays(7)
            },
            {
                taskType: 'FOLLOW_UP',
                title: '【重点关注】心理老师建立常态化观察清单',
                description: '在测评大盘与日常咨询排查中保持常态关注，必要时安排个体辅导。',
                priority: 'LOW',
                dueDate: addDays(14)
            },
            {
                taskType: 'REASSESSMENT',
                title: '【月度复查】月度成长适应与情绪弹性复评',
                description: '结合月考及班级表现开展月度心理健康复盘。',
                priority: 'LOW',
                dueDate: addDays(30)
            }
        ];
    } else {
        // 4级 或 其他
        return [
            {
                taskType: 'HOMEROOM_OBSERVATION',
                title: '【关怀观察】特殊时间节点（大考/换季）重点关照',
                description: '在期中/期末考试等应激节点留意心理状态，维持积极师生连接。',
                priority: 'LOW',
                dueDate: addDays(14)
            },
            {
                taskType: 'FOLLOW_UP',
                title: '【学期跟踪】学期常态化心理档案跟踪复盘',
                description: '定期查阅日常表现，保持长期关注档案完整性。',
                priority: 'LOW',
                dueDate: addDays(60)
            }
        ];
    }
}

// 1. GET /api/risk-case-stats - Real RBAC aggregated statistics
app.get('/api/risk-case-stats', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentWhere: any = { isDeleted: false };
    const userRole = req.user?.role;

    if (userRole === 'grade_director') {
        studentWhere.grade = req.user?.grade;
    } else if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        if (req.user?.grade) studentWhere.grade = req.user.grade;
        if (req.user?.class) studentWhere.class = req.user.class;
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // Active cases
    const activeCasesCount = await prisma.riskCase.count({
        where: {
            isDeleted: false,
            status: { not: 'CLOSED' },
            student: studentWhere
        }
    });

    // Today new cases
    const todayNewCasesCount = await prisma.riskCase.count({
        where: {
            isDeleted: false,
            createdAt: { gte: startOfToday, lte: endOfToday },
            student: studentWhere
        }
    });

    // Pending tasks
    const pendingTasksCount = await prisma.interventionTask.count({
        where: {
            isDeleted: false,
            status: { in: ['PENDING', 'IN_PROGRESS'] },
            student: studentWhere
        }
    });

    // Overdue tasks
    const overdueTasksCount = await prisma.interventionTask.count({
        where: {
            isDeleted: false,
            status: { in: ['PENDING', 'IN_PROGRESS'] },
            dueDate: { lt: now },
            student: studentWhere
        }
    });

    // Cases due for review today or overdue for review
    const todayReviewCasesCount = await prisma.riskCase.count({
        where: {
            isDeleted: false,
            status: { not: 'CLOSED' },
            nextReviewDate: { lte: endOfToday },
            student: studentWhere
        }
    });

    res.json({
        success: true,
        activeCasesCount,
        todayNewCasesCount,
        pendingTasksCount,
        overdueTasksCount,
        todayReviewCasesCount
    });
}));

// 2. GET /api/risk-cases - List cases with RBAC & filtering
app.get('/api/risk-cases', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const { status, warningLevel, grade, class: className, studentId, search, page = '1', pageSize = '50' } = req.query;
    const userRole = req.user?.role;

    const studentWhere: any = { isDeleted: false };
    if (userRole === 'grade_director') {
        studentWhere.grade = req.user?.grade;
    } else if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        if (req.user?.grade) studentWhere.grade = req.user.grade;
        if (req.user?.class) studentWhere.class = req.user.class;
    }

    if (grade && typeof grade === 'string' && grade !== 'all') {
        studentWhere.grade = grade;
    }
    if (className && typeof className === 'string' && className !== 'all') {
        studentWhere.class = className;
    }
    if (studentId) {
        studentWhere.id = Number(studentId);
    }
    if (search && typeof search === 'string' && search.trim()) {
        studentWhere.OR = [
            { name: { contains: search.trim() } },
            { studentNumber: { contains: search.trim() } }
        ];
    }

    const where: any = {
        isDeleted: false,
        student: studentWhere
    };

    if (status && typeof status === 'string' && status !== 'ALL') {
        where.status = status;
    }
    if (warningLevel !== undefined && warningLevel !== '' && warningLevel !== 'ALL') {
        where.warningLevel = Number(warningLevel);
    }

    const take = Number(pageSize) || 50;
    const skip = ((Number(page) || 1) - 1) * take;

    const [total, cases] = await Promise.all([
        prisma.riskCase.count({ where }),
        prisma.riskCase.findMany({
            where,
            orderBy: [{ warningLevel: 'asc' }, { createdAt: 'desc' }],
            skip,
            take,
            include: {
                student: {
                    select: {
                        id: true,
                        name: true,
                        studentNumber: true,
                        gender: true,
                        grade: true,
                        class: true,
                        warningLevel: true,
                        avatar: true,
                        photoUrl: true
                    }
                },
                responsibleUser: {
                    select: {
                        id: true,
                        name: true,
                        username: true,
                        role: true
                    }
                },
                tasks: {
                    where: { isDeleted: false },
                    select: {
                        id: true,
                        title: true,
                        taskType: true,
                        status: true,
                        priority: true,
                        dueDate: true,
                        completedAt: true,
                        description: true,
                        completionNote: true,
                        result: true,
                        assigneeId: true,
                        assignee: { select: { id: true, name: true, role: true } }
                    }
                },
                _count: {
                    select: {
                        tasks: true,
                        logs: true
                    }
                }
            }
        })
    ]);

    const now = new Date();
    const formattedCases = cases.map(c => {
        // Calculate task progress & overdue count
        const tasks = c.tasks || [];
        const totalTasks = tasks.length;
        const completedTasks = tasks.filter(t => t.status === 'COMPLETED').length;
        const overdueTasks = tasks.filter(t => t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && t.dueDate && new Date(t.dueDate) < now).length;
        const isReviewOverdue = Boolean(c.status !== 'CLOSED' && c.nextReviewDate && new Date(c.nextReviewDate) < now);

        // Sanitize for head teacher
        const isHeadTeacher = userRole === 'head_teacher' || userRole === 'homeroom_teacher';
        if (isHeadTeacher) {
            return {
                id: c.id,
                caseNo: c.caseNo,
                title: c.title,
                warningLevel: c.warningLevel,
                status: c.status,
                startDate: c.startDate,
                nextReviewDate: c.nextReviewDate,
                sharedWithHeadTeacher: c.sharedWithHeadTeacher,
                headTeacherAdvice: c.sharedWithHeadTeacher ? (c.headTeacherAdvice || null) : null,
                createdAt: c.createdAt,
                updatedAt: c.updatedAt,
                totalTasks,
                completedTasks,
                overdueTasks,
                isReviewOverdue,
                student: c.student ? {
                    id: c.student.id,
                    name: c.student.name,
                    studentNumber: c.student.studentNumber,
                    gender: c.student.gender,
                    grade: c.student.grade,
                    class: c.student.class,
                    avatar: c.student.avatar,
                    photoUrl: c.student.photoUrl,
                    warningLevel: c.student.warningLevel
                } : null,
                tasks: tasks.map(t => ({
                    id: t.id,
                    title: t.title,
                    taskType: t.taskType,
                    status: t.status,
                    priority: t.priority,
                    dueDate: t.dueDate,
                    completedAt: t.completedAt,
                    isOverdue: t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && t.dueDate && new Date(t.dueDate) < now,
                    description: t.description,
                    completionNote: t.completionNote,
                    result: t.result,
                    assigneeId: t.assigneeId,
                    assignee: t.assignee ? {
                        id: t.assignee.id,
                        name: t.assignee.name,
                        role: t.assignee.role
                    } : null
                })),
                responsibleUser: c.responsibleUser ? {
                    id: c.responsibleUser.id,
                    name: c.responsibleUser.name,
                    role: c.responsibleUser.role
                } : null,
                _count: c._count
            };
        }

        return {
            ...c,
            totalTasks,
            completedTasks,
            overdueTasks,
            isReviewOverdue,
            tasks: tasks.map(t => ({
                ...t,
                isOverdue: t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && t.dueDate && new Date(t.dueDate) < now
            }))
        };
    });

    res.json({
        success: true,
        total,
        page: Number(page) || 1,
        pageSize: take,
        cases: formattedCases
    });
}));

// 3. POST /api/risk-cases - Create a new RiskCase
app.post('/api/risk-cases', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任请使用【微上报】功能提交心理风险线索，正式案件需由心理教师或管理员研判创建' });
    }

    const {
        studentId,
        title,
        sourceType = 'MANUAL',
        sourceId,
        warningLevel,
        status = 'PENDING',
        riskSummary,
        triggerReason,
        responsibleUserId,
        sharedWithHeadTeacher = true,
        headTeacherAdvice,
        startDate,
        nextReviewDate,
        syncStudentWarningLevel = false,
        autoGenerateTasks = true
    } = req.body;

    if (!studentId || !title) {
        return res.status(400).json({ error: '学生ID与案件标题为必填项' });
    }

    // Strict Rule: warningLevel must be explicitly specified (1-4). Do NOT default to 3!
    if (warningLevel === undefined || warningLevel === null || warningLevel === '') {
        return res.status(400).json({ error: '必须明确指定案件风险等级 (1-4级)' });
    }
    const parsedWarningLevel = Number(warningLevel);
    if (isNaN(parsedWarningLevel) || parsedWarningLevel < 1 || parsedWarningLevel > 4) {
        return res.status(400).json({ error: '必须明确指定案件风险等级 (1-4级)' });
    }

    const targetStudent = await prisma.student.findUnique({ where: { id: Number(studentId) } });
    if (!targetStudent || targetStudent.isDeleted) {
        return res.status(404).json({ error: '目标学生不存在或已删除' });
    }

    // Unified RBAC: Reuse canAccessStudent() for all roles
    if (!canAccessStudent(req.user, targetStudent)) {
        return res.status(403).json({ error: '权限不足：无法为非负责范围的学生创建心理风险案件' });
    }

    // Downgrade Protection: If student currently has higher alert level (1 is highest, then 2, 3, 4),
    // cannot directly downgrade student.warningLevel via Case creation. Must go through formal review.
    if (syncStudentWarningLevel && targetStudent.warningLevel > 0 && targetStudent.warningLevel < parsedWarningLevel) {
        return res.status(400).json({
            error: `学生当前档案预警等级为更高级别(${targetStudent.warningLevel}级)，禁止在创建案件时直接联动降级。如需降级，请通过个案复评流程(reviewResult = 'DOWNGRADE')并由专职心理老师确认。`
        });
    }

    const caseNo = generateCaseNo();

    const createdCase = await prisma.$transaction(async (tx) => {
        const newCase = await tx.riskCase.create({
            data: {
                caseNo,
                studentId: targetStudent.id,
                title: String(title).trim(),
                sourceType: String(sourceType),
                sourceId: sourceId ? Number(sourceId) : null,
                warningLevel: parsedWarningLevel,
                status: String(status || 'PENDING'),
                riskSummary: riskSummary ? String(riskSummary) : null,
                triggerReason: triggerReason ? String(triggerReason) : null,
                responsibleUserId: responsibleUserId ? Number(responsibleUserId) : (req.user?.id || null),
                sharedWithHeadTeacher: Boolean(sharedWithHeadTeacher),
                headTeacherAdvice: headTeacherAdvice ? String(headTeacherAdvice) : null,
                startDate: startDate ? parseBusinessDate(startDate) : new Date(),
                nextReviewDate: nextReviewDate ? parseBusinessDate(nextReviewDate) : null,
                createdBy: req.user?.id || 1
            }
        });

        // Generate initial CaseLog
        await tx.caseLog.create({
            data: {
                caseId: newCase.id,
                studentId: targetStudent.id,
                operatorId: req.user?.id || 1,
                actionType: 'CREATE_CASE',
                content: `创建心理风险案件【${newCase.title}】(编号: ${newCase.caseNo})，初始风险等级设定为 ${parsedWarningLevel} 级，来源: ${sourceType}`,
                newStatus: newCase.status,
                newWarningLevel: parsedWarningLevel
            }
        });

        // Optionally seed default intervention tasks
        if (autoGenerateTasks) {
            const templates = getDefaultTaskTemplates(parsedWarningLevel);
            for (const tpl of templates) {
                await tx.interventionTask.create({
                    data: {
                        caseId: newCase.id,
                        studentId: targetStudent.id,
                        taskType: tpl.taskType,
                        title: tpl.title,
                        description: tpl.description,
                        priority: tpl.priority,
                        dueDate: tpl.dueDate,
                        assigneeId: responsibleUserId ? Number(responsibleUserId) : (req.user?.id || null),
                        createdBy: req.user?.id || 1,
                        status: 'PENDING'
                    }
                });
            }
        }

        const fullCase = await tx.riskCase.findUnique({
            where: { id: newCase.id },
            include: {
                tasks: { where: { isDeleted: false } },
                responsibleUser: { select: { id: true, name: true, role: true } }
            }
        });

        return fullCase || newCase;
    });

    // 统一服务：若明确要求联动同步学生档案预警等级，必须由专职心理教师/管理员调用统一服务，严禁直接 update
    const canModifyRiskLevel = isFullBusinessRole(req.user) || req.user?.role === 'psychology_teacher';
    let warningLevelSync: { success: boolean; warningLevel?: number; error?: string } | undefined = undefined;

    if (syncStudentWarningLevel) {
        if (!canModifyRiskLevel) {
            warningLevelSync = {
                success: false,
                error: '权限不足：只有专职心理教师或管理员可以同步修改学生预警等级'
            };
        } else if (targetStudent.warningLevel !== parsedWarningLevel) {
            try {
                await changeOfficialStudentWarningLevel({
                    studentId: targetStudent.id,
                    fromLevel: targetStudent.warningLevel,
                    toLevel: parsedWarningLevel,
                    reason: `由心理风险个案 [${createdCase.caseNo}] 评估确认立案同步调整预警等级`,
                    sourceType: 'MANUAL',
                    sourceId: null,
                    operatorId: req.user?.id || 1,
                    approvedBy: null
                });
                warningLevelSync = {
                    success: true,
                    warningLevel: parsedWarningLevel
                };
            } catch (syncErr: any) {
                warningLevelSync = {
                    success: false,
                    error: syncErr?.message || '同步预警等级失败'
                };
            }
        } else {
            warningLevelSync = {
                success: true,
                warningLevel: targetStudent.warningLevel
            };
        }
    }

    // Record Security AuditLog
    await logAction(
        req.user!.id,
        'CREATE_RISK_CASE',
        'risk_case',
        createdCase.id,
        `创建心理风险案件 ${createdCase.caseNo} (${createdCase.title})，对应学生: ${targetStudent.name} (${targetStudent.grade} ${targetStudent.class})，预警等级: ${parsedWarningLevel}级${warningLevelSync?.success ? '，并同步更新学生档案预警等级' : ''}`,
        req.ip
    );

    res.status(201).json({
        success: true,
        message: warningLevelSync && !warningLevelSync.success
            ? `心理风险个案创建成功，但学生预警等级同步失败: ${warningLevelSync.error}`
            : `心理风险个案 ${createdCase.caseNo} 创建成功${warningLevelSync?.success ? '，学生档案预警等级已同步更新' : ''}`,
        case: createdCase,
        warningLevelSync
    });
}));

// 4. GET /api/risk-cases/:id - Get Case Detail
app.get('/api/risk-cases/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const caseId = Number(req.params.id);
    const userRole = req.user?.role;

    const riskCase = await prisma.riskCase.findUnique({
        where: { id: caseId },
        include: {
            student: true,
            responsibleUser: {
                select: {
                    id: true,
                    name: true,
                    username: true,
                    role: true,
                    avatar: true
                }
            },
            tasks: {
                where: { isDeleted: false },
                orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
                include: {
                    assignee: {
                        select: {
                            id: true,
                            name: true,
                            role: true,
                            username: true
                        }
                    }
                }
            },
            logs: {
                orderBy: { createdAt: 'desc' },
                include: {
                    operator: {
                        select: {
                            id: true,
                            name: true,
                            role: true
                        }
                    }
                }
            }
        }
    });

    if (!riskCase || riskCase.isDeleted) {
        return res.status(404).json({ error: '风险案件不存在或已被删除' });
    }

    const student = riskCase.student;
    // Unified RBAC Check via canAccessStudent
    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生的心理风险案件' });
    }

    // Role-based Masking & Whitelisting
    const isHeadTeacher = userRole === 'head_teacher' || userRole === 'homeroom_teacher';
    const isGradeDirector = userRole === 'grade_director';
    const now = new Date();

    // 1. Student Sanitization
    let sanitizedStudent: any = student;
    if (isHeadTeacher) {
        // 严格白名单：只保留基础学籍身份信息，严禁泄漏医疗、精神疾病、危机自评等
        sanitizedStudent = {
            id: student.id,
            name: student.name,
            studentNumber: student.studentNumber,
            gender: student.gender,
            grade: student.grade,
            class: student.class,
            avatar: student.avatar,
            photoUrl: student.photoUrl,
            warningLevel: student.warningLevel
        };
    } else if (isGradeDirector) {
        // 年级组长：排除纯医疗隐私与自杀原文细节
        sanitizedStudent = {
            ...student,
            medicalHistory: null,
            psychiatricHistory: null,
            familyPsychiatricHistory: null,
            suicideRisk: null
        };
    }

    // 2. Tasks Sanitization
    const rawTasks = riskCase.tasks || [];
    let sanitizedTasks: any[] = [];
    if (isHeadTeacher) {
        // 允许展示的共享任务：任务标题、任务类型、任务状态、优先级、截止日期、完成状态、允许共享的 completionNote/result
        sanitizedTasks = rawTasks.map(t => {
            const isOverdue = Boolean(t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && t.dueDate && new Date(t.dueDate) < now);
            return {
                id: t.id,
                title: t.title,
                taskType: t.taskType,
                status: t.status,
                priority: t.priority,
                dueDate: t.dueDate,
                completedAt: t.completedAt,
                isOverdue,
                description: t.description,
                completionNote: t.completionNote,
                result: t.result,
                assigneeId: t.assigneeId,
                assignee: t.assignee ? {
                    id: t.assignee.id,
                    name: t.assignee.name,
                    role: t.assignee.role
                } : null
            };
        });
    } else {
        sanitizedTasks = rawTasks.map(t => ({
            ...t,
            isOverdue: Boolean(t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && t.dueDate && new Date(t.dueDate) < now)
        }));
    }

    // 3. CaseLog Sanitization
    // 对班主任角色：只允许返回与班主任工作直接相关的动作 (CREATE_TASK, COMPLETE_TASK, COMMUNICATION)
    // 禁止返回：CHANGE_LEVEL, REVIEW, 内部研判记录, 危机评估记录。如果无法安全区分某一日志：宁可不返回。
    const rawLogs = riskCase.logs || [];
    let sanitizedLogs: any[] = [];
    if (isHeadTeacher) {
        const allowedHeadTeacherActions = ['CREATE_TASK', 'COMPLETE_TASK', 'COMMUNICATION'];
        sanitizedLogs = rawLogs
            .filter((l: any) => allowedHeadTeacherActions.includes(l.actionType))
            .map((l: any) => ({
                id: l.id,
                caseId: l.caseId,
                actionType: l.actionType,
                content: l.content,
                createdAt: l.createdAt,
                operator: l.operator ? {
                    id: l.operator.id,
                    name: l.operator.name,
                    role: l.operator.role
                } : null
            }));
    } else if (isGradeDirector) {
        // 年级组长仅返回管理需要的信息，不返回专业心理咨询原文
        sanitizedLogs = rawLogs.map((l: any) => {
            let safeContent = l.content;
            if (l.actionType === 'REVIEW' && safeContent && safeContent.includes('咨询记录')) {
                safeContent = safeContent.replace(/\[咨询记录详见.*?\]/g, '').trim();
            }
            return {
                id: l.id,
                caseId: l.caseId,
                actionType: l.actionType,
                content: safeContent,
                oldStatus: l.oldStatus,
                newStatus: l.newStatus,
                oldWarningLevel: l.oldWarningLevel,
                newWarningLevel: l.newWarningLevel,
                createdAt: l.createdAt,
                operator: l.operator ? {
                    id: l.operator.id,
                    name: l.operator.name,
                    role: l.operator.role
                } : null
            };
        });
    } else {
        sanitizedLogs = rawLogs;
    }

    // 4. Response Case Object
    let responseCase: any;
    if (isHeadTeacher) {
        // 班主任白名单：
        // id, caseNo, title, warningLevel, status, startDate, nextReviewDate, sharedWithHeadTeacher, headTeacherAdvice, createdAt, updatedAt
        // 禁止向班主任返回：riskSummary, triggerReason, closedReason, 内部评估信息, 内部心理分析, 专业咨询内容, 医疗信息, 精神疾病史, 自伤/自杀风险原文
        // 如果 sharedWithHeadTeacher = false：headTeacherAdvice 也不要返回 (设为 null)
        responseCase = {
            id: riskCase.id,
            caseNo: riskCase.caseNo,
            title: riskCase.title,
            warningLevel: riskCase.warningLevel,
            status: riskCase.status,
            startDate: riskCase.startDate,
            nextReviewDate: riskCase.nextReviewDate,
            sharedWithHeadTeacher: riskCase.sharedWithHeadTeacher,
            headTeacherAdvice: riskCase.sharedWithHeadTeacher ? (riskCase.headTeacherAdvice || null) : null,
            createdAt: riskCase.createdAt,
            updatedAt: riskCase.updatedAt,
            student: sanitizedStudent,
            tasks: sanitizedTasks,
            logs: sanitizedLogs,
            responsibleUser: riskCase.responsibleUser ? {
                id: riskCase.responsibleUser.id,
                name: riskCase.responsibleUser.name,
                role: riskCase.responsibleUser.role
            } : null
        };
    } else {
        responseCase = {
            ...riskCase,
            student: sanitizedStudent,
            tasks: sanitizedTasks,
            logs: sanitizedLogs
        };
    }

    res.json({
        success: true,
        case: responseCase
    });
}));

// 5. PUT /api/risk-cases/:id - Update Case Basic Details / Assignee
app.put('/api/risk-cases/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const caseId = Number(req.params.id);
    const userRole = req.user?.role;

    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任不可修改案件核心属性' });
    }

    const existingCase = await prisma.riskCase.findUnique({
        where: { id: caseId },
        include: { student: true, responsibleUser: true }
    });

    if (!existingCase || existingCase.isDeleted) {
        return res.status(404).json({ error: '风险案件不存在' });
    }

    if (!canAccessStudent(req.user, existingCase.student)) {
        return res.status(403).json({ error: '权限不足：无法修改非管辖范围学生的心理风险案件' });
    }

    if (existingCase.status === 'CLOSED') {
        return res.status(400).json({ error: '已结案的心理风险案件不可直接修改，如遇复发风险请创建新案件' });
    }

    const {
        title,
        riskSummary,
        triggerReason,
        responsibleUserId,
        sharedWithHeadTeacher,
        headTeacherAdvice,
        nextReviewDate
    } = req.body;

    const updateData: any = {};
    const logChanges: string[] = [];

    if (title && title !== existingCase.title) {
        updateData.title = String(title).trim();
        logChanges.push(`修改案件标题为【${title}】`);
    }
    if (riskSummary !== undefined) updateData.riskSummary = riskSummary;
    if (triggerReason !== undefined) updateData.triggerReason = triggerReason;
    if (sharedWithHeadTeacher !== undefined) updateData.sharedWithHeadTeacher = Boolean(sharedWithHeadTeacher);
    if (headTeacherAdvice !== undefined) updateData.headTeacherAdvice = headTeacherAdvice;
    if (nextReviewDate !== undefined) {
        updateData.nextReviewDate = nextReviewDate ? parseBusinessDate(nextReviewDate) : null;
        logChanges.push(`设定下一次复评时间为: ${nextReviewDate || '未指定'}`);
    }

    let isAssigneeChanged = false;
    if (responsibleUserId !== undefined && Number(responsibleUserId) !== existingCase.responsibleUserId) {
        updateData.responsibleUserId = responsibleUserId ? Number(responsibleUserId) : null;
        isAssigneeChanged = true;
        const newAssignee = responsibleUserId ? await prisma.user.findUnique({ where: { id: Number(responsibleUserId) } }) : null;
        logChanges.push(`调整主责任人为: ${newAssignee ? newAssignee.name : '未指定'}`);
    }

    const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.riskCase.update({
            where: { id: caseId },
            data: updateData
        });

        if (logChanges.length > 0) {
            await tx.caseLog.create({
                data: {
                    caseId: c.id,
                    studentId: existingCase.studentId,
                    operatorId: req.user?.id || 1,
                    actionType: isAssigneeChanged ? 'ASSIGN_CASE' : 'COMMUNICATION',
                    content: logChanges.join('；')
                }
            });
        }
        return c;
    });

    await logAction(
        req.user!.id,
        isAssigneeChanged ? 'ASSIGN_RISK_CASE' : 'UPDATE_RISK_CASE',
        'risk_case',
        updated.id,
        `更新了风险案件 ${existingCase.caseNo}: ${logChanges.join('；') || '更新案件信息'}`,
        req.ip
    );

    res.json({ success: true, message: '案件更新成功', case: updated });
}));

// 6. POST & PUT /api/risk-cases/:id/status - Status State Machine Transition
const handleCaseStatusTransition = asyncHandler(async (req: Request, res: Response) => {
    const caseId = Number(req.params.id);
    const userRole = req.user?.role;

    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任无权流转案件状态' });
    }

    const existingCase = await prisma.riskCase.findUnique({
        where: { id: caseId },
        include: { student: true }
    });
    if (!existingCase || existingCase.isDeleted) {
        return res.status(404).json({ error: '风险案件不存在' });
    }

    if (!canAccessStudent(req.user, existingCase.student)) {
        return res.status(403).json({ error: '权限不足：无法流转非管辖范围学生的案件状态' });
    }

    const rawTarget = req.body.targetStatus || req.body.status;
    if (!rawTarget) {
        return res.status(400).json({ error: '目标流转状态为必填项' });
    }
    const targetStatus = String(rawTarget).trim().toUpperCase();
    const reason = req.body.reason || req.body.closedReason || '';

    const oldStatus = existingCase.status;

    // Strict Rule: CLOSED cases cannot be reopened!
    if (oldStatus === 'CLOSED') {
        return res.status(400).json({ error: '已结案(CLOSED)的案件禁止重新流转。如学生再次出现心理风险，请创建新的风险案件。' });
    }

    // Strict State Machine Transitions
    const validTransitions: Record<string, string[]> = {
        PENDING: ['ASSESSING'],
        ASSESSING: ['INTERVENING'],
        INTERVENING: ['REVIEWING', 'ASSESSING'],
        REVIEWING: ['RESOLVED', 'INTERVENING'],
        RESOLVED: ['CLOSED', 'INTERVENING'],
        CLOSED: []
    };

    if (!validTransitions[oldStatus]?.includes(targetStatus)) {
        return res.status(400).json({ error: `非法状态流转：当前处于【${oldStatus}】阶段，无法直接流转至【${targetStatus}】` });
    }

    const updateData: any = { status: targetStatus };
    if (targetStatus === 'CLOSED') {
        updateData.closedDate = new Date();
        updateData.closedReason = reason || '案件干预达成目标，正常结案留档';
    }

    const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.riskCase.update({
            where: { id: caseId },
            data: updateData
        });

        await tx.caseLog.create({
            data: {
                caseId: c.id,
                studentId: existingCase.studentId,
                operatorId: req.user?.id || 1,
                actionType: 'CHANGE_STATUS',
                content: `案件状态由【${oldStatus}】变更为【${targetStatus}】${reason ? `，说明：${reason}` : ''}`,
                oldStatus,
                newStatus: targetStatus
            }
        });

        return c;
    });

    await logAction(
        req.user!.id,
        targetStatus === 'CLOSED' ? 'CLOSE_RISK_CASE' : 'UPDATE_RISK_CASE',
        'risk_case',
        updated.id,
        `案件 ${existingCase.caseNo} 状态由 ${oldStatus} 变更为 ${targetStatus}`,
        req.ip
    );

    res.json({ success: true, message: '状态流转成功', case: updated });
});
app.post('/api/risk-cases/:id/status', authMiddleware, handleCaseStatusTransition);
app.put('/api/risk-cases/:id/status', authMiddleware, handleCaseStatusTransition);

// 7. POST & PUT /api/risk-cases/:id/level - Change Case Risk Warning Level
const handleCaseLevelChange = asyncHandler(async (req: Request, res: Response) => {
    const caseId = Number(req.params.id);
    const userRole = req.user?.role;

    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任无权修改风险预警等级' });
    }

    const existingCase = await prisma.riskCase.findUnique({
        where: { id: caseId },
        include: { student: true }
    });

    if (!existingCase || existingCase.isDeleted) {
        return res.status(404).json({ error: '风险案件不存在' });
    }

    if (!canAccessStudent(req.user, existingCase.student)) {
        return res.status(403).json({ error: '权限不足：无法修改非管辖范围学生的心理风险等级' });
    }

    if (existingCase.status === 'CLOSED') {
        return res.status(400).json({ error: '已结案案件无法修改等级' });
    }

    const rawLevel = req.body.newWarningLevel !== undefined ? req.body.newWarningLevel : req.body.warningLevel;
    const { reason, syncStudentWarningLevel = false } = req.body;
    const parsedLevel = Number(rawLevel);

    if (isNaN(parsedLevel) || parsedLevel < 1 || parsedLevel > 4) {
        return res.status(400).json({ error: '案件风险等级必须在 1 到 4 级之间' });
    }

    const oldLevel = existingCase.warningLevel;
    const student = existingCase.student;

    // Downgrade Protection: If student alert is higher (lower number), direct level adjustment cannot downgrade student
    if (syncStudentWarningLevel && student.warningLevel > 0 && student.warningLevel < parsedLevel) {
        return res.status(400).json({
            error: `学生当前档案预警等级为更高级别(${student.warningLevel}级)，直接调整等级接口禁止联动降级。降级请通过复评流程(reviewResult = 'DOWNGRADE')并由专职心理老师确认。`
        });
    }

    const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.riskCase.update({
            where: { id: caseId },
            data: { warningLevel: parsedLevel }
        });

        await tx.caseLog.create({
            data: {
                caseId: c.id,
                studentId: existingCase.studentId,
                operatorId: req.user?.id || 1,
                actionType: 'CHANGE_LEVEL',
                content: `调整案件风险等级由 ${oldLevel}级 调整为 ${parsedLevel}级${reason ? `，理由：${reason}` : ''}`,
                oldWarningLevel: oldLevel,
                newWarningLevel: parsedLevel
            }
        });

        return c;
    });

    // 统一服务：若明确要求联动同步学生档案预警等级，必须由专职心理教师/管理员调用统一服务，严禁直接 update
    const canModifyRiskLevel = isFullBusinessRole(req.user) || req.user?.role === 'psychology_teacher';
    let warningLevelSync: { success: boolean; warningLevel?: number; error?: string } | undefined = undefined;

    if (syncStudentWarningLevel) {
        if (!canModifyRiskLevel) {
            warningLevelSync = {
                success: false,
                error: '权限不足：只有专职心理教师或管理员可以联动更新学生档案等级'
            };
        } else if (student.warningLevel !== parsedLevel) {
            try {
                await changeOfficialStudentWarningLevel({
                    studentId: student.id,
                    fromLevel: student.warningLevel,
                    toLevel: parsedLevel,
                    reason: `由个案 [${existingCase.caseNo}] 等级调整联动更新：${reason || '专职评估调整'}`,
                    sourceType: 'MANUAL',
                    sourceId: null,
                    operatorId: req.user?.id || 1,
                    approvedBy: null
                });
                warningLevelSync = {
                    success: true,
                    warningLevel: parsedLevel
                };
            } catch (syncErr: any) {
                warningLevelSync = {
                    success: false,
                    error: syncErr?.message || '联动更新学生档案等级失败'
                };
            }
        } else {
            warningLevelSync = {
                success: true,
                warningLevel: student.warningLevel
            };
        }
    }

    await logAction(
        req.user!.id,
        'CHANGE_CASE_LEVEL',
        'risk_case',
        updated.id,
        `调整风险案件 ${existingCase.caseNo} 等级由 ${oldLevel}级 调整为 ${parsedLevel}级${warningLevelSync?.success ? '，并联动更新学生档案等级' : ''}`,
        req.ip
    );

    res.json({
        success: true,
        message: warningLevelSync && !warningLevelSync.success
            ? `案件等级已调整为 ${parsedLevel}级，但学生档案等级同步失败: ${warningLevelSync.error}`
            : `案件等级已调整为 ${parsedLevel}级${warningLevelSync?.success ? '，学生档案等级已联动更新' : ''}`,
        case: updated,
        warningLevelSync
    });
});
app.post('/api/risk-cases/:id/level', authMiddleware, handleCaseLevelChange);
app.put('/api/risk-cases/:id/level', authMiddleware, handleCaseLevelChange);

// 8. POST /api/risk-cases/:id/review - Review & Reassessment
app.post('/api/risk-cases/:id/review', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const caseId = Number(req.params.id);
    const userRole = req.user?.role;

    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任无权进行正式案件复评' });
    }

    const existingCase = await prisma.riskCase.findUnique({
        where: { id: caseId },
        include: { student: true }
    });

    if (!existingCase || existingCase.isDeleted) {
        return res.status(404).json({ error: '风险案件不存在' });
    }

    if (!canAccessStudent(req.user, existingCase.student)) {
        return res.status(403).json({ error: '权限不足：无法复评非管辖范围学生的心理风险案件' });
    }

    if (existingCase.status === 'CLOSED') {
        return res.status(400).json({ error: '已结案案件无法进行复评' });
    }

    const {
        reviewResult: rawReviewResult,
        decision,
        reviewNotes: rawReviewNotes,
        detailedNotes,
        reassessmentNotes,
        reassessmentScore,
        newWarningLevel,
        nextReviewDate,
        syncStudentWarningLevel = false
    } = req.body;

    const reviewNotes = rawReviewNotes || detailedNotes || reassessmentNotes || req.body.reason || (reassessmentScore ? `复评量表得分: ${reassessmentScore}` : '阶段常规复评');
    let reviewResult = rawReviewResult || decision ? String(rawReviewResult || decision).trim().toUpperCase() : '';
    if (reviewResult === 'DOWNGRADED') reviewResult = 'DOWNGRADE';
    if (reviewResult === 'UPGRADED') reviewResult = 'UPGRADE';
    if (reviewResult === 'STAGE_REVIEW') reviewResult = 'CONTINUE';

    if (!reviewResult || !reviewNotes) {
        return res.status(400).json({ error: '复评结论与复评评估记录为必填项' });
    }

    const oldLevel = existingCase.warningLevel;
    const oldStatus = existingCase.status;
    let targetStatus = existingCase.status;
    let targetLevel = existingCase.warningLevel;
    let closedDate: Date | null = null;
    let closedReason: string | null = null;

    if (reviewResult === 'UPGRADE' || reviewResult === 'DOWNGRADE') {
        if (newWarningLevel !== undefined && newWarningLevel !== null && newWarningLevel !== '') {
            const parsedLvl = Number(newWarningLevel);
            if (parsedLvl >= 1 && parsedLvl <= 4) {
                targetLevel = parsedLvl;
            }
        }
        targetStatus = 'INTERVENING';
    } else if (reviewResult === 'RESOLVED') {
        targetStatus = 'RESOLVED';
    } else if (reviewResult === 'CLOSE') {
        targetStatus = 'CLOSED';
        closedDate = new Date();
        closedReason = reviewNotes;
    } else {
        // CONTINUE
        targetStatus = 'INTERVENING';
    }

    const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.riskCase.update({
            where: { id: caseId },
            data: {
                status: targetStatus,
                warningLevel: targetLevel,
                nextReviewDate: nextReviewDate ? parseBusinessDate(nextReviewDate) : null,
                closedDate: closedDate || undefined,
                closedReason: closedReason || undefined
            }
        });

        // Add comprehensive review log
        const reviewLog = await tx.caseLog.create({
            data: {
                caseId: c.id,
                studentId: existingCase.studentId,
                operatorId: req.user?.id || 1,
                actionType: 'REVIEW',
                content: `【复评记录】复评结论: ${reviewResult}。评估记录: ${reviewNotes}${nextReviewDate ? `，下次复评: ${nextReviewDate}` : ''}`,
                oldStatus,
                newStatus: targetStatus,
                oldWarningLevel: oldLevel,
                newWarningLevel: targetLevel
            }
        });

        return { c, reviewLogId: reviewLog.id };
    });

    // 统一服务：若明确要求联动同步学生档案预警等级，必须由专职心理教师/管理员调用统一服务，并将该 CaseLog REVIEW 作为 source evidence！
    const canModifyRiskLevel = isFullBusinessRole(req.user) || req.user?.role === 'psychology_teacher';
    let warningLevelSync: { success: boolean; warningLevel?: number; error?: string } | undefined = undefined;

    if (syncStudentWarningLevel) {
        if (!canModifyRiskLevel) {
            warningLevelSync = {
                success: false,
                error: '权限不足：只有专职心理教师或管理员可以同步修改学生预警等级'
            };
        } else if (existingCase.student.warningLevel !== targetLevel) {
            try {
                await changeOfficialStudentWarningLevel({
                    studentId: existingCase.student.id,
                    fromLevel: existingCase.student.warningLevel,
                    toLevel: targetLevel,
                    reason: reviewNotes || `个案 [${existingCase.caseNo}] 复评结论: ${reviewResult}`,
                    sourceType: 'REVIEW',
                    sourceId: String(updated.reviewLogId),
                    operatorId: req.user?.id || 1,
                    approvedBy: null
                });
                warningLevelSync = {
                    success: true,
                    warningLevel: targetLevel
                };
            } catch (syncErr: any) {
                warningLevelSync = {
                    success: false,
                    error: syncErr?.message || '复评联动修改学生预警等级失败'
                };
            }
        } else {
            warningLevelSync = {
                success: true,
                warningLevel: existingCase.student.warningLevel
            };
        }
    }

    await logAction(
        req.user!.id,
        'UPDATE_RISK_CASE',
        'risk_case',
        updated.c.id,
        `对案件 ${existingCase.caseNo} 进行复评，结论: ${reviewResult}，当前状态: ${targetStatus}，等级: ${targetLevel}级`,
        req.ip
    );

    res.json({
        success: true,
        message: warningLevelSync && !warningLevelSync.success
            ? `案件复评已记录，但学生档案预警等级同步失败: ${warningLevelSync.error}`
            : `案件复评成功${warningLevelSync?.success ? '，学生档案预警等级已同步更新' : ''}`,
        case: updated.c,
        warningLevelSync
    });
}));

// 9. POST /api/risk-cases/:id/close - Close Case
app.post('/api/risk-cases/:id/close', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const caseId = Number(req.params.id);
    const userRole = req.user?.role;

    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任无权执行结案操作' });
    }

    const existingCase = await prisma.riskCase.findUnique({
        where: { id: caseId },
        include: { student: true }
    });
    if (!existingCase || existingCase.isDeleted) {
        return res.status(404).json({ error: '风险案件不存在' });
    }

    if (!canAccessStudent(req.user, existingCase.student)) {
        return res.status(403).json({ error: '权限不足：无法结案非管辖范围学生的心理风险案件' });
    }

    if (existingCase.status === 'CLOSED') {
        return res.status(400).json({ error: '该案件已处于结案状态' });
    }

    const { closedReason, closingSummary, closureOutcome, closureNotes } = req.body;
    const finalReason = closedReason ? String(closedReason).trim() : String(closingSummary || closureOutcome || closureNotes || '干预达成预期目标，予以正常结案留档').trim();

    const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.riskCase.update({
            where: { id: caseId },
            data: {
                status: 'CLOSED',
                closedDate: new Date(),
                closedReason: finalReason
            }
        });

        await tx.caseLog.create({
            data: {
                caseId: c.id,
                studentId: existingCase.studentId,
                operatorId: req.user?.id || 1,
                actionType: 'CLOSE_CASE',
                content: `【案件结案】心理风险案件结案留档。结案理由: ${finalReason}`,
                oldStatus: existingCase.status,
                newStatus: 'CLOSED'
            }
        });

        return c;
    });

    await logAction(
        req.user!.id,
        'CLOSE_RISK_CASE',
        'risk_case',
        updated.id,
        `结案心理风险案件 ${existingCase.caseNo}，结案原因: ${finalReason}`,
        req.ip
    );

    res.json({ success: true, message: '案件结案成功', case: updated });
}));

// 10. GET /api/risk-cases/:id/tasks - List tasks for a case
app.get('/api/risk-cases/:id/tasks', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const caseId = Number(req.params.id);

    const existingCase = await prisma.riskCase.findUnique({
        where: { id: caseId },
        include: { student: true }
    });
    if (!existingCase || existingCase.isDeleted) {
        return res.status(404).json({ error: '风险案件不存在' });
    }

    if (!canAccessStudent(req.user, existingCase.student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围案件的任务列表' });
    }

    const tasks = await prisma.interventionTask.findMany({
        where: { caseId, isDeleted: false },
        orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
        include: {
            assignee: { select: { id: true, name: true, role: true, username: true } }
        }
    });

    const now = new Date();
    const userRole = req.user?.role;
    const isHeadTeacher = userRole === 'head_teacher' || userRole === 'homeroom_teacher';

    const formatted = tasks.map(t => {
        const isOverdue = Boolean(t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && t.dueDate && new Date(t.dueDate) < now);
        if (isHeadTeacher) {
            return {
                id: t.id,
                title: t.title,
                taskType: t.taskType,
                status: t.status,
                priority: t.priority,
                dueDate: t.dueDate,
                completedAt: t.completedAt,
                isOverdue,
                description: t.description,
                completionNote: t.completionNote,
                result: t.result,
                assigneeId: t.assigneeId,
                assignee: t.assignee ? {
                    id: t.assignee.id,
                    name: t.assignee.name,
                    role: t.assignee.role
                } : null
            };
        }
        return {
            ...t,
            isOverdue
        };
    });

    res.json({ success: true, tasks: formatted });
}));

// 11. POST /api/risk-cases/:id/tasks - Create task under a case
app.post('/api/risk-cases/:id/tasks', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const caseId = Number(req.params.id);
    const userRole = req.user?.role;

    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任无法直接下发干预任务' });
    }

    const existingCase = await prisma.riskCase.findUnique({
        where: { id: caseId },
        include: { student: true }
    });
    if (!existingCase || existingCase.isDeleted) {
        return res.status(404).json({ error: '风险案件不存在' });
    }

    if (!canAccessStudent(req.user, existingCase.student)) {
        return res.status(403).json({ error: '权限不足：无法为非管辖范围案件新增任务' });
    }

    if (existingCase.status === 'CLOSED') {
        return res.status(400).json({ error: '已结案的案件不可新增干预任务' });
    }

    const rawType = req.body.taskType || req.body.category || 'HOMEROOM_OBSERVATION';
    const { title, description, assigneeId, priority = 'MEDIUM', dueDate } = req.body;
    if (!title) {
        return res.status(400).json({ error: '任务标题为必填项' });
    }

    const newTask = await prisma.$transaction(async (tx) => {
        const t = await tx.interventionTask.create({
            data: {
                caseId,
                studentId: existingCase.studentId,
                taskType: String(rawType),
                title: String(title).trim(),
                description: description ? String(description).trim() : null,
                assigneeId: assigneeId ? Number(assigneeId) : (req.user?.id || null),
                createdBy: req.user?.id || 1,
                priority: String(priority || 'MEDIUM'),
                dueDate: dueDate ? parseBusinessDate(dueDate) : null,
                status: 'PENDING'
            }
        });

        await tx.caseLog.create({
            data: {
                caseId,
                studentId: existingCase.studentId,
                operatorId: req.user?.id || 1,
                actionType: 'CREATE_TASK',
                content: `创建干预任务【${t.title}】(类型: ${t.taskType}, 优先级: ${t.priority}${dueDate ? `, 截止: ${dueDate}` : ''})`
            }
        });

        return t;
    });

    await logAction(
        req.user!.id,
        'CREATE_INTERVENTION_TASK',
        'intervention_task',
        newTask.id,
        `为案件 ${existingCase.caseNo} 新增干预任务 ${newTask.title}`,
        req.ip
    );

    res.status(201).json({ success: true, message: '干预任务创建成功', task: newTask });
}));

// 12. PUT /api/tasks/:id - Update or Complete task
app.put('/api/tasks/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const taskId = Number(req.params.id);
    const existingTask = await prisma.interventionTask.findUnique({
        where: { id: taskId },
        include: { case: { include: { student: true } } }
    });

    if (!existingTask || existingTask.isDeleted) {
        return res.status(404).json({ error: '干预任务不存在' });
    }

    const targetStudent = existingTask.case.student;
    if (!canAccessStudent(req.user, targetStudent)) {
        return res.status(403).json({ error: '权限越界：无法操作非管辖范围学生关联的干预任务' });
    }

    const userRole = req.user?.role;
    const userId = req.user?.id;

    // Check permissions: Assignee, psychology_teacher, or admin/moral_leader
    const isAssignee = existingTask.assigneeId === userId;
    const isManagement = isFullBusinessRole(req.user) || userRole === 'psychology_teacher' || userRole === 'grade_director';

    if (!isAssignee && !isManagement) {
        return res.status(403).json({ error: '权限不足：您只能操作指派给自己的任务' });
    }

    const { status, result, completionNote, feedbackNotes, title, description, priority, dueDate, assigneeId } = req.body;
    const updateData: any = {};
    const logDetails: string[] = [];

    const effectiveNote = completionNote !== undefined ? completionNote : (feedbackNotes !== undefined ? feedbackNotes : result);
    if (status && status !== existingTask.status) {
        updateData.status = status;
        if (status === 'COMPLETED') {
            updateData.completedAt = new Date();
            logDetails.push(`完成任务【${existingTask.title}】`);
        } else if (status === 'CANCELLED') {
            logDetails.push(`取消任务【${existingTask.title}】`);
        } else {
            logDetails.push(`更新任务状态为【${status}】`);
        }
    }

    if (result !== undefined) updateData.result = result;
    if (effectiveNote !== undefined) updateData.completionNote = effectiveNote;

    // Management updates
    if (isManagement) {
        if (title && title !== existingTask.title) updateData.title = String(title).trim();
        if (description !== undefined) updateData.description = description;
        if (priority !== undefined) updateData.priority = priority;
        if (dueDate !== undefined) updateData.dueDate = dueDate ? parseBusinessDate(dueDate) : null;
        if (assigneeId !== undefined) updateData.assigneeId = assigneeId ? Number(assigneeId) : null;
    }

    const updated = await prisma.$transaction(async (tx) => {
        const t = await tx.interventionTask.update({
            where: { id: taskId },
            data: updateData
        });

        if (logDetails.length > 0 || completionNote || result) {
            await tx.caseLog.create({
                data: {
                    caseId: existingTask.caseId,
                    studentId: existingTask.studentId,
                    operatorId: req.user?.id || 1,
                    actionType: status === 'COMPLETED' ? 'COMPLETE_TASK' : (status === 'CANCELLED' ? 'CANCEL_TASK' : 'OTHER'),
                    content: `${logDetails.join('；') || `更新任务【${existingTask.title}】内容`}${result ? `。执行结果: ${result}` : ''}${completionNote ? `。备注: ${completionNote}` : ''}`
                }
            });
        }

        return t;
    });

    await logAction(
        req.user!.id,
        status === 'COMPLETED' ? 'COMPLETE_INTERVENTION_TASK' : 'UPDATE_INTERVENTION_TASK',
        'intervention_task',
        updated.id,
        `更新干预任务 ${existingTask.title}: 状态=${updated.status}`,
        req.ip
    );

    res.json({
        success: true,
        message: '任务更新成功',
        task: {
            ...updated,
            feedbackNotes: updated.completionNote
        }
    });
}));

// 13. GET /api/students/:id/risk-cases - Student Case History & Active Cases
app.get('/api/students/:id/risk-cases', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const targetStudent = await prisma.student.findUnique({ where: { id: studentId } });

    if (!targetStudent || targetStudent.isDeleted) {
        return res.status(404).json({ error: '学生不存在' });
    }

    if (!canAccessStudent(req.user, targetStudent)) {
        return res.status(403).json({ error: '权限不足：无权查阅该学生的心理风险案件' });
    }

    const cases = await prisma.riskCase.findMany({
        where: { studentId, isDeleted: false },
        orderBy: [{ createdAt: 'desc' }],
        include: {
            responsibleUser: { select: { id: true, name: true, role: true } },
            tasks: { where: { isDeleted: false }, select: { id: true, status: true, title: true, dueDate: true } }
        }
    });

    const activeCases = cases.filter(c => c.status !== 'CLOSED');
    const closedCases = cases.filter(c => c.status === 'CLOSED');
    // Calculate highest risk warning level in active cases (remember: 1 is highest risk)
    const activeLevels = activeCases.map(c => c.warningLevel).filter(l => l > 0);
    const highestActiveRiskLevel = activeLevels.length > 0 ? Math.min(...activeLevels) : 0;

    res.json({
        success: true,
        studentId,
        studentName: targetStudent.name,
        student: {
            id: targetStudent.id,
            name: targetStudent.name,
            grade: targetStudent.grade,
            class: targetStudent.class,
            warningLevel: targetStudent.warningLevel
        },
        currentFormalWarningLevel: targetStudent.warningLevel,
        highestActiveRiskLevel,
        totalCasesCount: cases.length,
        activeCasesCount: activeCases.length,
        closedCasesCount: closedCases.length,
        cases
    });
}));

// ============================================================================
// PHASE 3: RISK SIGNAL CENTER (心理风险线索中心)
// ============================================================================

// 1. POST /api/risk-signals - Create a new Risk Signal
app.post('/api/risk-signals', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    // head_teacher is strictly forbidden from creating risk signals
    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任角色暂无直接创建线索权限，请通过日常观察或协同任务反馈' });
    }

    if (!isFullBusinessRole(req.user) && userRole !== 'psychology_teacher' && userRole !== 'grade_director') {
        return res.status(403).json({ error: '权限不足：该角色无法创建心理风险线索' });
    }

    const {
        studentId,
        sourceType,
        sourceId,
        title,
        riskDescription,
        warningLevel = 0,
        priority = 'MEDIUM'
    } = req.body;

    if (!studentId || !sourceType || !title || !riskDescription) {
        return res.status(400).json({ error: '学生ID、来源类型、线索标题和风险描述为必填项' });
    }

    const validSourceTypes = ['ASSESSMENT', 'TEACHER_OBSERVATION', 'STUDENT_SELF_REPORT', 'PARENT_FEEDBACK', 'CRISIS_EVENT', 'OTHER'];
    if (!validSourceTypes.includes(String(sourceType))) {
        return res.status(400).json({ error: `来源类型不合法，允许值：${validSourceTypes.join(', ')}` });
    }

    const targetStudent = await prisma.student.findUnique({ where: { id: Number(studentId) } });
    if (!targetStudent || targetStudent.isDeleted) {
        return res.status(404).json({ error: '目标学生不存在或已删除' });
    }

    if (!canAccessStudent(req.user, targetStudent)) {
        return res.status(403).json({ error: '权限不足：无法为非负责范围的学生创建心理风险线索' });
    }

    const parsedWarningLevel = Math.max(0, Math.min(4, Number(warningLevel) || 0));
    const signalNo = generateSignalNo();
    const createdBy = `${req.user?.name || '未知用户'} (${req.user?.role || 'user'})`;

    const newSignal = await prisma.riskSignal.create({
        data: {
            signalNo,
            studentId: targetStudent.id,
            sourceType: String(sourceType),
            sourceId: sourceId ? String(sourceId) : null,
            title: String(title).trim(),
            riskDescription: String(riskDescription).trim(),
            warningLevel: parsedWarningLevel,
            status: 'PENDING',
            priority: String(priority || 'MEDIUM').toUpperCase(),
            createdBy
        },
        include: {
            student: {
                select: {
                    id: true,
                    name: true,
                    studentNumber: true,
                    gender: true,
                    grade: true,
                    class: true,
                    avatar: true,
                    photoUrl: true,
                    warningLevel: true
                }
            }
        }
    });

    // Write AuditLog
    await logAction(
        req.user!.id,
        'CREATE_RISK_SIGNAL',
        'risk_signal',
        targetStudent.id,
        {
            signalId: newSignal.id,
            signalNo: newSignal.signalNo,
            studentId: targetStudent.id,
            studentName: targetStudent.name,
            title: newSignal.title,
            sourceType: newSignal.sourceType,
            warningLevel: newSignal.warningLevel,
            priority: newSignal.priority,
            status: newSignal.status,
            operator: req.user?.name,
            operatorRole: req.user?.role
        },
        req.ip
    );

    res.status(201).json({
        success: true,
        message: '心理风险线索创建成功',
        signal: newSignal
    });
}));

// 2. GET /api/risk-signals - List Risk Signals with RBAC and Head Teacher Masking
app.get('/api/risk-signals', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    const isHeadTeacher = userRole === 'head_teacher' || userRole === 'homeroom_teacher';
    const {
        studentId,
        status,
        warningLevel,
        sourceType,
        priority,
        grade,
        class: studentClass,
        search,
        page = 1,
        pageSize = 50
    } = req.query;

    const where: any = {};
    if (studentId) where.studentId = Number(studentId);
    if (status) where.status = String(status);
    if (warningLevel !== undefined && warningLevel !== '') where.warningLevel = Number(warningLevel);
    if (sourceType) where.sourceType = String(sourceType);
    if (priority) where.priority = String(priority).toUpperCase();

    const studentWhere: any = { isDeleted: false };
    if (grade) studentWhere.grade = String(grade);
    if (studentClass) studentWhere.class = String(studentClass);

    if (search) {
        const searchStr = String(search).trim();
        where.OR = [
            { title: { contains: searchStr } },
            { signalNo: { contains: searchStr } },
            { student: { name: { contains: searchStr } } },
            { student: { studentNumber: { contains: searchStr } } }
        ];
    }

    where.student = studentWhere;

    const rawSignals = await prisma.riskSignal.findMany({
        where,
        include: {
            student: true
        },
        orderBy: { createdAt: 'desc' }
    });

    // RBAC filter via canAccessStudent
    const accessibleSignals = rawSignals.filter(s => canAccessStudent(req.user, s.student));

    const total = accessibleSignals.length;
    const take = Math.min(100, Math.max(1, Number(pageSize) || 50));
    const skip = ((Number(page) || 1) - 1) * take;
    const paginated = accessibleSignals.slice(skip, skip + take);

    const formattedSignals = paginated.map(s => {
        const sanitizedStudent = isHeadTeacher ? {
            id: s.student.id,
            name: s.student.name,
            studentNumber: s.student.studentNumber,
            gender: s.student.gender,
            grade: s.student.grade,
            class: s.student.class,
            avatar: s.student.avatar,
            photoUrl: s.student.photoUrl,
            warningLevel: s.student.warningLevel
        } : s.student;

        if (isHeadTeacher) {
            // Strictly whitelist permitted fields for Head Teacher. Exclude riskDescription & clinical text.
            return {
                id: s.id,
                signalNo: s.signalNo,
                studentId: s.studentId,
                sourceType: s.sourceType,
                sourceId: s.sourceId,
                title: s.title,
                warningLevel: s.warningLevel,
                status: s.status,
                priority: s.priority,
                createdBy: s.createdBy,
                createdAt: s.createdAt,
                updatedAt: s.updatedAt,
                student: sanitizedStudent
            };
        }

        return {
            ...s,
            student: sanitizedStudent
        };
    });

    res.json({
        success: true,
        total,
        page: Number(page) || 1,
        pageSize: take,
        signals: formattedSignals
    });
}));

// 3. GET /api/risk-signals/:id - View Risk Signal Detail
app.get('/api/risk-signals/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const signal = await prisma.riskSignal.findUnique({
        where: { id: String(req.params.id) },
        include: {
            student: true
        }
    });

    if (!signal) {
        return res.status(404).json({ error: '风险线索不存在' });
    }

    if (!canAccessStudent(req.user, signal.student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生的风险线索' });
    }

    const userRole = req.user?.role;
    const isHeadTeacher = userRole === 'head_teacher' || userRole === 'homeroom_teacher';

    if (isHeadTeacher) {
        const sanitizedStudent = {
            id: signal.student.id,
            name: signal.student.name,
            studentNumber: signal.student.studentNumber,
            gender: signal.student.gender,
            grade: signal.student.grade,
            class: signal.student.class,
            avatar: signal.student.avatar,
            photoUrl: signal.student.photoUrl,
            warningLevel: signal.student.warningLevel
        };

        return res.json({
            success: true,
            signal: {
                id: signal.id,
                signalNo: signal.signalNo,
                studentId: signal.studentId,
                sourceType: signal.sourceType,
                sourceId: signal.sourceId,
                title: signal.title,
                warningLevel: signal.warningLevel,
                status: signal.status,
                priority: signal.priority,
                createdBy: signal.createdBy,
                createdAt: signal.createdAt,
                updatedAt: signal.updatedAt,
                student: sanitizedStudent
                // riskDescription strictly excluded
            }
        });
    }

    res.json({
        success: true,
        signal
    });
}));

// 4. PUT /api/risk-signals/:id/status - Update Risk Signal Status (Strict State Machine)
app.put('/api/risk-signals/:id/status', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    if (userRole === 'head_teacher' || userRole === 'homeroom_teacher') {
        return res.status(403).json({ error: '权限不足：班主任无权变更心理风险线索状态' });
    }

    const signal = await prisma.riskSignal.findUnique({
        where: { id: String(req.params.id) },
        include: { student: true }
    });

    if (!signal) {
        return res.status(404).json({ error: '风险线索不存在' });
    }

    if (!canAccessStudent(req.user, signal.student)) {
        return res.status(403).json({ error: '权限不足：无法操作非管辖范围学生的风险线索' });
    }

    const { status: newStatus, note } = req.body;
    if (!newStatus) {
        return res.status(400).json({ error: '目标状态不能为空' });
    }

    const currentStatus = signal.status;
    const allowedTransitions: Record<string, string[]> = {
        'PENDING': ['ASSESSING'],
        'ASSESSING': ['CONFIRMED', 'REJECTED'],
        'CONFIRMED': ['CONVERTED']
    };

    const allowedNext = allowedTransitions[currentStatus] || [];
    if (!allowedNext.includes(newStatus)) {
        return res.status(400).json({
            error: `状态流转不合法：当前状态为【${currentStatus}】，不允许变更为【${newStatus}】。允许流转：PENDING → ASSESSING, ASSESSING → CONFIRMED/REJECTED, CONFIRMED → CONVERTED`
        });
    }

    if (newStatus === 'CONVERTED' && !isFullBusinessRole(req.user) && userRole !== 'psychology_teacher') {
        return res.status(403).json({ error: '权限不足：只有专职心理教师或管理员可以确认并转换线索' });
    }

    const updatedSignal = await prisma.riskSignal.update({
        where: { id: signal.id },
        data: { status: newStatus },
        include: {
            student: {
                select: {
                    id: true,
                    name: true,
                    studentNumber: true,
                    gender: true,
                    grade: true,
                    class: true,
                    avatar: true,
                    warningLevel: true
                }
            }
        }
    });

    // Write AuditLog
    await logAction(
        req.user!.id,
        'UPDATE_SIGNAL_STATUS',
        'risk_signal',
        signal.studentId,
        {
            signalId: signal.id,
            signalNo: signal.signalNo,
            studentId: signal.studentId,
            studentName: signal.student.name,
            oldValue: { status: currentStatus },
            newValue: { status: newStatus },
            note: note ? String(note) : null,
            operator: req.user?.name,
            operatorRole: req.user?.role
        },
        req.ip
    );

    res.json({
        success: true,
        message: `线索状态成功变更为 ${newStatus}`,
        signal: updatedSignal
    });
}));

// 5. POST /api/risk-signals/:id/convert - Convert CONFIRMED Risk Signal to formal RiskCase
app.post('/api/risk-signals/:id/convert', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    if (!isFullBusinessRole(req.user) && userRole !== 'psychology_teacher') {
        return res.status(403).json({ error: '权限不足：只有专职心理教师或管理员允许将线索转为正式风险案件' });
    }

    const signal = await prisma.riskSignal.findUnique({
        where: { id: String(req.params.id) },
        include: { student: true }
    });

    if (!signal) {
        return res.status(404).json({ error: '风险线索不存在' });
    }

    if (!canAccessStudent(req.user, signal.student)) {
        return res.status(403).json({ error: '权限不足：无法操作非管辖范围学生的风险线索' });
    }

    // Strict validation: Only CONFIRMED signals can be converted to RiskCase. PENDING, ASSESSING, REJECTED are strictly prohibited!
    if (signal.status !== 'CONFIRMED') {
        return res.status(400).json({
            error: `无法转换：只有已确认(CONFIRMED)的风险线索才可转为正式风险案件，当前状态为【${signal.status}】。禁止从【${signal.status}】直接建案，必须先经专业心理研判并确认。`
        });
    }

    // 严禁 0 自动变为 3 级！必须使用最新有效 AssessmentRecord.riskLevel 或操作者明确确认的等级
    const latestAssessment = await prisma.assessmentRecord.findFirst({
        where: { signalId: signal.id },
        orderBy: { createdAt: 'desc' }
    });

    let confirmedWarningLevel = 0;
    if (req.body.warningLevel !== undefined && req.body.warningLevel !== null) {
        confirmedWarningLevel = Number(req.body.warningLevel);
    } else if (latestAssessment && latestAssessment.riskLevel > 0) {
        confirmedWarningLevel = latestAssessment.riskLevel;
    } else if (signal.warningLevel > 0) {
        confirmedWarningLevel = signal.warningLevel;
    }

    if (!confirmedWarningLevel || confirmedWarningLevel < 1 || confirmedWarningLevel > 4) {
        return res.status(400).json({
            error: '无法转案：案件必须具备明确的风险预警等级(1-4级)。当前线索无有效评估记录或未指定有效等级，禁止系统无依据默认三级，请先进行专业评估或在请求中明确确认案件等级。'
        });
    }

    const caseNo = generateCaseNo();
    const caseWarningLevel = confirmedWarningLevel;

    const result = await prisma.$transaction(async (tx) => {
        // 1. Create RiskCase
        const newCase = await tx.riskCase.create({
            data: {
                caseNo,
                studentId: signal.studentId,
                title: signal.title || `心理风险个案 - ${signal.student.name}`,
                sourceType: signal.sourceType,
                sourceId: signal.sourceId ? (isNaN(Number(signal.sourceId)) ? null : Number(signal.sourceId)) : null,
                warningLevel: caseWarningLevel,
                status: 'PENDING',
                riskSummary: signal.riskDescription,
                triggerReason: `由风险线索 [${signal.signalNo}] 评估确认转入：${signal.title}`,
                responsibleUserId: req.user?.id || null,
                sharedWithHeadTeacher: true,
                headTeacherAdvice: '已从线索中心研判立案，请班主任协同配合日常观察与关怀。',
                startDate: new Date(),
                createdBy: req.user?.id || 1
            }
        });

        // 2. Generate CaseLog with actionType: CREATE_CASE_FROM_SIGNAL
        const caseLog = await tx.caseLog.create({
            data: {
                caseId: newCase.id,
                studentId: signal.studentId,
                operatorId: req.user?.id || null,
                actionType: 'CREATE_CASE_FROM_SIGNAL',
                content: `从风险线索 [${signal.signalNo}] 评估确认并创建正式风险案件，初始预警等级：${caseWarningLevel}级`,
                newStatus: newCase.status,
                newWarningLevel: caseWarningLevel
            }
        });

        // 3. Update RiskSignal status to CONVERTED
        const updatedSignal = await tx.riskSignal.update({
            where: { id: signal.id },
            data: { status: 'CONVERTED' },
            include: {
                student: {
                    select: {
                        id: true,
                        name: true,
                        studentNumber: true,
                        gender: true,
                        grade: true,
                        class: true,
                        avatar: true,
                        warningLevel: true
                    }
                }
            }
        });

        return { newCase, caseLog, updatedSignal };
    });

    // 4. Record AuditLog: CONVERT_SIGNAL_TO_CASE
    await logAction(
        req.user!.id,
        'CONVERT_SIGNAL_TO_CASE',
        'risk_signal',
        signal.studentId,
        {
            signalId: signal.id,
            signalNo: signal.signalNo,
            studentId: signal.studentId,
            studentName: signal.student.name,
            caseId: result.newCase.id,
            caseNo: result.newCase.caseNo,
            oldValue: { status: 'CONFIRMED' },
            newValue: { status: 'CONVERTED', caseId: result.newCase.id, caseNo: result.newCase.caseNo },
            operator: req.user?.name,
            operatorRole: req.user?.role
        },
        req.ip
    );

    res.status(201).json({
        success: true,
        message: '成功将风险线索转化为正式风险案件',
        case: result.newCase,
        signal: result.updatedSignal,
        caseLog: result.caseLog
    });
}));

// =====================================================================
// Stage 3.2: Professional Psychological Assessment Workflow (AssessmentRecord)
// =====================================================================

// Helper to mask assessment record based on role
const formatAssessmentByRole = (assessment: any, userRole?: string) => {
    const isHeadTeacher = userRole === 'head_teacher' || userRole === 'homeroom_teacher';
    const isGradeDirector = userRole === 'grade_director';

    if (isHeadTeacher) {
        // Head Teacher: Strictly forbidden from riskFactors, professionalJudgment, interviewSummary
        return {
            id: assessment.id,
            signalId: assessment.signalId,
            studentId: assessment.studentId,
            assessor: assessment.assessor ? { id: assessment.assessor.id, name: assessment.assessor.name } : null,
            assessmentType: assessment.assessmentType,
            assessmentDate: assessment.assessmentDate,
            decision: assessment.decision,
            createdAt: assessment.createdAt,
            isCompleted: assessment.decision !== 'NEED_MORE_INFO',
            needCollaboration: assessment.decision === 'CONFIRM_CASE' || assessment.riskLevel > 0,
            hasProfessionalRecord: true
            // riskFactors, professionalJudgment, interviewSummary, recommendations strictly masked
        };
    }

    if (isGradeDirector) {
        // Grade Director: Management summary only (no clinical interviewSummary, riskFactors, professionalJudgment)
        return {
            id: assessment.id,
            signalId: assessment.signalId,
            studentId: assessment.studentId,
            assessorId: assessment.assessorId,
            assessor: assessment.assessor ? { id: assessment.assessor.id, name: assessment.assessor.name, role: assessment.assessor.role } : null,
            assessmentType: assessment.assessmentType,
            assessmentDate: assessment.assessmentDate,
            riskLevel: assessment.riskLevel,
            recommendations: assessment.recommendations,
            decision: assessment.decision,
            createdAt: assessment.createdAt,
            updatedAt: assessment.updatedAt
            // riskFactors, professionalJudgment, interviewSummary strictly masked
        };
    }

    // Admin & Psychology Teacher: full clinical record
    return assessment;
};

// 1. POST /api/risk-signals/:id/assessments - Create Professional Assessment Record
app.post('/api/risk-signals/:id/assessments', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    if (!isFullBusinessRole(req.user) && userRole !== 'psychology_teacher') {
        return res.status(403).json({ error: '权限不足：只有专职心理教师或管理员允许创建专业心理评估记录' });
    }

    const signal = await prisma.riskSignal.findUnique({
        where: { id: String(req.params.id) },
        include: { student: true }
    });

    if (!signal) {
        return res.status(404).json({ error: '风险线索不存在' });
    }

    if (!canAccessStudent(req.user, signal.student)) {
        return res.status(403).json({ error: '权限不足：无法访问该学生的心理风险线索' });
    }

    const {
        assessmentType = 'INITIAL',
        riskLevel = 0,
        riskFactors,
        protectiveFactors,
        interviewSummary,
        professionalJudgment,
        recommendations,
        decision = 'NEED_MORE_INFO',
        assessmentDate
    } = req.body;

    const parsedRiskLevel = Math.max(0, Math.min(4, Number(riskLevel) || 0));
    const validDecisions = ['CONFIRM_CASE', 'CONTINUE_OBSERVATION', 'REJECT_SIGNAL', 'NEED_MORE_INFO'];
    const chosenDecision = validDecisions.includes(decision) ? decision : 'NEED_MORE_INFO';

    // 1. Create AssessmentRecord
    const newRecord = await prisma.assessmentRecord.create({
        data: {
            signalId: signal.id,
            studentId: signal.studentId,
            assessorId: req.user!.id,
            assessmentType: String(assessmentType || 'INITIAL'),
            assessmentDate: assessmentDate ? new Date(assessmentDate) : new Date(),
            riskLevel: parsedRiskLevel,
            riskFactors: riskFactors ? String(riskFactors) : null,
            protectiveFactors: protectiveFactors ? String(protectiveFactors) : null,
            interviewSummary: interviewSummary ? String(interviewSummary) : null,
            professionalJudgment: professionalJudgment ? String(professionalJudgment) : null,
            recommendations: recommendations ? String(recommendations) : null,
            decision: chosenDecision
        },
        include: {
            assessor: {
                select: { id: true, name: true, role: true }
            }
        }
    });

    // 2. State synchronization with RiskSignal (DO NOT create RiskCase!)
    let targetSignalStatus = signal.status;
    if (chosenDecision === 'CONFIRM_CASE') {
        targetSignalStatus = 'CONFIRMED';
    } else if (chosenDecision === 'REJECT_SIGNAL') {
        targetSignalStatus = 'REJECTED';
    } else if (signal.status === 'PENDING') {
        targetSignalStatus = 'ASSESSING';
    }

    if (targetSignalStatus !== signal.status) {
        await prisma.riskSignal.update({
            where: { id: signal.id },
            data: { status: targetSignalStatus }
        });
    }

    // 3. Write AuditLog
    await logAction(
        req.user!.id,
        'CREATE_ASSESSMENT_RECORD',
        'assessment_record',
        signal.studentId,
        {
            assessmentId: newRecord.id,
            signalId: signal.id,
            signalNo: signal.signalNo,
            studentId: signal.studentId,
            studentName: signal.student.name,
            assessorId: req.user!.id,
            assessorName: req.user!.name,
            assessmentType: newRecord.assessmentType,
            riskLevel: newRecord.riskLevel,
            decision: newRecord.decision,
            signalStatusUpdated: targetSignalStatus,
            operator: req.user?.name,
            operatorRole: req.user?.role,
            timestamp: new Date().toISOString()
        },
        req.ip
    );

    res.status(201).json({
        success: true,
        message: '心理评估记录创建成功',
        assessment: newRecord,
        signalStatus: targetSignalStatus
    });
}));

// 2. GET /api/risk-signals/:id/assessments - Get Assessment Records (with RBAC & Masking)
app.get('/api/risk-signals/:id/assessments', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const signal = await prisma.riskSignal.findUnique({
        where: { id: String(req.params.id) },
        include: { student: true }
    });

    if (!signal) {
        return res.status(404).json({ error: '风险线索不存在' });
    }

    if (!canAccessStudent(req.user, signal.student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生的数据' });
    }

    const records = await prisma.assessmentRecord.findMany({
        where: { signalId: signal.id },
        include: {
            assessor: {
                select: { id: true, name: true, role: true }
            }
        },
        orderBy: { createdAt: 'desc' }
    });

    const userRole = req.user?.role;
    const formattedRecords = records.map(r => formatAssessmentByRole(r, userRole));

    res.json({
        success: true,
        signalId: signal.id,
        assessments: formattedRecords,
        count: formattedRecords.length
    });
}));

// 3. GET /api/assessments/:id - Single Assessment Record Detail
app.get('/api/assessments/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const assessment = await prisma.assessmentRecord.findUnique({
        where: { id: String(req.params.id) },
        include: {
            assessor: {
                select: { id: true, name: true, role: true }
            },
            signal: {
                include: { student: true }
            }
        }
    });

    if (!assessment) {
        return res.status(404).json({ error: '评估记录不存在' });
    }

    if (!canAccessStudent(req.user, assessment.signal?.student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生的数据' });
    }

    const formatted = formatAssessmentByRole(assessment, req.user?.role);
    res.json({
        success: true,
        assessment: formatted
    });
}));

// 4. PUT /api/assessments/:id - Update Assessment Record
app.put('/api/assessments/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    const assessment = await prisma.assessmentRecord.findUnique({
        where: { id: String(req.params.id) },
        include: {
            signal: { include: { student: true } }
        }
    });

    if (!assessment) {
        return res.status(404).json({ error: '评估记录不存在' });
    }

    // 权限校验逻辑（Stage 3.2.1 规范要求）：
    // if admin / moral_leader: 允许
    // else if assessment.assessorId === user.id: 允许
    // else: 403
    if (isFullBusinessRole(req.user)) {
        // 允许全业务角色修改任何评估
    } else if (assessment.assessorId === req.user?.id) {
        // 允许评估创建者修改自己的评估
    } else {
        return res.status(403).json({ error: '权限不足：只有管理员或该评估记录的创建者允许修改' });
    }

    const {
        assessmentType,
        riskLevel,
        riskFactors,
        protectiveFactors,
        interviewSummary,
        professionalJudgment,
        recommendations,
        decision
    } = req.body;

    const oldValue = {
        assessmentType: assessment.assessmentType,
        riskLevel: assessment.riskLevel,
        riskFactors: assessment.riskFactors,
        protectiveFactors: assessment.protectiveFactors,
        interviewSummary: assessment.interviewSummary,
        professionalJudgment: assessment.professionalJudgment,
        recommendations: assessment.recommendations,
        decision: assessment.decision
    };

    const updateData: any = {};
    if (assessmentType !== undefined) updateData.assessmentType = String(assessmentType);
    if (riskLevel !== undefined) updateData.riskLevel = Math.max(0, Math.min(4, Number(riskLevel) || 0));
    if (riskFactors !== undefined) updateData.riskFactors = riskFactors ? String(riskFactors) : null;
    if (protectiveFactors !== undefined) updateData.protectiveFactors = protectiveFactors ? String(protectiveFactors) : null;
    if (interviewSummary !== undefined) updateData.interviewSummary = interviewSummary ? String(interviewSummary) : null;
    if (professionalJudgment !== undefined) updateData.professionalJudgment = professionalJudgment ? String(professionalJudgment) : null;
    if (recommendations !== undefined) updateData.recommendations = recommendations ? String(recommendations) : null;
    if (decision !== undefined) updateData.decision = String(decision);

    const updatedRecord = await prisma.assessmentRecord.update({
        where: { id: assessment.id },
        data: updateData,
        include: {
            assessor: {
                select: { id: true, name: true, role: true }
            }
        }
    });

    // Write AuditLog (UPDATE_ASSESSMENT_RECORD)
    await logAction(
        req.user!.id,
        'UPDATE_ASSESSMENT_RECORD',
        'assessment_record',
        assessment.studentId,
        {
            operatorId: req.user!.id,
            assessmentId: assessment.id,
            studentId: assessment.studentId,
            signalId: assessment.signalId,
            studentName: assessment.signal?.student?.name,
            operator: req.user?.name,
            operatorRole: req.user?.role,
            timestamp: new Date().toISOString(),
            oldValue,
            newValue: {
                assessmentType: updatedRecord.assessmentType,
                riskLevel: updatedRecord.riskLevel,
                riskFactors: updatedRecord.riskFactors,
                protectiveFactors: updatedRecord.protectiveFactors,
                interviewSummary: updatedRecord.interviewSummary,
                professionalJudgment: updatedRecord.professionalJudgment,
                recommendations: updatedRecord.recommendations,
                decision: updatedRecord.decision
            }
        },
        req.ip
    );

    res.json({
        success: true,
        message: '专业评估记录修改成功',
        assessment: updatedRecord
    });
}));

// 5. POST /api/assessments/:id/decision - Complete Assessment & Make Decision
app.post('/api/assessments/:id/decision', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    if (!isFullBusinessRole(req.user) && userRole !== 'psychology_teacher') {
        return res.status(403).json({ error: '权限不足：只有专职心理教师或管理员可以进行评估决策' });
    }

    const assessment = await prisma.assessmentRecord.findUnique({
        where: { id: String(req.params.id) },
        include: {
            signal: { include: { student: true } }
        }
    });

    if (!assessment) {
        return res.status(404).json({ error: '评估记录不存在' });
    }

    if (!canAccessStudent(req.user, assessment.signal?.student)) {
        return res.status(403).json({ error: '权限不足：无法操作非管辖范围学生的数据' });
    }

    const { decision, note } = req.body;
    const validDecisions = ['CONFIRM_CASE', 'CONTINUE_OBSERVATION', 'REJECT_SIGNAL', 'NEED_MORE_INFO'];
    if (!decision || !validDecisions.includes(decision)) {
        return res.status(400).json({ error: `非法的决策类型，仅允许: ${validDecisions.join(', ')}` });
    }

    const oldDecision = assessment.decision;
    const oldSignalStatus = assessment.signal.status;

    // Determine new signal status
    let newSignalStatus = oldSignalStatus;
    if (decision === 'CONFIRM_CASE') {
        newSignalStatus = 'CONFIRMED'; // Strictly DO NOT create RiskCase automatically!
    } else if (decision === 'CONTINUE_OBSERVATION') {
        newSignalStatus = 'ASSESSING';
    } else if (decision === 'REJECT_SIGNAL') {
        newSignalStatus = 'REJECTED';
    } else if (decision === 'NEED_MORE_INFO') {
        newSignalStatus = 'ASSESSING';
    }

    // Update AssessmentRecord decision & Signal status
    const [updatedAssessment, updatedSignal] = await prisma.$transaction([
        prisma.assessmentRecord.update({
            where: { id: assessment.id },
            data: { decision },
            include: {
                assessor: { select: { id: true, name: true, role: true } }
            }
        }),
        prisma.riskSignal.update({
            where: { id: assessment.signalId },
            data: { status: newSignalStatus }
        })
    ]);

    // Write AuditLog
    await logAction(
        req.user!.id,
        'DECISION_ASSESSMENT_RECORD',
        'assessment_record',
        assessment.studentId,
        {
            assessmentId: assessment.id,
            signalId: assessment.signalId,
            signalNo: assessment.signal.signalNo,
            studentId: assessment.studentId,
            studentName: assessment.signal?.student?.name,
            operator: req.user?.name,
            operatorRole: req.user?.role,
            timestamp: new Date().toISOString(),
            oldValue: { decision: oldDecision, signalStatus: oldSignalStatus },
            newValue: { decision, signalStatus: newSignalStatus },
            note: note ? String(note) : null
        },
        req.ip
    );

    res.json({
        success: true,
        message: `评估决策已生效（线索状态变更为 ${newSignalStatus}）`,
        decision,
        signalStatus: newSignalStatus,
        assessment: updatedAssessment
    });
}));

// ================================================================
// Stage 3.3: 风险等级动态历史管理 (Risk Level History)
// ================================================================

export interface ChangeWarningLevelOptions {
    studentId: number;
    fromLevel: number;
    toLevel: number;
    reason: string;
    sourceType?: string;
    sourceId?: string | number | null;
    operatorId: number;
    approvedBy?: number | null;
}

/**
 * 核心统一服务：官方修改学生预警等级 (Single Source of Truth)
 * 必须同一 Prisma transaction 执行：
 * 1. 原子验证当前 Student.warningLevel 并条件更新 (防并发覆盖)
 * 2. 创建不可变证据链 RiskLevelHistory
 * 3. 创建 AuditLog 审计日志
 */
export async function changeOfficialStudentWarningLevel(options: ChangeWarningLevelOptions) {
    const {
        studentId,
        fromLevel,
        toLevel,
        reason,
        sourceType,
        sourceId,
        operatorId,
        approvedBy
    } = options;

    const from = Number(fromLevel);
    const to = Number(toLevel);

    if (isNaN(to) || to < 0 || to > 4) {
        const err: any = new Error('目标预警等级必须在 0 到 4 之间');
        err.status = 400;
        throw err;
    }

    if (from === to) {
        const err: any = new Error(`目标等级(${to})与当前等级(${from})相同，无需调整`);
        err.status = 400;
        throw err;
    }

    // 由服务端权威推导变更类型 (0->X: INITIAL, X->0: RESTORE, 小于: UPGRADE, 大于: DOWNGRADE)
    const computedChangeType = deriveRiskLevelChange(from, to);
    const isDowngradeOrRestore = computedChangeType === 'DOWNGRADE' || computedChangeType === 'RESTORE';

    // 降级与解除必须具备严格真实依据
    if (isDowngradeOrRestore) {
        if (!reason || !String(reason).trim()) {
            const err: any = new Error('降级或解除预警必须填写详细专业研判依据与理由');
            err.status = 400;
            throw err;
        }

        const validSourceType = sourceType === 'ASSESSMENT' || sourceType === 'REVIEW';
        if (!validSourceType) {
            const err: any = new Error('降级调整必须以复评或专业评估为依据（sourceType 必须为 REVIEW 或 ASSESSMENT）');
            err.status = 400;
            throw err;
        }

        if (!sourceId || String(sourceId).trim() === '') {
            const err: any = new Error('降级或解除预警调整必须填写关联证据记录ID (sourceId 不能为空)');
            err.status = 400;
            throw err;
        }

        // 服务端实名核验依据记录真实性与归属性
        if (sourceType === 'ASSESSMENT') {
            const assessmentRecord = await prisma.assessmentRecord.findFirst({
                where: { id: String(sourceId), studentId }
            });
            if (!assessmentRecord) {
                const err: any = new Error(`关联的心理评估记录 (ID: ${sourceId}) 不存在或不属于当前学生，禁止以此虚假凭据降级`);
                err.status = 400;
                throw err;
            }
        } else if (sourceType === 'REVIEW') {
            const reviewLog = await prisma.caseLog.findFirst({
                where: { id: Number(sourceId), actionType: 'REVIEW', studentId }
            });
            if (!reviewLog) {
                const err: any = new Error(`关联的个案复评记录 (ID: ${sourceId}) 不存在、非复评记录(REVIEW)或不属于当前学生，禁止以此虚假凭据降级`);
                err.status = 400;
                throw err;
            }
        }
    } else {
        // 初始或升级也必须填写调整原因
        if (!reason || !String(reason).trim()) {
            const err: any = new Error('风险等级调整必须填写详细原因或评估依据');
            err.status = 400;
            throw err;
        }
    }

    // 统一事务原子操作：
    // 1. 条件更新 Student.warningLevel (防并发覆盖，只有 warningLevel 等于期望 fromLevel 才更新)
    // 2. 写入 RiskLevelHistory
    // 3. 写入 AuditLog
    return await prisma.$transaction(async (tx) => {
        const updateResult = await tx.student.updateMany({
            where: {
                id: studentId,
                warningLevel: from,
                isDeleted: false
            },
            data: {
                warningLevel: to
            }
        });

        if (updateResult.count !== 1) {
            const err: any = new Error(`fromLevel与学生当前预警等级不一致（当前可能已被修改，提交的fromLevel: ${from}），拒绝修改以防止并发历史覆盖`);
            err.status = 409;
            throw err;
        }

        // 写入不可变证据记录 RiskLevelHistory
        // approvedBy 不得伪造（严禁 approvedBy = operatorId，只有真实独立审批才记录）
        const history = await tx.riskLevelHistory.create({
            data: {
                studentId,
                fromLevel: from,
                toLevel: to,
                oldLevel: from,
                newLevel: to,
                changeType: computedChangeType,
                reason: String(reason).trim(),
                changeReason: String(reason).trim(),
                sourceType: sourceType || (isDowngradeOrRestore ? 'REVIEW' : (from === 0 ? 'ASSESSMENT' : 'MANUAL')),
                sourceId: sourceId ? String(sourceId) : null,
                operatorId,
                approvedBy: approvedBy || null,
                effectiveDate: new Date()
            },
            include: {
                operator: { select: { id: true, name: true, role: true } },
                approver: { select: { id: true, name: true, role: true } }
            }
        });

        // 写入 AuditLog
        const audit = await tx.auditLog.create({
            data: {
                userId: operatorId,
                action: 'CHANGE_STUDENT_WARNING_LEVEL',
                targetType: 'student',
                targetId: studentId,
                details: JSON.stringify({
                    studentId,
                    fromLevel: from,
                    toLevel: to,
                    oldLevel: from,
                    newLevel: to,
                    changeType: computedChangeType,
                    reason: String(reason).trim(),
                    sourceType: history.sourceType,
                    sourceId: history.sourceId,
                    historyId: history.id
                }),
                ipAddress: null
            }
        });

        return {
            history,
            student: { id: studentId, warningLevel: to },
            audit
        };
    });
}

// 1. POST /api/students/:id/risk-level-change - 人工调整学生风险等级
app.post('/api/students/:id/risk-level-change', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const userRole = req.user?.role;
    // 权限规则：只有 full business role 和 psychology_teacher 允许调整，严格禁止 grade_director 和 head_teacher
    if (!isFullBusinessRole(req.user) && userRole !== 'psychology_teacher') {
        return res.status(403).json({ error: '权限不足：只有专职心理教师或系统管理员允许调整学生风险等级' });
    }

    const studentId = Number(req.params.id);
    if (!studentId || isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生ID' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });

    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在或已被移除' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法操作非管辖范围学生' });
    }

    const {
        fromLevel,
        toLevel,
        oldLevel,
        newLevel,
        reason,
        changeReason,
        sourceType,
        sourceId
    } = req.body;

    const fromLevelVal = fromLevel !== undefined ? fromLevel : oldLevel;
    const toLevelVal = toLevel !== undefined ? toLevel : newLevel;
    const reasonVal = reason !== undefined ? reason : changeReason;

    if (fromLevelVal === undefined || fromLevelVal === null || Number(fromLevelVal) !== student.warningLevel) {
        return res.status(400).json({
            error: `fromLevel与学生当前预警等级不一致（当前等级: ${student.warningLevel}，提交的fromLevel: ${fromLevelVal}），拒绝修改以防止并发历史覆盖`
        });
    }

    try {
        // 当前系统尚无独立审批流，禁止客户端透传伪造 approvedBy，统一设为 null
        const result = await changeOfficialStudentWarningLevel({
            studentId,
            fromLevel: Number(fromLevelVal),
            toLevel: Number(toLevelVal),
            reason: String(reasonVal || ''),
            sourceType,
            sourceId,
            operatorId: req.user!.id,
            approvedBy: null
        });

        return res.status(201).json({
            success: true,
            message: `学生风险等级已成功由 ${fromLevelVal} 级调整为 ${toLevelVal} 级`,
            student: result.student,
            history: {
                ...result.history,
                oldLevel: result.history.oldLevel ?? result.history.fromLevel,
                newLevel: result.history.newLevel ?? result.history.toLevel,
                changeReason: result.history.changeReason ?? result.history.reason
            }
        });
    } catch (err: any) {
        const statusCode = err.status || 400;
        return res.status(statusCode).json({ error: err.message || String(err) });
    }
}));

// 2. GET /api/students/:id/risk-level-history - 获取风险等级历史记录 (含分角色脱敏与RBAC)
app.get('/api/students/:id/risk-level-history', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    if (!studentId || isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生ID' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });

    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生' });
    }

    const historyList = await prisma.riskLevelHistory.findMany({
        where: { studentId },
        orderBy: { createdAt: 'desc' },
        include: {
            operator: { select: { id: true, name: true, role: true } },
            approver: { select: { id: true, name: true, role: true } }
        }
    });

    // 角色权限规则：
    // admin / moral_leader: 完整
    // psychology_teacher: 负责范围内完整
    // grade_director: 仅管理摘要 (禁止临床理由与评估ID)
    // head_teacher / homeroom_teacher: 本班范围内更严格脱敏
    const userRole = req.user?.role;
    const isClinicalFullAccess = isFullBusinessRole(req.user) || userRole === 'psychology_teacher';

    if (isClinicalFullAccess) {
        const formattedHistory = historyList.map(h => ({
            id: h.id,
            studentId: h.studentId,
            fromLevel: h.fromLevel,
            toLevel: h.toLevel,
            oldLevel: h.oldLevel ?? h.fromLevel,
            newLevel: h.newLevel ?? h.toLevel,
            changeType: h.changeType,
            reason: h.reason,
            changeReason: h.changeReason ?? h.reason,
            sourceType: h.sourceType,
            sourceId: h.sourceId,
            operatorId: h.operatorId,
            effectiveDate: h.effectiveDate,
            createdAt: h.createdAt,
            operator: h.operator,
            approver: h.approver
        }));

        return res.json({
            success: true,
            currentLevel: student.warningLevel,
            history: formattedHistory
        });
    }

    if (userRole === 'grade_director') {
        // 年级主任：仅管理摘要，不返回完整临床 reason/changeReason 与专业 sourceId
        const summaryHistory = historyList.map(h => ({
            id: h.id,
            studentId: h.studentId,
            fromLevel: h.fromLevel,
            toLevel: h.toLevel,
            oldLevel: h.oldLevel ?? h.fromLevel,
            newLevel: h.newLevel ?? h.toLevel,
            changeType: h.changeType,
            sourceType: h.sourceType,
            effectiveDate: h.effectiveDate,
            createdAt: h.createdAt,
            operatorId: h.operatorId,
            operator: {
                id: h.operator?.id,
                name: h.operator?.name,
                role: h.operator?.role
            },
            reason: '【年级管理摘要】该生风险预警等级经专职心理教师专业研判并动态更新，请做好年级资源统筹与重点关怀安排。',
            changeReason: '【年级管理摘要】等级已更新，请年级主任统筹关注。',
            isSummaryOnly: true
        }));

        return res.json({
            success: true,
            currentLevel: student.warningLevel,
            history: summaryHistory,
            notice: '【管理摘要视图】年级主任权限仅呈现风险演变脉络与管理指引，临床评估细节已脱敏。'
        });
    }

    // 班主任 (head_teacher / homeroom_teacher): 只能查看当前等级及公开协同说明，禁止查看专业心理原因文本 (脱敏)
    const sanitizedHistory = historyList.map(h => ({
        id: h.id,
        studentId: h.studentId,
        fromLevel: h.fromLevel,
        toLevel: h.toLevel,
        oldLevel: h.oldLevel ?? h.fromLevel,
        newLevel: h.newLevel ?? h.toLevel,
        changeType: h.changeType,
        sourceType: h.sourceType,
        effectiveDate: h.effectiveDate,
        createdAt: h.createdAt,
        operatorId: h.operatorId,
        operator: {
            id: h.operator?.id,
            name: h.operator?.name,
            role: h.operator?.role
        },
        reason: '【公开协同指引】已由专职心理中心完成专业评估研判，请班主任重点协同关注在校日常情绪及生活适应情况，保持家校协同。',
        changeReason: '【公开协同指引】已由专职心理中心完成专业评估研判，请班主任重点协同关注在校日常情绪及生活适应情况，保持家校协同。',
        isMasked: true
    }));

    res.json({
        success: true,
        currentLevel: student.warningLevel,
        history: sanitizedHistory,
        confidentialNotice: '【心理危机干预保密守则】非专职心理人员仅可查看预警等级及协同指引，详细临床研判已严格脱敏。'
    });
}));

// GET /api/students/:id/risk-level-evidence-options - 获取风险等级调整证据候选记录 (专业评估与个案复评)
app.get('/api/students/:id/risk-level-evidence-options', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    if (!studentId || isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生ID' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });

    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生' });
    }

    // 仅专职心理教师或德育/校级管理员可以获取等级调整证据候选
    const canAdjust = isFullBusinessRole(req.user) || req.user?.role === 'psychology_teacher';
    if (!canAdjust) {
        return res.status(403).json({ error: '权限不足：仅专职心理教师、德育管理或系统管理员有权获取等级调整证据候选' });
    }

    // 1. 查询专业评估候选 (AssessmentRecord) - 最小化脱敏输出，严禁泄露完整临床正文
    const assessments = await prisma.assessmentRecord.findMany({
        where: { studentId },
        orderBy: { assessmentDate: 'desc' },
        select: {
            id: true,
            assessmentDate: true,
            assessmentType: true,
            riskLevel: true,
            decision: true,
            assessor: {
                select: {
                    id: true,
                    name: true
                }
            }
        }
    });

    const assessmentOptions = assessments.map(a => ({
        id: a.id,
        sourceType: 'ASSESSMENT',
        assessmentDate: a.assessmentDate,
        assessmentType: a.assessmentType,
        riskLevel: a.riskLevel,
        decision: a.decision,
        assessorName: a.assessor?.name || '评估老师'
    }));

    // 2. 查询个案复评候选 (CaseLog with actionType === 'REVIEW') - 最小化脱敏输出
    const reviewLogs = await prisma.caseLog.findMany({
        where: {
            studentId,
            actionType: 'REVIEW'
        },
        orderBy: { createdAt: 'desc' },
        select: {
            id: true,
            actionType: true,
            createdAt: true,
            content: true,
            case: {
                select: {
                    id: true,
                    caseNo: true
                }
            },
            operator: {
                select: {
                    id: true,
                    name: true
                }
            }
        }
    });

    const reviewOptions = reviewLogs.map(r => {
        let safeSummary = '';
        if (r.content) {
            safeSummary = r.content.replace(/\[咨询记录详见.*?\]/g, '').slice(0, 30).trim();
        }
        return {
            id: String(r.id),
            sourceType: 'REVIEW',
            createdAt: r.createdAt,
            caseNo: r.case?.caseNo || `RC-${r.id}`,
            operatorName: r.operator?.name || '系统',
            labelSummary: safeSummary ? (safeSummary.length >= 30 ? safeSummary + '...' : safeSummary) : undefined
        };
    });

    res.json({
        success: true,
        assessmentOptions,
        reviewOptions
    });
}));

// 3. 原则1强制保护：RiskLevelHistory 是证据链历史记录，严禁修改(UPDATE)和删除(DELETE)
app.all(['/api/risk-level-history/:id', '/api/risk-level-history'], authMiddleware, (req: Request, res: Response) => {
    return res.status(405).json({
        error: '【合规保护】RiskLevelHistory 为证据链只读审计记录，只允许新增(CREATE)，严禁修改(UPDATE)与删除(DELETE)。'
    });
});

// ============================================================================
// Stage 3.4-A: Unified Student Risk Timeline (只读聚合层)
// GET /api/students/:id/risk-timeline
// ============================================================================
app.get('/api/students/:id/risk-timeline', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    if (!studentId || isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生ID' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });

    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在或已被移除' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生' });
    }

    const { events } = await getStudentRiskTimelineEvents(studentId, req.user, prisma);

    return res.json({
        success: true,
        student: {
            id: student.id,
            name: student.name,
            warningLevel: student.warningLevel
        },
        events,
        total: events.length
    });
}));

/**
 * Stage 3.4-A & 3.4-B: Unified Risk Timeline & Data Aggregation Service
 * 聚合来自 10 个数据源的风险事件，执行服务端角色脱敏与安全裁切
 */
export async function getStudentRiskTimelineEvents(studentId: number, userOrReq: any, prismaClient: any = prisma) {
    const req = { user: userOrReq?.user || userOrReq };
    // 10 个数据源并发读取 (严格带 studentId 与现有 RBAC 过滤，杜绝全表扫描与 N+1)
    const consultWhere = buildConsultationAccessWhere(req.user);

    const [
        riskLevelHistories,
        riskSignals,
        assessmentRecords,
        riskCases,
        interventionTasks,
        observationRecords,
        testResults,
        incidents,
        trackings,
        consultations
    ] = await Promise.all([
        prisma.riskLevelHistory.findMany({
            where: { studentId },
            orderBy: { createdAt: 'desc' }
        }),
        prisma.riskSignal.findMany({
            where: { studentId },
            orderBy: { createdAt: 'desc' }
        }),
        prisma.assessmentRecord.findMany({
            where: { studentId },
            orderBy: { assessmentDate: 'desc' }
        }),
        prisma.riskCase.findMany({
            where: { studentId, isDeleted: false },
            orderBy: { createdAt: 'desc' }
        }),
        prisma.interventionTask.findMany({
            where: { studentId, isDeleted: false },
            orderBy: { createdAt: 'desc' }
        }),
        prisma.observationRecord.findMany({
            where: { studentId, isDeleted: false },
            orderBy: { reportedAt: 'desc' }
        }),
        prisma.testResult.findMany({
            where: { studentId, isDeleted: false },
            orderBy: { date: 'desc' }
        }),
        prisma.incident.findMany({
            where: { studentId, isDeleted: false },
            orderBy: { date: 'desc' }
        }),
        prisma.tracking.findMany({
            where: { studentId, isDeleted: false },
            orderBy: { date: 'desc' }
        }),
        prisma.consultation.findMany({
            where: {
                AND: [
                    { studentId },
                    consultWhere
                ]
            },
            orderBy: { date: 'desc' }
        })
    ]);

    const rawEvents: any[] = [];

    // 1. RiskLevelHistory: effectiveDate 优先，其次 createdAt
    for (const h of riskLevelHistories) {
        const occurred = h.effectiveDate || h.createdAt;
        rawEvents.push({
            id: String(h.id),
            eventKey: `risk-level-history:${h.id}`,
            eventType: 'RISK_LEVEL_CHANGE',
            occurredAt: occurred.toISOString(),
            title: `风险等级调整：${h.fromLevel}级 → ${h.toLevel}级`,
            summary: h.changeReason || h.reason || `由 ${h.fromLevel} 级变更至 ${h.toLevel} 级`,
            severity: h.toLevel,
            status: h.changeType || 'UPDATE',
            sourceType: h.sourceType || 'MANUAL',
            sourceId: String(h.id),
            metadata: {
                fromLevel: h.fromLevel,
                toLevel: h.toLevel,
                changeType: h.changeType,
                operatorId: h.operatorId
            }
        });
    }

    // 2. RiskSignal: createdAt
    for (const s of riskSignals) {
        const occurred = s.createdAt;
        rawEvents.push({
            id: String(s.id),
            eventKey: `risk-signal:${s.id}`,
            eventType: 'RISK_SIGNAL',
            occurredAt: occurred.toISOString(),
            title: s.title || '风险线索预警',
            summary: s.riskDescription ? (s.riskDescription.length > 80 ? s.riskDescription.slice(0, 80) + '...' : s.riskDescription) : '风险线索已建档',
            severity: s.warningLevel,
            status: s.status,
            sourceType: s.sourceType || 'SIGNAL',
            sourceId: String(s.id),
            metadata: {
                signalNo: s.signalNo,
                priority: s.priority,
                status: s.status,
                warningLevel: s.warningLevel
            }
        });
    }

    // 3. AssessmentRecord: assessmentDate 优先，其次 createdAt
    for (const a of assessmentRecords) {
        const occurred = a.assessmentDate || a.createdAt;
        const typeLabel = a.assessmentType === 'CRISIS' ? '危机评估' : a.assessmentType === 'FOLLOW_UP' ? '跟进评估' : '初始评估';
        rawEvents.push({
            id: String(a.id),
            eventKey: `assessment:${a.id}`,
            eventType: 'ASSESSMENT',
            occurredAt: occurred.toISOString(),
            title: `心理风险研判 (${typeLabel})`,
            summary: a.professionalJudgment || a.interviewSummary || `研判结论决策：${a.decision}`,
            severity: a.riskLevel,
            status: a.decision,
            sourceType: 'ASSESSMENT',
            sourceId: String(a.id),
            metadata: {
                assessmentType: a.assessmentType,
                decision: a.decision,
                riskLevel: a.riskLevel,
                signalId: a.signalId
            }
        });
    }

    // 4. RiskCase: startDate 优先，其次 createdAt
    for (const c of riskCases) {
        const occurred = c.startDate || c.createdAt;
        rawEvents.push({
            id: String(c.id),
            eventKey: `risk-case:${c.id}`,
            eventType: 'RISK_CASE',
            occurredAt: occurred.toISOString(),
            title: c.title || `风险个案 (${c.caseNo})`,
            summary: c.riskSummary || c.triggerReason || `个案状态：${c.status}`,
            severity: c.warningLevel,
            status: c.status,
            sourceType: c.sourceType || 'RISK_CASE',
            sourceId: String(c.id),
            metadata: {
                caseNo: c.caseNo,
                warningLevel: c.warningLevel,
                status: c.status,
                headTeacherAdvice: c.headTeacherAdvice
            }
        });
    }

    // 5. InterventionTask: completedAt 优先，其次 createdAt (禁止使用 dueDate)
    for (const t of interventionTasks) {
        const occurred = t.completedAt || t.createdAt;
        rawEvents.push({
            id: String(t.id),
            eventKey: `intervention:${t.id}`,
            eventType: 'INTERVENTION',
            occurredAt: occurred.toISOString(),
            title: `干预协同：${t.title}`,
            summary: t.description || t.result || `任务状态：${t.status}`,
            severity: null,
            status: t.status,
            sourceType: 'INTERVENTION_TASK',
            sourceId: String(t.id),
            metadata: {
                caseId: t.caseId,
                taskType: t.taskType,
                status: t.status,
                priority: t.priority
            }
        });
    }

    // 6. ObservationRecord: reportedAt 优先，其次 createdAt
    for (const o of observationRecords) {
        const occurred = o.reportedAt || o.createdAt;
        rawEvents.push({
            id: String(o.id),
            eventKey: `observation:${o.id}`,
            eventType: 'OBSERVATION',
            occurredAt: occurred.toISOString(),
            title: `日常行为观察 (${o.isAnonymous ? '匿名' : '日常记录'})`,
            summary: o.remark || '已记录在校日常表现与观察标签',
            severity: null,
            status: o.status || 'RECORDED',
            sourceType: o.sourceType || 'OBSERVATION',
            sourceId: String(o.id),
            metadata: {
                sourceType: o.sourceType,
                status: o.status,
                isAnonymous: o.isAnonymous
            }
        });
    }

    // 7. TestResult: date 优先，其次 createdAt，直接沿用真实 alertScore (0=无预警, 1=一级高危, 2=二级预警, 3=三级关注)
    for (const tr of testResults) {
        const occurred = tr.date || tr.createdAt;
        rawEvents.push({
            id: String(tr.id),
            eventKey: `test-result:${tr.id}`,
            eventType: 'PSYCHO_TEST',
            occurredAt: occurred.toISOString(),
            title: `心理测评：${tr.testName}`,
            summary: tr.suggestion ? (tr.suggestion.length > 80 ? tr.suggestion.slice(0, 80) + '...' : tr.suggestion) : `测评得分: ${tr.score}`,
            severity: typeof tr.alertScore === 'number' ? tr.alertScore : null,
            status: tr.evaluationLevel || (tr.alertScore ? `预警分 ${tr.alertScore}` : '正常'),
            sourceType: 'PSYCHO_TEST',
            sourceId: String(tr.id),
            metadata: {
                testName: tr.testName,
                score: tr.score,
                alertScore: tr.alertScore,
                evaluationLevel: tr.evaluationLevel
            }
        });
    }

    // 8. Incident: date 优先，其次 createdAt
    for (const inc of incidents) {
        const occurred = inc.date || inc.createdAt;
        rawEvents.push({
            id: String(inc.id),
            eventKey: `incident:${inc.id}`,
            eventType: 'INCIDENT',
            occurredAt: occurred.toISOString(),
            title: `突发事件：${inc.type || '日常危机事件'}`,
            summary: inc.description ? (inc.description.length > 80 ? inc.description.slice(0, 80) + '...' : inc.description) : '突发危机事件已处理',
            severity: inc.warningLevel ?? 1,
            status: '已处理',
            sourceType: inc.type || 'INCIDENT',
            sourceId: String(inc.id),
            metadata: {
                location: inc.location,
                warningLevel: inc.warningLevel
            }
        });
    }

    // 9. Tracking: date 优先，其次 createdAt
    for (const trk of trackings) {
        const occurred = trk.date || trk.createdAt;
        rawEvents.push({
            id: String(trk.id),
            eventKey: `tracking:${trk.id}`,
            eventType: 'TRACKING',
            occurredAt: occurred.toISOString(),
            title: `追踪随访：${trk.title || trk.type || '日常追踪'}`,
            summary: trk.description || trk.content || '日常跟进随访已建档',
            severity: null,
            status: trk.status || '跟进中',
            sourceType: trk.type || 'TRACKING',
            sourceId: String(trk.id),
            metadata: {
                type: trk.type,
                status: trk.status
            }
        });
    }

    // 10. Consultation: date 优先，其次 createdAt
    for (const con of consultations) {
        const occurred = con.date || con.createdAt;
        const isTalk = con.recordType === 'talk';
        rawEvents.push({
            id: String(con.id),
            eventKey: `consultation:${con.id}`,
            eventType: isTalk ? 'TALK' : 'COUNSELING',
            occurredAt: occurred.toISOString(),
            title: isTalk ? `谈心交流：${con.topic || '常规谈话'}` : `心理辅导：${con.topic || '个案面谈'}`,
            summary: con.assessment || con.content ? ((con.assessment || con.content).length > 80 ? (con.assessment || con.content).slice(0, 80) + '...' : (con.assessment || con.content)) : '已登记沟通交流记录',
            severity: null,
            status: con.type || (isTalk ? '谈话' : '辅导'),
            sourceType: isTalk ? 'TALK' : 'COUNSELING',
            sourceId: String(con.id),
            metadata: {
                topic: con.topic,
                type: con.type,
                recordType: con.recordType,
                teacherSuggestion: con.teacherSuggestion
            }
        });
    }

    // 服务端角色脱敏与安全裁切
    const sanitizedEvents: any[] = [];
    for (const ev of rawEvents) {
        const sanitized = sanitizeRiskTimelineEventForRole(ev, req.user);
        if (sanitized) {
            sanitizedEvents.push(sanitized);
        }
    }

    // 严格按 occurredAt DESC 排序，时间相同时按 eventKey ASC 稳定二级排序
    sanitizedEvents.sort((a, b) => {
        const timeDiff = new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
        if (timeDiff !== 0) return timeDiff;
        return a.eventKey.localeCompare(b.eventKey);
    });

    return {
        events: sanitizedEvents,
        riskLevelHistories,
        rawEventsCount: rawEvents.length
    };
}

// ============================================================================
// Stage 3.4-B: Student Risk Trend (只读分析层)
// GET /api/students/:id/risk-trend
// ============================================================================
app.get('/api/students/:id/risk-trend', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    if (!studentId || isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生ID' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });

    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在或已被移除' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生' });
    }

    // 参数校验：days 必须为 30, 90, 180, 365
    const allowedDays = [30, 90, 180, 365];
    let windowDays = 90;
    if (req.query.days !== undefined && req.query.days !== '') {
        const parsedDays = Number(req.query.days);
        if (!allowedDays.includes(parsedDays)) {
            return res.status(400).json({ error: '时间窗口仅支持 30, 90, 180, 365 天' });
        }
        windowDays = parsedDays;
    }

    const { events: sanitizedEvents, riskLevelHistories } = await getStudentRiskTimelineEvents(studentId, req.user, prisma);

    // 0. 明确按业务发生时间排序（effectiveDate 优先，createdAt fallback，ID 稳定二级排序）
    const sortedRiskHistories = [...riskLevelHistories].sort((a: any, b: any) => {
        const ta = new Date(a.effectiveDate || a.createdAt).getTime();
        const tb = new Date(b.effectiveDate || b.createdAt).getTime();
        if (tb !== ta) return tb - ta;
        return Number(b.id) - Number(a.id);
    });

    const now = new Date();
    const currentLevel = student.warningLevel ?? 0;

    // 1. 计算当前等级持续时间 daysAtCurrentLevel
    // 严格从最近一次 toLevel === currentLevel 的正式记录计算，禁止取 student.createdAt
    let daysAtCurrentLevel: number | null = null;
    const enteredRecord = sortedRiskHistories.find((h: any) => h.toLevel === currentLevel);
    if (enteredRecord) {
        const enteredAt = new Date(enteredRecord.effectiveDate || enteredRecord.createdAt);
        const diffMs = Math.max(0, now.getTime() - enteredAt.getTime());
        daysAtCurrentLevel = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    }

    // 2. 最近一次正式调整 latestChange
    let latestChange: {
        fromLevel: number | null;
        toLevel: number;
        changeType: string;
        occurredAt: string;
    } | null = null;

    if (sortedRiskHistories.length > 0) {
        const latest = sortedRiskHistories[0];
        latestChange = {
            fromLevel: latest.fromLevel !== undefined && latest.fromLevel !== null ? latest.fromLevel : null,
            toLevel: latest.toLevel,
            changeType: latest.changeType || 'UPDATE',
            occurredAt: (latest.effectiveDate || latest.createdAt).toISOString()
        };
    }

    // 3. 时间窗口过滤与统计
    const windowStartTime = now.getTime() - windowDays * 24 * 60 * 60 * 1000;
    const windowHistories = sortedRiskHistories.filter((h: any) => {
        const t = new Date(h.effectiveDate || h.createdAt).getTime();
        return t >= windowStartTime && t <= now.getTime();
    });

    const levelChangeCount = windowHistories.length;
    let worseningCount = 0;
    let improvingCount = 0;

    for (const h of windowHistories) {
        const dir = classifyRiskChange(h.fromLevel, h.toLevel);
        if (dir === 'WORSENING') worseningCount++;
        else if (dir === 'IMPROVING') improvingCount++;
    }

    // 4. 风险趋势方向判断 trendDirection
    let trendDirection: 'WORSENING' | 'IMPROVING' | 'STABLE' | 'INSUFFICIENT_DATA' = 'INSUFFICIENT_DATA';
    if (sortedRiskHistories.length === 0) {
        trendDirection = 'INSUFFICIENT_DATA';
    } else if (windowHistories.length === 0) {
        trendDirection = 'STABLE';
    } else {
        const latestInWindow = windowHistories[0];
        const dir = classifyRiskChange(latestInWindow.fromLevel, latestInWindow.toLevel);
        if (dir === 'WORSENING' || dir === 'IMPROVING' || dir === 'STABLE') {
            trendDirection = dir;
        } else {
            trendDirection = 'INSUFFICIENT_DATA';
        }
    }

    // 5. levelSeries：时间窗口内风险等级历史序列（按时间正序排列，方便前端图表展示）
    const levelSeries = windowHistories.map((h: any) => ({
        occurredAt: (h.effectiveDate || h.createdAt).toISOString(),
        level: h.toLevel,
        eventKey: `risk-level-history:${h.id}`
    })).sort((a: any, b: any) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());

    // 6. 窗口内事件统计与密度计算
    const windowEvents = sanitizedEvents.filter((e: any) => {
        const t = new Date(e.occurredAt).getTime();
        return t >= windowStartTime && t <= now.getTime();
    });
    const eventCount = windowEvents.length;

    const recent30StartTime = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const previous30StartTime = now.getTime() - 60 * 24 * 60 * 60 * 1000;

    let recent30DayEventCount = 0;
    let previous30DayEventCount: number | null = null;
    let eventDensityDirection: 'INCREASING' | 'DECREASING' | 'STABLE' | 'INSUFFICIENT_DATA' = 'INSUFFICIENT_DATA';

    if (windowDays < 60) {
        // 观察窗口不足60天，不统计/比较第31~60天事件，previous30DayEventCount 赋 null，方向为 INSUFFICIENT_DATA
        for (const e of sanitizedEvents) {
            const t = new Date(e.occurredAt).getTime();
            if (t >= recent30StartTime && t <= now.getTime()) {
                recent30DayEventCount++;
            }
        }
        previous30DayEventCount = null;
        eventDensityDirection = 'INSUFFICIENT_DATA';
    } else {
        let prevCount = 0;
        for (const e of sanitizedEvents) {
            const t = new Date(e.occurredAt).getTime();
            if (t >= recent30StartTime && t <= now.getTime()) {
                recent30DayEventCount++;
            } else if (t >= previous30StartTime && t < recent30StartTime) {
                prevCount++;
            }
        }
        previous30DayEventCount = prevCount;

        if (recent30DayEventCount + prevCount < 3) {
            eventDensityDirection = 'INSUFFICIENT_DATA';
        } else if (recent30DayEventCount > prevCount) {
            eventDensityDirection = 'INCREASING';
        } else if (recent30DayEventCount < prevCount) {
            eventDensityDirection = 'DECREASING';
        } else {
            eventDensityDirection = 'STABLE';
        }
    }

    // 7. eventSeries：按日期聚合事件数量
    const dateMap = new Map<string, number>();
    for (const e of windowEvents) {
        const dateStr = e.occurredAt.slice(0, 10);
        dateMap.set(dateStr, (dateMap.get(dateStr) || 0) + 1);
    }
    const eventSeries = Array.from(dateMap.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date));

    // 8. sourceBreakdown：按 eventType 统计多来源事件分布
    const sourceMap = new Map<string, number>();
    for (const e of windowEvents) {
        sourceMap.set(e.eventType, (sourceMap.get(e.eventType) || 0) + 1);
    }
    const sourceBreakdown = Array.from(sourceMap.entries())
        .map(([eventType, count]) => ({ eventType, count }))
        .sort((a, b) => b.count - a.count || a.eventType.localeCompare(b.eventType));

    return res.json({
        success: true,
        student: {
            id: student.id,
            name: student.name,
            warningLevel: student.warningLevel
        },
        windowDays,
        summary: {
            currentLevel,
            trendDirection,
            latestChange,
            daysAtCurrentLevel,
            levelChangeCount,
            worseningCount,
            improvingCount,
            eventCount,
            recent30DayEventCount,
            previous30DayEventCount,
            eventDensityDirection
        },
        levelSeries,
        eventSeries,
        sourceBreakdown
    });
}));

// ============================================================================
// Stage 3.4-C: Student Multi-Source Risk Evidence (只读证据视图)
// GET /api/students/:id/risk-evidence
// ============================================================================
app.get('/api/students/:id/risk-evidence', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    if (!studentId || isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生ID' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });

    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在或已被移除' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生' });
    }

    // 参数校验：days 仅支持 30, 90, 180, 365，默认 90
    const allowedDays = [30, 90, 180, 365];
    let windowDays = 90;
    if (req.query.days !== undefined && req.query.days !== '') {
        const parsedDays = Number(req.query.days);
        if (!allowedDays.includes(parsedDays)) {
            return res.status(400).json({ error: '时间窗口仅支持 30, 90, 180, 365 天' });
        }
        windowDays = parsedDays;
    }

    // 复用 Stage 3.4-A 底层聚合，获取经 RBAC 统一脱敏与过滤后的事件
    const { events: sanitizedEvents } = await getStudentRiskTimelineEvents(studentId, req.user, prisma);

    const now = new Date();
    const windowStartTime = now.getTime() - windowDays * 24 * 60 * 60 * 1000;

    // 时间窗口过滤：occurredAt >= now - windowDays 且 occurredAt <= now
    const windowEvents = sanitizedEvents.filter((e: any) => {
        const t = new Date(e.occurredAt).getTime();
        return t >= windowStartTime && t <= now.getTime();
    });

    // 预定义所有 Category 与 Source Group 顺序
    const PREDEFINED_SOURCE_GROUPS = [
        'FORMAL_MANAGEMENT',
        'PSYCHOLOGICAL_PROFESSIONAL',
        'STANDARDIZED_ASSESSMENT',
        'TEACHER_OBSERVATION',
        'DAILY_MANAGEMENT',
        'FOLLOW_UP_INTERVENTION'
    ] as const;

    const PREDEFINED_CATEGORIES = [
        'FORMAL_RISK_DECISION',
        'FORMAL_CASE',
        'PROFESSIONAL_ASSESSMENT',
        'STANDARDIZED_TEST',
        'RISK_SIGNAL',
        'OBSERVATION',
        'INCIDENT',
        'FOLLOW_UP',
        'TALK',
        'COUNSELING',
        'INTERVENTION'
    ] as const;

    // 统计映射初始化
    const sourceGroupStats = new Map<string, { count: number; latestOccurredAt: string | null }>();
    for (const sg of PREDEFINED_SOURCE_GROUPS) {
        sourceGroupStats.set(sg, { count: 0, latestOccurredAt: null });
    }

    const categoryStats = new Map<string, { count: number; latestOccurredAt: string | null }>();
    for (const cat of PREDEFINED_CATEGORIES) {
        categoryStats.set(cat, { count: 0, latestOccurredAt: null });
    }

    // 最小化证据列表构建
    const evidenceList: any[] = [];

    for (const e of windowEvents) {
        const cat = mapTimelineEventToEvidenceCategory(e.eventType);
        if (!cat) continue;
        const sg = mapTimelineEventToSourceGroup(cat);
        if (!sg) continue;

        // 更新 category 统计
        const cStat = categoryStats.get(cat);
        if (cStat) {
            cStat.count++;
            if (!cStat.latestOccurredAt || new Date(e.occurredAt).getTime() > new Date(cStat.latestOccurredAt).getTime()) {
                cStat.latestOccurredAt = e.occurredAt;
            }
        }

        // 更新 sourceGroup 统计
        const sStat = sourceGroupStats.get(sg);
        if (sStat) {
            sStat.count++;
            if (!sStat.latestOccurredAt || new Date(e.occurredAt).getTime() > new Date(sStat.latestOccurredAt).getTime()) {
                sStat.latestOccurredAt = e.occurredAt;
            }
        }

        // 严格遵循最小化输出白名单，不包含任何原始问卷答卷或敏感临床记录
        evidenceList.push({
            eventKey: String(e.eventKey || `${e.eventType}:${e.id}`),
            eventType: String(e.eventType),
            category: cat,
            sourceGroup: sg,
            occurredAt: e.occurredAt,
            title: e.title || '',
            summary: e.summary || '',
            severity: e.severity !== undefined ? e.severity : null,
            status: e.status || null,
            isFormal: isFormalEvidence(cat),
            isMasked: Boolean(e.isMasked),
            isSummaryOnly: Boolean(e.isSummaryOnly)
        });
    }

    // 排序：occurredAt DESC，二级按 eventKey 稳定倒序
    evidenceList.sort((a, b) => {
        const diff = new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
        if (diff !== 0) return diff;
        return String(b.eventKey).localeCompare(String(a.eventKey));
    });

    // 计算活跃的 sourceGroup 数量与 category 数量
    let activeSourceGroupCount = 0;
    const sourceGroupsResult = PREDEFINED_SOURCE_GROUPS.map(sg => {
        const stat = sourceGroupStats.get(sg)!;
        if (stat.count > 0) activeSourceGroupCount++;
        return {
            sourceGroup: sg,
            count: stat.count,
            latestOccurredAt: stat.latestOccurredAt
        };
    });

    let activeCategoryCount = 0;
    const categoriesResult = PREDEFINED_CATEGORIES.map(cat => {
        const stat = categoryStats.get(cat)!;
        if (stat.count > 0) activeCategoryCount++;
        return {
            category: cat,
            count: stat.count,
            latestOccurredAt: stat.latestOccurredAt
        };
    });

    const multiSourceStatus = computeMultiSourceStatus(activeSourceGroupCount);

    const caseEvents = windowEvents.filter((e: any) => e.eventType === 'RISK_CASE');
    const hasFormalRiskCase = caseEvents.length > 0;
    const activeRiskCaseCount = caseEvents.filter((e: any) => isRiskCaseActive(e.status)).length;

    const summary = {
        currentLevel: student.warningLevel ?? 0,
        totalEvidenceCount: evidenceList.length,
        sourceGroupCount: activeSourceGroupCount,
        categoryCount: activeCategoryCount,
        hasFormalRiskCase,
        activeRiskCaseCount,
        formalDecisionCount: categoryStats.get('FORMAL_RISK_DECISION')?.count || 0,
        professionalAssessmentCount: categoryStats.get('PROFESSIONAL_ASSESSMENT')?.count || 0,
        standardizedTestCount: categoryStats.get('STANDARDIZED_TEST')?.count || 0,
        riskSignalCount: categoryStats.get('RISK_SIGNAL')?.count || 0,
        observationCount: categoryStats.get('OBSERVATION')?.count || 0,
        incidentCount: categoryStats.get('INCIDENT')?.count || 0,
        followUpCount: categoryStats.get('FOLLOW_UP')?.count || 0,
        talkCount: categoryStats.get('TALK')?.count || 0,
        counselingCount: categoryStats.get('COUNSELING')?.count || 0,
        interventionCount: categoryStats.get('INTERVENTION')?.count || 0,
        multiSourceStatus
    };

    return res.json({
        success: true,
        student: {
            id: student.id,
            name: student.name,
            warningLevel: student.warningLevel ?? 0
        },
        windowDays,
        summary,
        sourceGroups: sourceGroupsResult,
        categories: categoriesResult,
        evidence: evidenceList
    });
}));

/**
 * Stage 3.4-D: 学生心理风险异常变化识别接口 (Student Risk Anomaly Detection)
 * 基于多源事实记录与透明研判规则，识别近期值得人工复核的异常变化
 * 严格遵循基于规则的透明研判，禁止 AI 推荐或自动调整正式风险等级
 */
app.get('/api/students/:id/risk-anomalies', authMiddleware, asyncHandler(async (req: any, res: any) => {
    const studentId = parseInt(req.params.id, 10);
    if (isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生 ID' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });

    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在或已被移除' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '无权查阅该学生的风险异常数据' });
    }

    let windowDays = 90;
    if (req.query.days) {
        const parsedDays = parseInt(String(req.query.days), 10);
        const allowedDays = [30, 90, 180, 365];
        if (isNaN(parsedDays) || !allowedDays.includes(parsedDays)) {
            return res.status(400).json({
                error: '无效的时间范围参数，仅支持 30, 90, 180, 365 天'
            });
        }
        windowDays = parsedDays;
    }

    const now = new Date();

    // 复用底层聚合函数统一获取已根据当前角色脱敏的时间线事件与定级历史
    const { events: sanitizedEvents, riskLevelHistories } = await getStudentRiskTimelineEvents(studentId, req.user, prisma);

    // 格式化风险历史记录并计算当前等级持续天数 (复用 Stage 3.4-B 逻辑)
    const sortedRiskHistories = [...(riskLevelHistories || [])].sort((a: any, b: any) => {
        const timeA = new Date(a.effectiveDate || a.createdAt).getTime();
        const timeB = new Date(b.effectiveDate || b.createdAt).getTime();
        return timeB - timeA;
    });

    const currentLevel = student.warningLevel ?? 0;
    let daysAtCurrentLevel: number | null = null;
    const enteredRecord = sortedRiskHistories.find((h: any) => h.toLevel === currentLevel);
    if (enteredRecord) {
        const enteredAt = new Date(enteredRecord.effectiveDate || enteredRecord.createdAt);
        const diffMs = Math.max(0, now.getTime() - enteredAt.getTime());
        daysAtCurrentLevel = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    }

    // 统计最近 30 天与前 30 天的事件密度
    const recent30DaysStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const previous30DaysStart = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

    const recent30DayEventCount = sanitizedEvents.filter((e: any) => {
        const t = new Date(e.occurredAt);
        return t >= recent30DaysStart && t <= now;
    }).length;

    const previous30DayEventCount = windowDays >= 60
        ? sanitizedEvents.filter((e: any) => {
            const t = new Date(e.occurredAt);
            return t >= previous30DaysStart && t < recent30DaysStart;
        }).length
        : null;

    // 查询活跃个案 (统一使用 isRiskCaseActive 语义，排除 CLOSED 与 RESOLVED)
    const studentRiskCases = await prisma.riskCase.findMany({
        where: {
            studentId,
            isDeleted: false,
            status: {
                in: ['PENDING', 'ASSESSING', 'INTERVENING', 'REVIEWING']
            }
        }
    });
    const activeRiskCases = studentRiskCases.filter((c: any) => isRiskCaseActive(c.status));

    // 最小化查询活跃个案的推进日志 (仅用于计算推进时间，严格禁止查询或暴露正文等敏感字段)
    const activeCaseIds = activeRiskCases.map((c: any) => c.id);
    const caseLogs = activeCaseIds.length > 0
        ? await prisma.caseLog.findMany({
            where: {
                studentId,
                caseId: { in: activeCaseIds }
            },
            select: {
                id: true,
                caseId: true,
                actionType: true,
                createdAt: true
            }
        })
        : [];

    // 运行透明异常规则集
    const anomalyResult = detectStudentRiskAnomalies({
        studentId,
        student,
        windowDays,
        sanitizedEvents,
        riskLevelHistories: sortedRiskHistories,
        activeRiskCases,
        caseLogs,
        recent30DayEventCount,
        previous30DayEventCount,
        daysAtCurrentLevel,
        now
    });

    return res.json({
        success: true,
        student: {
            id: student.id,
            name: student.name,
            warningLevel: student.warningLevel ?? 0
        },
        windowDays,
        summary: anomalyResult.summary,
        anomalies: anomalyResult.anomalies
    });
}));

// ============================================================================
// Stage 3.5-A: AI Case Summary (学生 AI 个案综合摘要)
// ============================================================================

const caseSummaryInFlight = new Set<string>();

/**
 * 提取学生 AI 个案综合摘要的事实依据并计算数据指纹 (Stage 3.5-A)
 */
async function getCaseSummaryFactsAndFingerprint(
    studentId: number,
    student: any,
    user: any,
    approvedConfig: any,
    audienceScope: string
) {
    const { events: sanitizedEvents, riskLevelHistories } = await getStudentRiskTimelineEvents(studentId, user, prisma);

    const studentRiskCases = await prisma.riskCase.findMany({
        where: {
            studentId,
            isDeleted: false,
            status: { in: ['PENDING', 'ASSESSING', 'INTERVENING', 'REVIEWING'] }
        }
    });
    const activeRiskCases = studentRiskCases.filter((c: any) => isRiskCaseActive(c.status));

    const activeCaseIds = activeRiskCases.map((c: any) => c.id);
    const caseLogs = activeCaseIds.length > 0
        ? await prisma.caseLog.findMany({
            where: {
                studentId,
                caseId: { in: activeCaseIds }
            },
            select: {
                id: true,
                caseId: true,
                actionType: true,
                createdAt: true
            }
        })
        : [];

    const now = new Date();
    const sortedRiskHistories = [...riskLevelHistories].sort((a: any, b: any) => {
        const dateA = new Date(a.effectiveDate || a.createdAt).getTime();
        const dateB = new Date(b.effectiveDate || b.createdAt).getTime();
        return dateB - dateA;
    });

    let daysAtCurrentLevel: number | null = null;
    if (sortedRiskHistories.length > 0) {
        const latestHistory = sortedRiskHistories[0];
        const effectiveTime = new Date(latestHistory.effectiveDate || latestHistory.createdAt).getTime();
        daysAtCurrentLevel = Math.max(0, Math.floor((now.getTime() - effectiveTime) / (24 * 60 * 60 * 1000)));
    }

    const windowStartTime = now.getTime() - 90 * 24 * 60 * 60 * 1000;
    const windowEvents = sanitizedEvents.filter((e: any) => {
        const t = new Date(e.occurredAt).getTime();
        return t >= windowStartTime && t <= now.getTime();
    });

    const sourceGroupStats = new Map<string, number>();
    let formalEvidenceCount = 0;
    for (const e of windowEvents) {
        const cat = mapTimelineEventToEvidenceCategory(e.eventType);
        if (!cat) continue;
        const sg = mapTimelineEventToSourceGroup(cat);
        if (!sg) continue;
        sourceGroupStats.set(sg, (sourceGroupStats.get(sg) || 0) + 1);
        if (isFormalEvidence(e)) {
            formalEvidenceCount++;
        }
    }
    const activeSourceGroups = Array.from(sourceGroupStats.entries()).filter(([_, count]) => count > 0).map(([sg]) => sg);
    const multiSourceStatus = computeMultiSourceStatus(activeSourceGroups.length);
    const evidenceSummary = {
        sourceGroupCount: activeSourceGroups.length,
        multiSourceStatus,
        formalEvidenceCount,
        activeSourceGroups
    };

    const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const sixtyDaysAgo = now.getTime() - 60 * 24 * 60 * 60 * 1000;
    const recent30DayEventCount = sanitizedEvents.filter((e: any) => {
        const t = new Date(e.occurredAt).getTime();
        return t >= thirtyDaysAgo && t <= now.getTime();
    }).length;
    const previous30DayEventCount = sanitizedEvents.filter((e: any) => {
        const t = new Date(e.occurredAt).getTime();
        return t >= sixtyDaysAgo && t < thirtyDaysAgo;
    }).length;

    let eventDensityDirection: 'STABLE' | 'SURGING' | 'DECLINING' = 'STABLE';
    if (recent30DayEventCount >= 2 * Math.max(1, previous30DayEventCount) && (recent30DayEventCount - previous30DayEventCount) >= 2) {
        eventDensityDirection = 'SURGING';
    } else if (previous30DayEventCount >= 2 * Math.max(1, recent30DayEventCount) && (previous30DayEventCount - recent30DayEventCount) >= 2) {
        eventDensityDirection = 'DECLINING';
    }

    const trendSummary = {
        currentLevel: student.warningLevel ?? 0,
        daysAtCurrentLevel,
        eventDensityDirection
    };

    const anomalyResult = detectStudentRiskAnomalies({
        studentId,
        student,
        windowDays: 90,
        sanitizedEvents,
        riskLevelHistories: sortedRiskHistories,
        activeRiskCases,
        caseLogs,
        recent30DayEventCount,
        previous30DayEventCount,
        daysAtCurrentLevel,
        now
    });

    const anomalySummary = {
        anomalyCount: anomalyResult.summary.anomalyCount,
        highAttentionCount: anomalyResult.summary.highAttentionCount,
        attentionCount: anomalyResult.summary.attentionCount,
        infoCount: anomalyResult.summary.infoCount,
        requiresReview: anomalyResult.summary.requiresReview,
        anomalyTypes: anomalyResult.anomalies.map((a: any) => a.type).sort()
    };

    const studentAlias = generateEphemeralStudentAlias();
    const gradeMin = minimizeGradeAndClass(student.grade, student.class, { includeClass: false });

    const visibleRiskLevelEvents = sanitizedEvents
        .filter((e: any) => e.eventType === 'RISK_LEVEL_CHANGE')
        .map((e: any) => ({
            occurredAt: e.occurredAt ? new Date(e.occurredAt).toISOString() : '',
            title: String(e.title || ''),
            summary: e.summary ? String(e.summary) : '',
            severity: e.severity !== undefined ? e.severity : null,
            status: e.status !== undefined ? e.status : null
        }));

    const caseSummaryAIInput = {
        studentId,
        studentAlias,
        gradeStage: gradeMin.gradeStage,
        gradeText: gradeMin.gradeText,
        currentWarningLevel: Number(student.warningLevel) || 0,
        visibleRiskLevelEvents,
        trendSummary: {
            currentLevel: Number(student.warningLevel) || 0,
            daysAtCurrentLevel,
            eventDensityDirection,
            recent30DayEventCount,
            previous30DayEventCount
        },
        evidenceSummary: {
            sourceGroupCount: activeSourceGroups.length,
            multiSourceStatus,
            formalEvidenceCount,
            activeSourceGroups
        },
        anomalySummary: anomalyResult.anomalies.map((a: any) => ({
            type: String(a.type),
            severity: String(a.severity),
            title: String(a.title),
            description: String(a.description)
        })),
        activeCaseSummary: {
            activeCount: activeRiskCases.length,
            recentFollowUpCount: caseLogs.length,
            latestFollowUpAt: caseLogs.length > 0 && caseLogs[0]?.createdAt ? new Date(caseLogs[0].createdAt).toISOString() : null
        }
    };

    const currentFingerprint = computeCaseSummaryFingerprint({
        studentId,
        warningLevel: student.warningLevel,
        audienceScope,
        caseSummaryInput: caseSummaryAIInput,
        timelineEvents: sanitizedEvents,
        trendSummary,
        evidenceSummary,
        anomalySummary,
        provider: approvedConfig.provider,
        model: approvedConfig.selectedModel,
        promptVersion: 'v1.0',
        gatewayVersion: '3.5-A'
    });

    return {
        sanitizedEvents,
        riskLevelHistories: sortedRiskHistories,
        activeRiskCases,
        caseLogs,
        trendSummary,
        evidenceSummary,
        anomalyResult,
        caseSummaryAIInput,
        currentFingerprint
    };
}

/**
 * GET /api/students/:id/ai-case-summary
 * 读取当前角色的 AI 个案综合摘要缓存（绝不在此接口调用 AI 模型）
 */
app.get('/api/students/:id/ai-case-summary', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = parseInt(req.params.id, 10);
    if (isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生 ID' });
    }

    const audienceScope = getAIAudienceScope(req.user);
    if (audienceScope === 'DENY') {
        return res.status(403).json({ error: '权限不足：当前角色无权访问学生个案 AI 摘要服务' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });
    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在或已被移除' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法查阅非管辖范围学生的个案摘要' });
    }

    const approvedConfig = await loadAIConfigFromDatabase();
    const { currentFingerprint } = await getCaseSummaryFactsAndFingerprint(
        studentId,
        student,
        req.user,
        approvedConfig,
        audienceScope
    );

    const latestRecord = await prisma.aiAnalysisRecord.findFirst({
        where: {
            studentId,
            analysisType: 'STUDENT_CASE_SUMMARY',
            audienceScope,
            isDeleted: false
        },
        orderBy: { generatedAt: 'desc' }
    });

    if (!latestRecord) {
        return res.json({
            success: true,
            status: 'EMPTY',
            message: '尚未生成 AI 个案综合摘要'
        });
    }

    let parsedSummary: any = null;
    try {
        parsedSummary = JSON.parse(latestRecord.reportJson);
    } catch {}

    if (!parsedSummary) {
        return res.json({
            success: true,
            status: 'EMPTY',
            message: '尚未生成有效 AI 个案综合摘要'
        });
    }

    parsedSummary = applyAICaseSummaryAudienceScope(parsedSummary, audienceScope);
    const isStale = latestRecord.sourceFingerprint !== currentFingerprint;

    return res.json({
        success: true,
        status: 'READY',
        stale: isStale,
        recordId: latestRecord.id,
        studentId: student.id,
        audienceScope: latestRecord.audienceScope,
        summary: parsedSummary,
        generatedAt: latestRecord.generatedAt.toISOString(),
        provider: latestRecord.provider,
        model: latestRecord.model
    });
}));

/**
 * POST /api/students/:id/ai-case-summary/generate
 * 生成或重新生成当前角色的 AI 个案综合摘要（仅由前端主动点击触发）
 */
app.post('/api/students/:id/ai-case-summary/generate', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = parseInt(req.params.id, 10);
    if (isNaN(studentId)) {
        return res.status(400).json({ error: '无效的学生 ID' });
    }

    const audienceScope = getAIAudienceScope(req.user);
    if (audienceScope === 'DENY') {
        return res.status(403).json({ error: '权限不足：当前角色无权生成学生个案 AI 摘要' });
    }

    const student = await prisma.student.findUnique({
        where: { id: studentId }
    });
    if (!student || student.isDeleted) {
        return res.status(404).json({ error: '学生档案不存在或已被移除' });
    }

    if (!canAccessStudent(req.user, student)) {
        return res.status(403).json({ error: '权限不足：无法为非管辖范围学生生成个案摘要' });
    }

    const approvedConfig = await loadAIConfigFromDatabase();
    const effectiveKey = approvedConfig.apiKey;
    const effectiveProvider = approvedConfig.provider || 'deepseek';
    const effectiveModel = approvedConfig.selectedModel || 'deepseek-chat';
    const effectiveBaseUrl = approvedConfig.baseUrl || '';

    if (!effectiveKey) {
        return res.status(400).json({
            error: 'AI_SERVICE_NOT_CONFIGURED',
            message: '系统尚未配置有效 AI 密钥，请在系统设置中完成配置。'
        });
    }

    const forceRefresh = Boolean(req.body.forceRefresh);

    const {
        sanitizedEvents,
        riskLevelHistories,
        activeRiskCases,
        caseLogs,
        trendSummary,
        evidenceSummary,
        anomalyResult,
        caseSummaryAIInput,
        currentFingerprint
    } = await getCaseSummaryFactsAndFingerprint(
        studentId,
        student,
        req.user,
        approvedConfig,
        audienceScope
    );

    // 检查缓存复用 (非强制刷新且指纹完全一致)
    if (!forceRefresh) {
        const existingRecord = await prisma.aiAnalysisRecord.findFirst({
            where: {
                studentId,
                analysisType: 'STUDENT_CASE_SUMMARY',
                audienceScope,
                isDeleted: false
            },
            orderBy: { generatedAt: 'desc' }
        });

        if (existingRecord && existingRecord.sourceFingerprint === currentFingerprint) {
            let cachedSummary: any = null;
            try {
                cachedSummary = JSON.parse(existingRecord.reportJson);
            } catch {}

            if (cachedSummary) {
                cachedSummary = applyAICaseSummaryAudienceScope(cachedSummary, audienceScope);
                return res.json({
                    success: true,
                    status: 'READY',
                    cached: true,
                    stale: false,
                    recordId: existingRecord.id,
                    studentId: student.id,
                    audienceScope: existingRecord.audienceScope,
                    summary: cachedSummary,
                    generatedAt: existingRecord.generatedAt.toISOString(),
                    provider: existingRecord.provider,
                    model: existingRecord.model
                });
            }
        }
    }

    // 并发竞争防护
    const lockKey = `${studentId}-${audienceScope}`;
    if (caseSummaryInFlight.has(lockKey)) {
        return res.status(429).json({
            error: 'CONCURRENT_GENERATION_IN_PROGRESS',
            message: '该学生的个案摘要正在生成中，请勿重复发起'
        });
    }

    caseSummaryInFlight.add(lockKey);

    const requestId = `casesum-${Date.now().toString(36)}`;
    try {
        // SSRF 防护检查：自定义 AI 端点在每次实际外部调用前必须重新通过安全校验
        if (effectiveBaseUrl) {
            const endpointCheck = await validateExternalAIEndpointAsync(effectiveBaseUrl);
            if (!endpointCheck.valid) {
                caseSummaryInFlight.delete(lockKey);
                return res.status(400).json({
                    error: 'AI_ENDPOINT_BLOCKED',
                    message: `端点地址不安全 (防 SSRF 拦截): ${endpointCheck.error || '受限或不合规端点'}`
                });
            }
        }

        const promptUserText = buildCaseSummaryPrompt(caseSummaryAIInput, audienceScope);

        let aiOutputText = '';
        const isStandardGeminiSdk = effectiveProvider === 'gemini' && (!effectiveBaseUrl || (!effectiveBaseUrl.includes('/openai') && effectiveBaseUrl.includes('generativelanguage.googleapis.com')));

        if (isStandardGeminiSdk) {
            const ai = new GoogleGenAI({ apiKey: effectiveKey });
            const response = await ai.models.generateContent({
                model: effectiveModel,
                contents: promptUserText,
            });
            aiOutputText = response.text || '';
        } else {
            const cleanBaseUrl = (effectiveBaseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
            const targetUrl = cleanBaseUrl.endsWith('/chat/completions') || cleanBaseUrl.endsWith('/completions')
                ? cleanBaseUrl
                : `${cleanBaseUrl}/chat/completions`;

            const resp = await fetch(targetUrl, {
                method: 'POST',
                redirect: 'error',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${effectiveKey}`
                },
                body: JSON.stringify({
                    model: effectiveModel,
                    messages: [
                        { role: 'system', content: '你是一位严谨的学校心理健康数据分析助理。请严格按要求输出客观事实归纳的 JSON 格式个案摘要。' },
                        { role: 'user', content: promptUserText }
                    ]
                })
            });

            if (!resp.ok) {
                const upstreamStatus = resp.status;
                const isAuthError = upstreamStatus === 401 || upstreamStatus === 403;
                console.error(JSON.stringify(safeFormatAIErrorLog(new Error(`Upstream HTTP ${upstreamStatus}`), {
                    requestId,
                    provider: effectiveProvider,
                    model: effectiveModel,
                    endpoint: `/api/students/${studentId}/ai-case-summary/generate`,
                    statusCode: upstreamStatus
                })));
                return res.status(502).json({
                    error: 'AI_PROVIDER_ERROR',
                    message: isAuthError ? '上游 AI 服务认证失败，请检查 AI 密钥配置' : `AI 服务响应异常 (HTTP ${upstreamStatus})`,
                    requestId,
                    upstreamStatus
                });
            }

            const data: any = await resp.json();
            aiOutputText = data?.choices?.[0]?.message?.content || '';
        }

        let parsedContent: any = null;
        if (aiOutputText) {
            const jsonMatch = aiOutputText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                try { parsedContent = JSON.parse(jsonMatch[0]); } catch {}
            }
        }

        // 严格 Fail-Closed 校验
        if (!parsedContent || typeof parsedContent !== 'object' || !parsedContent.overview || !parsedContent.currentRiskStatus) {
            return res.status(502).json({
                error: 'AI_RESPONSE_INVALID',
                message: 'AI 模型未能返回有效结构化个案摘要',
                requestId
            });
        }

        // 规范化数组字段与默认值
        if (!Array.isArray(parsedContent.recentChanges)) parsedContent.recentChanges = [String(parsedContent.recentChanges || '')].filter(Boolean);
        if (!Array.isArray(parsedContent.evidenceSummary)) parsedContent.evidenceSummary = [String(parsedContent.evidenceSummary || '')].filter(Boolean);
        if (!Array.isArray(parsedContent.attentionPoints)) parsedContent.attentionPoints = [String(parsedContent.attentionPoints || '')].filter(Boolean);
        if (!Array.isArray(parsedContent.suggestedReviewQuestions)) parsedContent.suggestedReviewQuestions = [String(parsedContent.suggestedReviewQuestions || '')].filter(Boolean);
        parsedContent.currentCaseStatus = String(parsedContent.currentCaseStatus || '暂无说明');
        parsedContent.followUpStatus = String(parsedContent.followUpStatus || '暂无说明');

        // 双保险权限脱敏与免责声明注入
        parsedContent = applyAICaseSummaryAudienceScope(parsedContent, audienceScope);

        // 持久化到 AiAnalysisRecord
        const savedRecord = await prisma.aiAnalysisRecord.create({
            data: {
                studentId: student.id,
                testResultId: null,
                analysisType: 'STUDENT_CASE_SUMMARY',
                audienceScope,
                sourceFingerprint: currentFingerprint,
                reportJson: JSON.stringify(parsedContent),
                provider: effectiveProvider,
                model: effectiveModel,
                promptVersion: 'v1.0',
                gatewayVersion: '3.5-A',
                generatedById: req.user?.id || null
            }
        });

        return res.json({
            success: true,
            status: 'READY',
            cached: false,
            stale: false,
            recordId: savedRecord.id,
            studentId: student.id,
            audienceScope: savedRecord.audienceScope,
            summary: parsedContent,
            generatedAt: savedRecord.generatedAt.toISOString(),
            provider: savedRecord.provider,
            model: savedRecord.model
        });
    } catch (err: any) {
        console.error(JSON.stringify(safeFormatAIErrorLog(err, {
            requestId,
            provider: effectiveProvider,
            model: effectiveModel,
            endpoint: `/api/students/${studentId}/ai-case-summary/generate`
        })));
        return res.status(502).json({
            error: 'AI_SERVICE_UNAVAILABLE',
            message: 'AI 研判辅助服务异常，请稍后重试',
            requestId
        });
    } finally {
        caseSummaryInFlight.delete(lockKey);
    }
}));


// Error handling middleware
app.use(errorLogger);

// Static assets & SPA fallback configured in startServer() based on environment


// Verify database connection
async function verifyDatabaseConnection() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log('[Database] ✅ 数据库连接成功！');
    return true;
  } catch (err: any) {
    console.error('--------------------------------------------------');
    console.error('❌ 数据库连接失败，请检查 .env 中的 DATABASE_URL 配置及数据库是否已启动。');
    console.error(`[Database Error]: ${err?.message || err}`);
    console.error('--------------------------------------------------');
    return false;
  }
}

// 字段漂移与数据库结构一致性启动检查 (Fail-Closed: 任何漂移与缺失均阻止服务启动)
async function verifyDatabaseSchemaAndDrift() {
  console.log('[Schema Drift Check] 🔍 正在执行数据库字段与结构完整性校验 (Consultation, Student, RiskCase, RiskSignal, AssessmentRecord, RiskLevelHistory)...');
  try {
    // 1. 验证 Student 表及核心字段
    await prisma.student.findFirst({
      select: {
        id: true,
        studentNumber: true,
        name: true,
        grade: true,
        class: true,
        campus: true,
        warningLevel: true,
        isDeleted: true
      }
    });

    // 2. 验证 Consultation 表及核心字段 (包括新增审计字段 lastModifiedById, lastModifiedByName) 与 Student 关联
    await prisma.consultation.findFirst({
      select: {
        id: true,
        studentId: true,
        teacherId: true,
        topic: true,
        content: true,
        recordType: true,
        lastModifiedById: true,
        lastModifiedByName: true,
        isSharedWithHeadTeacher: true,
        isSharedWithGradeManager: true,
        student: { select: { id: true, studentNumber: true } }
      }
    });

    // 3. 验证 RiskCase 表及核心字段
    await prisma.riskCase.findFirst({
      select: {
        id: true,
        caseNo: true,
        studentId: true,
        warningLevel: true,
        status: true,
        sourceType: true
      }
    });

    // 4. 验证 RiskSignal 表及核心字段
    await prisma.riskSignal.findFirst({
      select: {
        id: true,
        signalNo: true,
        studentId: true,
        status: true,
        warningLevel: true
      }
    });

    // 5. 验证 AssessmentRecord 表及核心字段
    await prisma.assessmentRecord.findFirst({
      select: {
        id: true,
        signalId: true,
        studentId: true,
        assessorId: true,
        riskLevel: true,
        decision: true
      }
    });

    // 6. 验证 RiskLevelHistory 表及完整字段与关联
    await prisma.riskLevelHistory.findFirst({
      select: {
        id: true,
        studentId: true,
        fromLevel: true,
        toLevel: true,
        oldLevel: true,
        newLevel: true,
        changeType: true,
        reason: true,
        changeReason: true,
        sourceType: true,
        sourceId: true,
        operatorId: true,
        approvedBy: true,
        effectiveDate: true,
        createdAt: true,
        student: { select: { id: true, studentNumber: true } },
        operator: { select: { id: true, name: true } }
      }
    });

    // 7. 验证 Notification 表及核心字段
    await prisma.notification.findFirst({
      select: {
        id: true,
        recipientUserId: true,
        actorUserId: true,
        studentId: true,
        type: true,
        title: true,
        body: true,
        isRead: true,
        createdAt: true
      }
    });

    // 8. 验证 ArchiveAccessRequest 表及核心字段与两级审批关系
    await prisma.archiveAccessRequest.findFirst({
      select: {
        id: true,
        studentId: true,
        applicantId: true,
        reason: true,
        status: true,
        psychologyReviewerId: true,
        adminReviewerId: true,
        expiresAt: true
      }
    });

    // 9. 验证 AuditLog 扩展溯源字段
    await prisma.auditLog.findFirst({
      select: {
        id: true,
        userId: true,
        action: true,
        targetType: true,
        targetId: true,
        actorNameSnapshot: true,
        actorRoleSnapshot: true,
        httpMethod: true,
        requestPath: true,
        requestId: true,
        statusCode: true,
        success: true,
        userAgent: true,
        studentId: true
      }
    });

    // 10. 验证 TestResult 来源溯源与存证字段
    await prisma.testResult.findFirst({
      select: {
        id: true,
        studentId: true,
        createdById: true,
        createdByNameSnapshot: true,
        createdByRoleSnapshot: true,
        sourceChannel: true
      }
    });

    console.log('[Schema Drift Check] ✅ 全部核心业务表结构与字段校验通过，零字段漂移！');
  } catch (err: any) {
    console.error('===============================================================');
    console.error('❌ [FATAL SCHEMA DRIFT DETECTED] 数据库存在字段漂移或缺少表结构！');
    console.error(`详细错误原因: ${err?.message || err}`);
    console.error('严禁带伤启动服务！请先运行 npx prisma migrate deploy 完成增量迁移！');
    console.error('Fail-Closed 立即退出 Node 进程 (exit code 1)...');
    console.error('===============================================================');
    process.exit(1);
  }
}

// Auto seed default admin if user table is empty (Development ONLY)
async function autoSeedDefaultAdmin() {
  const isProd = process.env.NODE_ENV === 'production';
  try {
    const userCount = await prisma.user.count();
    if (userCount === 0) {
      if (isProd) {
        console.error('❌ [CRITICAL] 生产数据库未检测到管理员账户，禁止自动创建默认弱口令管理员，请管理员通过正规初始化脚本人工处理！');
        return;
      }
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await prisma.user.create({
        data: {
          username: 'admin',
          password: hashedPassword,
          name: '系统管理员',
          role: 'admin',
        },
      });
      console.log('[SUCCESS] [开发环境] 检测到数据库无用户，已自动创建开发用默认管理员账号: admin / admin123');
    }
  } catch (err: any) {
    console.error('[Auto Seed Error]:', err?.message || err);
  }
}

async function startServer() {
  const isDbConnected = await verifyDatabaseConnection();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isDbConnected) {
    if (isProd) {
      console.error('❌ [FATAL] 生产环境下数据库无法连接，Fail-Closed 中止启动！');
      process.exit(1);
    } else {
      console.warn('⚠️ [DEV WARNING] 数据库连接未就绪，开发模式继续等待或离线运行。');
    }
  } else {
    // 必须通过 Fail-Closed 字段与结构校验，若失败函数内部会直接 process.exit(1)
    await verifyDatabaseSchemaAndDrift();

    try {
      if (!isProd) {
        await ensureDatabaseSchemaTables();
        await autoSeedDefaultAdmin();
      } else {
        // 生产环境只执行只读审计，绝不产生业务数据与表结构写入
        const userCount = await prisma.user.count();
        if (userCount === 0) {
          console.error('❌ [CRITICAL] 生产数据库未检测到管理员账户，请人工处理。');
        }
      }
      // 无论开发还是生产环境，启动时均只执行只读审计
      await auditDatabaseNaming();
    } catch (e: any) {
      console.warn('[Database Audit Warning]:', e?.message || e);
    }
  }

  // Frontend SPA serving: Vite dev middleware in development, static dist in production
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('[Server] ⚡ Vite dev middleware mounted for development.');
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      const indexPath = path.resolve(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Not Found: dist/index.html not built. Run npm run build.');
      }
    });
    console.log('[Server] 📦 Serving production static bundle from:', distPath);
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Running on http://localhost:${PORT}`);
  });

  let isShuttingDown = false;
  const handleShutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[Server] Received ${signal}, starting graceful shutdown...`);

    server.close(async (err) => {
      if (err) {
        console.error('[Server] Error closing HTTP server:', err);
      } else {
        console.log('[Server] HTTP server successfully closed.');
      }
      try {
        await prisma.$disconnect();
        console.log('[Prisma] Database connection closed.');
      } catch (dbErr) {
        console.error('[Prisma] Error disconnecting from database:', dbErr);
      }
      process.exit(0);
    });

    setTimeout(() => {
      console.error('[Server] Graceful shutdown timeout (10s), forcefully terminating process.');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startServer();


import core from './aiDataGatewayCore.cjs';

export enum AIDataClassification {
  PUBLIC = 'PUBLIC',
  INTERNAL = 'INTERNAL',
  SENSITIVE = 'SENSITIVE',
  HIGH_SENSITIVE = 'HIGH_SENSITIVE'
}

export const UNIFIED_AI_DISCLAIMER: string = core.UNIFIED_AI_DISCLAIMER;
export const AI_FIELD_POLICY: Record<string, { classification: string; action: string; description: string }> = core.AI_FIELD_POLICY;

export interface GradeMinimizationResult {
  gradeStage: string;
  gradeText: string;
  classText: string;
  displayTag: string;
}

export interface SuicideRiskSemanticResult {
  riskFlag: boolean;
  riskLevelTag: 'NORMAL' | 'ATTENTION' | 'WARNING' | 'CRITICAL';
  semanticSummary: string;
}

export interface SafeTestItem {
  testName: string;
  score: number | string;
  level: string;
  suggestionSummary: string;
}

export interface SafeConsultationItem {
  date: string;
  type: string;
  topic: string;
  riskLevel: string;
  summary: string;
}

export interface SafeTalkItem {
  date: string;
  topic: string;
  moodScore: number | string;
  brief: string;
}

export interface SafeRiskSignalItem {
  sourceType: string;
  warningLevel: number;
  status: string;
  priority: string;
  createdAt: string;
}

export interface StudentSafeAIContext {
  studentAlias: string;
  gradeStage: string;
  gradeText: string;
  warningLevel: number;
  medicalSemantic: string;
  suicideRiskSemantic: SuicideRiskSemanticResult;
  lifeEventsSemantic: string;
  supportNetworkSemantic: string;
  psyTests: SafeTestItem[];
  talkSummaries: SafeTalkItem[];
  consultationSummaries: SafeConsultationItem[];
  riskSignalSummaries: SafeRiskSignalItem[];
  disclaimer: string;
}

export interface EndpointValidationResult {
  valid: boolean;
  error?: string;
}

export const sanitizeFreeTextForAI = core.sanitizeFreeTextForAI as (text: string | null | undefined) => string;
export const generateEphemeralStudentAlias = core.generateEphemeralStudentAlias as (studentId?: string | number | null) => string;
export const isPrivateOrRestrictedIP = core.isPrivateOrRestrictedIP as (ip?: string | null) => boolean;
export const validateExternalAIEndpoint = core.validateExternalAIEndpoint as (rawUrl: string) => EndpointValidationResult;
export const validateExternalAIEndpointAsync = core.validateExternalAIEndpointAsync as (rawUrl: string) => Promise<EndpointValidationResult>;
export const applyAIFieldPolicy = core.applyAIFieldPolicy as (data: any, classificationScope?: string) => any;
export const minimizeGradeAndClass = core.minimizeGradeAndClass as (grade?: string | null, className?: string | null, options?: { includeClass?: boolean }) => GradeMinimizationResult;
export const transformMedicalHistoryForAI = core.transformMedicalHistoryForAI as (medicalHistory?: string | null) => string;
export const transformSuicideRiskForAI = core.transformSuicideRiskForAI as (suicideRisk?: string | null) => SuicideRiskSemanticResult;
export const transformLifeEventsForAI = core.transformLifeEventsForAI as (lifeEvents?: string | null) => string;
export const minimizePsychologicalTestsForAI = core.minimizePsychologicalTestsForAI as (psyTests?: any[]) => SafeTestItem[];
export const minimizeConsultationsForAI = core.minimizeConsultationsForAI as (consultations?: any[], userRole?: string) => SafeConsultationItem[];
export const minimizeTalkRecordsForAI = core.minimizeTalkRecordsForAI as (talkRecords?: any[]) => SafeTalkItem[];
export const minimizeRiskSignalsForAI = core.minimizeRiskSignalsForAI as (signals?: any[]) => SafeRiskSignalItem[];
export const buildStudentAIContext = core.buildStudentAIContext as (data: any, options?: { userRole?: string; includeClass?: boolean }) => StudentSafeAIContext;
export const buildTestResultAIInput = core.buildTestResultAIInput as (testResult: any) => Record<string, any>;
export const verifyAiResponseStudentIdentity = core.verifyAiResponseStudentIdentity as (requestedStudentId: number | string, aiResponse: any) => { valid: boolean; error?: string };
export const verifyAiResponseTestResultIdentity = core.verifyAiResponseTestResultIdentity as (requestedStudentId: number | string, requestedTestResultId: number | string, aiResponse: any) => { valid: boolean; error?: string };
export const safeFormatAIErrorLog = core.safeFormatAIErrorLog as (error: any, context?: any) => any;
export const canonicalStringify = core.canonicalStringify as (obj: any) => string;
export type AIAudienceScope = 'FULL' | 'GRADE_SUMMARY' | 'HOMEROOM_SUMMARY' | 'STANDARD' | 'DENY';
export const getAIAudienceScope = core.getAIAudienceScope as (user: any) => AIAudienceScope;
export const buildAIAnalysisFingerprint = core.buildAIAnalysisFingerprint as (params: {
  analysisType: string;
  audienceScope?: string | null;
  studentId: number | string;
  testResultId?: number | string | null;
  safeContext: any;
  provider: string;
  model: string;
  promptVersion?: string;
  gatewayVersion?: string;
}) => string;

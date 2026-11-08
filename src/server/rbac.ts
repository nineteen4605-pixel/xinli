import rbacCore from './rbacCore.cjs';

export const cleanGradeName = rbacCore.cleanGradeName as (str?: string | null) => string;
export const normalizeGrade = rbacCore.normalizeGrade as (gradeInput?: string | null) => string;
export const normalizeClass = rbacCore.normalizeClass as (classInput?: string | null, gradeInput?: string | null) => string;
export const isFullBusinessRole = rbacCore.isFullBusinessRole as (userOrRole: any) => boolean;
export const canAccessStudent = rbacCore.canAccessStudent as (user: any, student: { grade?: string | null; class?: string | null } | null | undefined) => boolean;
export const buildConsultationAccessWhere = rbacCore.buildConsultationAccessWhere as (user: any, recordType?: 'talk' | 'counseling' | 'all') => any;
export const applyAIReportAudienceScope = rbacCore.applyAIReportAudienceScope as <T = any>(reportJsonOrObject: T, audienceScope?: string) => T;
export const sanitizeRiskTimelineEventForRole = rbacCore.sanitizeRiskTimelineEventForRole as (event: any, userOrRole: any) => any;
export const getRiskRank = rbacCore.getRiskRank as (level?: number | null) => number | null;
export type RiskChangeDirection = 'WORSENING' | 'IMPROVING' | 'STABLE' | 'INSUFFICIENT_DATA';
export const compareRiskLevel = rbacCore.compareRiskLevel as (fromLevel?: number | null, toLevel?: number | null) => RiskChangeDirection;
export const classifyRiskChange = rbacCore.classifyRiskChange as (fromLevel?: number | null, toLevel?: number | null) => RiskChangeDirection;

export type EvidenceCategory =
  | 'FORMAL_RISK_DECISION'
  | 'FORMAL_CASE'
  | 'PROFESSIONAL_ASSESSMENT'
  | 'STANDARDIZED_TEST'
  | 'RISK_SIGNAL'
  | 'OBSERVATION'
  | 'INCIDENT'
  | 'FOLLOW_UP'
  | 'TALK'
  | 'COUNSELING'
  | 'INTERVENTION';

export type EvidenceSourceGroup =
  | 'FORMAL_MANAGEMENT'
  | 'PSYCHOLOGICAL_PROFESSIONAL'
  | 'STANDARDIZED_ASSESSMENT'
  | 'TEACHER_OBSERVATION'
  | 'DAILY_MANAGEMENT'
  | 'FOLLOW_UP_INTERVENTION';

export type MultiSourceStatus =
  | 'MULTI_SOURCE'
  | 'SINGLE_SOURCE'
  | 'NO_EVIDENCE';

export const mapTimelineEventToEvidenceCategory = rbacCore.mapTimelineEventToEvidenceCategory as (eventType?: string | null) => EvidenceCategory | null;
export const mapTimelineEventToSourceGroup = rbacCore.mapTimelineEventToSourceGroup as (categoryOrEventType?: string | null) => EvidenceSourceGroup | null;
export const computeMultiSourceStatus = rbacCore.computeMultiSourceStatus as (sourceGroupCount?: number | null) => MultiSourceStatus;
export const isFormalEvidence = rbacCore.isFormalEvidence as (categoryOrEventType?: string | null) => boolean;
export const isRiskCaseActive = rbacCore.isRiskCaseActive as (status?: string | null) => boolean;
export const isCaseFollowUpAction = rbacCore.isCaseFollowUpAction as (actionType?: string | null) => boolean;

export type RiskAnomalySeverity =
  | 'INFO'
  | 'ATTENTION'
  | 'HIGH_ATTENTION';

export type RiskAnomalyType =
  | 'RAPID_LEVEL_WORSENING'
  | 'REPEATED_LEVEL_CHANGES'
  | 'EVENT_DENSITY_SPIKE'
  | 'MULTI_SOURCE_CONVERGENCE'
  | 'HIGH_RISK_WITHOUT_ACTIVE_CASE'
  | 'ACTIVE_CASE_WITHOUT_RECENT_FOLLOWUP'
  | 'PROLONGED_HIGH_RISK'
  | 'NEW_RISK_AFTER_STABLE_PERIOD';

export interface RiskAnomaly {
  anomalyKey: string;
  type: RiskAnomalyType;
  severity: RiskAnomalySeverity;
  detectedAt: string;
  title: string;
  description: string;
  evidenceCount: number;
  relatedEventKeys: string[];
  ruleVersion: string;
  requiresReview: boolean;
}

export interface StudentRiskAnomaliesSummary {
  anomalyCount: number;
  highAttentionCount: number;
  attentionCount: number;
  infoCount: number;
  requiresReview: boolean;
}

export interface StudentRiskAnomaliesResult {
  windowDays: number;
  summary: StudentRiskAnomaliesSummary;
  anomalies: RiskAnomaly[];
}

export const detectRapidLevelWorsening = rbacCore.detectRapidLevelWorsening as (studentId: number, riskHistories: any[], now?: Date) => RiskAnomaly | null;
export const detectRepeatedLevelChanges = rbacCore.detectRepeatedLevelChanges as (studentId: number, riskHistories: any[], windowDays?: number, now?: Date) => RiskAnomaly | null;
export const detectEventDensitySpike = rbacCore.detectEventDensitySpike as (studentId: number, options?: any, now?: Date) => RiskAnomaly | null;
export const detectMultiSourceConvergence = rbacCore.detectMultiSourceConvergence as (studentId: number, sanitizedEvents: any[], now?: Date) => RiskAnomaly | null;
export const detectHighRiskWithoutActiveCase = rbacCore.detectHighRiskWithoutActiveCase as (studentId: number, warningLevel?: number | null, activeRiskCasesCount?: number, now?: Date) => RiskAnomaly | null;
export const detectCaseWithoutRecentFollowup = rbacCore.detectCaseWithoutRecentFollowup as (studentId: number, options?: any) => RiskAnomaly | null;
export const detectProlongedHighRisk = rbacCore.detectProlongedHighRisk as (studentId: number, warningLevel?: number | null, daysAtCurrentLevel?: number | null, now?: Date) => RiskAnomaly | null;
export const detectNewRiskAfterStablePeriod = rbacCore.detectNewRiskAfterStablePeriod as (studentId: number, sortedRiskHistories: any[], studentCreatedAt?: any, now?: Date) => RiskAnomaly | null;
export const detectStudentRiskAnomalies = rbacCore.detectStudentRiskAnomalies as (params?: any) => StudentRiskAnomaliesResult;

export interface AiCaseSummaryContent {
  overview: string;
  currentRiskStatus: string;
  recentChanges: string[];
  evidenceSummary: string[];
  currentCaseStatus: string;
  followUpStatus: string;
  attentionPoints: string[];
  suggestedReviewQuestions: string[];
  limitations: string;
  [key: string]: any;
}

export const UNIFIED_CASE_SUMMARY_LIMITATIONS = rbacCore.UNIFIED_CASE_SUMMARY_LIMITATIONS as string;
export const computeCaseSummaryFingerprint = rbacCore.computeCaseSummaryFingerprint as (params: any) => string;
export const applyAICaseSummaryAudienceScope = rbacCore.applyAICaseSummaryAudienceScope as (summaryContent: any, audienceScope: string) => AiCaseSummaryContent;
export const buildCaseSummaryPrompt = rbacCore.buildCaseSummaryPrompt as (params: any, audienceScope?: string) => string;



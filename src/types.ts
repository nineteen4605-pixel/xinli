export interface User {
  id: number;
  username: string;
  name: string;
  role: 'admin' | 'grade_director' | 'grade_admin' | 'psychology_teacher' | 'homeroom_teacher' | 'moral_leader';
  grade?: string;
  gradeId?: number;
  className?: string;
  phone?: string;
  avatar?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type WarningLevel = 0 | 1 | 2 | 3 | 4;

export interface Student {
  id: number;
  studentNumber: string;
  name: string;
  gender: string;
  grade: string;
  gradeId?: number;
  class: string;
  warningLevel: WarningLevel | number; // 0: 正常, 1: 一级高危, 2: 二级重点预警, 3: 三级关注, 4: 四级重点关怀
  isStaticFlag?: boolean;
  staticTags?: string[];
  dynamicEvents?: string[];
  softWarning?: boolean; // Violet micro-warning flag
  privacyStatus?: string; // e.g., "心理老师已跟进", "定期关怀中"
  encryptedHistory?: boolean;
  decryptedUntil?: string;
  parentContact?: string;
  dormitory?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Consultation {
  id: number;
  studentId: number;
  studentName: string;
  studentGrade: string;
  studentClass: string;
  date: string;
  timeSlot?: string;
  teacherName: string;
  type: string;
  appeal?: string;
  assessment?: string;
  recommendations?: string;
  content: string;
  riskLevel: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  recordType?: 'consultation' | 'talk';
  category?: string;
  moodScore?: number;
  intervention?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MicroReport {
  id: number;
  studentId: number;
  studentName: string;
  className: string;
  gradeName?: string;
  reporterName: string;
  timestamp: string;
  tags: string[];
  note?: string;
  mood?: string;
  location?: string;
  createdAt?: string;
}

export interface CrisisSOPTask {
  nodeId: number;
  nodeTitle: string;
  roleTitle: string;
  responsible: string;
  status: 'pending' | 'in_progress' | 'completed';
  completedAt?: string;
  data: Record<string, any>;
}

export interface Incident {
  id: number;
  studentName: string;
  grade: string;
  class: string;
  date: string;
  type: string;
  description: string;
  attachments?: string;
  sopActive?: boolean;
  sopTasks?: CrisisSOPTask[];
  status?: string;
  level?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ClassItem {
  id?: number;
  name: string;
  className?: string;
  gradeId?: number;
  gradeName?: string;
  studentCount?: number;
  homeroomTeacher?: string;
  homeroomTeacherId?: number;
}

export interface GradeItem {
  id: number;
  name: string;
  code?: string;
  level?: string;
  classes?: ClassItem[] | string[];
  studentCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiResponse<T = any> {
  code: number;
  message?: string;
  data: T;
  success?: boolean;
  total?: number;
}

// Stage 3.4-C: Multi-Source Risk Evidence Types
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

export interface StudentRiskEvidenceSummary {
  currentLevel: number;
  totalEvidenceCount: number;
  sourceGroupCount: number;
  categoryCount: number;
  hasFormalRiskCase: boolean;
  activeRiskCaseCount: number;
  formalDecisionCount: number;
  professionalAssessmentCount: number;
  standardizedTestCount: number;
  riskSignalCount: number;
  observationCount: number;
  incidentCount: number;
  followUpCount: number;
  talkCount: number;
  counselingCount: number;
  interventionCount: number;
  multiSourceStatus: MultiSourceStatus;
}

export interface StudentRiskEvidenceItem {
  eventKey: string;
  eventType: string;
  category: EvidenceCategory;
  sourceGroup: EvidenceSourceGroup;
  occurredAt: string;
  title: string;
  summary?: string;
  severity?: number | null;
  status?: string | null;
  isFormal: boolean;
  isMasked?: boolean;
  isSummaryOnly?: boolean;
}

export interface StudentRiskEvidenceResponse {
  success: boolean;
  student: {
    id: number;
    name: string;
    warningLevel: number;
  };
  windowDays: number;
  summary: StudentRiskEvidenceSummary;
  sourceGroups: Array<{
    sourceGroup: EvidenceSourceGroup;
    count: number;
    latestOccurredAt: string | null;
  }>;
  categories: Array<{
    category: EvidenceCategory;
    count: number;
    latestOccurredAt: string | null;
  }>;
  evidence: StudentRiskEvidenceItem[];
}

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

export interface StudentRiskAnomaliesResponse {
  success: boolean;
  student: {
    id: number;
    name: string;
    warningLevel: number;
  };
  windowDays: number;
  summary: StudentRiskAnomaliesSummary;
  anomalies: RiskAnomaly[];
}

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

export interface AiCaseSummaryResponse {
  success: boolean;
  status: 'EMPTY' | 'READY';
  stale?: boolean;
  cached?: boolean;
  recordId?: number;
  studentId?: number;
  audienceScope?: string;
  summary?: AiCaseSummaryContent;
  generatedAt?: string;
  provider?: string;
  model?: string;
  message?: string;
  error?: string;
}



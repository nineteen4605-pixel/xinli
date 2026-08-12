export interface User {
  id: number;
  username: string;
  name: string;
  role: 'admin' | 'grade_director' | 'grade_admin' | 'psychology_teacher' | 'homeroom_teacher' | 'moral_leader';
  grade?: string;
  className?: string;
}

export interface Student {
  id: number;
  studentNumber: string;
  name: string;
  gender: string;
  grade: string;
  class: string;
  warningLevel: number; // 0, 1, 2, 3
  isStaticFlag?: boolean;
  staticTags?: string[];
  dynamicEvents?: string[];
  softWarning?: boolean; // Violet micro-warning flag
  privacyStatus?: string; // e.g., "心理老师已跟进", "定期关怀中"
  encryptedHistory?: boolean;
  decryptedUntil?: string;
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
  status: 'pending' | 'confirmed' | 'completed';
}

export interface MicroReport {
  id: number;
  studentId: number;
  studentName: string;
  className: string;
  reporterName: string;
  timestamp: string;
  tags: string[];
  note?: string;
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
}

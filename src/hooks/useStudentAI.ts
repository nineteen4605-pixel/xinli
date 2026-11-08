import { useState, useRef, useCallback } from 'react';
import { message } from 'antd';
import { axiosInstance } from '../App';

export interface AIAnalysisDimension {
  title: string;
  score?: number; // 0 - 100
  level: 'normal' | 'attention' | 'warning' | 'high_risk';
  levelText: string;
  description: string;
  evidence: string[];
}

export interface StudentAIReport {
  studentId: number | string;
  studentName: string;
  gender?: string;
  grade?: string;
  className?: string;
  generatedAt: string;
  riskOverallLevel: '低风险' | '四级重点关怀' | '关注级 (三级)' | '预警级 (二级)' | '高危级 (一级)' | string;
  riskLevelBadge: 'green' | 'blue' | 'gold' | 'orange' | 'red' | string;
  overallSummary: string;
  dimensions: {
    emotionAndStress: AIAnalysisDimension;
    interpersonalAndSupport: AIAnalysisDimension;
    academicAndBehavior: AIAnalysisDimension;
    crisisFactors: AIAnalysisDimension;
  };
  homeroomTeacherAdvice: {
    dailyObservation: string[];
    conversationSkills: string[];
    familyCooperation: string;
  };
  psyTeacherAdvice?: {
    clinicalAssessment: string;
    interventionPlan: string[];
    trackingFrequency: string;
  };
  dataSourceStats?: {
    basicFieldsCount?: number;
    testsCount?: number;
    talksCount?: number;
    consultationsCount?: number;
    warningsCount?: number;
  };
  disclaimer: string;
}

export interface StudentAIPayload {
  basicInfo: {
    id: number | string;
    studentNumber?: string;
    name: string;
    gender?: string;
    grade?: string;
    class?: string;
    warningLevel?: number;
    homeAddress?: string;
    medicalHistory?: string;
    supportMembers?: string;
    lifeEvents?: string;
    issueSummary?: string;
    suicideRisk?: string;
    parentContact?: string;
    notes?: string;
  };
  psyTests?: any[];
  talkRecords?: any[];
  consultations?: any[];
  warnings?: any[];
}

export function useStudentAI() {
  const [loading, setLoading] = useState(false);
  const [fetchingCache, setFetchingCache] = useState(false);
  const [aiReport, setAiReport] = useState<StudentAIReport | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [identityMismatch, setIdentityMismatch] = useState(false);

  // 防抖锁定，防止短时间内重复点击
  const lastRequestTimeRef = useRef<number>(0);
  const activeStudentIdRef = useRef<number | string | null>(null);

  // 七、学生切换立即清除旧画像，然后从持久化接口 GET /api/students/:id/ai-analysis
  const fetchCachedAIAnalysis = useCallback(async (studentId: number | string) => {
    if (!studentId) {
      setAiReport(null);
      setError(null);
      setIsStale(false);
      setIdentityMismatch(false);
      activeStudentIdRef.current = null;
      return;
    }

    activeStudentIdRef.current = studentId;
    // 立即清空旧报告，绝不残留展示前一个学生
    setAiReport(null);
    setError(null);
    setIsStale(false);
    setIdentityMismatch(false);
    setFetchingCache(true);

    try {
      const res = await axiosInstance.get(`/students/${studentId}/ai-analysis`);
      // 若在请求返回前学生已切换，放弃处理
      if (activeStudentIdRef.current !== studentId) {
        return;
      }

      if (res.data?.cached) {
        const rawReport = res.data.report || res.data;
        const resStudentId = Number(res.data.studentId || rawReport.studentId);
        const currentStudentId = Number(studentId);

        // 五、响应身份强校验
        if (resStudentId !== currentStudentId) {
          console.error(`[SECURITY_FAIL] Student profile identity mismatch: expected ${currentStudentId}, got ${resStudentId}`);
          setIdentityMismatch(true);
          setError('REPORT_IDENTITY_MISMATCH');
          setAiReport(null);
          return;
        }

        setAiReport(rawReport);
        setIsStale(Boolean(res.data.stale));
      } else {
        setAiReport(null);
        setIsStale(false);
      }
    } catch (err: any) {
      if (activeStudentIdRef.current !== studentId) return;
      if (err?.response?.status !== 404) {
        const errMsg = err?.response?.data?.message || err?.response?.data?.error || '读取已存档 AI 研判失败';
        setError(errMsg);
      }
    } finally {
      if (activeStudentIdRef.current === studentId) {
        setFetchingCache(false);
      }
    }
  }, []);

  // 六、只有点击生成，才 POST /api/students/:id/ai-analysis
  const generateAIAnalysis = useCallback(async (studentId: number | string, forceRefresh = false) => {
    const now = Date.now();
    if (!forceRefresh && now - lastRequestTimeRef.current < 2000) {
      message.info('正在分析中，请勿频繁点击...');
      return;
    }
    lastRequestTimeRef.current = now;

    if (!studentId) {
      message.error('无效的学生编号，无法进行 AI 分析');
      return;
    }

    activeStudentIdRef.current = studentId;
    setLoading(true);
    setError(null);
    setIdentityMismatch(false);

    try {
      const res = await axiosInstance.post(`/students/${studentId}/ai-analysis`, {
        forceRefresh: true
      }, { timeout: 45000 });

      if (activeStudentIdRef.current !== studentId) return;

      const rawReport = res.data.report || res.data;
      const resStudentId = Number(res.data.studentId || rawReport.studentId);
      const currentStudentId = Number(studentId);

      // 五、响应身份强校验
      if (resStudentId !== currentStudentId) {
        console.error(`[SECURITY_FAIL] Student profile generation identity mismatch: expected ${currentStudentId}, got ${resStudentId}`);
        setIdentityMismatch(true);
        setError('REPORT_IDENTITY_MISMATCH');
        setAiReport(null);
        message.error('报告身份校验不一致，已被安全拦截！');
        return;
      }

      if (rawReport && (rawReport.dimensions || rawReport.overallSummary)) {
        setAiReport(rawReport);
        setIsStale(false);
        message.success('已完成 AI 综合研判画像生成并持久化！');
      } else {
        // 八、严禁 fallback 冒充 AI，失败返回明确错误
        const errMsg = res.data?.message || '模型未能返回有效结构化研判报告';
        setError(errMsg);
        message.error(errMsg);
      }
    } catch (err: any) {
      if (activeStudentIdRef.current !== studentId) return;
      // 八、严禁 fallback 冒充 AI，必须向用户展示真实失败原因
      const errMsg = err?.response?.data?.message || err?.response?.data?.error || 'AI 综合研判服务异常，请检查配置或重试';
      setError(errMsg);
      message.error(errMsg);
    } finally {
      if (activeStudentIdRef.current === studentId) {
        setLoading(false);
      }
    }
  }, []);

  // 兼容原有接口调用的别名
  const fetchAIAnalysis = useCallback(async (payload: StudentAIPayload, forceRefresh = false) => {
    const studentId = payload?.basicInfo?.id;
    if (!studentId) {
      message.error('无效的学生数据');
      return;
    }
    await generateAIAnalysis(studentId, forceRefresh);
  }, [generateAIAnalysis]);

  const resetReport = useCallback(() => {
    activeStudentIdRef.current = null;
    setAiReport(null);
    setError(null);
    setIsStale(false);
    setIdentityMismatch(false);
    setLoading(false);
    setFetchingCache(false);
  }, []);

  return {
    loading,
    fetchingCache,
    aiReport,
    isStale,
    error,
    identityMismatch,
    fetchCachedAIAnalysis,
    generateAIAnalysis,
    fetchAIAnalysis,
    resetReport
  };
}

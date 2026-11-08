import React, { useState, useEffect } from 'react';
import { Button, Tag, Alert, Spin, message } from 'antd';
import { Sparkles, Brain, AlertTriangle, ShieldCheck, MessageSquareText, FileText, RefreshCw, AlertCircle } from 'lucide-react';
import { axiosInstance } from '../App';

export interface ScaleData {
  id?: number | string;
  testId?: number | string;
  studentId?: number | string;
  studentName?: string;
  name?: string;
  grade?: string;
  class?: string;
  testName?: string;
  testType?: string;
  score?: number | string;
  level?: string;
  alertLevel?: number | string;
  suggestion?: string;
  questions?: Array<{ question: string; answer: string | number }>;
}

export interface AIReportResult {
  riskLevel: string;
  riskLevelBadge: string;
  coreDimensions: string[];
  interventions: string[];
  summaryAnalysis: string;
  disclaimer: string;
}

export interface AIInterpretationCardProps {
  key?: React.Key;
  studentId: number | string;
  testResultId: number | string;
  scaleData?: ScaleData;
  initialReport?: AIReportResult | null;
  onReportGenerated?: (report: AIReportResult) => void;
}

export default function AIInterpretationCard({
  studentId,
  testResultId,
  scaleData,
  initialReport,
  onReportGenerated
}: AIInterpretationCardProps) {
  const [loading, setLoading] = useState(false);
  const [fetchingCache, setFetchingCache] = useState(false);
  const [report, setReport] = useState<AIReportResult | null>(initialReport || null);
  const [isStale, setIsStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [identityMismatch, setIdentityMismatch] = useState(false);

  // 跨异步与多卡片切换身份令牌
  const activeIdentityRef = React.useRef<string>(`${studentId}:${testResultId}`);

  // 四、身份切换必须立即清理旧报告并先执行 GET /api/test-results/:id/ai-analysis
  useEffect(() => {
    const currentIdentity = `${studentId}:${testResultId}`;
    activeIdentityRef.current = currentIdentity;
    setReport(null);
    setError(null);
    setIsStale(false);
    setIdentityMismatch(false);

    if (!testResultId) {
      return;
    }

    let isCancelled = false;
    setFetchingCache(true);

    axiosInstance.get(`/test-results/${testResultId}/ai-analysis`)
      .then(res => {
        if (isCancelled || activeIdentityRef.current !== currentIdentity) return;
        if (res.data?.cached && res.data?.report) {
          // 五、响应身份强校验
          const resStudentId = Number(res.data.studentId);
          const resTestId = Number(res.data.testResultId);
          const currentStudentId = Number(studentId);
          const currentTestId = Number(testResultId);

          if (resStudentId !== currentStudentId || resTestId !== currentTestId) {
            console.error(`[SECURITY_FAIL] REPORT_IDENTITY_MISMATCH: expected student ${currentStudentId} test ${currentTestId}, got student ${resStudentId} test ${resTestId}`);
            setError('REPORT_IDENTITY_MISMATCH');
            setIdentityMismatch(true);
            setReport(null);
            return;
          }

          setReport(res.data.report);
          setIsStale(Boolean(res.data.stale));
        } else {
          setReport(null);
        }
      })
      .catch(err => {
        if (isCancelled || activeIdentityRef.current !== currentIdentity) return;
        if (err?.response?.status !== 404) {
          setError(err?.response?.data?.message || err?.response?.data?.error || '获取历史 AI 解读失败');
        }
      })
      .finally(() => {
        if (!isCancelled && activeIdentityRef.current === currentIdentity) {
          setFetchingCache(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [studentId, testResultId]);

  // 三、只有用户点击按钮，才调用 POST /api/test-results/:id/ai-analysis
  const handleGenerateAIReport = async () => {
    if (!testResultId) {
      message.error('无效的测评记录编号');
      return;
    }

    const requestIdentity = `${studentId}:${testResultId}`;
    setLoading(true);
    setError(null);
    setIdentityMismatch(false);

    try {
      const res = await axiosInstance.post(`/test-results/${testResultId}/ai-analysis`, {
        forceRefresh: true
      });

      // 响应返回后，在任何 setReport 前校验 activeIdentityRef
      if (activeIdentityRef.current !== requestIdentity) {
        return;
      }

      if (res.data?.report) {
        // 五、响应身份强校验
        const resStudentId = Number(res.data.studentId);
        const resTestId = Number(res.data.testResultId);
        const currentStudentId = Number(studentId);
        const currentTestId = Number(testResultId);

        if (resStudentId !== currentStudentId || resTestId !== currentTestId) {
          setError('REPORT_IDENTITY_MISMATCH');
          setIdentityMismatch(true);
          setReport(null);
          message.error('报告身份校验不一致，已被安全拦截！');
          return;
        }

        const generatedReport = res.data.report;
        setReport(generatedReport);
        setIsStale(false);
        if (onReportGenerated) {
          onReportGenerated(generatedReport);
        }
        message.success('AI 解读报告已生成并成功持久化！');
      } else {
        const msg = res.data?.message || '生成失败：模型未能返回有效结构化报告';
        setError(msg);
        message.error(msg);
      }
    } catch (err: any) {
      if (activeIdentityRef.current !== requestIdentity) {
        return;
      }
      const errMsg = err?.response?.data?.message || err?.response?.data?.error || 'AI 研判辅助服务异常，请检查配置或稍后重试';
      setError(errMsg);
      message.error(errMsg);
    } finally {
      if (activeIdentityRef.current === requestIdentity) {
        setLoading(false);
      }
    }
  };

  return (
    <div className="mt-4 space-y-4">
      {/* 身份不匹配强拦截安全提示 */}
      {identityMismatch && (
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle className="text-red-500" size={18} />}
          message="报告身份校验不匹配 (REPORT_IDENTITY_MISMATCH)"
          description="系统检测到返回的 AI 报告归属身份与当前查看的学生或测评记录不符，已执行安全拦截，禁止展示跨学生数据。"
          className="rounded-xl border-red-200 bg-red-50 text-red-900"
        />
      )}

      {/* 其它通用错误提示 */}
      {error && !identityMismatch && (
        <Alert
          type="warning"
          showIcon
          message="AI 解读提示"
          description={error}
          className="rounded-xl border-amber-200 bg-amber-50 text-amber-900"
        />
      )}

      {/* 正在检索历史持久化记录时的静默等待状态 */}
      {fetchingCache && (
        <div className="py-6 flex items-center justify-center gap-2 text-slate-400 text-xs">
          <Spin size="small" />
          <span>正在读取该测评的已存档 AI 解读...</span>
        </div>
      )}

      {/* 未生成解读状态：仅在查询结束且无缓存时展示 */}
      {!fetchingCache && !report && !identityMismatch && (
        <div className="flex flex-col items-center justify-center py-6 px-4 bg-white/[0.03] border border-dashed border-white/10 rounded-2xl text-center space-y-3">
          <div className="text-sm font-medium text-slate-300">尚未生成AI解读</div>
          <p className="text-xs text-slate-400 max-w-sm">
            点击下方按钮可由受控安全网关向大模型发起结构化分析，生成后将自动持久化至数据库。
          </p>
          <Button
            size="middle"
            onClick={handleGenerateAIReport}
            loading={loading}
            className="h-10 px-6 rounded-xl bg-slate-900 text-cyan-300 border border-cyan-500/40 hover:bg-slate-800 hover:text-cyan-200 transition-all font-bold flex items-center gap-2"
          >
            {loading ? (
              <span className="flex items-center gap-2 text-cyan-300 text-xs">
                ⏳ AI 正在深度研判量表数据...
              </span>
            ) : (
              <span className="flex items-center gap-2 text-xs">
                <Sparkles size={16} className="text-cyan-400" />
                生成AI解读
              </span>
            )}
          </Button>
        </div>
      )}

      {/* 已有解读展示 */}
      {report && !identityMismatch && (
        <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white rounded-2xl p-6 border border-cyan-500/40 shadow-[0_0_25px_rgba(0,229,255,0.15)] relative overflow-hidden space-y-5 animate-fadeIn">
          <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl pointer-events-none"></div>

          {/* 十一、数据变化后的 Stale 状态提示横幅：不得自动调用 AI，仅提示 */}
          {isStale && (
            <div className="relative z-10 bg-amber-500/15 border border-amber-500/40 rounded-xl p-3 text-amber-200 text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <AlertTriangle size={15} className="text-amber-400 shrink-0" />
                相关数据自上次AI研判后已有更新，本报告可能已过期。
              </span>
              <Button
                size="small"
                onClick={handleGenerateAIReport}
                loading={loading}
                className="bg-amber-500/20 text-amber-200 border border-amber-500/40 hover:bg-amber-500/30 text-xs rounded-lg font-mono shrink-0"
              >
                🔄 重新生成研判
              </Button>
            </div>
          )}

          {/* Card Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4 relative z-10">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-cyan-500/20 text-cyan-400 rounded-xl border border-cyan-500/30">
                <Brain size={20} />
              </span>
              <div>
                <h3 className="font-bold text-lg text-white flex items-center gap-2">
                  <span>✨ AI 智能评估与建议报告</span>
                  <span className="text-[10px] font-mono font-normal bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded-full border border-cyan-500/30">
                    持久化已存档
                  </span>
                </h3>
                <p className="text-xs text-slate-400">基于多维度心理量表及得分的结构化辅助评估</p>
              </div>
            </div>

            <Button
              size="small"
              type="text"
              onClick={handleGenerateAIReport}
              loading={loading}
              className="text-xs text-cyan-400 hover:text-cyan-200 hover:bg-slate-800/80 rounded-lg self-start sm:self-auto font-mono"
            >
              🔄 重新生成解读
            </Button>
          </div>

          {/* Section 1: Risk Level Evaluation */}
          <div className="bg-slate-900/80 rounded-xl p-4 border border-slate-800/80 relative z-10 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">分级结论:</span>
              <Tag color={report.riskLevelBadge} className="font-bold text-xs px-2.5 py-0.5 rounded-full border-none">
                {report.riskLevel || '风险评估完成'}
              </Tag>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed font-sans">
              {report.summaryAnalysis}
            </p>
          </div>

          {/* Section 2: Core Dimensions Breakdown */}
          {report.coreDimensions && report.coreDimensions.length > 0 && (
            <div className="space-y-2 relative z-10">
              <h4 className="text-xs font-bold text-cyan-300 flex items-center gap-1.5 uppercase tracking-wider">
                <FileText size={14} />
                核心表现提炼 (3个维度简析)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {report.coreDimensions.map((dim, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-900/90 border border-indigo-500/20 p-3 rounded-xl text-xs text-slate-200 leading-relaxed hover:border-cyan-500/40 transition-colors"
                  >
                    <div className="text-cyan-400 font-mono font-bold text-[10px] mb-1">DIMENSION 0{idx + 1}</div>
                    <div>{dim}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 3: Intervention Advice */}
          {report.interventions && report.interventions.length > 0 && (
            <div className="space-y-2 relative z-10">
              <h4 className="text-xs font-bold text-purple-300 flex items-center gap-1.5 uppercase tracking-wider">
                <MessageSquareText size={14} />
                干预话术建议 (教师/心理老师微谈话切入点)
              </h4>
              <div className="space-y-2">
                {report.interventions.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-indigo-950/40 border border-purple-500/30 p-3 rounded-xl text-xs text-purple-100 flex items-start gap-2.5 leading-relaxed"
                  >
                    <span className="shrink-0 text-purple-400 font-mono font-bold mt-0.5">💬 [{idx + 1}]</span>
                    <div>{item}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 4: Disclaimer Notice */}
          <div className="border-t border-slate-800/80 pt-3 relative z-10 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <AlertTriangle size={12} className="text-amber-500/80 shrink-0" />
              {report.disclaimer || '本结果属于 AI 风险研判辅助，用于学校心理健康教育与风险研判辅助，不能替代执业医疗机构诊断或专业临床评估。'}
            </span>
            <span className="font-mono text-[10px] text-slate-600 hidden sm:inline">CONFIDENTIAL & PRIVATE</span>
          </div>
        </div>
      )}
    </div>
  );
}

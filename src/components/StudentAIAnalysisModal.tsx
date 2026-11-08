import React, { useEffect } from 'react';
import {
  Modal,
  Button,
  Tag,
  Progress,
  Divider,
  Spin,
  Alert,
  Tooltip,
  message
} from 'antd';
import {
  Sparkles,
  BrainCircuit,
  ShieldAlert,
  Activity,
  HeartHandshake,
  BookOpen,
  AlertTriangle,
  RefreshCw,
  Download,
  CheckCircle2,
  FileText,
  UserCheck,
  Calendar,
  Layers,
  MessageCircle,
  HelpCircle
} from 'lucide-react';
import { useStudentAI, StudentAIPayload, StudentAIReport } from '../hooks/useStudentAI';
import { escapeHtml } from '../utils/escape';

export interface StudentAIAnalysisModalProps {
  key?: React.Key;
  open?: boolean;
  visible?: boolean;
  onCancel?: () => void;
  onClose?: () => void;
  studentPayload?: StudentAIPayload | null;
  studentFullData?: StudentAIPayload | null;
  onRefreshStudentData?: () => void;
}

export default function StudentAIAnalysisModal({
  open,
  visible,
  onCancel,
  onClose,
  studentPayload,
  studentFullData,
  onRefreshStudentData
}: StudentAIAnalysisModalProps) {
  const isModalOpen = open ?? visible ?? false;
  const handleClose = onCancel || onClose || (() => {});
  const effectivePayload = studentPayload || studentFullData || null;
  const studentId = effectivePayload?.basicInfo?.id;

  const {
    loading,
    fetchingCache,
    aiReport,
    isStale,
    error,
    identityMismatch,
    fetchCachedAIAnalysis,
    generateAIAnalysis,
    resetReport
  } = useStudentAI();

  // 六、打开或studentId变化：先 GET /api/students/:id/ai-analysis
  // 七、学生切换立即清除旧画像（在 hook 内部及此处进行清理）
  useEffect(() => {
    if (isModalOpen && studentId) {
      fetchCachedAIAnalysis(studentId);
    } else if (!isModalOpen) {
      resetReport();
    }
  }, [isModalOpen, studentId, fetchCachedAIAnalysis, resetReport]);

  const handleReanalyze = () => {
    if (studentId) {
      if (onRefreshStudentData) {
        onRefreshStudentData();
      }
      generateAIAnalysis(studentId, true);
    }
  };

  const handleExportReport = () => {
    if (!aiReport) {
      message.warning('请等待 AI 画像报告生成完成后再导出');
      return;
    }

    const htmlContent = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(aiReport.studentName)} - AI 综合心理与行为分析画像</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; padding: 40px; color: #1e293b; background: #fff; line-height: 1.6; }
    .header { border-bottom: 2px solid #0284c7; padding-bottom: 16px; margin-bottom: 24px; }
    .title { font-size: 24px; font-weight: bold; color: #0f172a; margin: 0 0 8px 0; }
    .meta { font-size: 13px; color: #64748b; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 12px; font-weight: bold; font-size: 13px; margin-left: 10px; background: #e0f2fe; color: #0284c7; }
    .badge-red { background: #fee2e2; color: #ef4444; }
    .badge-orange { background: #ffedd5; color: #f97316; }
    .badge-blue { background: #e0f2fe; color: #0284c7; }
    .badge-green { background: #dcfce7; color: #16a34a; }
    .section { margin-bottom: 24px; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; background: #f8fafc; }
    .section-title { font-size: 16px; font-weight: bold; color: #0f172a; margin-top: 0; margin-bottom: 12px; border-left: 4px solid #0284c7; padding-left: 8px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-bottom: 16px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; }
    .card-title { font-weight: bold; font-size: 14px; margin-bottom: 6px; color: #334155; }
    .advice-box { background: #fff; border-radius: 8px; padding: 12px; margin-top: 8px; border-left: 3px solid #10b981; }
    .disclaimer { font-size: 11px; color: #94a3b8; margin-top: 30px; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 12px; }
    ul { margin: 6px 0; padding-left: 20px; }
    li { margin-bottom: 4px; font-size: 13px; color: #334155; }
  </style>
</head>
<body>
  <div class="header">
    <div class="title">
      ${escapeHtml(aiReport.studentName)} 的 AI 综合心理与行为全景画像
      <span class="badge badge-${escapeHtml(aiReport.riskLevelBadge)}">${escapeHtml(aiReport.riskOverallLevel)}</span>
    </div>
    <div class="meta">
      学段年级：${escapeHtml(aiReport.grade) || '-'} ${escapeHtml(aiReport.className) || '-'} &nbsp;|&nbsp; 
      生成时间：${escapeHtml(aiReport.generatedAt)} &nbsp;|&nbsp;
      评估引擎：心语守护 3D 心理 AI 认知研判系统
    </div>
  </div>

  <div class="section">
    <div class="section-title">全景画像与综合研判</div>
    <p style="font-size: 14px; color: #1e293b; margin: 0;">${escapeHtml(aiReport.overallSummary)}</p>
  </div>

  <div class="section">
    <div class="section-title">四大核心心理与行为维度剖析</div>
    <div class="grid">
      <div class="card">
        <div class="card-title">1. ${escapeHtml(aiReport.dimensions.emotionAndStress.title)} (${escapeHtml(aiReport.dimensions.emotionAndStress.levelText)})</div>
        <p style="font-size: 13px; color: #475569;">${escapeHtml(aiReport.dimensions.emotionAndStress.description)}</p>
        <ul>
          ${aiReport.dimensions.emotionAndStress.evidence.map(e => `<li>${escapeHtml(e)}</li>`).join('')}
        </ul>
      </div>
      <div class="card">
        <div class="card-title">2. ${escapeHtml(aiReport.dimensions.interpersonalAndSupport.title)} (${escapeHtml(aiReport.dimensions.interpersonalAndSupport.levelText)})</div>
        <p style="font-size: 13px; color: #475569;">${escapeHtml(aiReport.dimensions.interpersonalAndSupport.description)}</p>
        <ul>
          ${aiReport.dimensions.interpersonalAndSupport.evidence.map(e => `<li>${escapeHtml(e)}</li>`).join('')}
        </ul>
      </div>
      <div class="card">
        <div class="card-title">3. ${escapeHtml(aiReport.dimensions.academicAndBehavior.title)} (${escapeHtml(aiReport.dimensions.academicAndBehavior.levelText)})</div>
        <p style="font-size: 13px; color: #475569;">${escapeHtml(aiReport.dimensions.academicAndBehavior.description)}</p>
        <ul>
          ${aiReport.dimensions.academicAndBehavior.evidence.map(e => `<li>${escapeHtml(e)}</li>`).join('')}
        </ul>
      </div>
      <div class="card">
        <div class="card-title">4. ${escapeHtml(aiReport.dimensions.crisisFactors.title)} (${escapeHtml(aiReport.dimensions.crisisFactors.levelText)})</div>
        <p style="font-size: 13px; color: #475569;">${escapeHtml(aiReport.dimensions.crisisFactors.description)}</p>
        <ul>
          ${aiReport.dimensions.crisisFactors.evidence.map(e => `<li>${escapeHtml(e)}</li>`).join('')}
        </ul>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">针对【班主任】的日常育人与沟通落地建议</div>
    <div class="advice-box" style="border-left-color: #0284c7;">
      <p style="font-weight: bold; margin: 0 0 6px 0; font-size: 13px;">日常观察要点：</p>
      <ul>
        ${(aiReport.homeroomTeacherAdvice?.dailyObservation || []).map(item => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>
      <p style="font-weight: bold; margin: 10px 0 6px 0; font-size: 13px;">切入沟通话术建议：</p>
      <ul>
        ${(aiReport.homeroomTeacherAdvice?.conversationSkills || []).map(item => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>
      <p style="font-weight: bold; margin: 10px 0 4px 0; font-size: 13px;">家校协同指引：</p>
      <p style="font-size: 13px; color: #334155; margin: 0;">${escapeHtml(aiReport.homeroomTeacherAdvice?.familyCooperation || '')}</p>
    </div>
  </div>

  ${aiReport.psyTeacherAdvice ? `
  <div class="section">
    <div class="section-title">针对【专职心理教师】的临床干预与跟进建议</div>
    <div class="advice-box" style="border-left-color: #10b981;">
      ${aiReport.psyTeacherAdvice.clinicalAssessment ? `
      <p style="font-weight: bold; margin: 0 0 4px 0; font-size: 13px;">专业心理评估推演：</p>
      <p style="font-size: 13px; color: #334155; margin: 0 0 10px 0;">${escapeHtml(aiReport.psyTeacherAdvice.clinicalAssessment)}</p>` : ''}
      ${aiReport.psyTeacherAdvice.interventionPlan && aiReport.psyTeacherAdvice.interventionPlan.length > 0 ? `
      <p style="font-weight: bold; margin: 0 0 6px 0; font-size: 13px;">个案干预路径规划：</p>
      <ul>
        ${aiReport.psyTeacherAdvice.interventionPlan.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>` : ''}
      ${aiReport.psyTeacherAdvice.trackingFrequency ? `
      <p style="font-weight: bold; margin: 10px 0 4px 0; font-size: 13px;">推荐跟进频次：</p>
      <p style="font-size: 13px; color: #0284c7; font-weight: bold; margin: 0;">${escapeHtml(aiReport.psyTeacherAdvice.trackingFrequency)}</p>` : ''}
    </div>
  </div>` : ''}

  <div class="disclaimer">
    ${escapeHtml(aiReport.disclaimer)}
  </div>
</body>
</html>
    `;

    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${aiReport.studentName}_AI心理行为综合画像报告.html`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('画像报告已成功导出为独立网页报告！');
  };

  const basic = effectivePayload?.basicInfo;

  return (
    <Modal
      open={isModalOpen}
      onCancel={() => {
        resetReport();
        handleClose();
      }}
      footer={null}
      width={920}
      centered
      destroyOnClose
      className="glass-modal ai-analysis-modal"
      title={
        <div className="flex items-center justify-between pr-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#00E5FF] to-[#00E676] text-black flex items-center justify-center shadow-[0_0_16px_rgba(0,229,255,0.4)]">
              <BrainCircuit size={22} strokeWidth={2.4} />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xl font-black text-white tracking-wide">
                  {basic?.name || '学生'} · AI 综合心理与行为全景画像
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/40 font-mono font-bold">
                  AI DEEP ENGINE
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                {basic?.grade || ''} {basic?.class || ''} &nbsp;|&nbsp; 学号: {basic?.studentNumber || basic?.id || '-'}
              </p>
            </div>
          </div>
        </div>
      }
    >
      <div className="mt-4 text-slate-200">
        {/* Top Data Source Stats Snapshot Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold">
              <FileText size={18} />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">档案完备度</div>
              <div className="text-sm font-black text-white font-mono">
                {effectivePayload ? Object.values(effectivePayload.basicInfo).filter(Boolean).length : 0} 项
              </div>
            </div>
          </div>

          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold">
              <BrainCircuit size={18} />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">测评记录</div>
              <div className="text-sm font-black text-white font-mono">
                {effectivePayload?.psyTests?.length || 0} 次
              </div>
            </div>
          </div>

          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center font-bold">
              <MessageCircle size={18} />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">谈心谈话</div>
              <div className="text-sm font-black text-white font-mono">
                {effectivePayload?.talkRecords?.length || 0} 次
              </div>
            </div>
          </div>

          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
              <HeartHandshake size={18} />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">咨询辅导</div>
              <div className="text-sm font-black text-white font-mono">
                {effectivePayload?.consultations?.length || 0} 次
              </div>
            </div>
          </div>

          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 flex items-center gap-3 col-span-2 sm:col-span-1">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
              (basic?.warningLevel || 0) === 1 ? 'bg-red-500/20 text-red-400' :
              (basic?.warningLevel || 0) === 2 ? 'bg-orange-500/20 text-orange-400' :
              (basic?.warningLevel || 0) === 3 ? 'bg-yellow-500/20 text-yellow-400' :
              (basic?.warningLevel || 0) === 4 ? 'bg-blue-500/20 text-blue-400' : 'bg-green-500/20 text-green-400'
            }`}>
              <ShieldAlert size={18} />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">预警等级</div>
              <div className="text-sm font-black text-white font-mono">
                {basic?.warningLevel ? `${basic.warningLevel} 级预警` : '常规监控'}
              </div>
            </div>
          </div>
        </div>

        {/* 身份强校验失败安全拦截 */}
        {identityMismatch && (
          <Alert
            type="error"
            showIcon
            message="报告身份校验不匹配 (REPORT_IDENTITY_MISMATCH)"
            description="系统检测到返回的 AI 研判报告归属身份与当前查看的学生档案不符，已执行安全拦截，禁止展示跨学生数据。"
            className="mb-4 rounded-2xl border-red-500/30 bg-red-950/40 text-red-200"
          />
        )}

        {error && !identityMismatch && (
          <Alert
            type="warning"
            showIcon
            message="AI 研判服务提示"
            description={error}
            className="mb-4 rounded-2xl border-amber-500/30 bg-amber-950/40 text-amber-200"
          />
        )}

        {/* Content Body */}
        {fetchingCache ? (
          <div className="py-20 flex flex-col items-center justify-center bg-white/[0.02] rounded-3xl border border-white/10 shadow-inner">
            <Spin size="large" />
            <div className="mt-5 text-sm font-bold text-slate-300">
              正在检索已存档的学生 AI 综合研判画像...
            </div>
          </div>
        ) : loading ? (
          <div className="py-20 flex flex-col items-center justify-center bg-white/[0.02] rounded-3xl border border-white/10 shadow-inner">
            <Spin size="large" />
            <div className="mt-5 text-sm font-bold text-cyan-300 flex items-center gap-2">
              <Sparkles size={16} className="animate-spin text-cyan-400" />
              正在深度交叉推演学生测评量表、谈心记录与危机因子...
            </div>
            <p className="text-xs text-slate-400 mt-2 font-mono">
              Aggregating Cross-Domain Mental Health Features & Behavioral Dynamics
            </p>
          </div>
        ) : aiReport ? (
          <div className="space-y-5 max-h-[68vh] overflow-y-auto pr-1 custom-scrollbar">
            {/* 十一、数据变化后的 Stale 状态提示横幅：不得自动调用 AI，仅提示 */}
            {isStale && (
              <div className="bg-amber-500/15 border border-amber-500/40 rounded-2xl p-3 text-amber-200 text-xs flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle size={16} className="text-amber-400 shrink-0" />
                  相关数据自上次AI研判后已有更新，本报告可能已过期。
                </span>
                <Button
                  size="small"
                  onClick={() => handleReanalyze()}
                  loading={loading}
                  className="bg-amber-500/20 text-amber-200 border border-amber-500/40 hover:bg-amber-500/30 text-xs rounded-lg font-mono shrink-0"
                >
                  🔄 重新生成研判
                </Button>
              </div>
            )}

            {/* Overall Verdict Card */}
            <div className="bg-gradient-to-br from-[#0E1B38]/90 via-[#102347]/80 to-[#0A1224]/90 p-5 rounded-3xl border border-cyan-500/30 shadow-[0_0_25px_rgba(0,229,255,0.15)] relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
              
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
                  <h3 className="text-base font-extrabold text-white tracking-wide m-0">
                    全景画像与综合评估结论
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-300">研判风险层级：</span>
                  <Tag
                    className={`px-3 py-1 rounded-full text-xs font-black border uppercase ${
                      aiReport.riskLevelBadge === 'red'
                        ? 'bg-red-500/20 text-red-400 border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.3)]'
                        : aiReport.riskLevelBadge === 'orange'
                        ? 'bg-orange-500/20 text-orange-400 border-orange-500/50 shadow-[0_0_10px_rgba(249,115,22,0.3)]'
                        : aiReport.riskLevelBadge === 'blue'
                        ? 'bg-blue-500/20 text-blue-400 border-blue-500/50'
                        : 'bg-green-500/20 text-green-400 border-green-500/50'
                    }`}
                  >
                    {aiReport.riskOverallLevel}
                  </Tag>
                </div>
              </div>

              <p className="text-sm text-slate-200 leading-relaxed m-0 font-normal bg-black/20 p-3.5 rounded-2xl border border-white/5">
                {aiReport.overallSummary}
              </p>
            </div>

            {/* 4 Core Dimensions */}
            <div>
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Layers size={14} className="text-cyan-400" />
                多维心理指标拆解与事实证据
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* 1. 情绪与压力 */}
                <div className="bg-white/[0.03] hover:bg-white/[0.05] transition-colors p-4 rounded-2xl border border-white/10 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="font-bold text-white text-sm flex items-center gap-2">
                        <Activity size={16} className="text-cyan-400" />
                        {aiReport.dimensions.emotionAndStress.title}
                      </span>
                      <Tag color={aiReport.dimensions.emotionAndStress.level === 'warning' ? 'error' : aiReport.dimensions.emotionAndStress.level === 'attention' ? 'warning' : 'success'}>
                        {aiReport.dimensions.emotionAndStress.levelText}
                      </Tag>
                    </div>
                    <Progress
                      percent={aiReport.dimensions.emotionAndStress.score || 70}
                      size="small"
                      status={aiReport.dimensions.emotionAndStress.level === 'warning' ? 'exception' : 'active'}
                      strokeColor={aiReport.dimensions.emotionAndStress.level === 'warning' ? '#EF4444' : aiReport.dimensions.emotionAndStress.level === 'attention' ? '#F59E0B' : '#10B981'}
                      className="mb-2"
                    />
                    <p className="text-xs text-slate-300 mb-2 leading-normal">
                      {aiReport.dimensions.emotionAndStress.description}
                    </p>
                  </div>
                  <div className="bg-black/30 p-2 rounded-xl text-[11px] text-slate-400 space-y-1">
                    {aiReport.dimensions.emotionAndStress.evidence.map((ev, i) => (
                      <div key={i} className="truncate">• {ev}</div>
                    ))}
                  </div>
                </div>

                {/* 2. 人际与支持系统 */}
                <div className="bg-white/[0.03] hover:bg-white/[0.05] transition-colors p-4 rounded-2xl border border-white/10 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="font-bold text-white text-sm flex items-center gap-2">
                        <HeartHandshake size={16} className="text-emerald-400" />
                        {aiReport.dimensions.interpersonalAndSupport.title}
                      </span>
                      <Tag color={aiReport.dimensions.interpersonalAndSupport.level === 'normal' ? 'success' : 'warning'}>
                        {aiReport.dimensions.interpersonalAndSupport.levelText}
                      </Tag>
                    </div>
                    <Progress
                      percent={aiReport.dimensions.interpersonalAndSupport.score || 75}
                      size="small"
                      strokeColor="#10B981"
                      className="mb-2"
                    />
                    <p className="text-xs text-slate-300 mb-2 leading-normal">
                      {aiReport.dimensions.interpersonalAndSupport.description}
                    </p>
                  </div>
                  <div className="bg-black/30 p-2 rounded-xl text-[11px] text-slate-400 space-y-1">
                    {aiReport.dimensions.interpersonalAndSupport.evidence.map((ev, i) => (
                      <div key={i} className="truncate">• {ev}</div>
                    ))}
                  </div>
                </div>

                {/* 3. 学习与日常行为 */}
                <div className="bg-white/[0.03] hover:bg-white/[0.05] transition-colors p-4 rounded-2xl border border-white/10 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="font-bold text-white text-sm flex items-center gap-2">
                        <BookOpen size={16} className="text-blue-400" />
                        {aiReport.dimensions.academicAndBehavior.title}
                      </span>
                      <Tag color={aiReport.dimensions.academicAndBehavior.level === 'normal' ? 'blue' : 'warning'}>
                        {aiReport.dimensions.academicAndBehavior.levelText}
                      </Tag>
                    </div>
                    <Progress
                      percent={aiReport.dimensions.academicAndBehavior.score || 80}
                      size="small"
                      strokeColor="#38BDF8"
                      className="mb-2"
                    />
                    <p className="text-xs text-slate-300 mb-2 leading-normal">
                      {aiReport.dimensions.academicAndBehavior.description}
                    </p>
                  </div>
                  <div className="bg-black/30 p-2 rounded-xl text-[11px] text-slate-400 space-y-1">
                    {aiReport.dimensions.academicAndBehavior.evidence.map((ev, i) => (
                      <div key={i} className="truncate">• {ev}</div>
                    ))}
                  </div>
                </div>

                {/* 4. 危机与极端风险因子 */}
                <div className="bg-white/[0.03] hover:bg-white/[0.05] transition-colors p-4 rounded-2xl border border-white/10 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="font-bold text-white text-sm flex items-center gap-2">
                        <AlertTriangle size={16} className="text-amber-400" />
                        {aiReport.dimensions.crisisFactors.title}
                      </span>
                      <Tag color={aiReport.dimensions.crisisFactors.level === 'high_risk' ? 'error' : aiReport.dimensions.crisisFactors.level === 'warning' ? 'warning' : 'success'}>
                        {aiReport.dimensions.crisisFactors.levelText}
                      </Tag>
                    </div>
                    <Progress
                      percent={aiReport.dimensions.crisisFactors.score || 90}
                      size="small"
                      strokeColor={aiReport.dimensions.crisisFactors.level === 'high_risk' ? '#EF4444' : aiReport.dimensions.crisisFactors.level === 'warning' ? '#F59E0B' : '#10B981'}
                      className="mb-2"
                    />
                    <p className="text-xs text-slate-300 mb-2 leading-normal">
                      {aiReport.dimensions.crisisFactors.description}
                    </p>
                  </div>
                  <div className="bg-black/30 p-2 rounded-xl text-[11px] text-slate-400 space-y-1">
                    {aiReport.dimensions.crisisFactors.evidence.map((ev, i) => (
                      <div key={i} className="truncate">• {ev}</div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Role-Specific Actionable Guidance */}
            <div className={`grid grid-cols-1 ${aiReport.psyTeacherAdvice ? 'md:grid-cols-2' : ''} gap-4 pt-2`}>
              {/* Homeroom Teacher Column */}
              {aiReport.homeroomTeacherAdvice && (
                <div className="bg-[#0B1528] p-4.5 rounded-2xl border border-blue-500/30">
                  <div className="flex items-center gap-2 mb-3 pb-2 border-b border-blue-500/20 text-blue-300 font-extrabold text-sm">
                    <UserCheck size={18} className="text-[#38BDF8]" />
                    【班主任】日常育人与沟通落地建议
                  </div>

                  <div className="space-y-3 text-xs">
                    {aiReport.homeroomTeacherAdvice.dailyObservation && aiReport.homeroomTeacherAdvice.dailyObservation.length > 0 && (
                      <div>
                        <div className="font-bold text-slate-200 mb-1">🔍 课堂与日常观察要点：</div>
                        <ul className="list-disc pl-4 text-slate-300 space-y-1">
                          {aiReport.homeroomTeacherAdvice.dailyObservation.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {aiReport.homeroomTeacherAdvice.conversationSkills && aiReport.homeroomTeacherAdvice.conversationSkills.length > 0 && (
                      <div>
                        <div className="font-bold text-slate-200 mb-1">💬 切入沟通话术建议：</div>
                        <div className="bg-blue-950/40 p-2.5 rounded-xl border border-blue-800/40 text-blue-200 space-y-1">
                          {aiReport.homeroomTeacherAdvice.conversationSkills.map((item, idx) => (
                            <div key={idx}>"{item}"</div>
                          ))}
                        </div>
                      </div>
                    )}

                    {aiReport.homeroomTeacherAdvice.familyCooperation && (
                      <div>
                        <div className="font-bold text-slate-200 mb-1">🏡 家校协同沟通策略：</div>
                        <p className="text-slate-300 m-0 leading-relaxed">
                          {aiReport.homeroomTeacherAdvice.familyCooperation}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Psychology Teacher Column (rendered only if present) */}
              {aiReport.psyTeacherAdvice && (
                <div className="bg-[#0B1D28] p-4.5 rounded-2xl border border-emerald-500/30">
                  <div className="flex items-center gap-2 mb-3 pb-2 border-b border-emerald-500/20 text-emerald-300 font-extrabold text-sm">
                    <BrainCircuit size={18} className="text-[#00E676]" />
                    【心理老师】专业干预与追踪建议
                  </div>

                  <div className="space-y-3 text-xs">
                    {aiReport.psyTeacherAdvice.clinicalAssessment && (
                      <div>
                        <div className="font-bold text-slate-200 mb-1">🧠 临床推演与评估：</div>
                        <p className="text-slate-300 m-0 leading-relaxed bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-800/30">
                          {aiReport.psyTeacherAdvice.clinicalAssessment}
                        </p>
                      </div>
                    )}

                    {aiReport.psyTeacherAdvice.interventionPlan && aiReport.psyTeacherAdvice.interventionPlan.length > 0 && (
                      <div>
                        <div className="font-bold text-slate-200 mb-1">🎯 个案干预路径规划：</div>
                        <ul className="list-disc pl-4 text-slate-300 space-y-1">
                          {aiReport.psyTeacherAdvice.interventionPlan.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {aiReport.psyTeacherAdvice.trackingFrequency && (
                      <div className="flex items-center justify-between bg-black/30 p-2.5 rounded-xl border border-white/5">
                        <span className="font-bold text-slate-200">⏳ 推荐追踪频次：</span>
                        <span className="text-emerald-400 font-bold font-mono">
                          {aiReport.psyTeacherAdvice.trackingFrequency}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Disclaimer */}
            <div className="text-[11px] text-slate-500 text-center pt-2">
              ⚠️ {aiReport.disclaimer}
            </div>
          </div>
        ) : (
          <div className="py-16 flex flex-col items-center justify-center bg-white/[0.02] rounded-3xl border border-dashed border-white/10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center border border-cyan-500/20">
              <BrainCircuit size={24} />
            </div>
            <div className="text-base font-bold text-slate-200">尚未生成AI研判</div>
            <p className="text-xs text-slate-400 max-w-md">
              该学生档案暂无已存档的 AI 心理与行为综合全景研判报告。点击下方按钮启动大模型受控多维交叉研判。
            </p>
            <Button
              size="large"
              onClick={() => handleReanalyze()}
              loading={loading}
              className="h-11 px-8 rounded-2xl bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold border-none hover:opacity-90 flex items-center gap-2"
            >
              <Sparkles size={16} />
              生成AI研判
            </Button>
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            {aiReport?.generatedAt ? `最近生成时间: ${aiReport.generatedAt}` : ''}
          </div>

          <div className="flex items-center gap-3">
            {aiReport ? (
              <Button
                icon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
                onClick={() => handleReanalyze()}
                loading={loading}
                className="rounded-xl border-white/20 text-slate-300 hover:text-white"
              >
                重新深度分析
              </Button>
            ) : (
              <Button
                icon={<Sparkles size={14} className={loading ? 'animate-spin' : ''} />}
                onClick={() => handleReanalyze()}
                loading={loading}
                className="rounded-xl border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/10"
              >
                生成AI研判
              </Button>
            )}
            
            <Button
              icon={<Download size={14} />}
              onClick={() => handleExportReport()}
              disabled={!aiReport || loading}
              className="rounded-xl border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/10"
            >
              导出画像报告 (HTML)
            </Button>

            <Button
              type="primary"
              onClick={() => onCancel()}
              className="rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold border-none px-6"
            >
              完成
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Spin, Alert, Empty, Tag } from 'antd';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Brain,
  HelpCircle,
  CheckCircle2,
  FileText,
  Layers,
  History,
  Info
} from 'lucide-react';
import apiClient from '../utils/request';
import { AiCaseSummaryResponse, AiCaseSummaryContent } from '../types';

export interface StudentAiCaseSummaryProps {
  studentId: number;
  studentName?: string;
  warningLevel?: number;
  currentUser?: {
    id?: number;
    name?: string;
    role?: string;
  } | null;
}

export const StudentAiCaseSummary: React.FC<StudentAiCaseSummaryProps> = ({
  studentId,
  studentName,
  warningLevel = 0,
  currentUser
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AiCaseSummaryResponse | null>(null);

  // 获取已有摘要缓存（GET 从不调用 AI）
  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await apiClient.get(`/students/${studentId}/ai-case-summary`);
      if (res?.success) {
        setData(res);
      } else {
        setError(res?.error || res?.message || '获取 AI 个案摘要失败');
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        '无法加载学生 AI 个案摘要'
      );
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // 主动触发生成或重新生成（POST 调用 AI）
  const handleGenerate = async (forceRefresh: boolean = false) => {
    setGenerating(true);
    setError(null);
    try {
      const res: any = await apiClient.post(`/students/${studentId}/ai-case-summary/generate`, {
        forceRefresh
      });
      if (res?.success) {
        setData(res);
      } else {
        setError(res?.error || res?.message || '生成 AI 个案摘要失败');
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'AI 服务调用异常，无法生成个案摘要'
      );
    } finally {
      setGenerating(false);
    }
  };

  const getScopeBadge = (scope?: string) => {
    switch (scope) {
      case 'FULL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            全业务专业视角 (FULL)
          </span>
        );
      case 'GRADE_SUMMARY':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">
            年级统筹管理视角 (GRADE)
          </span>
        );
      case 'HOMEROOM_SUMMARY':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            班主任日常协同视角 (HOMEROOM)
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-700 text-slate-300">
            标准视角
          </span>
        );
    }
  };

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      {/* 顶部标题与控制栏 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="text-cyan-400" size={20} />
            <h3 className="text-lg font-bold text-white tracking-wide">
              AI 个案综合摘要
            </h3>
            {data?.audienceScope && getScopeBadge(data.audienceScope)}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            基于风险总时间轴、趋势、多源证据及异常规则的客观事实归纳，辅助专业人员人工复核
          </p>
        </div>

        <div className="flex items-center gap-3">
          {data?.status === 'READY' && (
            <Button
              type="default"
              icon={<RefreshCw size={14} className={generating ? 'animate-spin' : ''} />}
              onClick={() => handleGenerate(true)}
              loading={generating}
              className="border-slate-700 text-slate-300 hover:text-white hover:border-cyan-500"
            >
              重新生成
            </Button>
          )}
        </div>
      </div>

      {/* 核心免责与伦理边界提示 (常驻横幅) */}
      <div className="bg-amber-950/20 border border-amber-600/30 p-3.5 rounded-xl flex items-start gap-3 text-xs text-amber-300/90 leading-relaxed">
        <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-amber-200">研判伦理提示：</span>
          AI 个案综合摘要由系统根据学校数据网关已脱敏的客观事实记录自动归纳，仅供校内专业人员辅助复核。
          <span className="text-amber-300 font-medium">严禁将 AI 内容作为正式医学诊断，系统也不会根据 AI 输出自动调整任何正式心理风险等级。</span>
        </div>
      </div>

      {/* 数据过时预警 */}
      {data?.stale && data?.status === 'READY' && (
        <Alert
          message="摘要数据可能已过期"
          description="检测到该学生的基础风险记录、时间轴事件或系统研判模型配置近期发生过更新。当前展示的摘要基于较早数据，建议点击“重新生成”以反映最新研判事实。"
          type="warning"
          showIcon
          action={
            <Button
              size="small"
              type="primary"
              ghost
              onClick={() => handleGenerate(true)}
              loading={generating}
            >
              立即更新
            </Button>
          }
          className="border-amber-500/30 bg-amber-950/30 text-slate-200"
        />
      )}

      {/* 错误提示 */}
      {error && (
        <Alert
          message="摘要服务提示"
          description={error}
          type="error"
          showIcon
          closable
          onClose={() => setError(null)}
          action={
            <Button size="small" danger onClick={() => handleGenerate(false)} loading={generating}>
              重试
            </Button>
          }
          className="border-rose-500/30 bg-rose-950/30 text-rose-200"
        />
      )}

      {/* 主体内容展示 */}
      {loading ? (
        <div className="p-16 flex flex-col items-center justify-center bg-slate-900/40 rounded-xl border border-slate-800">
          <Spin size="large" />
          <span className="text-sm text-slate-400 mt-4">正在读取 AI 个案综合摘要...</span>
        </div>
      ) : generating ? (
        <div className="p-16 flex flex-col items-center justify-center bg-slate-900/40 rounded-xl border border-slate-800 text-center">
          <div className="relative mb-4">
            <Brain className="text-cyan-400 animate-pulse" size={48} />
            <Sparkles className="text-amber-400 absolute -top-1 -right-1 animate-spin" size={20} />
          </div>
          <h4 className="text-base font-semibold text-white">正在聚合多源事实并生成个案摘要...</h4>
          <p className="text-xs text-slate-400 mt-2 max-w-md">
            系统正在综合风险时间轴、趋势密度、多源凭证与异常变化规则进行结构化事实归纳，请稍候。
          </p>
        </div>
      ) : data?.status === 'EMPTY' ? (
        <div className="p-12 flex flex-col items-center justify-center bg-slate-900/40 rounded-xl border border-slate-800 text-center">
          <FileText className="text-slate-500 mb-4" size={48} />
          <h4 className="text-base font-semibold text-white mb-2">尚未生成 AI 个案综合摘要</h4>
          <p className="text-xs text-slate-400 max-w-md mb-6 leading-relaxed">
            系统可基于当前已沉淀的风险等级历史、多源证据组、时间线事件与异常变化识别结果，为您生成面向专业复核的结构化摘要。
          </p>
          <Button
            type="primary"
            icon={<Sparkles size={16} />}
            size="large"
            onClick={() => handleGenerate(false)}
            className="bg-cyan-600 hover:bg-cyan-500 border-none font-medium px-6"
          >
            生成 AI 个案综合摘要
          </Button>
        </div>
      ) : summary ? (
        <div className="space-y-6">
          {/* 元信息条 */}
          <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 bg-slate-900/30 px-4 py-2.5 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <Clock size={14} className="text-slate-500" />
                生成时间: {data?.generatedAt ? new Date(data.generatedAt).toLocaleString('zh-CN', { hour12: false }) : '近期'}
              </span>
              {(data?.provider || data?.model) && (
                <span className="flex items-center gap-1.5">
                  <Brain size={14} className="text-slate-500" />
                  模型: {data?.provider} / {data?.model}
                </span>
              )}
            </div>
            <div>
              {data?.cached ? (
                <span className="text-slate-500">已复用安全缓存</span>
              ) : (
                <span className="text-cyan-400">最新生成</span>
              )}
            </div>
          </div>

          {/* 1. 档案与风险事实概况 (overview) */}
          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <FileText className="text-cyan-400" size={18} />
              <h4 className="text-sm font-semibold text-white">档案与整体风险概况</h4>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line bg-slate-950/40 p-4 rounded-lg border border-slate-800/60">
              {summary.overview || '暂无整体概况归纳'}
            </p>
          </div>

          {/* 2. 正式风险状态与依据 (currentRiskStatus) */}
          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="text-emerald-400" size={18} />
              <h4 className="text-sm font-semibold text-white">当前系统正式风险状态与依据</h4>
            </div>
            <div className="text-sm text-slate-300 leading-relaxed bg-slate-950/40 p-4 rounded-lg border border-slate-800/60 flex items-start gap-3">
              <div className="mt-0.5">
                <span className={`inline-block px-2 py-0.5 rounded text-xs font-bold ${
                  warningLevel === 1 ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
                  warningLevel === 2 ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' :
                  warningLevel === 3 ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30' :
                  warningLevel === 4 ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                  'bg-slate-700 text-slate-300'
                }`}>
                  {warningLevel > 0 ? `${warningLevel} 级预警` : '无预警 (0级)'}
                </span>
              </div>
              <p className="flex-1 whitespace-pre-line">
                {summary.currentRiskStatus || '无正式等级状态描述'}
              </p>
            </div>
          </div>

          {/* 3 & 4: 近期变化要点 与 多源证据归纳 (双列) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 近期变化要点 (recentChanges) */}
            <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 flex flex-col">
              <div className="flex items-center gap-2 mb-3">
                <History className="text-indigo-400" size={18} />
                <h4 className="text-sm font-semibold text-white">近期变化要点</h4>
              </div>
              <div className="flex-1 bg-slate-950/40 p-4 rounded-lg border border-slate-800/60">
                {summary.recentChanges && summary.recentChanges.length > 0 ? (
                  <ul className="space-y-2 text-xs text-slate-300">
                    {summary.recentChanges.map((change: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2 leading-relaxed">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 shrink-0" />
                        <span>{change}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-xs text-slate-500">近期无明显风险等级或事件密度变化</span>
                )}
              </div>
            </div>

            {/* 多源证据归纳 (evidenceSummary) */}
            <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 flex flex-col">
              <div className="flex items-center gap-2 mb-3">
                <Layers className="text-purple-400" size={18} />
                <h4 className="text-sm font-semibold text-white">多源证据分布归纳</h4>
              </div>
              <div className="flex-1 bg-slate-950/40 p-4 rounded-lg border border-slate-800/60">
                {summary.evidenceSummary && summary.evidenceSummary.length > 0 ? (
                  <ul className="space-y-2 text-xs text-slate-300">
                    {summary.evidenceSummary.map((item: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2 leading-relaxed">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-400 mt-1.5 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-xs text-slate-500">暂无多源证据记录</span>
                )}
              </div>
            </div>
          </div>

          {/* 5 & 6: 心理个案状态 与 随访连续性 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 心理个案状态 (currentCaseStatus) */}
            <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <FileText className="text-sky-400" size={18} />
                <h4 className="text-sm font-semibold text-white">心理个案推进状态</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/40 p-4 rounded-lg border border-slate-800/60 whitespace-pre-line">
                {summary.currentCaseStatus || '暂无说明'}
              </p>
            </div>

            {/* 随访连续性状态 (followUpStatus) */}
            <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Clock className="text-teal-400" size={18} />
                <h4 className="text-sm font-semibold text-white">跟进记录连续性与时效</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/40 p-4 rounded-lg border border-slate-800/60 whitespace-pre-line">
                {summary.followUpStatus || '暂无说明'}
              </p>
            </div>
          </div>

          {/* 7. 重点关注事项 (attentionPoints) */}
          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="text-amber-400" size={18} />
              <h4 className="text-sm font-semibold text-white">值得专业人员核实的客观关注点</h4>
            </div>
            <div className="bg-amber-950/10 border border-amber-500/20 p-4 rounded-lg space-y-2.5">
              {summary.attentionPoints && summary.attentionPoints.length > 0 ? (
                summary.attentionPoints.map((pt: string, idx: number) => (
                  <div key={idx} className="flex items-start gap-2.5 text-xs text-amber-200/90 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                    <span>{pt}</span>
                  </div>
                ))
              ) : (
                <span className="text-xs text-slate-500">当前未发现需重点标记的客观异常波动</span>
              )}
            </div>
          </div>

          {/* 8. 建议人工核对问题 (suggestedReviewQuestions) */}
          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <HelpCircle className="text-cyan-400" size={18} />
              <h4 className="text-sm font-semibold text-white">供人工复核参考的辅助核对问题</h4>
            </div>
            <div className="bg-cyan-950/10 border border-cyan-500/20 p-4 rounded-lg space-y-2.5">
              {summary.suggestedReviewQuestions && summary.suggestedReviewQuestions.length > 0 ? (
                summary.suggestedReviewQuestions.map((q: string, idx: number) => (
                  <div key={idx} className="flex items-start gap-2.5 text-xs text-cyan-200/90 leading-relaxed">
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{q}</span>
                  </div>
                ))
              ) : (
                <span className="text-xs text-slate-500">暂无针对性核对问题</span>
              )}
            </div>
          </div>

          {/* 9. 强制法定义务与系统边界声明 (limitations) */}
          <div className="bg-slate-950/70 border border-slate-800/80 p-4 rounded-xl flex items-start gap-3 text-xs text-slate-400 leading-relaxed">
            <Info size={16} className="text-slate-500 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-300">系统局限与规范声明：</span>
              {summary.limitations || '本摘要由系统根据现有记录自动归纳，仅供校内专业人员辅助复核，不构成医学诊断，也不会自动调整正式心理风险等级。'}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default StudentAiCaseSummary;

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Spin, Alert, Empty, Radio } from 'antd';
import {
  ShieldAlert,
  Shield,
  Layers,
  FileText,
  Activity,
  Eye,
  CheckSquare,
  MessageCircle,
  Heart,
  Calendar,
  Clock,
  RefreshCw,
  Info,
  AlertTriangle,
  AlertCircle,
  Briefcase
} from 'lucide-react';
import apiClient from '../utils/request';
import {
  StudentRiskEvidenceResponse,
  EvidenceCategory,
  EvidenceSourceGroup,
  MultiSourceStatus
} from '../types';

export interface StudentRiskEvidenceProps {
  studentId: number;
  currentUser?: {
    id?: number;
    name?: string;
    role?: string;
  } | null;
}

export const StudentRiskEvidence: React.FC<StudentRiskEvidenceProps> = ({
  studentId
}) => {
  const [windowDays, setWindowDays] = useState<number>(90);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<StudentRiskEvidenceResponse | null>(null);

  const fetchEvidence = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await apiClient.get(`/students/${studentId}/risk-evidence`, {
        params: { days: windowDays }
      });
      if (res?.success) {
        setData(res);
      } else {
        setError(res?.error || res?.message || '获取多源风险证据失败');
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
        err?.message ||
        '网络或服务异常，无法加载学生多源风险证据'
      );
    } finally {
      setLoading(false);
    }
  }, [studentId, windowDays]);

  useEffect(() => {
    fetchEvidence();
  }, [fetchEvidence]);

  const getLevelInfo = (level: number | null | undefined) => {
    switch (level) {
      case 1:
        return {
          label: '一级 · 最高危机',
          color: 'text-rose-400',
          bg: 'bg-rose-500/20',
          border: 'border-rose-500/40'
        };
      case 2:
        return {
          label: '二级 · 高危重点',
          color: 'text-amber-400',
          bg: 'bg-amber-500/20',
          border: 'border-amber-500/40'
        };
      case 3:
        return {
          label: '三级 · 常规关注',
          color: 'text-yellow-400',
          bg: 'bg-yellow-500/20',
          border: 'border-yellow-500/40'
        };
      case 4:
        return {
          label: '四级 · 轻度关注',
          color: 'text-sky-400',
          bg: 'bg-sky-500/20',
          border: 'border-sky-500/40'
        };
      case 0:
      default:
        return {
          label: '无预警 · 正常',
          color: 'text-slate-400',
          bg: 'bg-slate-500/20',
          border: 'border-slate-500/40'
        };
    }
  };

  const getSourceGroupMeta = (group: EvidenceSourceGroup) => {
    switch (group) {
      case 'FORMAL_MANAGEMENT':
        return {
          label: '正式管理记录',
          desc: '等级决策 / 案件协同',
          icon: ShieldAlert,
          color: 'text-rose-400',
          border: 'border-rose-500/30',
          bg: 'bg-rose-500/10'
        };
      case 'PSYCHOLOGICAL_PROFESSIONAL':
        return {
          label: '专业心理评估',
          desc: '专业评估 / 心理辅导',
          icon: Heart,
          color: 'text-purple-400',
          border: 'border-purple-500/30',
          bg: 'bg-purple-500/10'
        };
      case 'STANDARDIZED_ASSESSMENT':
        return {
          label: '标准化测评',
          desc: '心理量表 / 问卷筛查',
          icon: FileText,
          color: 'text-blue-400',
          border: 'border-blue-500/30',
          bg: 'bg-blue-500/10'
        };
      case 'TEACHER_OBSERVATION':
        return {
          label: '教师观察',
          desc: '日常观察记录',
          icon: Eye,
          color: 'text-emerald-400',
          border: 'border-emerald-500/30',
          bg: 'bg-emerald-500/10'
        };
      case 'DAILY_MANAGEMENT':
        return {
          label: '日常管理',
          desc: '预警线索 / 谈心 / 异常事件',
          icon: MessageCircle,
          color: 'text-amber-400',
          border: 'border-amber-500/30',
          bg: 'bg-amber-500/10'
        };
      case 'FOLLOW_UP_INTERVENTION':
        return {
          label: '跟进与干预',
          desc: '干预任务 / 重点跟踪',
          icon: CheckSquare,
          color: 'text-teal-400',
          border: 'border-teal-500/30',
          bg: 'bg-teal-500/10'
        };
      default:
        return {
          label: group,
          desc: '其他来源',
          icon: Activity,
          color: 'text-slate-400',
          border: 'border-slate-500/30',
          bg: 'bg-slate-500/10'
        };
    }
  };

  const getCategoryLabel = (category: EvidenceCategory) => {
    switch (category) {
      case 'FORMAL_RISK_DECISION':
        return '等级决策';
      case 'FORMAL_CASE':
        return '风险个案';
      case 'PROFESSIONAL_ASSESSMENT':
        return '专业评估';
      case 'STANDARDIZED_TEST':
        return '量表测评';
      case 'RISK_SIGNAL':
        return '预警线索';
      case 'OBSERVATION':
        return '日常观察';
      case 'INCIDENT':
        return '异常事件';
      case 'FOLLOW_UP':
        return '重点跟进';
      case 'TALK':
        return '谈心谈话';
      case 'COUNSELING':
        return '心理辅导';
      case 'INTERVENTION':
        return '干预任务';
      default:
        return category;
    }
  };

  const getMultiSourceStatusMeta = (status: MultiSourceStatus) => {
    switch (status) {
      case 'MULTI_SOURCE':
        return {
          label: '多来源交叉证据',
          color: 'text-amber-400',
          bg: 'bg-amber-500/20',
          border: 'border-amber-500/40',
          desc: '当前存在 2 个或以上不同独立业务来源的风险相关记录'
        };
      case 'SINGLE_SOURCE':
        return {
          label: '单一业务来源',
          color: 'text-sky-400',
          bg: 'bg-sky-500/20',
          border: 'border-sky-500/40',
          desc: '当前仅有 1 个独立业务来源存在风险相关记录'
        };
      case 'NO_EVIDENCE':
      default:
        return {
          label: '当前无风险证据',
          color: 'text-slate-400',
          bg: 'bg-slate-500/20',
          border: 'border-slate-500/40',
          desc: '在所选时间窗口内未记录到风险相关证据'
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* 头部控制栏：窗口切换与刷新 */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-white/10">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400">
            <Layers size={20} />
          </div>
          <div>
            <h4 className="text-white font-semibold text-base flex items-center gap-2">
              多源风险证据视图
              <span className="text-xs px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-normal border border-indigo-500/30">
                只读分析
              </span>
            </h4>
            <p className="text-slate-400 text-xs mt-0.5">
              汇集正式决策、专业研判、量表测评、教师观察与日常管理等多来源证据
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Radio.Group
            value={windowDays}
            onChange={(e) => setWindowDays(e.target.value)}
            optionType="button"
            buttonStyle="solid"
            size="small"
            className="border-slate-700"
          >
            <Radio.Button value={30}>近30天</Radio.Button>
            <Radio.Button value={90}>近90天</Radio.Button>
            <Radio.Button value={180}>近半年</Radio.Button>
            <Radio.Button value={365}>近一年</Radio.Button>
          </Radio.Group>

          <Button
            type="text"
            icon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
            onClick={fetchEvidence}
            className="text-slate-300 hover:text-white"
            size="small"
          >
            刷新
          </Button>
        </div>
      </div>

      {/* 固定严正声明提示 */}
      <div className="bg-blue-950/30 border border-blue-500/30 rounded-lg p-3 text-xs text-blue-300 flex items-start gap-2.5">
        <Info size={16} className="text-blue-400 mt-0.5 flex-shrink-0" />
        <div className="leading-relaxed">
          <span className="font-semibold text-blue-200">重要说明：</span>
          多源证据仅用于辅助理解风险信息来源，不代表系统自动认定或调整正式风险等级。正式风险等级只能由具备权限的教师根据完整研判流程审定。
        </div>
      </div>

      {/* 异常状态展示 */}
      {error && (
        <Alert
          type="error"
          showIcon
          message="多源证据加载失败"
          description={error}
          action={
            <Button size="small" type="primary" danger onClick={fetchEvidence}>
              重新加载
            </Button>
          }
          className="border-rose-500/40 bg-rose-950/20"
        />
      )}

      {/* 加载中状态 */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <Spin size="large" />
          <span className="mt-4 text-sm">正在检索并校验多源风险证据...</span>
        </div>
      )}

      {/* 数据内容渲染 */}
      {!loading && !error && data && (
        <>
          {/* 顶部核心指标卡片矩阵 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 卡片 1: 正式风险等级 */}
            <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>当前正式风险等级</span>
                <Shield size={16} className="text-slate-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className={`text-xl font-bold ${getLevelInfo(data.summary.currentLevel).color}`}>
                  {getLevelInfo(data.summary.currentLevel).label}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-white/5 text-xs text-slate-400 flex items-center justify-between">
                <span>依据：</span>
                <span className="text-slate-300">学生正式学籍档案</span>
              </div>
            </div>

            {/* 卡片 2: 证据总数 */}
            <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>时间窗口内证据总数</span>
                <Activity size={16} className="text-indigo-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-white">
                  {data.summary.totalEvidenceCount}
                </span>
                <span className="text-xs text-slate-400">
                  件 ({data.windowDays} 天内)
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-white/5 text-xs text-slate-400 flex items-center justify-between">
                <span>覆盖类别：</span>
                <span className="text-indigo-300 font-medium">
                  {data.summary.categoryCount} 个细分分类
                </span>
              </div>
            </div>

            {/* 卡片 3: 独立业务来源 */}
            <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>独立业务来源数</span>
                <Layers size={16} className="text-cyan-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-cyan-300">
                  {data.summary.sourceGroupCount}
                </span>
                <span className="text-xs text-slate-400">
                  / 6 个来源域
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-white/5 text-xs flex items-center justify-between">
                <span className="text-slate-400">来源状态：</span>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-medium ${
                    getMultiSourceStatusMeta(data.summary.multiSourceStatus).color
                  } ${getMultiSourceStatusMeta(data.summary.multiSourceStatus).bg} border ${
                    getMultiSourceStatusMeta(data.summary.multiSourceStatus).border
                  }`}
                >
                  {getMultiSourceStatusMeta(data.summary.multiSourceStatus).label}
                </span>
              </div>
            </div>

            {/* 卡片 4: 正式风险个案状态 */}
            <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>正式风险个案</span>
                <Briefcase size={16} className="text-rose-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span
                  className={`text-xl font-bold ${
                    data.summary.hasFormalRiskCase ? 'text-amber-400' : 'text-slate-400'
                  }`}
                >
                  {data.summary.hasFormalRiskCase ? '已立案跟进' : '暂未立案'}
                </span>
                {data.summary.hasFormalRiskCase && (
                  <span className="text-xs text-amber-300">
                    ({data.summary.activeRiskCaseCount} 个未闭环)
                  </span>
                )}
              </div>
              <div className="mt-3 pt-3 border-t border-white/5 text-xs text-slate-400 flex items-center justify-between">
                <span>决策记录：</span>
                <span className="text-slate-300">
                  {data.summary.formalDecisionCount} 次等级变更
                </span>
              </div>
            </div>
          </div>

          {/* 业务来源矩阵 */}
          <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10">
            <h5 className="text-white text-sm font-semibold mb-4 flex items-center gap-2">
              <Layers size={16} className="text-indigo-400" />
              业务来源覆盖矩阵 ({data.sourceGroups.length} 来源域)
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.sourceGroups.map((sg) => {
                const meta = getSourceGroupMeta(sg.sourceGroup);
                const IconComponent = meta.icon;
                const hasEvidence = sg.count > 0;
                return (
                  <div
                    key={sg.sourceGroup}
                    className={`p-3.5 rounded-lg border transition-all ${
                      hasEvidence
                        ? `${meta.bg} ${meta.border}`
                        : 'bg-slate-950/40 border-white/5 opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`p-1.5 rounded-md ${
                            hasEvidence ? 'bg-white/10' : 'bg-white/5'
                          } ${meta.color}`}
                        >
                          <IconComponent size={16} />
                        </div>
                        <div>
                          <div className="text-sm font-medium text-white">
                            {meta.label}
                          </div>
                          <div className="text-xs text-slate-400">{meta.desc}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <span
                          className={`text-base font-bold ${
                            hasEvidence ? meta.color : 'text-slate-500'
                          }`}
                        >
                          {sg.count}
                        </span>
                        <span className="text-xs text-slate-400 ml-1">件</span>
                      </div>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-white/5 text-xs text-slate-400 flex items-center justify-between">
                      <span>最近记录：</span>
                      <span className="text-slate-300 font-mono">
                        {sg.latestOccurredAt
                          ? new Date(sg.latestOccurredAt).toLocaleDateString('zh-CN', {
                              year: 'numeric',
                              month: '2-digit',
                              day: '2-digit'
                            })
                          : '无'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 证据列表 */}
          <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h5 className="text-white text-sm font-semibold flex items-center gap-2">
                <FileText size={16} className="text-indigo-400" />
                时间窗口内证据明细 ({data.evidence.length} 条)
              </h5>
              <span className="text-xs text-slate-400">
                按业务发生时间倒序排列
              </span>
            </div>

            {data.evidence.length === 0 ? (
              <div className="py-12">
                <Empty
                  description={
                    <span className="text-slate-400 text-sm">
                      当前时间范围内暂无可展示的风险相关证据
                    </span>
                  }
                />
              </div>
            ) : (
              <div className="space-y-3">
                {data.evidence.map((item) => {
                  const sourceMeta = getSourceGroupMeta(item.sourceGroup);
                  const isFormal = item.isFormal;

                  return (
                    <div
                      key={item.eventKey}
                      className="p-4 rounded-lg bg-slate-950/60 border border-white/10 hover:border-white/20 transition-all flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        {/* 标签栏：日期 + 来源 + 类别 + 正式/辅助 */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {/* 发生日期 */}
                          <span className="text-slate-400 font-mono flex items-center gap-1">
                            <Clock size={12} className="text-slate-500" />
                            {new Date(item.occurredAt).toLocaleDateString('zh-CN', {
                              year: 'numeric',
                              month: '2-digit',
                              day: '2-digit'
                            })}
                          </span>

                          {/* 来源 Group */}
                          <span
                            className={`px-2 py-0.5 rounded font-medium border ${sourceMeta.bg} ${sourceMeta.color} ${sourceMeta.border}`}
                          >
                            {sourceMeta.label}
                          </span>

                          {/* 类别 Category */}
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 font-normal">
                            {getCategoryLabel(item.category)}
                          </span>

                          {/* 正式记录 vs 辅助证据 明确文本标签 */}
                          {isFormal ? (
                            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 font-medium">
                              正式记录
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 font-normal">
                              辅助证据
                            </span>
                          )}

                          {/* 风险等级（若存在） */}
                          {item.severity !== null && item.severity !== undefined && (
                            <span
                              className={`px-2 py-0.5 rounded font-medium border ${
                                getLevelInfo(item.severity).bg
                              } ${getLevelInfo(item.severity).color} ${
                                getLevelInfo(item.severity).border
                              }`}
                            >
                              {getLevelInfo(item.severity).label}
                            </span>
                          )}

                          {/* 状态（若存在） */}
                          {item.status && (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-xs border border-white/5">
                              状态: {item.status}
                            </span>
                          )}
                        </div>

                        {/* 标题 */}
                        <div className="text-white text-sm font-medium truncate">
                          {item.title}
                        </div>

                        {/* 安全摘要 */}
                        {item.summary && (
                          <div className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                            {item.summary}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default StudentRiskEvidence;

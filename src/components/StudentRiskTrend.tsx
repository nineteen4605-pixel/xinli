import React, { useState, useEffect, useCallback } from 'react';
import { Button, Spin, Alert, Empty, Radio } from 'antd';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  AlertOctagon,
  Calendar,
  Clock,
  Activity,
  Layers,
  ShieldAlert,
  BarChart2,
  RefreshCw,
  Info,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  FileText,
  AlertCircle,
  Briefcase,
  CheckSquare,
  Eye,
  AlertTriangle,
  MessageCircle,
  Heart
} from 'lucide-react';
import apiClient from '../utils/request';

export interface RiskTrendSummary {
  currentLevel: number;
  trendDirection: 'WORSENING' | 'IMPROVING' | 'STABLE' | 'INSUFFICIENT_DATA';
  latestChange: {
    fromLevel: number | null;
    toLevel: number;
    changeType: string;
    occurredAt: string;
  } | null;
  daysAtCurrentLevel: number | null;
  levelChangeCount: number;
  worseningCount: number;
  improvingCount: number;
  eventCount: number;
  recent30DayEventCount: number;
  previous30DayEventCount: number | null;
  eventDensityDirection: 'INCREASING' | 'DECREASING' | 'STABLE' | 'INSUFFICIENT_DATA';
}

export interface LevelSeriesItem {
  occurredAt: string;
  level: number;
  eventKey: string;
}

export interface EventSeriesItem {
  date: string;
  count: number;
}

export interface SourceBreakdownItem {
  eventType: string;
  count: number;
}

export interface StudentRiskTrendData {
  success: boolean;
  student: {
    id: number;
    name: string;
    warningLevel: number;
  };
  windowDays: number;
  summary: RiskTrendSummary;
  levelSeries: LevelSeriesItem[];
  eventSeries: EventSeriesItem[];
  sourceBreakdown: SourceBreakdownItem[];
}

interface StudentRiskTrendProps {
  studentId: number;
  currentUser?: {
    id?: number;
    name?: string;
    role?: string;
  } | null;
}

export const StudentRiskTrend: React.FC<StudentRiskTrendProps> = ({
  studentId,
  currentUser
}) => {
  const [windowDays, setWindowDays] = useState<number>(90);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<StudentRiskTrendData | null>(null);

  const fetchTrend = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await apiClient.get(`/students/${studentId}/risk-trend`, {
        params: { days: windowDays }
      });
      if (res?.success) {
        setData(res);
      } else {
        setError(res?.error || res?.message || '获取风险趋势分析失败');
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
        err?.message ||
        '网络或服务异常，无法加载学生风险趋势'
      );
    } finally {
      setLoading(false);
    }
  }, [studentId, windowDays]);

  useEffect(() => {
    fetchTrend();
  }, [fetchTrend]);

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

  const getTrendBadge = (direction: RiskTrendSummary['trendDirection']) => {
    switch (direction) {
      case 'WORSENING':
        return {
          label: '风险加剧',
          desc: '近期正式风险等级上升，处于重点防范期',
          icon: <TrendingUp className="w-5 h-5 text-rose-400" />,
          color: 'text-rose-400',
          badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40'
        };
      case 'IMPROVING':
        return {
          label: '风险好转',
          desc: '近期正式风险等级下降，干预跟进初见成效',
          icon: <TrendingDown className="w-5 h-5 text-emerald-400" />,
          color: 'text-emerald-400',
          badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
        };
      case 'STABLE':
        return {
          label: '风险平稳',
          desc: '在统计周期内未发生正式风险等级异动',
          icon: <Minus className="w-5 h-5 text-sky-400" />,
          color: 'text-sky-400',
          badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40'
        };
      case 'INSUFFICIENT_DATA':
      default:
        return {
          label: '数据不足',
          desc: '暂无足够历史调级档案记录',
          icon: <AlertOctagon className="w-5 h-5 text-slate-400" />,
          color: 'text-slate-400',
          badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40'
        };
    }
  };

  const getDensityBadge = (density: RiskTrendSummary['eventDensityDirection']) => {
    switch (density) {
      case 'INCREASING':
        return {
          label: '事件密度上升',
          color: 'text-amber-400',
          badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
          icon: <ArrowUpRight className="w-4 h-4 text-amber-400" />
        };
      case 'DECREASING':
        return {
          label: '事件密度下降',
          color: 'text-emerald-400',
          badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
          icon: <ArrowDownRight className="w-4 h-4 text-emerald-400" />
        };
      case 'STABLE':
        return {
          label: '事件密度持平',
          color: 'text-sky-400',
          badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
          icon: <Minus className="w-4 h-4 text-sky-400" />
        };
      case 'INSUFFICIENT_DATA':
      default:
        return {
          label: '样本量较少',
          color: 'text-slate-400',
          badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
          icon: <AlertOctagon className="w-4 h-4 text-slate-400" />
        };
    }
  };

  const getSourceMeta = (type: string) => {
    switch (type) {
      case 'RISK_LEVEL_CHANGE':
        return { label: '等级变更', icon: <ShieldAlert size={14} />, color: 'bg-purple-500/20 text-purple-300 border-purple-500/30' };
      case 'RISK_SIGNAL':
        return { label: '风险线索', icon: <AlertCircle size={14} />, color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
      case 'ASSESSMENT':
        return { label: '研判评估', icon: <FileText size={14} />, color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' };
      case 'RISK_CASE':
        return { label: '风险个案', icon: <Briefcase size={14} />, color: 'bg-rose-500/20 text-rose-300 border-rose-500/30' };
      case 'INTERVENTION':
        return { label: '干预任务', icon: <CheckSquare size={14} />, color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
      case 'OBSERVATION':
        return { label: '日常观察', icon: <Eye size={14} />, color: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' };
      case 'PSYCHO_TEST':
        return { label: '心理测评', icon: <BarChart2 size={14} />, color: 'bg-teal-500/20 text-teal-300 border-teal-500/30' };
      case 'INCIDENT':
        return { label: '突发事件', icon: <AlertTriangle size={14} />, color: 'bg-red-500/20 text-red-300 border-red-500/30' };
      case 'TRACKING':
        return { label: '追踪随访', icon: <Activity size={14} />, color: 'bg-blue-500/20 text-blue-300 border-blue-500/30' };
      case 'TALK':
        return { label: '谈心交流', icon: <MessageCircle size={14} />, color: 'bg-lime-500/20 text-lime-300 border-lime-500/30' };
      case 'COUNSELING':
        return { label: '心理辅导', icon: <Heart size={14} />, color: 'bg-pink-500/20 text-pink-300 border-pink-500/30' };
      default:
        return { label: type, icon: <Layers size={14} />, color: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
    }
  };

  const isRestrictedRole = currentUser?.role === 'head_teacher' || currentUser?.role === 'grade_director';

  return (
    <div className="space-y-6" id="student-risk-trend-container">
      {/* 顶部控制栏 */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-white/10 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
            <TrendingUp size={20} />
          </div>
          <div>
            <h4 className="text-base font-semibold text-white flex items-center gap-2">
              学生风险演变与趋势分析
              {data?.student && (
                <span className="text-xs font-normal text-slate-400">
                  ({data.student.name} · 学号/ID #{data.student.id})
                </span>
              )}
            </h4>
            <p className="text-xs text-slate-400">
              基于客观调级档案与多来源风险事件密度的综合趋势视图
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">观察周期:</span>
            <div className="inline-flex rounded-lg bg-slate-800/80 p-1 border border-white/10">
              {[
                { label: '30天', value: 30 },
                { label: '90天', value: 90 },
                { label: '180天', value: 180 },
                { label: '1年', value: 365 }
              ].map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setWindowDays(opt.value)}
                  className={`px-3 py-1 text-xs rounded-md transition-colors ${
                    windowDays === opt.value
                      ? 'bg-emerald-500/20 text-emerald-300 font-medium border border-emerald-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <Button
            type="text"
            icon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
            onClick={fetchTrend}
            disabled={loading}
            className="text-slate-300 hover:text-white border border-white/10 hover:border-white/20 bg-slate-800/60"
          >
            刷新
          </Button>
        </div>
      </div>

      {/* 角色隐私保护提示 */}
      {isRestrictedRole && (
        <Alert
          message="隐私合规提示"
          description="当前视图已自动根据校内保密管理规范对专业研判过程、量表原始分数及个案私密会谈进行服务端脱敏处理。"
          type="info"
          showIcon
          className="bg-sky-950/40 border-sky-800/50 text-sky-200"
        />
      )}

      {/* 错误提示 */}
      {error && (
        <Alert
          message="获取趋势数据失败"
          description={error}
          type="error"
          showIcon
          action={
            <Button size="small" onClick={fetchTrend}>
              重试
            </Button>
          }
          className="bg-rose-950/40 border-rose-800/50 text-rose-200"
        />
      )}

      {/* 加载中 */}
      {loading && !data && (
        <div className="py-20 text-center">
          <Spin tip="正在聚合计算风险演变趋势..." />
        </div>
      )}

      {/* 主视图 */}
      {data && (
        <div className="space-y-6">
          {/* 核心指标卡片组 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 卡片 1: 当前风险等级 & 维持天数 */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>当前风险等级</span>
                <Clock size={14} />
              </div>
              <div className="flex items-baseline gap-2">
                <span className={`text-2xl font-bold ${getLevelInfo(data.summary.currentLevel).color}`}>
                  {data.summary.currentLevel === 0 ? '0 级' : `${data.summary.currentLevel} 级`}
                </span>
                <span className="text-xs text-slate-400">
                  {getLevelInfo(data.summary.currentLevel).label}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-white/5 text-xs text-slate-400 flex items-center justify-between">
                <span>已维持该等级：</span>
                <span className="text-slate-200 font-medium">
                  {data.summary.daysAtCurrentLevel !== null
                    ? `${data.summary.daysAtCurrentLevel} 天`
                    : '暂无正式调级记录'}
                </span>
              </div>
            </div>

            {/* 卡片 2: 趋势研判方向 */}
            {(() => {
              const trend = getTrendBadge(data.summary.trendDirection);
              return (
                <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                    <span>风险走向研判 ({data.windowDays}天窗口)</span>
                    {trend.icon}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className={`text-2xl font-bold ${trend.color}`}>
                      {trend.label}
                    </span>
                  </div>
                  <div className="mt-3 pt-3 border-t border-white/5 text-xs text-slate-400 truncate">
                    {trend.desc}
                  </div>
                </div>
              );
            })()}

            {/* 卡片 3: 窗口内调级统计 */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>等级调整次数 ({data.windowDays}天)</span>
                <ShieldAlert size={14} />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-white">
                  {data.summary.levelChangeCount}
                </span>
                <span className="text-xs text-slate-400">次正式调整</span>
              </div>
              <div className="mt-3 pt-3 border-t border-white/5 text-xs text-slate-400 flex items-center gap-3">
                <span className="text-rose-400 flex items-center gap-1">
                  恶化 +{data.summary.worseningCount}
                </span>
                <span className="text-slate-600">|</span>
                <span className="text-emerald-400 flex items-center gap-1">
                  好转 -{data.summary.improvingCount}
                </span>
              </div>
            </div>

            {/* 卡片 4: 事件密度变化 */}
            {(() => {
              const density = getDensityBadge(data.summary.eventDensityDirection);
              return (
                <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                    <span>近期事件密度 (近30天 vs 前30天)</span>
                    {density.icon}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className={`text-2xl font-bold ${density.color}`}>
                      {data.summary.recent30DayEventCount}
                    </span>
                    <span className="text-xs text-slate-400">
                      {data.summary.previous30DayEventCount !== null
                        ? `件 / 前期 ${data.summary.previous30DayEventCount} 件`
                        : '件 (近30天)'}
                    </span>
                  </div>
                  <div className="mt-3 pt-3 border-t border-white/5 text-xs text-slate-400 flex items-center justify-between">
                    <span>{data.summary.previous30DayEventCount === null ? '说明：' : '状态：'}</span>
                    <span className={`font-medium ${density.color}`}>
                      {data.summary.previous30DayEventCount === null
                        ? '观察窗口不足60天，暂无前后30天密度对比'
                        : density.label}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 最近一次正式调整详情 */}
          <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10">
            <h5 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
              <Clock size={16} className="text-cyan-400" />
              最近一次正式等级调整记录
            </h5>
            {data.summary.latestChange ? (
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg bg-slate-800/60 border border-white/5">
                <div className="flex items-center gap-3">
                  <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs font-mono text-slate-300">
                    {data.summary.latestChange.fromLevel !== null
                      ? `${data.summary.latestChange.fromLevel} 级`
                      : '无'}
                    {' → '}
                    <span className="text-emerald-400 font-bold">
                      {data.summary.latestChange.toLevel} 级
                    </span>
                  </div>
                  <div className="text-xs text-slate-300">
                    调整方式：
                    <span className="text-white font-medium">
                      {data.summary.latestChange.changeType === 'MANUAL' ? '人工评估核定' : data.summary.latestChange.changeType}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-slate-400 flex items-center gap-1">
                  <Calendar size={13} />
                  调整发生时间：
                  <span className="text-slate-200">
                    {new Date(data.summary.latestChange.occurredAt).toLocaleString('zh-CN')}
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400 py-3 text-center bg-slate-800/30 rounded-lg">
                该学生暂无正式风险等级调整档案记录。
              </div>
            )}
          </div>

          {/* 风险等级序列 (Level Series) 与 多源事件分布 (Source Breakdown) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 窗口内风险等级变化历程 */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10">
              <div className="flex items-center justify-between mb-4">
                <h5 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Activity size={16} className="text-purple-400" />
                  {data.windowDays}天内调级历史历程 ({data.levelSeries.length})
                </h5>
              </div>

              {data.levelSeries.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 bg-slate-800/20 rounded-lg">
                  当前统计窗口 ({data.windowDays}天) 内无风险等级调整。
                </div>
              ) : (
                <div className="space-y-3">
                  {data.levelSeries.map((item, idx) => {
                    const info = getLevelInfo(item.level);
                    return (
                      <div
                        key={item.eventKey || idx}
                        className="flex items-center justify-between p-3 rounded-lg bg-slate-800/40 border border-white/5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-slate-500 font-mono w-6">
                            #{idx + 1}
                          </span>
                          <span className={`text-xs px-2.5 py-1 rounded-md border font-medium ${info.bg} ${info.color} ${info.border}`}>
                            {info.label}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400 font-mono">
                          {new Date(item.occurredAt).toLocaleDateString('zh-CN')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 多来源事件构成 (Source Breakdown) */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10">
              <div className="flex items-center justify-between mb-4">
                <h5 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Layers size={16} className="text-teal-400" />
                  {data.windowDays}天内风险事件多来源分布 (共 {data.summary.eventCount} 件)
                </h5>
              </div>

              {data.sourceBreakdown.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 bg-slate-800/20 rounded-lg">
                  当前统计周期内无任何关联风险事件。
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.sourceBreakdown.map(sb => {
                    const meta = getSourceMeta(sb.eventType);
                    const pct = data.summary.eventCount > 0
                      ? Math.round((sb.count / data.summary.eventCount) * 100)
                      : 0;

                    return (
                      <div
                        key={sb.eventType}
                        className="p-2.5 rounded-lg bg-slate-800/40 border border-white/5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2 min-w-[110px]">
                          <span className={`p-1.5 rounded-md border ${meta.color}`}>
                            {meta.icon}
                          </span>
                          <span className="text-xs text-slate-200 font-medium">
                            {meta.label}
                          </span>
                        </div>

                        <div className="flex-1 mx-2">
                          <div className="w-full bg-slate-700/40 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-emerald-400 h-full rounded-full transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="text-xs font-mono text-slate-400 min-w-[60px] text-right">
                          <span className="text-white font-semibold">{sb.count}</span> 件 ({pct}%)
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 事件频率序列 (Event Series) */}
          <div className="bg-slate-900/60 p-5 rounded-xl border border-white/10">
            <h5 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
              <BarChart2 size={16} className="text-amber-400" />
              时间轴每日事件发生频次序列
            </h5>
            {data.eventSeries.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 bg-slate-800/20 rounded-lg">
                所选统计时间窗口内未记录到任何风险事件。
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 pt-2">
                {data.eventSeries.map(item => (
                  <div
                    key={item.date}
                    className="flex flex-col items-center px-3 py-2 rounded-lg bg-slate-800/50 border border-white/5"
                  >
                    <span className="text-xs font-mono text-slate-400">{item.date}</span>
                    <span className="text-sm font-bold text-amber-300 mt-1">
                      {item.count} <span className="text-[10px] font-normal text-slate-400">次</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

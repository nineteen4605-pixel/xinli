import React, { useState, useEffect, useCallback } from 'react';
import { Tag, Button, Spin, Alert, Empty, Input, Select } from 'antd';
import {
  Activity,
  ShieldAlert,
  AlertCircle,
  FileText,
  Briefcase,
  CheckSquare,
  Eye,
  BarChart2,
  AlertTriangle,
  MessageCircle,
  Heart,
  RefreshCw,
  Lock,
  Calendar,
  Layers,
  Filter
} from 'lucide-react';
import apiClient from '../utils/request';

export interface StudentRiskTimelineEvent {
  id: string;
  eventKey: string;
  eventType:
    | 'RISK_LEVEL_CHANGE'
    | 'RISK_SIGNAL'
    | 'ASSESSMENT'
    | 'RISK_CASE'
    | 'INTERVENTION'
    | 'OBSERVATION'
    | 'PSYCHO_TEST'
    | 'INCIDENT'
    | 'TRACKING'
    | 'TALK'
    | 'COUNSELING';
  occurredAt: string;
  title: string;
  summary?: string;
  severity?: number | null;
  status?: string | null;
  sourceType: string;
  sourceId: string;
  isMasked?: boolean;
  isSummaryOnly?: boolean;
  metadata?: Record<string, any>;
}

interface StudentRiskTimelineProps {
  studentId: number;
  currentUser?: {
    id?: number;
    name?: string;
    role?: string;
  } | null;
}

export const StudentRiskTimeline: React.FC<StudentRiskTimelineProps> = ({
  studentId,
  currentUser
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<StudentRiskTimelineEvent[]>([]);
  const [studentInfo, setStudentInfo] = useState<{ id: number; name: string; warningLevel: number } | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const fetchTimeline = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data: any = await apiClient.get(`/students/${studentId}/risk-timeline`);
      if (data?.success) {
        setEvents(data.events || []);
        if (data.student) {
          setStudentInfo(data.student);
        }
      } else {
        setError(data?.error || data?.message || '获取学生风险事件时间轴失败');
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
        err?.message ||
        '网络或服务异常，无法加载学生风险事件时间轴'
      );
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    fetchTimeline();
  }, [fetchTimeline]);

  // 严格风险等级映射：1 为最高危机，4 为轻度关注，0 为正常
  const getSeverityBadge = (level: number | null | undefined) => {
    if (level === undefined || level === null) return null;
    switch (level) {
      case 1:
        return {
          label: '一级 · 最高危机',
          badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
          dotClass: 'bg-rose-500 ring-rose-500/30'
        };
      case 2:
        return {
          label: '二级 · 高危重点',
          badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
          dotClass: 'bg-amber-500 ring-amber-500/30'
        };
      case 3:
        return {
          label: '三级 · 常规关注',
          badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
          dotClass: 'bg-yellow-500 ring-yellow-500/30'
        };
      case 4:
        return {
          label: '四级 · 轻度关注',
          badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
          dotClass: 'bg-sky-500 ring-sky-500/30'
        };
      case 0:
      default:
        return {
          label: '无预警 · 正常',
          badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
          dotClass: 'bg-slate-400 ring-slate-400/30'
        };
    }
  };

  const getEventTypeMeta = (type: StudentRiskTimelineEvent['eventType']) => {
    switch (type) {
      case 'RISK_LEVEL_CHANGE':
        return {
          label: '等级变更',
          icon: <ShieldAlert size={14} />,
          tagClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30'
        };
      case 'RISK_SIGNAL':
        return {
          label: '风险线索',
          icon: <AlertCircle size={14} />,
          tagClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30'
        };
      case 'ASSESSMENT':
        return {
          label: '风险研判',
          icon: <FileText size={14} />,
          tagClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
        };
      case 'RISK_CASE':
        return {
          label: '风险个案',
          icon: <Briefcase size={14} />,
          tagClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30'
        };
      case 'INTERVENTION':
        return {
          label: '干预协同',
          icon: <CheckSquare size={14} />,
          tagClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
        };
      case 'OBSERVATION':
        return {
          label: '日常观察',
          icon: <Eye size={14} />,
          tagClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
        };
      case 'PSYCHO_TEST':
        return {
          label: '心理测评',
          icon: <BarChart2 size={14} />,
          tagClass: 'bg-teal-500/20 text-teal-300 border-teal-500/30'
        };
      case 'INCIDENT':
        return {
          label: '突发事件',
          icon: <AlertTriangle size={14} />,
          tagClass: 'bg-red-500/20 text-red-300 border-red-500/30'
        };
      case 'TRACKING':
        return {
          label: '追踪随访',
          icon: <Activity size={14} />,
          tagClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30'
        };
      case 'TALK':
        return {
          label: '谈心交流',
          icon: <MessageCircle size={14} />,
          tagClass: 'bg-lime-500/20 text-lime-300 border-lime-500/30'
        };
      case 'COUNSELING':
        return {
          label: '心理辅导',
          icon: <Heart size={14} />,
          tagClass: 'bg-pink-500/20 text-pink-300 border-pink-500/30'
        };
      default:
        return {
          label: '业务记录',
          icon: <Layers size={14} />,
          tagClass: 'bg-slate-500/20 text-slate-300 border-slate-500/30'
        };
    }
  };

  const formatDateTime = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hour = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      return `${year}-${month}-${day} ${hour}:${min}`;
    } catch {
      return isoStr;
    }
  };

  const filteredEvents = events.filter((ev) => {
    if (typeFilter === 'ALL') return true;
    return ev.eventType === typeFilter;
  });

  return (
    <div className="space-y-6">
      {/* 顶部控制栏与概览 */}
      <div className="bg-slate-900/80 border border-white/10 rounded-2xl p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-cyan-400 uppercase tracking-widest">
              STAGE 3.4-A UNIFIED RISK TIMELINE
            </span>
            {studentInfo && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-white/10 font-mono">
                当前预警等级: {studentInfo.warningLevel} 级
              </span>
            )}
          </div>
          <h2 className="text-lg font-black text-white mt-1 flex items-center gap-2">
            <Activity className="text-[#00E5FF]" size={20} />
            学生风险事件统一总时间轴
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            聚合档案变迁、研判评估、个案干预、测评及多源随访记录；严格遵照服务端 RBAC 实施最小必要分级脱敏呈现。
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Select
            value={typeFilter}
            onChange={setTypeFilter}
            className="w-36 text-xs"
            dropdownStyle={{ backgroundColor: '#0f172a' }}
            size="middle"
            options={[
              { label: `全部事件 (${events.length})`, value: 'ALL' },
              { label: '等级变动', value: 'RISK_LEVEL_CHANGE' },
              { label: '风险线索', value: 'RISK_SIGNAL' },
              { label: '研判评估', value: 'ASSESSMENT' },
              { label: '风险个案', value: 'RISK_CASE' },
              { label: '干预任务', value: 'INTERVENTION' },
              { label: '日常观察', value: 'OBSERVATION' },
              { label: '心理测评', value: 'PSYCHO_TEST' },
              { label: '突发事件', value: 'INCIDENT' },
              { label: '追踪随访', value: 'TRACKING' },
              { label: '谈心交流', value: 'TALK' },
              ...(currentUser?.role !== 'head_teacher' && currentUser?.role !== 'homeroom_teacher'
                ? [{ label: '心理辅导', value: 'COUNSELING' }]
                : [])
            ]}
          />

          <Button
            icon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
            onClick={fetchTimeline}
            className="bg-slate-800/80 hover:bg-slate-700 text-slate-200 border-white/10 text-xs"
          >
            刷新
          </Button>
        </div>
      </div>

      {/* 状态处理 */}
      {loading && (
        <div className="py-20 flex flex-col justify-center items-center gap-3 bg-slate-900/40 rounded-2xl border border-white/5">
          <Spin size="large" />
          <span className="text-xs text-slate-400 font-mono">正在检索与聚合全业务模块风险事件并执行服务端脱敏...</span>
        </div>
      )}

      {!loading && error && (
        <Alert
          type="error"
          showIcon
          className="bg-rose-950/40 border border-rose-500/30 text-rose-200 rounded-xl"
          message="无法加载风险总时间轴"
          description={
            <div className="space-y-2 mt-1">
              <p className="text-xs text-rose-300/80">{error}</p>
              <Button size="small" type="primary" danger onClick={fetchTimeline}>
                重试加载
              </Button>
            </div>
          }
        />
      )}

      {!loading && !error && events.length === 0 && (
        <div className="py-20 text-center bg-slate-900/40 rounded-2xl border border-white/5">
          <Empty
            description={
              <span className="text-slate-400 text-sm">
                暂无可展示的风险相关事件
              </span>
            }
          />
        </div>
      )}

      {!loading && !error && events.length > 0 && filteredEvents.length === 0 && (
        <div className="py-16 text-center bg-slate-900/40 rounded-2xl border border-white/5">
          <p className="text-slate-400 text-xs">当前筛选类型下暂无相关记录</p>
          <Button size="small" type="link" onClick={() => setTypeFilter('ALL')} className="text-cyan-400 mt-2">
            重置为全部事件
          </Button>
        </div>
      )}

      {/* 真实事件时间轴渲染 */}
      {!loading && !error && filteredEvents.length > 0 && (
        <div className="relative pl-6 md:pl-8 border-l border-cyan-500/20 space-y-6">
          {filteredEvents.map((event) => {
            const typeMeta = getEventTypeMeta(event.eventType);
            const severityMeta = getSeverityBadge(event.severity);

            return (
              <div
                key={event.eventKey}
                className="relative group transition-all duration-200"
              >
                {/* 时间轴节点指示器 */}
                <div
                  className={`absolute -left-[31px] md:-left-[39px] top-4 w-3.5 h-3.5 rounded-full ring-4 ${
                    severityMeta ? severityMeta.dotClass : 'bg-cyan-400 ring-cyan-400/20'
                  }`}
                />

                {/* 事件卡片 */}
                <div className="bg-slate-900/90 border border-white/10 hover:border-cyan-500/30 rounded-2xl p-4 md:p-5 transition-all shadow-lg">
                  {/* 头部：类型标签、标题、风险等级、发生时间 */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-white/5 pb-3 mb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${typeMeta.tagClass}`}
                      >
                        {typeMeta.icon}
                        {typeMeta.label}
                      </span>

                      {severityMeta && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-bold border ${severityMeta.badgeClass}`}
                        >
                          {severityMeta.label}
                        </span>
                      )}

                      {event.status && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-300 border border-white/5 font-mono">
                          状态: {event.status}
                        </span>
                      )}

                      {event.isMasked && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">
                          <Lock size={10} /> 已脱敏摘要
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono shrink-0">
                      <Calendar size={13} className="text-slate-500" />
                      <span>{formatDateTime(event.occurredAt)}</span>
                    </div>
                  </div>

                  {/* 核心内容：标题与摘要 */}
                  <div className="space-y-1.5">
                    <h4 className="text-sm md:text-base font-bold text-white tracking-wide">
                      {event.title}
                    </h4>

                    {event.summary && (
                      <p className="text-xs md:text-sm text-slate-300 leading-relaxed bg-slate-950/40 p-3 rounded-xl border border-white/5">
                        {event.summary}
                      </p>
                    )}
                  </div>

                  {/* 底部元数据栏 */}
                  <div className="mt-3 pt-2.5 flex items-center justify-between text-[11px] text-slate-500 border-t border-white/5 flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-mono">KEY: {event.eventKey}</span>
                      <span>来源类型: {event.sourceType}</span>
                    </div>

                    {event.metadata && (
                      <div className="flex items-center gap-2 text-slate-400 text-[11px]">
                        {event.metadata.caseNo && <span>案号: {event.metadata.caseNo}</span>}
                        {event.metadata.signalNo && <span>线索: {event.metadata.signalNo}</span>}
                        {event.metadata.priority && <span>优先级: {event.metadata.priority}</span>}
                        {event.metadata.testName && <span>测评: {event.metadata.testName}</span>}
                        {event.metadata.topic && <span>议题: {event.metadata.topic}</span>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default StudentRiskTimeline;

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Spin, Alert, Empty, Radio } from 'antd';
import {
  AlertTriangle,
  AlertCircle,
  Info,
  Clock,
  RefreshCw,
  FileSearch,
  CheckCircle2,
  ShieldAlert,
  HelpCircle
} from 'lucide-react';
import apiClient from '../utils/request';
import {
  StudentRiskAnomaliesResponse,
  RiskAnomaly,
  RiskAnomalySeverity,
  RiskAnomalyType
} from '../types';

export interface StudentRiskAnomaliesProps {
  studentId: number;
  currentUser?: {
    id?: number;
    name?: string;
    role?: string;
  } | null;
}

export const StudentRiskAnomalies: React.FC<StudentRiskAnomaliesProps> = ({
  studentId
}) => {
  const [windowDays, setWindowDays] = useState<number>(90);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<StudentRiskAnomaliesResponse | null>(null);

  const fetchAnomalies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await apiClient.get(`/students/${studentId}/risk-anomalies`, {
        params: { days: windowDays }
      });
      if (res?.success) {
        setData(res);
      } else {
        setError(res?.error || res?.message || '获取学生风险异常变化数据失败');
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
        err?.message ||
        '网络或服务异常，无法加载学生风险异常变化'
      );
    } finally {
      setLoading(false);
    }
  }, [studentId, windowDays]);

  useEffect(() => {
    fetchAnomalies();
  }, [fetchAnomalies]);

  const getSeverityBadge = (severity: RiskAnomalySeverity) => {
    switch (severity) {
      case 'HIGH_ATTENTION':
        return {
          label: '高关注',
          tagClass: 'bg-rose-500/20 text-rose-300 border border-rose-500/40',
          icon: <AlertTriangle size={15} className="text-rose-400" />
        };
      case 'ATTENTION':
        return {
          label: '需关注',
          tagClass: 'bg-amber-500/20 text-amber-300 border border-amber-500/40',
          icon: <AlertCircle size={15} className="text-amber-400" />
        };
      case 'INFO':
      default:
        return {
          label: '提示参考',
          tagClass: 'bg-sky-500/20 text-sky-300 border border-sky-500/40',
          icon: <Info size={15} className="text-sky-400" />
        };
    }
  };

  const getTypeName = (type: RiskAnomalyType) => {
    switch (type) {
      case 'RAPID_LEVEL_WORSENING':
        return '风险等级快速恶化';
      case 'REPEATED_LEVEL_CHANGES':
        return '等级频繁变动';
      case 'EVENT_DENSITY_SPIKE':
        return '记录密度骤增';
      case 'MULTI_SOURCE_CONVERGENCE':
        return '多源信息集中显现';
      case 'HIGH_RISK_WITHOUT_ACTIVE_CASE':
        return '高危未建个案';
      case 'ACTIVE_CASE_WITHOUT_RECENT_FOLLOWUP':
        return '个案缺少近期跟进';
      case 'PROLONGED_HIGH_RISK':
        return '高危状态长期持续';
      case 'NEW_RISK_AFTER_STABLE_PERIOD':
        return '平稳后突发新增风险';
      default:
        return '异常变动';
    }
  };

  const formatDate = (isoString?: string | null) => {
    if (!isoString) return '--';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '--';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <div id="student-risk-anomalies-container" className="space-y-6">
      {/* 顶部固定声明说明 */}
      <Alert
        id="risk-anomalies-disclaimer-alert"
        type="info"
        showIcon
        icon={<Info className="text-indigo-400" size={20} />}
        message="透明规则研判与人工复核机制说明"
        description="异常变化由透明规则从现有记录中识别，仅用于提醒人工复核，不代表系统自动调整正式心理风险等级。"
        className="bg-indigo-950/40 border border-indigo-500/30 text-slate-300 rounded-xl"
      />

      {/* 头部控制栏：窗口切换与刷新 */}
      <div id="risk-anomalies-control-bar" className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-white/10">
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-slate-300 flex items-center gap-1.5">
            <Clock size={16} className="text-indigo-400" />
            观察时间窗口:
          </span>
          <Radio.Group
            id="anomalies-window-radio-group"
            value={windowDays}
            onChange={(e) => setWindowDays(e.target.value)}
            buttonStyle="solid"
            size="small"
          >
            <Radio.Button value={30}>近30天</Radio.Button>
            <Radio.Button value={90}>近90天</Radio.Button>
            <Radio.Button value={180}>近180天</Radio.Button>
            <Radio.Button value={365}>近1年</Radio.Button>
          </Radio.Group>
        </div>

        <Button
          id="btn-refresh-anomalies"
          type="text"
          icon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
          onClick={fetchAnomalies}
          className="text-slate-300 hover:text-white"
        >
          刷新
        </Button>
      </div>

      {/* 状态加载与错误 */}
      {loading && (
        <div id="anomalies-loading-spinner" className="flex justify-center items-center py-16">
          <Spin tip="正在应用规则识别学生风险异常变化..." size="large">
            <div className="p-8" />
          </Spin>
        </div>
      )}

      {error && !loading && (
        <Alert
          id="anomalies-error-alert"
          type="error"
          showIcon
          message="无法获取异常变化数据"
          description={error}
          action={
            <Button size="small" danger onClick={fetchAnomalies}>
              重试
            </Button>
          }
          className="rounded-xl border border-rose-500/40 bg-rose-950/30"
        />
      )}

      {/* 核心数据呈现 */}
      {!loading && !error && data && (
        <div id="anomalies-content-area" className="space-y-6">
          {/* 汇总统计面板 */}
          <div
            id="anomalies-summary-card"
            className="grid grid-cols-2 md:grid-cols-4 gap-4 p-5 rounded-xl bg-slate-900/60 border border-white/10"
          >
            <div className="flex flex-col">
              <span className="text-xs text-slate-400 mb-1">识别异常总项</span>
              <span className="text-2xl font-bold text-white flex items-baseline gap-1">
                {data.summary.anomalyCount}
                <span className="text-xs font-normal text-slate-400">条</span>
              </span>
            </div>

            <div className="flex flex-col">
              <span className="text-xs text-slate-400 mb-1">高关注提醒</span>
              <span className={`text-2xl font-bold flex items-baseline gap-1 ${data.summary.highAttentionCount > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
                {data.summary.highAttentionCount}
                <span className="text-xs font-normal text-slate-400">条</span>
              </span>
            </div>

            <div className="flex flex-col">
              <span className="text-xs text-slate-400 mb-1">需关注提醒</span>
              <span className={`text-2xl font-bold flex items-baseline gap-1 ${data.summary.attentionCount > 0 ? 'text-amber-400' : 'text-slate-300'}`}>
                {data.summary.attentionCount}
                <span className="text-xs font-normal text-slate-400">条</span>
              </span>
            </div>

            <div className="flex flex-col">
              <span className="text-xs text-slate-400 mb-1">人工复核建议</span>
              <div className="mt-1">
                {data.summary.requiresReview ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    <AlertTriangle size={13} />
                    建议及时人工复核
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    <CheckCircle2 size={13} />
                    暂无需特别加急复核
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 异常卡片列表 */}
          {data.anomalies.length === 0 ? (
            <div
              id="anomalies-empty-card"
              className="py-16 px-6 text-center rounded-xl bg-slate-900/40 border border-white/5"
            >
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  <div className="space-y-1.5 mt-2">
                    <p className="text-slate-200 font-medium text-base">
                      当前观察窗口内未识别到符合规则的异常变化
                    </p>
                    <p className="text-xs text-slate-400 max-w-lg mx-auto">
                      该结果仅表示未触发当前规则，不代表学生无心理风险，请结合日常观察与各维度档案综合研判。
                    </p>
                  </div>
                }
              />
            </div>
          ) : (
            <div id="anomalies-list" className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                <span>识别到的异常项 (已按关注等级降序排序)</span>
                <span>规则版本: {data.anomalies[0]?.ruleVersion || 'risk-anomaly-v1'}</span>
              </div>

              {data.anomalies.map((item: RiskAnomaly) => {
                const badge = getSeverityBadge(item.severity);
                return (
                  <div
                    key={item.anomalyKey}
                    id={`anomaly-card-${item.anomalyKey}`}
                    className={`p-5 rounded-xl border transition-all ${
                      item.severity === 'HIGH_ATTENTION'
                        ? 'bg-rose-950/20 border-rose-500/40 shadow-sm'
                        : item.severity === 'ATTENTION'
                        ? 'bg-amber-950/20 border-amber-500/40 shadow-sm'
                        : 'bg-slate-900/60 border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.tagClass}`}>
                          {badge.icon}
                          {badge.label}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-white/10">
                          {getTypeName(item.type)}
                        </span>
                        <h4 className="text-base font-semibold text-white">
                          {item.title}
                        </h4>
                      </div>

                      <div className="text-xs text-slate-400 flex items-center gap-1.5">
                        <Clock size={13} className="text-slate-500" />
                        检测时间: {formatDate(item.detectedAt)}
                      </div>
                    </div>

                    <p className="text-sm text-slate-300 leading-relaxed mb-4">
                      {item.description}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/5 text-xs text-slate-400">
                      <div className="flex items-center gap-4">
                        <span className="flex items-center gap-1">
                          <FileSearch size={14} className="text-indigo-400" />
                          关联事实记录: <strong className="text-slate-200">{item.evidenceCount}</strong> 项
                        </span>
                        {item.relatedEventKeys && item.relatedEventKeys.length > 0 && (
                          <span className="text-slate-500 hidden sm:inline">
                            (线索标识: {item.relatedEventKeys.slice(0, 3).join(', ')}{item.relatedEventKeys.length > 3 ? '...' : ''})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {item.requiresReview && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-amber-500/10 text-amber-300 border border-amber-500/30">
                            <ShieldAlert size={13} />
                            需要人工复核
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

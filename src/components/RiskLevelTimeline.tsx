import React, { useState, useEffect, useCallback } from 'react';
import { Timeline, Tag, Button, Modal, Form, Select, Input, Alert, message, Spin, Tooltip } from 'antd';
import dayjs from 'dayjs';
import { 
  History, 
  ArrowRight, 
  ShieldAlert, 
  ShieldCheck, 
  User, 
  FileText, 
  Lock, 
  AlertTriangle,
  PlusCircle
} from 'lucide-react';
import apiClient from '../utils/request';
import { isFullBusinessRoleUI } from '../utils/roleAccess';

interface AssessmentOption {
  id: string;
  sourceType: 'ASSESSMENT';
  assessmentDate: string;
  assessmentType: string;
  riskLevel: number;
  decision: string;
  assessorName: string;
}

interface ReviewOption {
  id: string;
  sourceType: 'REVIEW';
  createdAt: string;
  caseNo: string;
  operatorName: string;
  labelSummary?: string;
}

interface RiskLevelHistoryItem {
  id: string;
  studentId: number;
  fromLevel: number;
  toLevel: number;
  changeType: 'INITIAL' | 'UPGRADE' | 'DOWNGRADE' | 'RESTORE' | string;
  reason: string;
  sourceType: 'MANUAL' | 'ASSESSMENT' | 'REVIEW' | 'SYSTEM' | string;
  sourceId?: string | null;
  effectiveDate: string;
  createdAt: string;
  operator?: {
    id: number;
    name: string;
    role: string;
  };
  approver?: {
    id: number;
    name: string;
    role: string;
  };
  isMasked?: boolean;
}

interface RiskLevelTimelineProps {
  studentId: number;
  currentWarningLevel?: number;
  currentUser?: {
    id: number;
    name?: string;
    role?: string;
  } | null;
  onLevelChanged?: (newLevel: number) => void;
  showAdjustButton?: boolean;
  className?: string;
}

const LEVEL_MAP: Record<number, { label: string; short: string; color: string; bg: string; border: string }> = {
  0: { label: '0级 - 正常安全 (无需预警)', short: '正常安全', color: 'text-emerald-400', bg: 'bg-emerald-500/20', border: 'border-emerald-500/30' },
  1: { label: '1级 - 一级高危 (危机事件/最高风险)', short: '一级高危', color: 'text-rose-400', bg: 'bg-rose-500/20', border: 'border-rose-500/30' },
  2: { label: '2级 - 二级重点 (重度情绪困扰/持续追踪)', short: '二级重点', color: 'text-amber-400', bg: 'bg-amber-500/20', border: 'border-amber-500/30' },
  3: { label: '3级 - 三级预警 (轻中度异常/常态关注)', short: '三级预警', color: 'text-blue-400', bg: 'bg-blue-500/20', border: 'border-blue-500/30' },
  4: { label: '4级 - 四级关注 (特殊背景/常态观察)', short: '四级关注', color: 'text-purple-400', bg: 'bg-purple-500/20', border: 'border-purple-500/30' },
};

export const RiskLevelTimeline: React.FC<RiskLevelTimelineProps> = ({
  studentId,
  currentWarningLevel = 0,
  currentUser,
  onLevelChanged,
  showAdjustButton = true,
  className = ''
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyList, setHistoryList] = useState<RiskLevelHistoryItem[]>([]);
  const [activeLevel, setActiveLevel] = useState<number>(currentWarningLevel);
  const [confidentialNotice, setConfidentialNotice] = useState<string | null>(null);

  // Adjustment Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();
  const [selectedToLevel, setSelectedToLevel] = useState<number | null>(null);

  // Evidence Options state
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [assessmentOptions, setAssessmentOptions] = useState<AssessmentOption[]>([]);
  const [reviewOptions, setReviewOptions] = useState<ReviewOption[]>([]);

  const canAdjust = isFullBusinessRoleUI(currentUser?.role) || currentUser?.role === 'psychology_teacher';

  const computeChangeType = (from: number, to: number) => {
    if (from === 0 && to > 0) return { type: 'INITIAL', label: '初始定级', color: 'blue' };
    if (to === 0 && from > 0) return { type: 'RESTORE', label: '解除预警', color: 'cyan' };
    if (to < from) return { type: 'UPGRADE', label: '升级预警', color: 'red' };
    if (to > from) return { type: 'DOWNGRADE', label: '降级转归', color: 'green' };
    return { type: 'INITIAL', label: '初始定级', color: 'blue' };
  };

  const fetchEvidenceOptions = useCallback(async () => {
    if (!studentId || !canAdjust) return;
    setEvidenceLoading(true);
    try {
      const res: any = await apiClient.get(`/students/${studentId}/risk-level-evidence-options`);
      if (res?.success) {
        setAssessmentOptions(res.assessmentOptions || []);
        setReviewOptions(res.reviewOptions || []);
      }
    } catch (err: any) {
      console.error('Failed to load risk level evidence options:', err);
    } finally {
      setEvidenceLoading(false);
    }
  }, [studentId, canAdjust]);

  const fetchHistory = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setError(null);
    try {
      const data: any = await apiClient.get(`/students/${studentId}/risk-level-history`);
      if (data?.success) {
        setHistoryList(data.history || []);
        if (data.currentLevel !== undefined) {
          setActiveLevel(data.currentLevel);
        }
        if (data.confidentialNotice) {
          setConfidentialNotice(data.confidentialNotice);
        } else {
          setConfidentialNotice(null);
        }
      } else {
        const errorMsg = '风险等级历史加载失败，请稍后重试';
        setError(errorMsg);
        message.error(errorMsg);
      }
    } catch (err: any) {
      console.error('Failed to load risk level history:', err);
      // 401 由 apiClient 拦截器统一处理；其他错误展示友好提示
      const status = err?.response?.status;
      if (status !== 401) {
        const errorMsg = '风险等级历史加载失败，请稍后重试';
        setError(errorMsg);
        message.error(errorMsg);
      }
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    if (currentWarningLevel !== undefined) {
      setActiveLevel(currentWarningLevel);
    }
  }, [currentWarningLevel]);

  const handleOpenAdjustModal = () => {
    form.resetFields();
    form.setFieldsValue({
      fromLevel: activeLevel,
      toLevel: undefined,
      changeType: undefined,
      sourceType: 'MANUAL',
      sourceId: undefined,
      reason: ''
    });
    setSelectedToLevel(null);
    setModalVisible(true);
    fetchEvidenceOptions();
  };

  const handleToLevelChange = (targetLevel: number) => {
    setSelectedToLevel(targetLevel);
    const changeInfo = computeChangeType(activeLevel, targetLevel);
    const isDowngradeOrRestore = changeInfo.type === 'DOWNGRADE' || changeInfo.type === 'RESTORE';

    let nextSourceType = 'MANUAL';
    if (isDowngradeOrRestore) {
      // 降级必须为 ASSESSMENT 或 REVIEW
      if (assessmentOptions.length > 0) {
        nextSourceType = 'ASSESSMENT';
      } else if (reviewOptions.length > 0) {
        nextSourceType = 'REVIEW';
      } else {
        nextSourceType = 'ASSESSMENT';
      }
    }

    form.setFieldsValue({
      changeType: changeInfo.type,
      sourceType: nextSourceType,
      sourceId: undefined
    });
  };

  const handleSourceTypeChange = (_newSourceType: string) => {
    // 切换证据来源类型时必须清空 sourceId，防止跨类型旧 ID 伪造凭据
    form.setFieldValue('sourceId', undefined);
  };

  const handleAdjustSubmit = async (values: any) => {
    setSubmitting(true);
    try {
      const data: any = await apiClient.post(`/students/${studentId}/risk-level-change`, {
        fromLevel: activeLevel,
        toLevel: values.toLevel,
        changeType: values.changeType,
        reason: values.reason,
        sourceType: values.sourceType,
        sourceId: values.sourceId || null
      });

      if (data?.success) {
        message.success(data?.message || '风险等级调整成功，已写入证据链历史');
        setModalVisible(false);
        setActiveLevel(values.toLevel);
        if (onLevelChanged) {
          onLevelChanged(values.toLevel);
        }
        fetchHistory();
      } else {
        message.error(data?.message || '风险等级调整失败，请检查填写内容');
      }
    } catch (err: any) {
      const errorMsg = err?.response?.data?.error || err?.message || '风险等级调整失败，请检查填写内容';
      message.error(errorMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const currentMeta = LEVEL_MAP[activeLevel] || LEVEL_MAP[0];

  const renderRoleBadge = (role?: string) => {
    if (role === 'admin') return <Tag color="geekblue" className="text-xs">系统管理员</Tag>;
    if (role === 'moral_leader') return <Tag color="orange" className="text-xs">德育管理</Tag>;
    if (role === 'psychology_teacher') return <Tag color="purple" className="text-xs">专职心理教师</Tag>;
    if (role === 'head_teacher') return <Tag color="cyan" className="text-xs">班主任</Tag>;
    if (role === 'grade_director') return <Tag color="blue" className="text-xs">年级主任</Tag>;
    return <Tag className="text-xs">校级人员</Tag>;
  };

  const renderChangeTypeTag = (type: string) => {
    switch (type) {
      case 'INITIAL':
        return <Tag color="blue">初始定级</Tag>;
      case 'UPGRADE':
        return <Tag color="red">升级预警</Tag>;
      case 'DOWNGRADE':
        return <Tag color="green">降级转归</Tag>;
      case 'RESTORE':
        return <Tag color="cyan">解除预警</Tag>;
      default:
        return <Tag>{type}</Tag>;
    }
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Header bar: Current Level + Action button */}
      <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-xl ${currentMeta.bg} ${currentMeta.color} border ${currentMeta.border}`}>
            {activeLevel > 0 ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
              <span>当前官方心理风险等级</span>
              <span className="text-[11px] px-1.5 py-0.2 bg-white/10 text-slate-300 rounded border border-white/10">只读不可篡改</span>
            </div>
            <div className="text-base font-extrabold text-white flex items-center gap-2 mt-0.5">
              <span>{currentMeta.label}</span>
            </div>
          </div>
        </div>

        {showAdjustButton && canAdjust && (
          <Button
            type="primary"
            icon={<PlusCircle size={15} />}
            onClick={handleOpenAdjustModal}
            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold h-9 shadow-sm"
          >
            调整学生风险等级
          </Button>
        )}
      </div>

      {confidentialNotice && (
        <Alert
          message="保密协同提示"
          description={confidentialNotice}
          type="info"
          showIcon
          icon={<Lock size={16} />}
          className="rounded-xl border-blue-500/20 text-xs"
        />
      )}

      {error && (
        <Alert
          message="加载异常"
          description={error}
          type="error"
          showIcon
          icon={<AlertTriangle size={16} />}
          className="rounded-xl border-red-500/20 text-xs"
          action={
            <Button size="small" danger onClick={fetchHistory}>
              重试
            </Button>
          }
        />
      )}

      {/* History Timeline */}
      <div className="bg-white/[0.03] p-5 rounded-2xl border border-white/10 shadow-sm">
        <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 font-bold text-white text-sm">
            <History size={16} className="text-indigo-400" />
            <span>风险等级动态流转证据链 ({historyList.length})</span>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            原则：只允许CREATE，严禁UPDATE/DELETE
          </span>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center items-center">
            <Spin tip="正在读取不可篡改审计证据链..." />
          </div>
        ) : historyList.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs space-y-1">
            <History size={28} className="mx-auto text-slate-500 mb-1" />
            <p>暂无历史等级变动记录</p>
            <p className="text-[11px] text-slate-500">学生建立档案时若无预警，后续调整将作为证据链永久归档</p>
          </div>
        ) : (
          <Timeline
            className="mt-4 pt-2"
            items={historyList.map((item) => {
              const fromMeta = LEVEL_MAP[item.fromLevel] || { label: `${item.fromLevel}级`, short: `${item.fromLevel}级`, color: 'text-slate-300', bg: 'bg-white/5', border: 'border-white/10' };
              const toMeta = LEVEL_MAP[item.toLevel] || { label: `${item.toLevel}级`, short: `${item.toLevel}级`, color: 'text-slate-300', bg: 'bg-white/5', border: 'border-white/10' };
              const isDowngrade = item.changeType === 'DOWNGRADE' || item.changeType === 'RESTORE';
              const dotColor = isDowngrade ? '#10B981' : (item.toLevel === 1 ? '#EF4444' : '#F59E0B');

              return {
                color: dotColor,
                children: (
                  <div className="mb-4 bg-white/[0.03] p-4 rounded-xl border border-white/10 hover:bg-white/[0.05] transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-400">
                          {new Date(item.effectiveDate || item.createdAt).toLocaleString()}
                        </span>
                        {renderChangeTypeTag(item.changeType)}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-300">
                        <User size={13} className="text-slate-400" />
                        <span className="font-semibold">{item.operator?.name || '专业研判员'}</span>
                        {renderRoleBadge(item.operator?.role)}
                      </div>
                    </div>

                    {/* Level Flow Badge */}
                    <div className="flex items-center gap-2.5 my-2">
                      <div className={`px-2.5 py-1 rounded-lg text-xs font-bold ${fromMeta.bg} ${fromMeta.color} border ${fromMeta.border}`}>
                        {fromMeta.short}
                      </div>
                      <ArrowRight size={14} className="text-slate-400" />
                      <div className={`px-2.5 py-1 rounded-lg text-xs font-bold ${toMeta.bg} ${toMeta.color} border ${toMeta.border}`}>
                        {toMeta.short}
                      </div>
                    </div>

                    {/* Reason / Medical basis */}
                    <div className="mt-2.5 text-xs text-slate-300 bg-white/5 p-3 rounded-lg border border-white/10 space-y-1.5">
                      <div className="flex items-start gap-1.5">
                        <span className="text-slate-400 font-semibold shrink-0">调整原因：</span>
                        <div className="text-white leading-relaxed font-medium">
                          {item.isMasked ? (
                            <span className="text-slate-400 italic flex items-center gap-1">
                              <Lock size={12} className="text-indigo-400" />
                              {item.reason}
                            </span>
                          ) : (
                            item.reason
                          )}
                        </div>
                      </div>

                      {/* Source basis */}
                      <div className="flex items-center gap-2 pt-1 border-t border-white/10 text-[11px] text-slate-400">
                        <FileText size={12} />
                        <span>研判依据：<Tag className="text-[10px] mx-1">{item.sourceType}</Tag></span>
                        {item.sourceId && (
                          <span className="font-mono text-cyan-400 font-semibold">#{item.sourceId}</span>
                        )}
                        <span className="ml-auto text-[10px] text-slate-400 font-mono">ID: {item.id}</span>
                      </div>
                    </div>
                  </div>
                )
              };
            })}
          />
        )}
      </div>

      {/* Level Change Modal */}
      <Modal
        title={
          <div className="flex items-center gap-2 font-extrabold text-white">
            <ShieldAlert className="text-indigo-400" size={20} />
            <span>人工调整学生心理风险等级</span>
          </div>
        }
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        destroyOnClose
        width={560}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleAdjustSubmit}
          className="mt-4 space-y-3"
        >
          <Alert
            message="证据链合规提示"
            description="风险等级修改将以原子事务同步写入 RiskLevelHistory 与 AuditLog，过程不可篡改、不可删除。升级需明确原因，降级必须具备专业复评/评估依据。"
            type="warning"
            showIcon
            className="rounded-xl mb-4 text-xs"
          />

          <div className="grid grid-cols-2 gap-4">
            <Form.Item label="当前等级 (fromLevel)" name="fromLevel">
              <Select
                disabled
                className="font-bold"
                options={[
                  { value: activeLevel, label: LEVEL_MAP[activeLevel]?.label || `${activeLevel}级` }
                ]}
              />
            </Form.Item>

            <Form.Item
              label="调整目标等级 (toLevel)"
              name="toLevel"
              rules={[
                { required: true, message: '请选择目标等级' },
                {
                  validator: (_, val) => {
                    if (val !== undefined && val === activeLevel) {
                      return Promise.reject(new Error('目标等级不能与当前等级相同'));
                    }
                    return Promise.resolve();
                  }
                }
              ]}
            >
              <Select
                placeholder="请选择目标等级"
                onChange={handleToLevelChange}
                options={[
                  { value: 0, label: '0级 - 正常安全 (解除预警)' },
                  { value: 1, label: '1级 - 一级高危 (危机事件)' },
                  { value: 2, label: '2级 - 二级重点 (持续追踪)' },
                  { value: 3, label: '3级 - 三级预警 (常态关注)' },
                  { value: 4, label: '4级 - 四级关注 (背景观察)' }
                ]}
              />
            </Form.Item>
          </div>

          {/* 系统自动计算的 changeType (保留隐藏表单项保障接口兼容) */}
          <Form.Item name="changeType" noStyle>
            <Input type="hidden" />
          </Form.Item>

          <div className="bg-white/[0.04] p-3 rounded-xl border border-white/10 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">本次变化类型 (系统自动研判)</span>
            {selectedToLevel !== null ? (
              <div className="flex items-center gap-2">
                {(() => {
                  const info = computeChangeType(activeLevel, selectedToLevel);
                  return (
                    <>
                      <Tag color={info.color} className="font-bold px-2 py-0.5">
                        {info.label}
                      </Tag>
                      <span className="text-xs text-slate-400 font-mono">
                        {activeLevel}级 → {selectedToLevel}级
                      </span>
                    </>
                  );
                })()}
              </div>
            ) : (
              <span className="text-xs text-slate-500">选择目标等级后系统自动计算</span>
            )}
          </div>

          <Form.Item
            noStyle
            shouldUpdate={(prevValues, currentValues) =>
              prevValues.toLevel !== currentValues.toLevel ||
              prevValues.changeType !== currentValues.changeType ||
              prevValues.sourceType !== currentValues.sourceType
            }
          >
            {({ getFieldValue }) => {
              const currentToLevel = getFieldValue('toLevel');
              const currentChangeType = currentToLevel !== undefined ? computeChangeType(activeLevel, currentToLevel).type : 'UPGRADE';
              const isDowngradeOrRestore = currentChangeType === 'DOWNGRADE' || currentChangeType === 'RESTORE';
              const currentSourceType = getFieldValue('sourceType');

              const hasAssessment = assessmentOptions.length > 0;
              const hasReview = reviewOptions.length > 0;
              const noEligibleEvidence = isDowngradeOrRestore && !hasAssessment && !hasReview;

              const sourceOptions = isDowngradeOrRestore
                ? [
                    { value: 'ASSESSMENT', label: `专业心理评估 (${assessmentOptions.length}条候选)` },
                    { value: 'REVIEW', label: `个案复评 (${reviewOptions.length}条候选)` }
                  ]
                : [
                    { value: 'MANUAL', label: '人工专业研判 (无特定关联记录)' },
                    { value: 'ASSESSMENT', label: `专业心理评估 (${assessmentOptions.length}条候选)` },
                    { value: 'REVIEW', label: `个案复评 (${reviewOptions.length}条候选)` }
                  ];

              return (
                <div className="space-y-3">
                  <Form.Item
                    label="依据来源 (sourceType)"
                    name="sourceType"
                    rules={[{ required: true, message: '请选择依据来源' }]}
                    extra={isDowngradeOrRestore ? '注：降级/解除调整必须以专业心理评估 (ASSESSMENT) 或个案复评 (REVIEW) 为证据凭证' : '初始或升级可选择人工专业研判或关联具体记录'}
                  >
                    <Select
                      options={sourceOptions}
                      onChange={handleSourceTypeChange}
                      placeholder="请选择依据来源"
                    />
                  </Form.Item>

                  {isDowngradeOrRestore && noEligibleEvidence && (
                    <Alert
                      message="缺失有效降级凭证"
                      description="当前暂无符合降级/解除要求的专业评估或个案复评记录，请先完成正式复评。"
                      type="error"
                      showIcon
                      className="rounded-xl text-xs"
                    />
                  )}

                  {currentSourceType === 'ASSESSMENT' && (
                    <Form.Item
                      label={`关联专业评估记录 (sourceId${isDowngradeOrRestore ? '，必选' : '，可选'})`}
                      name="sourceId"
                      rules={[
                        {
                          required: isDowngradeOrRestore,
                          message: '降级/解除必须选择关联的专业心理评估记录'
                        }
                      ]}
                      extra="数据来自该生正式心理评估档案"
                    >
                      {assessmentOptions.length === 0 ? (
                        <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-300">
                          当前学生暂无专业心理评估记录。{isDowngradeOrRestore ? '可尝试切换为“个案复评”，或先在评估中心完成心理评估。' : '如无需关联凭证，可选择“人工专业研判”。'}
                        </div>
                      ) : (
                        <Select
                          showSearch
                          allowClear={!isDowngradeOrRestore}
                          placeholder="请搜索或选择关联专业评估记录"
                          loading={evidenceLoading}
                          optionFilterProp="label"
                          className="rounded-xl"
                          options={assessmentOptions.map(opt => {
                            const typeMap: Record<string, string> = {
                              INITIAL: '初始评估',
                              FOLLOW_UP: '跟进评估',
                              CRISIS: '危机评估',
                              REGULAR: '定期评估'
                            };
                            const typeLabel = typeMap[opt.assessmentType] || opt.assessmentType;
                            const dateStr = opt.assessmentDate ? dayjs(opt.assessmentDate).format('YYYY-MM-DD') : '';
                            return {
                              value: opt.id,
                              label: `${dateStr} · ${typeLabel} · 建议${opt.riskLevel}级 · ${opt.assessorName}`
                            };
                          })}
                        />
                      )}
                    </Form.Item>
                  )}

                  {currentSourceType === 'REVIEW' && (
                    <Form.Item
                      label={`关联个案复评记录 (sourceId${isDowngradeOrRestore ? '，必选' : '，可选'})`}
                      name="sourceId"
                      rules={[
                        {
                          required: isDowngradeOrRestore,
                          message: '降级/解除必须选择关联的个案复评记录'
                        }
                      ]}
                      extra="数据来自该生个案闭环复评动作 (actionType=REVIEW)"
                    >
                      {reviewOptions.length === 0 ? (
                        <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-300">
                          当前学生暂无个案复评记录。{isDowngradeOrRestore ? '可尝试切换为“专业心理评估”，或先在个案闭环中完成复评。' : '如无需关联凭证，可选择“人工专业研判”。'}
                        </div>
                      ) : (
                        <Select
                          showSearch
                          allowClear={!isDowngradeOrRestore}
                          placeholder="请搜索或选择关联个案复评记录"
                          loading={evidenceLoading}
                          optionFilterProp="label"
                          className="rounded-xl"
                          options={reviewOptions.map(opt => {
                            const dateStr = opt.createdAt ? dayjs(opt.createdAt).format('YYYY-MM-DD') : '';
                            return {
                              value: opt.id,
                              label: `${dateStr} · ${opt.caseNo} · ${opt.operatorName}${opt.labelSummary ? ` · ${opt.labelSummary}` : ''}`
                            };
                          })}
                        />
                      )}
                    </Form.Item>
                  )}

                  {currentSourceType === 'MANUAL' && (
                    <div className="p-2.5 bg-white/5 rounded-xl border border-white/10 text-xs text-slate-400">
                      💡 专家人工直接研判模式，无需关联特定记录凭证 ID。
                    </div>
                  )}
                </div>
              );
            }}
          </Form.Item>

          <Form.Item
            label="调整原因 / 复评依据 (reason)"
            name="reason"
            rules={[
              { required: true, message: '请详细填写调整原因或复评依据' },
              { min: 4, message: '调整原因需详细说明临床研判依据，不少于4个字符' }
            ]}
          >
            <Input.TextArea
              rows={4}
              placeholder="请详述等级调整依据，例如：经阶段性辅导与心理复评量表测试，学生情绪指标显著平稳，社交功能恢复，符合降级标准；或发现存在突发重大事件及危机指征，上调至重点关注。"
              className="rounded-xl"
            />
          </Form.Item>

          <div className="pt-2 flex justify-end gap-2">
            <Button onClick={() => setModalVisible(false)} className="rounded-xl">取消</Button>
            <Form.Item noStyle shouldUpdate>
              {({ getFieldValue }) => {
                const currentToLevel = getFieldValue('toLevel');
                const currentSourceType = getFieldValue('sourceType');
                const isDowngradeOrRestore = currentToLevel !== undefined && (
                  computeChangeType(activeLevel, currentToLevel).type === 'DOWNGRADE' ||
                  computeChangeType(activeLevel, currentToLevel).type === 'RESTORE'
                );
                const hasNoEvidence = isDowngradeOrRestore && (
                  (currentSourceType === 'ASSESSMENT' && assessmentOptions.length === 0) ||
                  (currentSourceType === 'REVIEW' && reviewOptions.length === 0) ||
                  (assessmentOptions.length === 0 && reviewOptions.length === 0)
                );

                return (
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={submitting}
                    disabled={hasNoEvidence}
                    className="bg-indigo-600 hover:bg-indigo-700 rounded-xl font-bold px-6 shadow-sm disabled:opacity-50"
                  >
                    确认并同步写入证据链
                  </Button>
                );
              }}
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import {
  Modal,
  Tag,
  Button,
  Tabs,
  Space,
  Timeline,
  Table,
  Card,
  Descriptions,
  Badge,
  Form,
  Input,
  Select,
  DatePicker,
  Checkbox,
  message,
  Divider,
  Alert,
  Popconfirm,
  Progress,
  Tooltip,
  Spin
} from 'antd';
import {
  SafetyOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  UserOutlined,
  CalendarOutlined,
  FileTextOutlined,
  PlusOutlined,
  AuditOutlined,
  EditOutlined,
  CheckSquareOutlined,
  LockOutlined,
  HistoryOutlined,
  SwapOutlined,
  CloseCircleOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { RiskLevelTimeline } from './RiskLevelTimeline';
import { isFullBusinessRoleUI } from '../utils/roleAccess';
import { axiosInstance } from '../App';

const { TextArea } = Input;
const Option = Select.Option as any;

interface RiskCaseDetailProps {
  caseId: number | null;
  visible: boolean;
  onClose: () => void;
  onUpdated?: () => void;
  currentUserRole?: string;
}

export const RiskCaseDetail: React.FC<RiskCaseDetailProps> = ({
  caseId,
  visible,
  onClose,
  onUpdated,
  currentUserRole = 'psychology_teacher'
}) => {
  const [loading, setLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [caseData, setCaseData] = useState<any>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);

  // Action modals
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [levelModalVisible, setLevelModalVisible] = useState(false);
  const [statusModalVisible, setStatusModalVisible] = useState(false);
  const [closeModalVisible, setCloseModalVisible] = useState(false);
  const [createTaskModalVisible, setCreateTaskModalVisible] = useState(false);
  const [completeTaskModalVisible, setCompleteTaskModalVisible] = useState(false);
  const [selectedTask, setSelectedTask] = useState<any>(null);

  const [reviewForm] = Form.useForm();
  const [levelForm] = Form.useForm();
  const [statusForm] = Form.useForm();
  const [closeForm] = Form.useForm();
  const [taskForm] = Form.useForm();
  const [completeTaskForm] = Form.useForm();

  const [teachers, setTeachers] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState('overview');

  const isPsychologyStaff = isFullBusinessRoleUI(currentUserRole) || currentUserRole === 'psychology_teacher';
  const isHeadTeacher = currentUserRole === 'head_teacher';

  const fetchCaseDetail = async () => {
    if (!caseId) return;
    setLoading(true);
    setDetailError(null);
    setCaseData(null);
    setTasks([]);
    setLogs([]);
    try {
      const res = await axiosInstance.get(`/risk-cases/${caseId}`);
      const raw = res.data.case || res.data;
      const c = {
        ...raw,
        caseNumber: raw.caseNo || raw.caseNumber,
        triggerEvents: raw.triggerReason || raw.triggerEvents,
        closingSummary: raw.closedReason || raw.closingSummary
      };
      setCaseData(c);
      setTasks(c.tasks || res.data.tasks || []);
      setLogs(c.logs || c.caseLogs || res.data.caseLogs || []);
    } catch (err: any) {
      console.error('Fetch case detail error:', err);
      const status = err?.response?.status;
      let errMsg = '案件详情加载失败';
      if (status === 401) {
        errMsg = '登录凭据已过期或无效，请重新登录';
      } else if (status === 403) {
        errMsg = '无权查看该案件（超出您的角色或管辖班级范围）';
      } else if (status === 404) {
        errMsg = '案件不存在或已删除';
      } else if (status >= 500) {
        errMsg = '服务器内部错误，案件详情加载失败';
      } else if (err?.response?.data?.error) {
        errMsg = err.response.data.error;
      }
      setDetailError(errMsg);
      message.error(errMsg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible && caseId) {
      fetchCaseDetail();
      axiosInstance.get('/users').then((res) => {
        if (Array.isArray(res.data)) {
          setTeachers(res.data);
        }
      }).catch(console.error);
    } else if (!visible) {
      setCaseData(null);
      setDetailError(null);
      setTasks([]);
      setLogs([]);
    }
  }, [visible, caseId]);

  // Warning Level Tag Helper
  const renderLevelTag = (level: number) => {
    switch (level) {
      case 1:
        return <Tag color="red" className="font-bold px-2 py-0.5">一级 (危机级)</Tag>;
      case 2:
        return <Tag color="orange" className="font-bold px-2 py-0.5">二级 (重点预警)</Tag>;
      case 3:
        return <Tag color="gold" className="font-bold px-2 py-0.5">三级 (关注预警)</Tag>;
      case 4:
        return <Tag color="blue" className="font-bold px-2 py-0.5">四级 (重点关怀)</Tag>;
      default:
        return <Tag color="default">{level}级</Tag>;
    }
  };

  // Status Tag Helper
  const renderStatusTag = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Tag color="default">待确认 (PENDING)</Tag>;
      case 'ASSESSING':
        return <Tag color="processing">评估中 (ASSESSING)</Tag>;
      case 'INTERVENING':
        return <Tag color="warning">干预中 (INTERVENING)</Tag>;
      case 'REVIEWING':
        return <Tag color="purple">复评中 (REVIEWING)</Tag>;
      case 'RESOLVED':
        return <Tag color="success">已缓解/解除 (RESOLVED)</Tag>;
      case 'CLOSED':
        return <Tag color="default" className="bg-slate-100 text-slate-500">已结案归档 (CLOSED)</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  // Status Transition handler
  const handleStatusTransition = async (newStatus: string) => {
    if (!caseId) return;
    try {
      await axiosInstance.post(`/risk-cases/${caseId}/status`, {
        targetStatus: newStatus,
        status: newStatus,
        reason: `状态流转至: ${newStatus}`
      });
      message.success('案件状态流转成功');
      fetchCaseDetail();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '状态流转失败');
    }
  };

  // Change Level handler
  const handleChangeLevel = async () => {
    try {
      const values = await levelForm.validateFields();
      await axiosInstance.post(`/risk-cases/${caseId}/level`, {
        newWarningLevel: values.warningLevel,
        warningLevel: values.warningLevel,
        reason: values.reason,
        syncStudentWarningLevel: !!values.syncStudentWarningLevel
      });
      message.success('案件风险等级调整成功');
      setLevelModalVisible(false);
      levelForm.resetFields();
      fetchCaseDetail();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '等级调整失败');
    }
  };

  // Review handler
  const handleReview = async () => {
    try {
      const values = await reviewForm.validateFields();
      const decisionVal = values.decision || 'CONTINUE';
      await axiosInstance.post(`/risk-cases/${caseId}/review`, {
        reviewResult: decisionVal,
        decision: decisionVal,
        reviewNotes: values.reviewNotes || '常规阶段复评',
        reassessmentScore: values.reassessmentScore,
        newWarningLevel: values.newWarningLevel,
        nextReviewDate: values.nextReviewDate ? values.nextReviewDate.format('YYYY-MM-DD') : null,
        syncStudentWarningLevel: !!values.syncStudentWarningLevel
      });
      message.success('案件复评提交成功');
      setReviewModalVisible(false);
      reviewForm.resetFields();
      fetchCaseDetail();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '提交复评失败');
    }
  };

  // Close Case handler
  const handleCloseCase = async () => {
    try {
      const values = await closeForm.validateFields();
      const reasonVal = values.closingSummary || values.closureOutcome || values.closureNotes || '干预达成预期目标，予以正常结案留档';
      await axiosInstance.post(`/risk-cases/${caseId}/close`, {
        closedReason: reasonVal,
        closingSummary: reasonVal,
        closureOutcome: values.closureOutcome,
        closureNotes: values.closureNotes
      });
      message.success('案件已成功结案归档');
      setCloseModalVisible(false);
      closeForm.resetFields();
      fetchCaseDetail();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '结案失败');
    }
  };

  // Create Task handler
  const handleCreateTask = async () => {
    try {
      const values = await taskForm.validateFields();
      const typeVal = values.category || 'HOMEROOM_OBSERVATION';
      await axiosInstance.post(`/risk-cases/${caseId}/tasks`, {
        title: values.title,
        description: values.description,
        taskType: typeVal,
        category: typeVal,
        priority: values.priority || 'MEDIUM',
        targetRole: values.targetRole,
        assigneeId: values.assigneeId,
        dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') : null
      });
      message.success('干预任务创建成功');
      setCreateTaskModalVisible(false);
      taskForm.resetFields();
      fetchCaseDetail();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '创建任务失败');
    }
  };

  // Complete Task handler
  const handleCompleteTask = async () => {
    try {
      const values = await completeTaskForm.validateFields();
      await axiosInstance.put(`/tasks/${selectedTask.id}`, {
        status: 'COMPLETED',
        completionNote: values.feedbackNotes,
        feedbackNotes: values.feedbackNotes,
        result: values.feedbackNotes
      });
      message.success('干预任务已标记为完成！');
      setCompleteTaskModalVisible(false);
      completeTaskForm.resetFields();
      fetchCaseDetail();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '更新任务失败');
    }
  };

  // Task columns for Table
  const taskColumns = [
    {
      title: '任务名称 & 类别',
      dataIndex: 'title',
      key: 'title',
      render: (text: string, record: any) => {
        const isOverdue = record.dueDate && dayjs(record.dueDate).isBefore(dayjs(), 'day') && record.status !== 'COMPLETED' && record.status !== 'CANCELLED';
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white text-sm">{text}</span>
              {isOverdue && (
                <Tag color="error" className="text-[10px] font-bold">
                  已逾期
                </Tag>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Tag color="cyan" className="text-[10px]">{record.category}</Tag>
              {record.priority === 'CRITICAL' && <Tag color="red" className="text-[10px]">紧急</Tag>}
              {record.priority === 'HIGH' && <Tag color="orange" className="text-[10px]">高优先级</Tag>}
            </div>
            {record.description && (
              <p className="text-xs text-slate-500 mb-0">{record.description}</p>
            )}
          </div>
        );
      }
    },
    {
      title: '执行角色 / 责任人',
      key: 'assignee',
      render: (_: any, record: any) => (
        <div className="text-xs space-y-1">
          <Tag color={record.targetRole === 'head_teacher' ? 'cyan' : 'purple'}>
            {record.targetRole === 'head_teacher' ? '班主任执行' : '心理老师执行'}
          </Tag>
          {record.assignee && (
            <div className="text-slate-600 font-medium flex items-center gap-1">
              <UserOutlined /> {record.assignee.name}
            </div>
          )}
        </div>
      )
    },
    {
      title: '截止期限',
      dataIndex: 'dueDate',
      key: 'dueDate',
      render: (date: string) => {
        if (!date) return <span className="text-slate-300">-</span>;
        const d = dayjs(date);
        const isPast = d.isBefore(dayjs(), 'day');
        return (
          <span className={`text-xs font-mono font-medium ${isPast ? 'text-red-500 font-bold' : 'text-slate-600'}`}>
            {d.format('YYYY-MM-DD')}
          </span>
        );
      }
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => {
        switch (st) {
          case 'PENDING':
            return <Tag color="default">待处理</Tag>;
          case 'IN_PROGRESS':
            return <Tag color="processing">进行中</Tag>;
          case 'COMPLETED':
            return <Tag color="success">已完成</Tag>;
          case 'CANCELLED':
            return <Tag color="default">已取消</Tag>;
          default:
            return <Tag>{st}</Tag>;
        }
      }
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: any) => {
        if (record.status === 'COMPLETED' || record.status === 'CANCELLED') {
          return (
            <div className="text-xs text-emerald-600 font-medium">
              ✓ 完成于 {record.completedAt ? dayjs(record.completedAt).format('MM-DD HH:mm') : ''}
              {record.feedbackNotes && (
                <Tooltip title={record.feedbackNotes}>
                  <span className="ml-1 text-slate-400 cursor-pointer">💬 备注</span>
                </Tooltip>
              )}
            </div>
          );
        }

        return (
          <Space size="small">
            {record.status === 'PENDING' && (
              <Button
                size="small"
                onClick={async () => {
                  await axiosInstance.put(`/tasks/${record.id}`, { status: 'IN_PROGRESS' });
                  message.success('已将任务标记为进行中');
                  fetchCaseDetail();
                }}
              >
                开始执行
              </Button>
            )}
            <Button
              type="primary"
              size="small"
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                setSelectedTask(record);
                completeTaskForm.resetFields();
                setCompleteTaskModalVisible(true);
              }}
            >
              完成任务
            </Button>
          </Space>
        );
      }
    }
  ];

  const totalTasksCount = tasks.length;
  const completedTasksCount = tasks.filter((t) => t.status === 'COMPLETED').length;
  const taskProgressPercent = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

  const nextReviewDaysDiff = caseData?.nextReviewDate ? dayjs(caseData.nextReviewDate).diff(dayjs(), 'day') : null;

  return (
    <Modal
      title={
        caseData ? (
          <div className="flex items-center justify-between pr-8">
            <div className="flex items-center gap-3">
              <SafetyOutlined className="text-indigo-400 text-2xl" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold text-white">{caseData.title}</span>
                  <span className="text-xs font-mono text-slate-300 bg-white/10 px-2 py-0.5 rounded border border-white/10">
                    {caseData.caseNumber}
                  </span>
                </div>
                <div className="text-xs text-slate-400 font-normal mt-0.5">
                  学生：{caseData.student?.name} ({caseData.student?.grade} {caseData.student?.class}) · ID: {caseData.student?.studentNumber}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {renderLevelTag(caseData.warningLevel)}
              {renderStatusTag(caseData.status)}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <SafetyOutlined className="text-indigo-400 text-2xl" />
            <div>
              <span className="text-lg font-bold text-white">心理风险案件闭环详情</span>
              <div className="text-xs text-slate-400 font-normal mt-0.5">
                案件编号: #{caseId || '未知'}
              </div>
            </div>
          </div>
        )
      }
      open={visible}
      onCancel={onClose}
      width={980}
      footer={
        detailError && !caseData ? [
          <Button key="retry" type="primary" onClick={fetchCaseDetail}>
            重新加载
          </Button>,
          <Button key="close" onClick={onClose}>
            关闭
          </Button>
        ] : [
          <Button key="close" onClick={onClose}>
            关闭
          </Button>
        ]
      }
      destroyOnClose
    >
      {loading && !caseData && (
        <div className="py-20 flex flex-col items-center justify-center space-y-4">
          <Spin size="large" />
          <div className="text-sm text-slate-300">正在加载案件闭环详情...</div>
        </div>
      )}

      {detailError && !caseData && (
        <div className="py-12 px-6">
          <Alert
            type="error"
            showIcon
            message="案件详情加载失败"
            description={detailError}
            action={
              <Button size="small" type="primary" danger onClick={fetchCaseDetail}>
                重新加载
              </Button>
            }
          />
        </div>
      )}

      {!caseData && !loading && !detailError && (
        <div className="py-16 text-center text-slate-400">
          <ExclamationCircleOutlined className="text-3xl text-amber-400 mb-2" />
          <div>暂无案件数据或案件已被删除</div>
        </div>
      )}

      {caseData && (
        <>
          {/* Top Bento Stats Header */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 p-4 bg-white/[0.03] rounded-2xl border border-white/10 mb-5">
        <div className="space-y-1">
          <span className="text-[11px] text-slate-400 font-medium">负责心理老师</span>
          <div className="text-sm font-bold text-white flex items-center gap-1.5">
            <UserOutlined className="text-indigo-400" />
            <span>{caseData.responsibleUser?.name || '待指定'}</span>
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] text-slate-400 font-medium">立案时间</span>
          <div className="text-sm font-bold text-white font-mono">
            {dayjs(caseData.createdAt).format('YYYY-MM-DD')}
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] text-slate-400 font-medium">下次复评时间</span>
          <div className="text-sm font-bold flex items-center gap-1">
            <CalendarOutlined className="text-amber-400" />
            <span className={nextReviewDaysDiff !== null && nextReviewDaysDiff < 0 ? 'text-red-400 font-mono font-bold' : 'text-white font-mono'}>
              {caseData.nextReviewDate ? dayjs(caseData.nextReviewDate).format('MM-DD') : '未设定'}
            </span>
            {nextReviewDaysDiff !== null && nextReviewDaysDiff < 0 && (
              <span className="text-[10px] text-red-400 font-bold">(已逾期)</span>
            )}
            {nextReviewDaysDiff !== null && nextReviewDaysDiff === 0 && (
              <span className="text-[10px] text-amber-400 font-bold">(今日应评)</span>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] text-slate-400 font-medium">干预任务进度</span>
          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-300">
              {completedTasksCount} / {totalTasksCount} 完成
            </div>
            <Progress percent={taskProgressPercent} size="small" status={taskProgressPercent === 100 ? 'success' : 'active'} />
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] text-slate-400 font-medium">线索来源</span>
          <div className="text-xs font-semibold text-slate-300">
            <Tag color="blue">{caseData.sourceType || 'MANUAL'}</Tag>
          </div>
        </div>
      </div>

      {/* Action Toolbar for Psychology Staff */}
      {isPsychologyStaff && caseData.status !== 'CLOSED' && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-indigo-50/60 rounded-xl border border-indigo-100 mb-5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-indigo-900">⚡ 快捷操作：</span>
            {caseData.status === 'PENDING' && (
              <Button size="small" type="primary" onClick={() => handleStatusTransition('ASSESSING')}>
                启动评估 (ASSESSING)
              </Button>
            )}
            {caseData.status === 'ASSESSING' && (
              <Button size="small" type="primary" onClick={() => handleStatusTransition('INTERVENING')}>
                进入干预阶段 (INTERVENING)
              </Button>
            )}
            {caseData.status === 'INTERVENING' && (
              <Button size="small" className="bg-purple-600 text-white hover:bg-purple-700" onClick={() => setReviewModalVisible(true)}>
                开展复评 (REVIEWING)
              </Button>
            )}
            {caseData.status === 'REVIEWING' && (
              <Button size="small" type="primary" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => handleStatusTransition('RESOLVED')}>
                确认风险已缓解 (RESOLVED)
              </Button>
            )}
            {caseData.status === 'RESOLVED' && (
              <Button size="small" danger onClick={() => setCloseModalVisible(true)}>
                结案归档 (CLOSED)
              </Button>
            )}
          </div>

          <Space size="small">
            <Button
              size="small"
              icon={<SwapOutlined />}
              onClick={() => {
                levelForm.setFieldsValue({
                  warningLevel: caseData.warningLevel,
                  reason: '',
                  syncStudentWarningLevel: false
                });
                setLevelModalVisible(true);
              }}
            >
              调整风险等级
            </Button>
            <Button
              size="small"
              icon={<AuditOutlined />}
              onClick={() => {
                reviewForm.setFieldsValue({
                  reassessmentScore: '',
                  reviewNotes: '',
                  decision: 'CONTINUE',
                  newWarningLevel: caseData.warningLevel,
                  nextReviewDate: dayjs().add(7, 'day'),
                  syncStudentWarningLevel: false
                });
                setReviewModalVisible(true);
              }}
            >
              提交复评记录
            </Button>
            <Button
              size="small"
              danger
              icon={<CloseCircleOutlined />}
              onClick={() => {
                closeForm.setFieldsValue({
                  closingSummary: '',
                  closureOutcome: 'RESOLVED',
                  closureNotes: ''
                });
                setCloseModalVisible(true);
              }}
            >
              正式结案
            </Button>
          </Space>
        </div>
      )}

      {/* Tabs */}
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'overview',
            label: '案件概览 & 风险诊断',
            children: (
              <div className="space-y-5">
                <div className="bg-white/[0.03] p-4 rounded-xl border border-white/10 shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-bold text-white text-sm">核心诱因与风险表现</span>
                    <span className="text-xs text-slate-400 font-mono">ID: {caseData.id}</span>
                  </div>
                  <div className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {caseData.triggerEvents || '暂无详细记录'}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white/[0.03] p-4 rounded-xl border border-white/10 shadow-sm space-y-2">
                    <span className="text-xs font-bold text-slate-400 uppercase">线索来源详情</span>
                    <div className="text-xs text-slate-300 space-y-1">
                      <div>来源类型：<Tag color="blue">{caseData.sourceType}</Tag></div>
                      {caseData.sourceId && <div>关联业务ID：<span className="font-mono text-slate-400">#{caseData.sourceId}</span></div>}
                      {caseData.sourceSummary && <div className="mt-1 text-slate-300 bg-white/5 border border-white/10 p-2 rounded">{caseData.sourceSummary}</div>}
                    </div>
                  </div>

                  <div className="bg-white/[0.03] p-4 rounded-xl border border-white/10 shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-400 uppercase">学生档案正式预警</span>
                      <Button
                        size="small"
                        type="link"
                        className="p-0 text-cyan-400 font-bold text-xs"
                        onClick={() => setActiveTab('risk_history')}
                      >
                        查看流转历史 &rarr;
                      </Button>
                    </div>
                    <div className="text-xs text-slate-300 space-y-1">
                      <div>当前档案预警等级：{renderLevelTag(caseData.student?.warningLevel)}</div>
                      <div className="text-[11px] text-slate-400">
                        注：学生档案预警等级与案件等级解耦管理，复评或等级调整时可勾选同步。
                      </div>
                    </div>
                  </div>
                </div>

                {caseData.reviewNotes && (
                  <div className="bg-purple-950/20 p-4 rounded-xl border border-purple-500/20 space-y-2">
                    <span className="text-xs font-bold text-purple-300">最新复评纪要</span>
                    <div className="text-xs text-slate-300 whitespace-pre-wrap">
                      {caseData.reviewNotes}
                    </div>
                  </div>
                )}

                {caseData.closingSummary && (
                  <div className="bg-white/[0.03] p-4 rounded-xl border border-white/10 space-y-2">
                    <span className="text-xs font-bold text-white">结案归档纪要</span>
                    <div className="text-xs text-slate-300 whitespace-pre-wrap">
                      {caseData.closingSummary}
                    </div>
                  </div>
                )}
              </div>
            )
          },
          {
            key: 'tasks',
            label: `干预任务闭环 (${completedTasksCount}/${totalTasksCount})`,
            children: (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-slate-400 font-medium">
                    按标准化 SOP 闭环推进任务流，支持心理老师与班主任协同履职
                  </span>
                  {isPsychologyStaff && caseData.status !== 'CLOSED' && (
                    <Button
                      type="primary"
                      size="small"
                      icon={<PlusOutlined />}
                      onClick={() => {
                        taskForm.resetFields();
                        taskForm.setFieldsValue({
                          priority: 'MEDIUM',
                          category: 'CLASSROOM_CARE',
                          targetRole: 'head_teacher',
                          dueDate: dayjs().add(3, 'day')
                        });
                        setCreateTaskModalVisible(true);
                      }}
                    >
                      新增干预任务
                    </Button>
                  )}
                </div>

                <Table
                  dataSource={tasks}
                  columns={taskColumns}
                  rowKey="id"
                  pagination={false}
                  size="small"
                  className="border border-slate-100 rounded-xl overflow-hidden"
                />
              </div>
            )
          },
          {
            key: 'guidance',
            label: '班主任协同与关怀指导',
            children: (
              <div className="space-y-4">
                <Alert
                  type="info"
                  showIcon
                  message="家校与班级日常关怀指导"
                  description="以下内容为心理老师向班主任共享的脱敏关怀要点、课堂观察提示与沟通指引，不包含临床隐私诊断。"
                />

                <div className="bg-white/[0.03] p-5 rounded-2xl border border-white/10 shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="font-bold text-white text-sm">💡 班主任关怀建议</span>
                    {isPsychologyStaff && caseData.status !== 'CLOSED' && (
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => {
                          Modal.confirm({
                            title: '更新班主任关怀指导',
                            content: (
                              <TextArea
                                id="guidance-edit-input"
                                rows={4}
                                defaultValue={caseData.headTeacherGuidance || ''}
                              />
                            ),
                            onOk: async () => {
                              const el = document.getElementById('guidance-edit-input') as HTMLTextAreaElement;
                              if (el) {
                                await axiosInstance.put(`/risk-cases/${caseData.id}`, {
                                  headTeacherGuidance: el.value
                                });
                                message.success('关怀指导建议更新成功');
                                fetchCaseDetail();
                              }
                            }
                          });
                        }}
                      >
                        编辑建议
                      </Button>
                    )}
                  </div>
                  <div className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {caseData.headTeacherGuidance || '暂无具体建议，请班主任保持常规日常关怀。'}
                  </div>
                </div>
              </div>
            )
          },
          ...(isPsychologyStaff
            ? [
                {
                  key: 'confidential',
                  label: '🔒 临床与保密笔录',
                  children: (
                    <div className="space-y-4">
                      <Alert
                        type="warning"
                        showIcon
                        message="临床敏感档案安全隔离"
                        description="此区域仅对心理老师和德育管理员开放，包含学生心理评估深度笔录、危机督导意见等临床信息，严禁外传。"
                      />
                      <div className="bg-white/[0.03] p-5 rounded-2xl border border-white/10 shadow-sm space-y-3">
                        <div className="flex items-center justify-between border-b border-white/10 pb-3">
                          <span className="font-bold text-white text-sm flex items-center gap-1">
                            <LockOutlined className="text-amber-400" />
                            保密临床笔记
                          </span>
                          {caseData.status !== 'CLOSED' && (
                            <Button
                              size="small"
                              icon={<EditOutlined />}
                              onClick={() => {
                                Modal.confirm({
                                  title: '更新保密临床笔记',
                                  content: (
                                    <TextArea
                                      id="confidential-edit-input"
                                      rows={5}
                                      defaultValue={caseData.confidentialNotes || ''}
                                    />
                                  ),
                                  onOk: async () => {
                                    const el = document.getElementById('confidential-edit-input') as HTMLTextAreaElement;
                                    if (el) {
                                      await axiosInstance.put(`/risk-cases/${caseData.id}`, {
                                        confidentialNotes: el.value
                                      });
                                      message.success('临床保密笔记更新成功');
                                      fetchCaseDetail();
                                    }
                                  }
                                });
                              }}
                            >
                              编辑笔记
                            </Button>
                          )}
                        </div>
                        <div className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {caseData.confidentialNotes || '暂无保密临床笔记记录。'}
                        </div>
                      </div>
                    </div>
                  )
                }
              ]
            : []),
          {
            key: 'logs',
            label: `案件全生命周期时间轴 (${logs.length})`,
            children: (
              <div className="py-2">
                {logs.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">暂无日志记录</div>
                ) : (
                  <Timeline
                    className="mt-3"
                    items={logs.map((log: any) => {
                      const actionType = String(log.actionType || log.action || 'OTHER');
                      const content = log.content ?? log.details ?? '';
                      const operatorName = log.operator?.name || log.operatorName || '系统';
                      return {
                        color:
                          actionType.includes('CLOSE') ? 'gray' :
                          actionType.includes('CREATE') ? 'green' :
                          actionType.includes('LEVEL') ? 'red' :
                          actionType.includes('REVIEW') ? 'purple' : 'blue',
                        children: (
                          <div className="bg-white/[0.03] p-3 rounded-xl border border-white/10 space-y-1 mb-2">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-white text-xs">{actionType}</span>
                              <span className="text-[10px] font-mono text-slate-400">
                                {dayjs(log.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">
                              操作人：<span className="font-semibold text-slate-200">{operatorName}</span>
                            </div>
                            {content && (
                              <div className="text-xs text-slate-300 bg-white/5 p-2 rounded border border-white/10 whitespace-pre-wrap">
                                {content}
                              </div>
                            )}
                          </div>
                        )
                      };
                    })}
                  />
                )}
              </div>
            )
          },
          {
            key: 'risk_history',
            label: '学生风险等级证据链',
            children: (
              <div className="py-2">
                <RiskLevelTimeline
                  studentId={caseData.studentId}
                  currentWarningLevel={caseData.student?.warningLevel}
                  currentUser={currentUserRole ? { id: 0, role: currentUserRole } : undefined}
                  onLevelChanged={(newLevel) => {
                    if (caseData.student) {
                      setCaseData((prev: any) => prev ? ({
                        ...prev,
                        student: { ...prev.student, warningLevel: newLevel }
                      }) : null);
                    }
                  }}
                />
              </div>
            )
          }
        ]}
      />

      {/* Adjust Level Modal */}
      <Modal
        title="调整案件风险等级"
        open={levelModalVisible}
        onCancel={() => setLevelModalVisible(false)}
        onOk={handleChangeLevel}
        okText="确认调整"
      >
        <Form form={levelForm} layout="vertical">
          <Form.Item
            name="warningLevel"
            label="新风险等级"
            rules={[{ required: true, message: '请选择等级' }]}
          >
            <Select>
              <Option value={1}>一级 (危机级/最高危)</Option>
              <Option value={2}>二级 (重点预警)</Option>
              <Option value={3}>三级 (关注预警)</Option>
              <Option value={4}>四级 (重点关怀)</Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="reason"
            label="调整原因 / 评估依据"
            rules={[{ required: true, message: '请填写原因' }]}
          >
            <TextArea rows={3} placeholder="例：经过心理咨询面谈与精神科就诊诊断，情绪状态转好，降级跟进..." />
          </Form.Item>
          <Form.Item name="syncStudentWarningLevel" valuePropName="checked">
            <Checkbox>同步更新学生档案【正式预警等级】</Checkbox>
          </Form.Item>
        </Form>
      </Modal>

      {/* Review Modal */}
      <Modal
        title="开展心理风险复评 (Reassessment)"
        open={reviewModalVisible}
        onCancel={() => setReviewModalVisible(false)}
        onOk={handleReview}
        okText="提交复评结果"
      >
        <Form form={reviewForm} layout="vertical">
          <Form.Item name="decision" label="复评结论" rules={[{ required: true }]}>
            <Select>
              <Option value="CONTINUE">维持当前等级，继续干预 (CONTINUE)</Option>
              <Option value="UPGRADE">风险加剧，升级处置 (UPGRADE)</Option>
              <Option value="DOWNGRADE">症状好转，降低等级 (DOWNGRADE)</Option>
              <Option value="RESOLVE">风险基本解除，建议结案 (RESOLVE)</Option>
            </Select>
          </Form.Item>
          <Form.Item name="newWarningLevel" label="复评后案件等级">
            <Select>
              <Option value={1}>一级 (危机级)</Option>
              <Option value={2}>二级 (重点预警)</Option>
              <Option value={3}>三级 (关注预警)</Option>
              <Option value={4}>四级 (重点关怀)</Option>
            </Select>
          </Form.Item>
          <Form.Item name="reassessmentScore" label="测评量表量化复评得分 (可选)">
            <Input placeholder="例：SCL-90 抑郁因子分 2.1，PHQ-9 得分 6" />
          </Form.Item>
          <Form.Item name="reviewNotes" label="复评纪要 / 状态转归分析" rules={[{ required: true }]}>
            <TextArea rows={3} placeholder="详细记录学生当前情绪状态、家校支持情况、转归评估..." />
          </Form.Item>
          <Form.Item name="nextReviewDate" label="下次复评期限">
            <DatePicker className="w-full" format="YYYY-MM-DD" />
          </Form.Item>
          <Form.Item name="syncStudentWarningLevel" valuePropName="checked">
            <Checkbox>同步更新学生档案【正式预警等级】</Checkbox>
          </Form.Item>
        </Form>
      </Modal>

      {/* Close Modal */}
      <Modal
        title="案件正式结案归档 (Close Case)"
        open={closeModalVisible}
        onCancel={() => setCloseModalVisible(false)}
        onOk={handleCloseCase}
        okText="确认结案归档"
        okButtonProps={{ danger: true }}
      >
        <Alert
          type="error"
          showIcon
          className="mb-3 text-xs"
          message="注意：结案后案件将归档为 CLOSED 终态，不可随意重新打开。"
        />
        <Form form={closeForm} layout="vertical">
          <Form.Item name="closureOutcome" label="结案结果类型" rules={[{ required: true }]}>
            <Select>
              <Option value="RESOLVED">风险已解除 / 情绪恢复稳定 (RESOLVED)</Option>
              <Option value="GRADUATED">学生已毕业 (GRADUATED)</Option>
              <Option value="TRANSFERRED">学生已转学 / 休学离校 (TRANSFERRED)</Option>
              <Option value="DROPPED_OUT">退学 / 其他 (DROPPED_OUT)</Option>
            </Select>
          </Form.Item>
          <Form.Item name="closingSummary" label="结案总结报告" rules={[{ required: true }]}>
            <TextArea rows={4} placeholder="总结干预经过、各项任务执行情况、最终学生心理状态及随访建议..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* Create Task Modal */}
      <Modal
        title="新增干预任务"
        open={createTaskModalVisible}
        onCancel={() => setCreateTaskModalVisible(false)}
        onOk={handleCreateTask}
        okText="创建任务"
      >
        <Form form={taskForm} layout="vertical">
          <Form.Item name="title" label="任务标题" rules={[{ required: true }]}>
            <Input placeholder="例：指导家长落实居家安全看护" />
          </Form.Item>
          <Form.Item name="category" label="任务类别" rules={[{ required: true }]}>
            <Select>
              <Option value="PSYCHOLOGY_SESSION">心理咨询 / 面谈</Option>
              <Option value="CLASSROOM_CARE">班级日常关怀 / 观察</Option>
              <Option value="PARENT_COMMUNICATION">家校沟通 / 家访</Option>
              <Option value="MEDICAL_TRANSFER">医疗转介 / 复诊跟进</Option>
              <Option value="OTHER">其他跟进任务</Option>
            </Select>
          </Form.Item>
          <Form.Item name="targetRole" label="执行角色" rules={[{ required: true }]}>
            <Select>
              <Option value="head_teacher">班主任执行 (head_teacher)</Option>
              <Option value="psychology_teacher">心理老师执行 (psychology_teacher)</Option>
            </Select>
          </Form.Item>
          <Form.Item name="priority" label="优先级" rules={[{ required: true }]}>
            <Select>
              <Option value="MEDIUM">普通</Option>
              <Option value="HIGH">高优先级</Option>
              <Option value="CRITICAL">紧急</Option>
            </Select>
          </Form.Item>
          <Form.Item name="dueDate" label="截止日期" rules={[{ required: true }]}>
            <DatePicker className="w-full" format="YYYY-MM-DD" />
          </Form.Item>
          <Form.Item name="description" label="任务详情说明">
            <TextArea rows={2} placeholder="具体执行指引与注意事项..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* Complete Task Modal */}
      <Modal
        title="完成干预任务并记录反馈"
        open={completeTaskModalVisible}
        onCancel={() => setCompleteTaskModalVisible(false)}
        onOk={handleCompleteTask}
        okText="确认完成"
      >
        <Form form={completeTaskForm} layout="vertical">
          <div className="mb-3 text-xs text-slate-400">
            任务：<span className="font-bold text-slate-200">{selectedTask?.title}</span>
          </div>
          <Form.Item
            name="feedbackNotes"
            label="执行反馈 / 学生状态变化"
            rules={[{ required: true, message: '请填写执行反馈' }]}
          >
            <TextArea
              rows={4}
              placeholder="记录具体执行情况，如面谈要点、学生情绪反应、家长反馈等..."
            />
          </Form.Item>
        </Form>
      </Modal>
        </>
      )}
    </Modal>
  );
};

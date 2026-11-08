import React, { useState, useEffect, useCallback } from 'react';
import {
  Card as AntdCard,
  Table,
  Button,
  Input,
  Select,
  Tag,
  Space,
  Modal,
  Drawer,
  Form,
  Radio,
  message,
  Tooltip,
  Typography,
  Descriptions,
  Badge,
  Alert,
  Popconfirm
} from 'antd';
import {
  SearchOutlined,
  ReloadOutlined,
  PlusOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ArrowRightOutlined,
  PlayCircleOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
  ExclamationCircleOutlined,
  FileTextOutlined
} from '@ant-design/icons';
import { Radio as LucideRadio, AlertTriangle, ShieldCheck, ShieldAlert, Sparkles, Filter } from 'lucide-react';
import axios from 'axios';
import dayjs from 'dayjs';
import { AssessmentPanel } from './AssessmentPanel';
import { PageHeader } from './ui/PageHeader';
import { isFullBusinessRoleUI } from '../utils/roleAccess';

const { Text, Paragraph, Title } = Typography;
const { Search, TextArea } = Input;
const Card = AntdCard as any;
const Option = Select.Option as any;

const API_BASE_URL = '/api';
const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface RiskSignalCenterProps {
  currentUser?: any;
  onOpenStudentProfile?: (studentId: number) => void;
  onNavigateToCase?: (caseId: number) => void;
}

export const RiskSignalCenter: React.FC<RiskSignalCenterProps> = ({
  currentUser,
  onOpenStudentProfile,
  onNavigateToCase
}) => {
  const isHeadTeacher = currentUser?.role === 'head_teacher' || currentUser?.role === 'homeroom_teacher';
  const isPsychologyTeacher = currentUser?.role === 'psychology_teacher';
  const isAdmin = isFullBusinessRoleUI(currentUser?.role);
  const isGradeDirector = currentUser?.role === 'grade_director';

  // State
  const [signals, setSignals] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [sourceTypeFilter, setSourceTypeFilter] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  // Selected Signal for Drawer
  const [selectedSignal, setSelectedSignal] = useState<any>(null);
  const [detailDrawerVisible, setDetailDrawerVisible] = useState<boolean>(false);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);

  // Create Modal State
  const [createModalVisible, setCreateModalVisible] = useState<boolean>(false);
  const [createSubmitting, setCreateSubmitting] = useState<boolean>(false);
  const [createForm] = Form.useForm();
  const [studentOptions, setStudentOptions] = useState<any[]>([]);
  const [searchingStudents, setSearchingStudents] = useState<boolean>(false);

  // Status Action Modal (Reject Reason)
  const [rejectModalVisible, setRejectModalVisible] = useState<boolean>(false);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [actionSignalId, setActionSignalId] = useState<string | null>(null);

  // Load Signals
  const fetchSignals = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = {
        page,
        pageSize
      };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (levelFilter !== 'ALL') params.warningLevel = levelFilter;
      if (sourceTypeFilter !== 'ALL') params.sourceType = sourceTypeFilter;
      if (searchKeyword.trim()) params.search = searchKeyword.trim();

      const res = await axiosInstance.get('/risk-signals', { params });
      if (res.data?.success) {
        setSignals(res.data.signals || []);
        setTotal(res.data.total || 0);
      }
    } catch (err: any) {
      message.error(err?.response?.data?.error || '获取风险线索列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, levelFilter, sourceTypeFilter, searchKeyword]);

  useEffect(() => {
    fetchSignals();
  }, [fetchSignals]);

  // Load Students for create form
  const handleSearchStudents = async (query: string) => {
    if (!query || query.trim().length === 0) return;
    setSearchingStudents(true);
    try {
      const res = await axiosInstance.get('/students', {
        params: { search: query.trim() }
      });
      const data = Array.isArray(res.data) ? res.data : (res.data?.students || []);
      setStudentOptions(data.slice(0, 20));
    } catch {
      // silent
    } finally {
      setSearchingStudents(false);
    }
  };

  // View Signal Detail
  const handleOpenDetail = async (signalId: string) => {
    setDetailDrawerVisible(true);
    setDetailLoading(true);
    try {
      const res = await axiosInstance.get(`/risk-signals/${signalId}`);
      if (res.data?.success) {
        setSelectedSignal(res.data.signal);
      }
    } catch (err: any) {
      message.error(err?.response?.data?.error || '获取线索详情失败');
    } finally {
      setDetailLoading(false);
    }
  };

  // State Transition: Start Assessing
  const handleStartAssessing = async (signalId: string) => {
    try {
      const res = await axiosInstance.put(`/risk-signals/${signalId}/status`, {
        status: 'ASSESSING'
      });
      if (res.data?.success) {
        message.success('已开启专业心理研判评估');
        fetchSignals();
        if (selectedSignal?.id === signalId) {
          setSelectedSignal(res.data.signal);
        }
      }
    } catch (err: any) {
      message.error(err?.response?.data?.error || '状态变更失败');
    }
  };

  // State Transition: Confirm Risk
  const handleConfirmRisk = async (signalId: string) => {
    try {
      const res = await axiosInstance.put(`/risk-signals/${signalId}/status`, {
        status: 'CONFIRMED'
      });
      if (res.data?.success) {
        message.success('已确认存在心理风险，可择期正式立案');
        fetchSignals();
        if (selectedSignal?.id === signalId) {
          setSelectedSignal(res.data.signal);
        }
      }
    } catch (err: any) {
      message.error(err?.response?.data?.error || '状态变更失败');
    }
  };

  // State Transition: Reject / Exclude
  const handleOpenRejectModal = (signalId: string) => {
    setActionSignalId(signalId);
    setRejectReason('');
    setRejectModalVisible(true);
  };

  const handleConfirmReject = async () => {
    if (!actionSignalId) return;
    try {
      const res = await axiosInstance.put(`/risk-signals/${actionSignalId}/status`, {
        status: 'REJECTED',
        note: rejectReason
      });
      if (res.data?.success) {
        message.info('该线索已标记为排除/不予立案');
        setRejectModalVisible(false);
        fetchSignals();
        if (selectedSignal?.id === actionSignalId) {
          setSelectedSignal(res.data.signal);
        }
      }
    } catch (err: any) {
      message.error(err?.response?.data?.error || '排除线索失败');
    }
  };

  // Convert to Formal RiskCase
  const handleConvertToCase = async (signalId: string) => {
    try {
      const res = await axiosInstance.post(`/risk-signals/${signalId}/convert`);
      if (res.data?.success) {
        message.success({
          content: `建案成功！已生成正式心理风险案件【${res.data.case.caseNo}】并自动同步审计日志`,
          duration: 4
        });
        fetchSignals();
        if (selectedSignal?.id === signalId) {
          setSelectedSignal(res.data.signal);
        }
        if (onNavigateToCase && res.data.case?.id) {
          onNavigateToCase(res.data.case.id);
        }
      }
    } catch (err: any) {
      message.error(err?.response?.data?.error || '转为正式案件失败');
    }
  };

  // Create Signal
  const handleCreateSubmit = async () => {
    try {
      const values = await createForm.validateFields();
      setCreateSubmitting(true);
      const res = await axiosInstance.post('/risk-signals', {
        studentId: values.studentId,
        sourceType: values.sourceType,
        sourceId: values.sourceId || null,
        title: values.title,
        warningLevel: values.warningLevel,
        priority: values.priority,
        riskDescription: values.riskDescription
      });

      if (res.data?.success) {
        message.success('风险线索登记成功');
        setCreateModalVisible(false);
        createForm.resetFields();
        fetchSignals();
      }
    } catch (err: any) {
      message.error(err?.response?.data?.error || '创建线索失败');
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Tag Render Helpers
  const renderSourceTag = (source: string) => {
    switch (source) {
      case 'ASSESSMENT':
        return <Tag color="blue" className="rounded-md">测评异常</Tag>;
      case 'TEACHER_OBSERVATION':
        return <Tag color="orange" className="rounded-md">班主任观察</Tag>;
      case 'STUDENT_SELF_REPORT':
        return <Tag color="cyan" className="rounded-md">学生求助</Tag>;
      case 'PARENT_FEEDBACK':
        return <Tag color="purple" className="rounded-md">家长反馈</Tag>;
      case 'CRISIS_EVENT':
        return <Tag color="red" className="rounded-md font-bold">危机事件</Tag>;
      default:
        return <Tag color="default" className="rounded-md">其他来源</Tag>;
    }
  };

  const renderStatusTag = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Tag color="warning" className="rounded-md font-bold">待研判 (PENDING)</Tag>;
      case 'ASSESSING':
        return <Tag color="processing" className="rounded-md font-bold">研判评估中 (ASSESSING)</Tag>;
      case 'CONFIRMED':
        return <Tag color="error" className="rounded-md font-bold">已确认风险 (CONFIRMED)</Tag>;
      case 'REJECTED':
        return <Tag color="default" className="rounded-md">已排除/已拒绝 (REJECTED)</Tag>;
      case 'CONVERTED':
        return <Tag color="success" className="rounded-md font-bold">已转正式案件 (CONVERTED)</Tag>;
      default:
        return <Tag color="default">{status}</Tag>;
    }
  };

  const renderLevelTag = (level: number) => {
    switch (level) {
      case 1:
        return <Tag color="#FF1744" className="font-bold text-white border-none">一级 (极高)</Tag>;
      case 2:
        return <Tag color="#FF5252" className="font-bold text-white border-none">二级 (高度)</Tag>;
      case 3:
        return <Tag color="#FF9100" className="font-bold text-white border-none">三级 (中度)</Tag>;
      case 4:
        return <Tag color="#FFD600" className="font-bold text-black border-none">四级 (关注)</Tag>;
      default:
        return <Tag color="#78909C" className="text-white border-none">0级 (潜在排查)</Tag>;
    }
  };

  const renderPriorityTag = (priority: string) => {
    switch (priority) {
      case 'URGENT':
        return <Badge status="error" text={<span className="text-red-600 font-bold text-xs">紧急</span>} />;
      case 'HIGH':
        return <Badge status="warning" text={<span className="text-orange-500 font-medium text-xs">高</span>} />;
      case 'MEDIUM':
        return <Badge status="processing" text={<span className="text-blue-500 text-xs">中</span>} />;
      default:
        return <Badge status="default" text={<span className="text-slate-400 text-xs">低</span>} />;
    }
  };

  // Table Columns
  const columns = [
    {
      title: '线索编号 / 优先级',
      key: 'signalNo',
      width: 170,
      render: (_: any, r: any) => (
        <div className="space-y-1">
          <div className="font-mono text-xs font-semibold text-white flex items-center gap-1.5">
            <LucideRadio size={13} className="text-cyan-400 shrink-0" />
            {r.signalNo}
          </div>
          <div>{renderPriorityTag(r.priority)}</div>
        </div>
      )
    },
    {
      title: '学生信息',
      key: 'student',
      width: 160,
      render: (_: any, r: any) => {
        const s = r.student;
        if (!s) return <span className="text-slate-400">未知学生</span>;
        return (
          <div
            className="cursor-pointer group flex items-center gap-2"
            onClick={() => onOpenStudentProfile && onOpenStudentProfile(s.id)}
          >
            <div className="w-8 h-8 rounded-full bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-300 font-bold text-xs shrink-0 overflow-hidden">
              {s.avatar ? (
                <img src={s.avatar} alt={s.name} className="w-full h-full object-cover" />
              ) : (
                s.name?.slice(0, 1) || '学'
              )}
            </div>
            <div>
              <div className="font-bold text-sm text-white group-hover:text-cyan-400 transition-colors">
                {s.name}
              </div>
              <div className="text-xs text-slate-400 font-mono">
                {s.grade} {s.class} · {s.studentNumber || '-'}
              </div>
            </div>
          </div>
        );
      }
    },
    {
      title: '线索标题 & 来源',
      key: 'title',
      render: (_: any, r: any) => (
        <div className="space-y-1 max-w-md">
          <div className="font-semibold text-slate-200 hover:text-cyan-400 cursor-pointer" onClick={() => handleOpenDetail(r.id)}>
            {r.title}
          </div>
          <div className="flex items-center gap-2">
            {renderSourceTag(r.sourceType)}
            <span className="text-xs text-slate-400">登记人: {r.createdBy || '系统'}</span>
          </div>
        </div>
      )
    },
    {
      title: '初始等级',
      key: 'warningLevel',
      width: 120,
      render: (_: any, r: any) => renderLevelTag(r.warningLevel)
    },
    {
      title: '研判状态',
      key: 'status',
      width: 170,
      render: (_: any, r: any) => renderStatusTag(r.status)
    },
    {
      title: '登记时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 140,
      render: (val: string) => (
        <span className="text-xs text-slate-500 font-mono">
          {val ? dayjs(val).format('YYYY-MM-DD HH:mm') : '-'}
        </span>
      )
    },
    {
      title: '操作',
      key: 'actions',
      width: 180,
      fixed: 'right' as const,
      render: (_: any, r: any) => (
        <Space size="small" wrap>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => handleOpenDetail(r.id)}
            className="text-xs"
          >
            详情
          </Button>

          {/* Psychology teacher / Admin operations */}
          {(isPsychologyTeacher || isAdmin) && (
            <>
              {r.status === 'PENDING' && (
                <Button
                  size="small"
                  type="primary"
                  icon={<PlayCircleOutlined />}
                  onClick={() => handleStartAssessing(r.id)}
                  className="bg-blue-600 hover:bg-blue-700 text-xs"
                >
                  研判
                </Button>
              )}

              {r.status === 'ASSESSING' && (
                <>
                  <Button
                    size="small"
                    type="primary"
                    danger
                    icon={<CheckCircleOutlined />}
                    onClick={() => handleConfirmRisk(r.id)}
                    className="text-xs"
                  >
                    确认风险
                  </Button>
                  <Button
                    size="small"
                    icon={<CloseCircleOutlined />}
                    onClick={() => handleOpenRejectModal(r.id)}
                    className="text-xs text-slate-500"
                  >
                    排除
                  </Button>
                </>
              )}

              {r.status === 'CONFIRMED' && (
                <Popconfirm
                  title="确认正式建案？"
                  description="将自动创建正式心理风险案件 (RiskCase) 并记录审计日志。"
                  onConfirm={() => handleConvertToCase(r.id)}
                  okText="立案"
                  cancelText="取消"
                >
                  <Button
                    size="small"
                    type="primary"
                    icon={<ArrowRightOutlined />}
                    className="bg-emerald-600 hover:bg-emerald-700 border-none text-xs font-bold"
                  >
                    转正式案件
                  </Button>
                </Popconfirm>
              )}
            </>
          )}
        </Space>
      )
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <PageHeader
        id="risk-signals-header"
        icon={<LucideRadio size={24} />}
        title="心理风险线索中心 (Risk Signal Center)"
        badge={
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono font-normal border border-cyan-500/30">
            Stage 3.1
          </span>
        }
        subtitle="异常发现至正式立案的专业缓冲研判机制 · 测评异常/观察报告/学生求助先入线索库，经专职心理教师研判后方可建案"
        extra={
          <div className="flex items-center gap-3">
            <Button
              icon={<ReloadOutlined />}
              onClick={() => fetchSignals()}
              loading={loading}
              className="rounded-xl border-white/20 text-white hover:text-cyan-400 bg-white/5"
            >
              刷新
            </Button>

            {!isHeadTeacher && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => {
                  createForm.resetFields();
                  setCreateModalVisible(true);
                }}
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 border-none font-bold shadow-lg shadow-cyan-500/20"
              >
                登记风险线索
              </Button>
            )}
          </div>
        }
      />

      {/* Role-Specific Hint Banner */}
      {isHeadTeacher && (
        <Alert
          type="info"
          showIcon
          icon={<ShieldCheck size={18} className="text-cyan-400" />}
          message="【班主任协同视图已启用】"
          description="您当前正在查看本班学生的心理风险线索协同记录。为保护学生临床心理隐私与咨询保密原则，涉及临床专业判断的详细研判文本已自动脱敏。如学生在班级有新动态，请持续通过日常观察或协同任务反馈。"
          className="rounded-2xl border-cyan-500/30 bg-cyan-950/30"
        />
      )}

      {/* Filter Bar */}
      <Card className="rounded-2xl border-white/10 bg-slate-900/60 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
              <Filter size={14} /> 状态筛选:
            </div>
            <Radio.Group
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              size="small"
              buttonStyle="solid"
            >
              <Radio.Button value="ALL">全部状态</Radio.Button>
              <Radio.Button value="PENDING">待研判</Radio.Button>
              <Radio.Button value="ASSESSING">评估中</Radio.Button>
              <Radio.Button value="CONFIRMED">已确认</Radio.Button>
              <Radio.Button value="REJECTED">已排除</Radio.Button>
              <Radio.Button value="CONVERTED">已立案</Radio.Button>
            </Radio.Group>

            <Select
              value={levelFilter}
              onChange={(val) => {
                setLevelFilter(val);
                setPage(1);
              }}
              size="small"
              style={{ width: 120 }}
            >
              <Option value="ALL">全部等级</Option>
              <Option value="1">1级 (极高风险)</Option>
              <Option value="2">2级 (高度风险)</Option>
              <Option value="3">3级 (中度风险)</Option>
              <Option value="4">4级 (关注风险)</Option>
              <Option value="0">0级 (潜在排查)</Option>
            </Select>

            <Select
              value={sourceTypeFilter}
              onChange={(val) => {
                setSourceTypeFilter(val);
                setPage(1);
              }}
              size="small"
              style={{ width: 130 }}
            >
              <Option value="ALL">全部来源</Option>
              <Option value="ASSESSMENT">测评异常</Option>
              <Option value="TEACHER_OBSERVATION">班主任观察</Option>
              <Option value="STUDENT_SELF_REPORT">学生求助</Option>
              <Option value="PARENT_FEEDBACK">家长反馈</Option>
              <Option value="CRISIS_EVENT">危机事件</Option>
              <Option value="OTHER">其他来源</Option>
            </Select>
          </div>

          <div className="w-72">
            <Search
              placeholder="搜索学生姓名 / 学号 / 标题 / 编号"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              onSearch={() => {
                setPage(1);
                fetchSignals();
              }}
              allowClear
              size="small"
            />
          </div>
        </div>
      </Card>

      {/* Main Table */}
      <Card className="rounded-2xl border-white/10 bg-slate-900/60 shadow-sm p-0 overflow-hidden">
        <Table
          columns={columns}
          dataSource={signals}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50'],
            showTotal: (t) => `共计 ${t} 条风险线索`,
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            }
          }}
          scroll={{ x: 1000 }}
        />
      </Card>

      {/* ==================== DRAWER: Risk Signal Detail ==================== */}
      <Drawer
        title={
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2">
              <LucideRadio className="text-cyan-400" size={18} />
              <span className="font-black text-white">风险线索详情研判</span>
              <span className="font-mono text-xs text-slate-400">({selectedSignal?.signalNo})</span>
            </div>
            <div>{selectedSignal && renderStatusTag(selectedSignal.status)}</div>
          </div>
        }
        placement="right"
        width={620}
        open={detailDrawerVisible}
        onClose={() => setDetailDrawerVisible(false)}
      >
        {detailLoading ? (
          <div className="py-20 text-center text-slate-400">正在加载线索详情...</div>
        ) : selectedSignal ? (
          <div className="space-y-6">
            {/* Status Flow Tracker */}
            <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10">
              <div className="text-xs font-semibold text-slate-400 mb-3 flex items-center gap-1.5">
                <Sparkles size={14} className="text-indigo-400" />
                线索研判流转规范：
              </div>
              <div className="flex items-center justify-between text-xs font-mono">
                <div className={`px-2 py-1 rounded-md ${selectedSignal.status === 'PENDING' ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30' : 'text-slate-500'}`}>
                  1. 待研判 (PENDING)
                </div>
                <ArrowRightOutlined className="text-slate-600" />
                <div className={`px-2 py-1 rounded-md ${selectedSignal.status === 'ASSESSING' ? 'bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30' : 'text-slate-500'}`}>
                  2. 心理评估 (ASSESSING)
                </div>
                <ArrowRightOutlined className="text-slate-600" />
                <div className={`px-2 py-1 rounded-md ${selectedSignal.status === 'CONFIRMED' ? 'bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30' : 'text-slate-500'}`}>
                  3. 确认风险 (CONFIRMED)
                </div>
                <ArrowRightOutlined className="text-slate-600" />
                <div className={`px-2 py-1 rounded-md ${selectedSignal.status === 'CONVERTED' ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30' : 'text-slate-500'}`}>
                  4. 正式立案 (CONVERTED)
                </div>
              </div>
            </div>

            {/* Student Basic Banner */}
            <div className="bg-gradient-to-br from-indigo-950/40 to-slate-900 p-4 rounded-2xl border border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 shadow-sm border border-cyan-500/30 flex items-center justify-center text-cyan-300 font-black text-lg overflow-hidden">
                  {selectedSignal.student?.avatar ? (
                    <img src={selectedSignal.student.avatar} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    selectedSignal.student?.name?.slice(0, 1) || '生'
                  )}
                </div>
                <div>
                  <div className="font-extrabold text-white text-base flex items-center gap-2">
                    {selectedSignal.student?.name}
                    <span className="text-xs font-normal text-slate-400">
                      ({selectedSignal.student?.gender || '未知'})
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 font-mono mt-0.5">
                    {selectedSignal.student?.grade} {selectedSignal.student?.class} · 学号: {selectedSignal.student?.studentNumber || '-'}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-right text-xs text-slate-400 mb-1">当前档案预警</div>
                {renderLevelTag(selectedSignal.student?.warningLevel || 0)}
              </div>
            </div>

            {/* Signal Details */}
            <Descriptions title="线索基础信息" bordered column={1} size="small">
              <Descriptions.Item label="线索标题">
                <span className="font-bold text-slate-200">{selectedSignal.title}</span>
              </Descriptions.Item>
              <Descriptions.Item label="线索编号">
                <span className="font-mono text-xs">{selectedSignal.signalNo}</span>
              </Descriptions.Item>
              <Descriptions.Item label="来源类型">
                {renderSourceTag(selectedSignal.sourceType)}
              </Descriptions.Item>
              <Descriptions.Item label="初始风险预估">
                {renderLevelTag(selectedSignal.warningLevel)}
              </Descriptions.Item>
              <Descriptions.Item label="优先级">
                {renderPriorityTag(selectedSignal.priority)}
              </Descriptions.Item>
              <Descriptions.Item label="登记时间">
                <span className="font-mono text-xs">
                  {dayjs(selectedSignal.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="登记来源/操作人">
                <span className="text-xs text-slate-300">{selectedSignal.createdBy || '系统登记'}</span>
              </Descriptions.Item>
            </Descriptions>

            {/* Clinical Risk Description (Hidden from Head Teachers) */}
            <div className="space-y-2">
              <div className="text-sm font-bold text-white flex items-center justify-between">
                <span>详细风险指征与诱因描述</span>
                {isHeadTeacher && (
                  <Tag color="blue" className="text-xs font-normal">已脱敏保护</Tag>
                )}
              </div>

              {isHeadTeacher ? (
                <div className="p-4 bg-white/[0.03] border border-dashed border-white/10 rounded-2xl text-slate-400 text-xs flex items-center gap-3">
                  <ShieldCheck size={20} className="text-cyan-400 shrink-0" />
                  <div>
                    <div className="font-semibold text-slate-200">临床心理研判内容保密</div>
                    <div>根据中小学心理健康保密规范，临床详细观察记录由专职心理教师研判归档，班主任请依照协同任务指引执行在校关怀。</div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-white/[0.03] border border-white/10 rounded-2xl text-slate-300 text-xs leading-relaxed whitespace-pre-wrap font-sans">
                  {selectedSignal.riskDescription || '暂无详细描述'}
                </div>
              )}
            </div>

            {/* Stage 3.2: Professional Assessment Workflow Panel */}
            <div className="pt-4 border-t border-white/10">
              <AssessmentPanel
                signalId={selectedSignal.id}
                signalNo={selectedSignal.signalNo}
                studentId={selectedSignal.studentId}
                studentName={selectedSignal.student?.name}
                currentUser={currentUser}
                signalStatus={selectedSignal.status}
                onSignalStatusChange={(newStatus) => {
                  setSelectedSignal((prev: any) => prev ? { ...prev, status: newStatus } : null);
                  fetchSignals();
                }}
              />
            </div>

            {/* Actions for Psychology Teacher & Admin */}
            {(isPsychologyTeacher || isAdmin) && (
              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="text-xs font-bold text-slate-300">专业研判操作流程：</div>
                <div className="flex flex-wrap gap-2">
                  {selectedSignal.status === 'PENDING' && (
                    <Button
                      type="primary"
                      icon={<PlayCircleOutlined />}
                      onClick={() => handleStartAssessing(selectedSignal.id)}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      开启专业研判评估 (ASSESSING)
                    </Button>
                  )}

                  {selectedSignal.status === 'ASSESSING' && (
                    <>
                      <Button
                        type="primary"
                        danger
                        icon={<CheckCircleOutlined />}
                        onClick={() => handleConfirmRisk(selectedSignal.id)}
                      >
                        确认风险指征 (CONFIRMED)
                      </Button>
                      <Button
                        icon={<CloseCircleOutlined />}
                        onClick={() => handleOpenRejectModal(selectedSignal.id)}
                      >
                        排除/忽略线索 (REJECTED)
                      </Button>
                    </>
                  )}

                  {selectedSignal.status === 'CONFIRMED' && (
                    <Popconfirm
                      title="立案确认"
                      description="将从该线索正式立项心理风险案件，并自动生成首期干预记录与审计日志。"
                      onConfirm={() => handleConvertToCase(selectedSignal.id)}
                      okText="确认立案"
                      cancelText="取消"
                    >
                      <Button
                        type="primary"
                        icon={<ArrowRightOutlined />}
                        className="bg-emerald-600 hover:bg-emerald-700 border-none font-bold"
                      >
                        一键转化为正式风险案件 (RiskCase)
                      </Button>
                    </Popconfirm>
                  )}

                  {selectedSignal.status === 'CONVERTED' && (
                    <Alert
                      type="success"
                      showIcon
                      message="该线索已成功转化为正式风险个案"
                      description="已进入【预警中心 - 心理风险案件库】闭环流转流程。"
                      className="w-full rounded-xl text-xs"
                    />
                  )}

                  {selectedSignal.status === 'REJECTED' && (
                    <Alert
                      type="info"
                      showIcon
                      message="该线索已由心理教师评估排除"
                      description="排查确认为常规偶发情绪波动，未达正式建案干预指征。"
                      className="w-full rounded-xl text-xs"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Drawer>

      {/* ==================== MODAL: Create Risk Signal ==================== */}
      <Modal
        title={
          <div className="flex items-center gap-2">
            <LucideRadio className="text-cyan-400" size={18} />
            <span className="font-bold text-white">登记心理风险线索 (Risk Signal)</span>
          </div>
        }
        open={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        onOk={handleCreateSubmit}
        confirmLoading={createSubmitting}
        width={580}
        okText="确认登记"
        cancelText="取消"
      >
        <Alert
          type="info"
          showIcon
          message="线索中心规则提示"
          description="风险线索 ≠ 正式案件。测评异常、观察或自述仅作为线索缓冲池，须待专业研判后才能建案。"
          className="mb-4 rounded-xl text-xs border-cyan-500/30 bg-cyan-950/30"
        />

        <Form form={createForm} layout="vertical" initialValues={{ warningLevel: 3, priority: 'MEDIUM', sourceType: 'TEACHER_OBSERVATION' }}>
          <Form.Item
            name="studentId"
            label="目标学生"
            rules={[{ required: true, message: '请选择学生' }]}
          >
            <Select
              showSearch
              placeholder="输入学生姓名或学号搜索"
              filterOption={false}
              onSearch={handleSearchStudents}
              loading={searchingStudents}
              notFoundContent={searchingStudents ? '搜索中...' : '请输入学生姓名进行检索'}
            >
              {studentOptions.map((s: any) => (
                <Option key={s.id} value={s.id}>
                  {s.name} ({s.grade} {s.class} · 学号: {s.studentNumber || '-'})
                </Option>
              ))}
            </Select>
          </Form.Item>

          <div className="grid grid-cols-2 gap-4">
            <Form.Item
              name="sourceType"
              label="线索来源类型"
              rules={[{ required: true, message: '请选择来源类型' }]}
            >
              <Select>
                <Option value="ASSESSMENT">心理测评异常</Option>
                <Option value="TEACHER_OBSERVATION">班主任日常观察</Option>
                <Option value="STUDENT_SELF_REPORT">学生主动求助</Option>
                <Option value="PARENT_FEEDBACK">家长沟通反馈</Option>
                <Option value="CRISIS_EVENT">偶发危机事件</Option>
                <Option value="OTHER">其他渠道发现</Option>
              </Select>
            </Form.Item>

            <Form.Item
              name="priority"
              label="线索优先级"
              rules={[{ required: true }]}
            >
              <Select>
                <Option value="LOW">低 (常规关注)</Option>
                <Option value="MEDIUM">中 (优先研判)</Option>
                <Option value="HIGH">高 (重点跟进)</Option>
                <Option value="URGENT">紧急 (危急介入)</Option>
              </Select>
            </Form.Item>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Form.Item
              name="warningLevel"
              label="预估风险等级"
              rules={[{ required: true }]}
            >
              <Select>
                <Option value={1}>1级 (极高风险)</Option>
                <Option value={2}>2级 (高度风险)</Option>
                <Option value={3}>3级 (中度风险)</Option>
                <Option value={4}>4级 (关注风险)</Option>
                <Option value={0}>0级 (潜在排查)</Option>
              </Select>
            </Form.Item>

            <Form.Item
              name="sourceId"
              label="关联来源业务ID (可选)"
            >
              <Input placeholder="如量表测评ID或观察单号" />
            </Form.Item>
          </div>

          <Form.Item
            name="title"
            label="线索简短标题"
            rules={[{ required: true, message: '请输入简短标题' }]}
          >
            <Input placeholder="如：高二(3)班某某测评量表重度抑郁因子预警" maxLength={100} />
          </Form.Item>

          <Form.Item
            name="riskDescription"
            label="风险指征与事实描述"
            rules={[{ required: true, message: '请详细描述线索指征与具体事实' }]}
          >
            <TextArea
              rows={4}
              placeholder="请详细描述具体的言行异常、诱发事件、测评关键因子得分或监护人反映情况..."
              maxLength={2000}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* ==================== MODAL: Reject Reason ==================== */}
      <Modal
        title="排除/拒绝线索"
        open={rejectModalVisible}
        onCancel={() => setRejectModalVisible(false)}
        onOk={handleConfirmReject}
        okText="确认排除"
        cancelText="取消"
        okButtonProps={{ danger: true }}
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-600 mb-0">
            经评估认定该学生言行表现或测评波动属于正常情境反应，不符合心理风险建案指征，请填写排除原因：
          </p>
          <TextArea
            rows={3}
            placeholder="填写排除理由（如：已核实学生测评时情绪波动因近期考试压力，经面谈已恢复平稳）"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
};

export default RiskSignalCenter;

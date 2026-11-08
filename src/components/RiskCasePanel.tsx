import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Table,
  Button,
  Input,
  Select,
  Tag,
  Space,
  Progress,
  Badge,
  Tooltip,
  Modal,
  message,
  Tabs,
  Empty
} from 'antd';
import {
  SafetyOutlined,
  PlusOutlined,
  SearchOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  FilterOutlined,
  UserOutlined,
  EyeOutlined,
  ReloadOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import axios from 'axios';
import { RiskCaseDetail } from './RiskCaseDetail';
import { CreateRiskCaseModal } from './CreateRiskCaseModal';
import { isFullBusinessRoleUI } from '../utils/roleAccess';

const { Search } = Input;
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

interface RiskCasePanelProps {
  currentUser?: any;
  onOpenStudentProfile?: (studentId: number) => void;
}

export const RiskCasePanel: React.FC<RiskCasePanelProps> = ({
  currentUser,
  onOpenStudentProfile
}) => {
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<any>({
    activeCases: 0,
    todayNewCases: 0,
    pendingTasks: 0,
    overdueTasks: 0,
    reviewsDueToday: 0
  });

  const [cases, setCases] = useState<any[]>([]);
  const [total, setTotal] = useState(0);

  // Filters
  const [searchKey, setSearchKey] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL');
  const [selectedGrade, setSelectedGrade] = useState<string>('ALL');

  // Modals
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  const fetchStats = async () => {
    try {
      const res = await axiosInstance.get('/risk-case-stats');
      setStats(res.data);
    } catch (e) {
      console.error('Fetch risk stats error:', e);
    }
  };

  const fetchCases = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (searchKey.trim()) params.search = searchKey.trim();
      if (selectedStatus !== 'ALL') params.status = selectedStatus;
      if (selectedLevel !== 'ALL') params.warningLevel = selectedLevel;
      if (selectedGrade !== 'ALL') params.grade = selectedGrade;

      const res = await axiosInstance.get('/risk-cases', { params });
      setCases(res.data.cases || []);
      setTotal(res.data.total || 0);
    } catch (e: any) {
      console.error('Fetch cases error:', e);
      message.error(e?.response?.data?.error || '获取案件列表失败');
    } finally {
      setLoading(false);
    }
  }, [searchKey, selectedStatus, selectedLevel, selectedGrade]);

  useEffect(() => {
    fetchStats();
    fetchCases();
  }, [fetchCases]);

  const handleOpenDetail = (id: number) => {
    setSelectedCaseId(id);
    setDetailModalVisible(true);
  };

  const renderLevelTag = (level: number) => {
    switch (level) {
      case 1:
        return <Tag color="red" className="font-bold">一级 (危机级)</Tag>;
      case 2:
        return <Tag color="orange" className="font-bold">二级 (重点预警)</Tag>;
      case 3:
        return <Tag color="gold" className="font-bold">三级 (关注预警)</Tag>;
      case 4:
        return <Tag color="blue" className="font-bold">四级 (重点关怀)</Tag>;
      default:
        return <Tag color="default">{level}级</Tag>;
    }
  };

  const renderStatusTag = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Tag color="default">待确认</Tag>;
      case 'ASSESSING':
        return <Tag color="processing">评估中</Tag>;
      case 'INTERVENING':
        return <Tag color="warning">干预中</Tag>;
      case 'REVIEWING':
        return <Tag color="purple">复评中</Tag>;
      case 'RESOLVED':
        return <Tag color="success">已缓解</Tag>;
      case 'CLOSED':
        return <Tag color="default" className="bg-slate-100 text-slate-400">已结案</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  const columns = [
    {
      title: '案件编号 & 标题',
      key: 'caseInfo',
      render: (_: any, record: any) => (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span
              className="font-bold text-white text-sm hover:text-cyan-400 cursor-pointer"
              onClick={() => handleOpenDetail(record.id)}
            >
              {record.title}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-mono bg-white/5 px-1.5 py-0.5 rounded border border-white/10 text-slate-300">
              {record.caseNumber}
            </span>
            <span>·</span>
            <span>来源: <Tag color="blue" className="text-[10px] m-0">{record.sourceType || 'MANUAL'}</Tag></span>
          </div>
        </div>
      )
    },
    {
      title: '学生信息',
      key: 'student',
      render: (_: any, record: any) => (
        <div className="space-y-0.5">
          <div className="font-bold text-white text-sm flex items-center gap-1.5">
            <span
              className="hover:text-cyan-400 cursor-pointer"
              onClick={() => {
                if (onOpenStudentProfile && record.student?.id) {
                  onOpenStudentProfile(record.student.id);
                }
              }}
            >
              {record.student?.name}
            </span>
            <span className="text-xs font-normal text-slate-400">
              ({record.student?.grade} {record.student?.class})
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            学号: {record.student?.studentNumber || '-'}
          </div>
        </div>
      )
    },
    {
      title: '案件等级',
      dataIndex: 'warningLevel',
      key: 'warningLevel',
      render: (lvl: number) => renderLevelTag(lvl)
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => renderStatusTag(st)
    },
    {
      title: '负责老师',
      key: 'responsible',
      render: (_: any, record: any) => (
        <div className="text-xs font-medium text-slate-300 flex items-center gap-1">
          <UserOutlined className="text-indigo-400" />
          <span>{record.responsibleUser?.name || '未指定'}</span>
        </div>
      )
    },
    {
      title: '干预任务闭环',
      key: 'tasksProgress',
      render: (_: any, record: any) => {
        const totalTasks = record.tasks?.length || 0;
        const completedTasks = (record.tasks || []).filter((t: any) => t.status === 'COMPLETED').length;
        const percent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
        return (
          <div className="w-28 space-y-1">
            <div className="flex justify-between text-[11px] text-slate-500 font-mono">
              <span>{completedTasks}/{totalTasks} 完成</span>
              <span>{percent}%</span>
            </div>
            <Progress percent={percent} size="small" showInfo={false} status={percent === 100 ? 'success' : 'active'} />
          </div>
        );
      }
    },
    {
      title: '下次复评期限',
      dataIndex: 'nextReviewDate',
      key: 'nextReviewDate',
      render: (date: string, record: any) => {
        if (!date) return <span className="text-slate-300">-</span>;
        const d = dayjs(date);
        const isPast = d.isBefore(dayjs(), 'day') && record.status !== 'CLOSED' && record.status !== 'RESOLVED';
        const isToday = d.isSame(dayjs(), 'day') && record.status !== 'CLOSED';
        return (
          <div className="text-xs space-y-0.5">
            <span className={`font-mono ${isPast ? 'text-red-500 font-bold' : isToday ? 'text-amber-500 font-bold' : 'text-slate-600'}`}>
              {d.format('YYYY-MM-DD')}
            </span>
            {isPast && <div className="text-[10px] text-red-500 font-bold">已逾期</div>}
            {isToday && <div className="text-[10px] text-amber-500 font-bold">今日应评</div>}
          </div>
        );
      }
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: any) => (
        <Space size="small">
          <Button
            type="primary"
            size="small"
            icon={<EyeOutlined />}
            className="bg-indigo-600 hover:bg-indigo-700"
            onClick={() => handleOpenDetail(record.id)}
          >
            案件详情
          </Button>
        </Space>
      )
    }
  ];

  const canCreateCase = isFullBusinessRoleUI(currentUser?.role) || currentUser?.role === 'psychology_teacher';

  return (
    <div className="space-y-6">
      {/* 5-Metric Real-time Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-xs text-slate-400 font-medium">进行中案件</div>
            <div className="text-2xl font-extrabold text-white font-mono">{stats.activeCases || 0}</div>
            <div className="text-[11px] text-indigo-400">全流程处于在办中</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center text-lg">
            <SafetyOutlined />
          </div>
        </div>

        <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-xs text-slate-400 font-medium">今日新增案件</div>
            <div className="text-2xl font-extrabold text-blue-400 font-mono">{stats.todayNewCases || 0}</div>
            <div className="text-[11px] text-blue-400">24小时内最新立案</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-lg">
            <ClockCircleOutlined />
          </div>
        </div>

        <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-xs text-slate-400 font-medium">待处理干预任务</div>
            <div className="text-2xl font-extrabold text-amber-400 font-mono">{stats.pendingTasks || 0}</div>
            <div className="text-[11px] text-amber-400">待班主任/心理老师执行</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-lg">
            <FilterOutlined />
          </div>
        </div>

        <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-xs text-slate-400 font-medium">已逾期任务</div>
            <div className="text-2xl font-extrabold text-red-400 font-mono">{stats.overdueTasks || 0}</div>
            <div className="text-[11px] text-red-400 font-bold">需督促即刻闭环</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-500/20 text-red-400 border border-red-500/30 flex items-center justify-center text-lg">
            <ExclamationCircleOutlined />
          </div>
        </div>

        <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-xs text-slate-400 font-medium">今日需复评案件</div>
            <div className="text-2xl font-extrabold text-purple-400 font-mono">{stats.reviewsDueToday || 0}</div>
            <div className="text-[11px] text-purple-400">需开展阶段性转归评估</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center justify-center text-lg">
            <CheckCircleOutlined />
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-slate-900/60 p-6 rounded-3xl border border-white/10 shadow-sm space-y-4">
        {/* Action & Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Search
              placeholder="搜索学生姓名 / 学号 / 案件编号"
              value={searchKey}
              onChange={(e) => setSearchKey(e.target.value)}
              onSearch={fetchCases}
              style={{ width: 240 }}
              allowClear
            />

            <Select
              value={selectedStatus}
              onChange={(val) => setSelectedStatus(val)}
              style={{ width: 130 }}
            >
              <Option value="ALL">全部状态</Option>
              <Option value="ACTIVE">所有在办案件</Option>
              <Option value="PENDING">待确认 (PENDING)</Option>
              <Option value="ASSESSING">评估中 (ASSESSING)</Option>
              <Option value="INTERVENING">干预中 (INTERVENING)</Option>
              <Option value="REVIEWING">复评中 (REVIEWING)</Option>
              <Option value="RESOLVED">已缓解 (RESOLVED)</Option>
              <Option value="CLOSED">已结案 (CLOSED)</Option>
            </Select>

            <Select
              value={selectedLevel}
              onChange={(val) => setSelectedLevel(val)}
              style={{ width: 120 }}
            >
              <Option value="ALL">全部等级</Option>
              <Option value="1">一级 (危机级)</Option>
              <Option value="2">二级 (重点预警)</Option>
              <Option value="3">三级 (关注预警)</Option>
              <Option value="4">四级 (重点关怀)</Option>
            </Select>

            <Select
              value={selectedGrade}
              onChange={(val) => setSelectedGrade(val)}
              style={{ width: 110 }}
            >
              <Option value="ALL">全部年级</Option>
              <Option value="高一">高一年级</Option>
              <Option value="高二">高二年级</Option>
              <Option value="高三">高三年级</Option>
            </Select>

            <Button icon={<ReloadOutlined />} onClick={() => { fetchStats(); fetchCases(); }}>
              刷新
            </Button>
          </div>

          <div>
            {canCreateCase && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                className="bg-indigo-600 hover:bg-indigo-700 font-medium"
                onClick={() => setCreateModalVisible(true)}
              >
                新建心理风险案件
              </Button>
            )}
          </div>
        </div>

        {/* Table */}
        <Table
          dataSource={cases}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            pageSize: 10,
            showTotal: (t) => `共 ${t} 个心理风险案件`
          }}
          className="rounded-2xl overflow-hidden border border-slate-100"
        />
      </div>

      {/* Create Case Modal */}
      <CreateRiskCaseModal
        visible={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        onSuccess={() => {
          setCreateModalVisible(false);
          fetchStats();
          fetchCases();
        }}
      />

      {/* Case Detail Modal */}
      <RiskCaseDetail
        caseId={selectedCaseId}
        visible={detailModalVisible}
        onClose={() => setDetailModalVisible(false)}
        onUpdated={() => {
          fetchStats();
          fetchCases();
        }}
        currentUserRole={currentUser?.role}
      />
    </div>
  );
};

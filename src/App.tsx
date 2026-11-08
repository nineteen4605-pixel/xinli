import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom';
import { Layout, Spin, Typography, Menu, Button, Drawer, Dropdown, Avatar, message, Card, Statistic, Row, Col, Space, Collapse, Tag, Table, Upload, Modal, Form, Input, Select, AutoComplete, Switch, Badge, Timeline, List, Tabs, Radio, Checkbox, Tooltip, Segmented, Slider, Image, Skeleton, Empty, ConfigProvider, theme as antdTheme } from 'antd';
const Option = Select.Option as any;
const AntImage = Image as any;
import { MenuOutlined, DashboardOutlined, UserOutlined, WarningOutlined, FileTextOutlined, LogoutOutlined, UploadOutlined, InboxOutlined, TeamOutlined, SearchOutlined, SafetyOutlined, MessageOutlined, AppstoreOutlined, SwapRightOutlined, PlusOutlined, CheckCircleFilled, CloseOutlined, ShareAltOutlined, RobotOutlined, EditOutlined } from '@ant-design/icons';
import { motion, AnimatePresence } from 'motion/react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts';
import { Activity, ShieldAlert, Users, BrainCircuit, FileText, MessageCircle, MoreHorizontal, TrendingUp, Layers, FolderOpen, Hexagon, Sparkles, Box, LayoutGrid, LockKeyhole, Bot, History as HistoryIcon, AlertTriangle } from 'lucide-react';
import axios from 'axios';
import dayjs from 'dayjs';
import * as XLSX from 'xlsx';
import { PSYCHO_TESTS } from './data/psychoTests';
import { RoleWorkbenches } from './components/RoleWorkbenches';
import { CrisisSOPModal } from './components/CrisisSOPModal';
import { DecryptionAndArchiveFlow } from './components/DecryptionAndArchiveFlow';
import AiConfigManagement from './components/AiConfigManagement';
import AIInterpretationCard from './components/AIInterpretationCard';
import StudentAssessmentView from './components/StudentAssessmentView';
import MainLayout, { PageTransition } from './components/MainLayout';
import StudentList from './components/StudentList';
import StudentAIAnalysisModal from './components/StudentAIAnalysisModal';
import { RiskCasePanel } from './components/RiskCasePanel';
import { RiskSignalCenter } from './components/RiskSignalCenter';
import { StudentRiskCaseHistory } from './components/StudentRiskCaseHistory';
import { RiskLevelTimeline } from './components/RiskLevelTimeline';
import { StudentRiskTimeline } from './components/StudentRiskTimeline';
import { StudentRiskTrend } from './components/StudentRiskTrend';
import { StudentRiskEvidence } from './components/StudentRiskEvidence';
import { StudentRiskAnomalies } from './components/StudentRiskAnomalies';
import { StudentAiCaseSummary } from './components/StudentAiCaseSummary';
import { StudentAIPayload } from './hooks/useStudentAI';
import { escapeHtml } from './utils/escape';
import { getDefaultCampusForGrade } from './utils/gradeCampus';
import { isFullBusinessRoleUI } from './utils/roleAccess';

const { Header, Sider, Content } = Layout;
const { Panel } = Collapse;

// --- Auth Context Mock ---
// Default Student Avatar SVG (Crisp, High-Quality Vector)
export const DEFAULT_STUDENT_AVATAR = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'%3E%3Cdefs%3E%3ClinearGradient id='avatar_grad' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%23E0F2FE'/%3E%3Cstop offset='50%25' stop-color='%23F0FDF4'/%3E%3Cstop offset='100%25' stop-color='%23F1F5F9'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='128' height='128' rx='24' fill='url(%23avatar_grad)'/%3E%3Ccircle cx='64' cy='46' r='22' fill='%230284C7' fill-opacity='0.85'/%3E%3Cpath d='M28 108c0-19.882 16.118-36 36-36s36 16.118 36 36z' fill='%230284C7' fill-opacity='0.85'/%3E%3C/svg%3E";

export const getFileUrl = (url?: string | null) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) return url;
  if (url.startsWith('/')) return url;
  return `/${url}`;
};

export const handleAvatarError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
  const img = e.currentTarget;
  if (img.src !== DEFAULT_STUDENT_AVATAR) {
    img.onerror = null;
    img.src = DEFAULT_STUDENT_AVATAR;
  }
};

export const getAuthData = () => {
  const token = localStorage.getItem('token');
  const userStr = localStorage.getItem('user');
  if (!token || !userStr || userStr === 'undefined' || userStr === 'null') {
    return { token: null, user: null };
  }
  try {
    const user = JSON.parse(userStr);
    return { token, user };
  } catch (e) {
    console.error('Failed to parse user from localStorage:', e);
    localStorage.removeItem('user');
    return { token: null, user: null };
  }
};

export const logout = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/login';
};

export const axiosInstance = axios.create({
  baseURL: '/api'
});
axiosInstance.interceptors.request.use(config => {
  const { token } = getAuthData();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
axiosInstance.interceptors.response.use(res => res, err => {
  const status = err.response?.status;
  const errorCode = err.response?.data?.errorCode;
  // 严格杜绝第三方外部服务错误 (如 AI_PROVIDER_ERROR) 误触发站内用户退出登录
  if (errorCode === 'AI_PROVIDER_ERROR') {
    return Promise.reject(err);
  }
  // 仅在真实站内认证失效时退出登录
  if (status === 401) {
    if (errorCode === 'AUTH_REQUIRED' || errorCode === 'AUTH_INVALID' || !errorCode) {
      logout();
    }
  }
  return Promise.reject(err);
});

// --- Components ---

function Dashboard() {
  const { user } = getAuthData();
  const [stats, setStats] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDashboardData = () => {
    setLoading(true);
    Promise.all([
      axiosInstance.get('/stats'),
      axiosInstance.get('/students')
    ]).then(([statsRes, studentsRes]) => {
      setStats(statsRes.data);
      setStudents(Array.isArray(studentsRes.data) ? studentsRes.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  if (loading) return <div className="flex h-full items-center justify-center py-40"><Spin size="large" /></div>;

  return (
    <div className="p-6 md:p-10 font-sans space-y-8">
      {/* Role-Based Smart Workbenches (Homeroom Teacher Focus, Psych Scheduling, Leadership Cockpit) */}
      <RoleWorkbenches 
        currentUser={user} 
        axiosInstance={axiosInstance} 
        statsData={stats} 
        studentsList={students} 
        onRefreshData={loadDashboardData} 
      />

      <div className="pt-6 border-t border-white/10">
        <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight mb-2 flex items-center gap-3">
          全校综合态势中心
          <span className="text-xs px-2.5 py-1 rounded-full bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/40 font-mono font-normal font-bold">REALTIME DATA ENGINE</span>
        </h1>
        <p className="text-slate-400 font-medium text-base">基于全校三级防护网络的实时心理健康数据纵览与告警闭环。</p>
      </div>
      
      {/* Bento Box Grid Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 auto-rows-min">
         
         {/* Top Stats Cards */}
         <div className="md:col-span-3 bg-gradient-to-br from-[#00E5FF]/20 to-[#00E676]/20 backdrop-blur-xl border border-cyan-500/30 rounded-[28px] p-6 text-white shadow-[0_8px_30px_rgba(0,229,255,0.15)] flex flex-col justify-between relative overflow-hidden group">
             <div className="absolute top-0 right-0 p-4 opacity-15 transform translate-x-4 -translate-y-4 group-hover:scale-110 transition-transform duration-500 text-cyan-400">
               <Users size={120} />
             </div>
             <div>
                <div className="text-cyan-300 font-semibold mb-1 text-xs tracking-widest uppercase font-mono">全校档案总数</div>
                <div className="text-5xl font-black text-white tracking-tight">{stats?.totalStudents || 0}</div>
             </div>
             <div className="mt-8 flex items-center gap-2 text-xs font-mono font-medium bg-black/40 w-fit px-3 py-1.5 rounded-full border border-white/10 backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-[#00E676] status-pulse-green"></span> 系统运行正常
             </div>
         </div>

         <div className="md:col-span-3 glass-card glass-card-hover rounded-[28px] p-6 flex flex-col justify-between group">
             <div className="flex justify-between items-start">
                 <div>
                    <div className="text-slate-400 font-semibold mb-1 text-xs tracking-wider uppercase font-mono">高危预警</div>
                    <div className="text-4xl font-black text-[#FF3B30]">{stats?.highRiskCount || 0}</div>
                 </div>
                 <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-[#FF3B30] group-hover:bg-[#FF3B30] group-hover:text-white transition-all shadow-[0_0_15px_rgba(255,59,48,0.2)]">
                    <ShieldAlert size={24} strokeWidth={2.5} />
                 </div>
             </div>
             <div className="mt-6 text-xs font-medium text-slate-400 font-mono">需要立即关注并跟踪处置</div>
         </div>

         <div className="md:col-span-3 glass-card glass-card-hover rounded-[28px] p-6 flex flex-col justify-between group">
             <div className="flex justify-between items-start">
                 <div>
                    <div className="text-slate-400 font-semibold mb-1 text-xs tracking-wider uppercase font-mono">本月突发事件</div>
                    <div className="text-4xl font-black text-[#FF9500]">{stats?.incidentsThisMonth || 0}</div>
                 </div>
                 <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-[#FF9500] group-hover:bg-[#FF9500] group-hover:text-white transition-all shadow-[0_0_15px_rgba(255,149,0,0.2)]">
                    <WarningOutlined className="text-2xl" />
                 </div>
             </div>
             <div className="mt-6 text-xs font-medium text-slate-400 font-mono">记录在案的异常事件统加</div>
         </div>

         <div className="md:col-span-3 glass-card glass-card-hover rounded-[28px] p-6 flex flex-col justify-between group">
             <div className="flex justify-between items-start">
                 <div>
                    <div className="text-slate-400 font-semibold mb-1 text-xs tracking-wider uppercase font-mono">总咨询人次</div>
                    <div className="text-4xl font-black text-[#00E676]">{stats?.totalConsultations || 0}</div>
                 </div>
                 <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-[#00E676] group-hover:bg-[#00E676] group-hover:text-black transition-all shadow-[0_0_15px_rgba(0,230,118,0.2)]">
                    <MessageCircle size={24} strokeWidth={2.5} />
                 </div>
             </div>
             <div className="mt-6 text-xs font-medium text-slate-400 font-mono">包含个案与团体辅导记录</div>
         </div>

         {/* Chart & Lists */}
         <div className="md:col-span-8 glass-card rounded-[32px] p-8">
            <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
               <div className="w-1.5 h-6 bg-[#00E5FF] rounded-full shadow-[0_0_10px_#00E5FF]"></div>
               近期预警与突发分布
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats?.monthlyData || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94A3B8', fontWeight: 600, fontSize: 12}} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#94A3B8', fontWeight: 600, fontSize: 12}} />
                  <RechartsTooltip cursor={{fill: 'rgba(255,255,255,0.05)'}} contentStyle={{backgroundColor: '#0F172A', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.1)', color: '#fff'}} />
                  <Bar dataKey="预警" fill="#00E5FF" radius={[6,6,0,0]} barSize={24} />
                  <Bar dataKey="事件" fill="#FF9500" radius={[6,6,0,0]} barSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
         </div>

         <div className="md:col-span-4 glass-card rounded-[32px] p-8 flex flex-col">
            <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
               <div className="w-1.5 h-6 bg-[#00E676] rounded-full shadow-[0_0_10px_#00E676]"></div>
               最新异常动态
            </h3>
            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-4 max-h-[300px]">
               {stats?.recentAlerts?.length > 0 ? stats.recentAlerts.map((alert: any, i: number) => (
                  <div key={i} className="flex gap-4 p-4 bg-white/[0.03] rounded-2xl border border-white/10 items-start hover:border-[#00E5FF]/40 transition-colors">
                     <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${alert.type === '预警' ? 'bg-red-500/20 text-[#FF3B30] border border-red-500/30' : 'bg-amber-500/20 text-[#FF9500] border border-amber-500/30'}`}>
                        {alert.type === '预警' ? <ShieldAlert size={18} /> : <WarningOutlined />}
                     </div>
                     <div>
                        <div className="font-bold text-white text-sm">{alert.studentName} <span className="font-normal text-slate-400 text-xs ml-1">({alert.class})</span></div>
                        <div className="text-xs font-medium text-slate-300 mt-1 bg-white/5 px-2 py-0.5 rounded inline-block border border-white/10">{alert.desc}</div>
                        <div className="text-[10px] text-slate-400 mt-2 font-mono">{new Date(alert.date).toLocaleDateString()}</div>
                     </div>
                  </div>
               )) : (
                  <div className="flex flex-col items-center justify-center h-full text-slate-500">
                      <div className="w-16 h-16 bg-white/5 rounded-full mb-3 flex items-center justify-center border border-white/10">
                         <Activity className="text-slate-400" size={24} />
                      </div>
                      <span className="font-medium text-sm">暂无最新动态</span>
                  </div>
               )}
            </div>
         </div>
         
      </div>
    </div>
  );
}

function Login() {
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await axios.post('/api/auth/login', { username, password });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      message.success('登录成功');
      navigate('/');
    } catch (err: any) {
      message.error(err.response?.data?.error || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0D14] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Ambient background glows */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#00E5FF]/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-[#00E676]/15 rounded-full blur-[140px] pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md z-10 text-center">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#00E5FF] to-[#00E676] text-black flex items-center justify-center shadow-[0_0_25px_rgba(0,229,255,0.5)] mb-4">
          <ShieldAlert size={36} strokeWidth={2.5} />
        </div>
        <h2 className="text-3xl font-black text-white tracking-tight">
          心语守护
        </h2>
        <p className="mt-2 text-xs font-mono text-cyan-400 uppercase tracking-widest">
          High-Tech Psychological Guard System
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md z-10 px-4">
        <div className="glass-card py-8 px-6 shadow-2xl rounded-3xl sm:px-10 border border-white/10">
          <form className="space-y-5" onSubmit={handleLogin}>
            <div>
              <label className="block text-xs font-mono font-medium text-slate-300 mb-1.5">账号 (班级号/教工号)</label>
              <input
                type="text"
                required
                autoComplete="off"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="appearance-none block w-full px-4 py-3 bg-white/[0.05] border border-white/10 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-[#00E5FF] focus:ring-1 focus:ring-[#00E5FF] text-sm font-medium transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-mono font-medium text-slate-300 mb-1.5">密码</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="appearance-none block w-full px-4 py-3 bg-white/[0.05] border border-white/10 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-[#00E5FF] focus:ring-1 focus:ring-[#00E5FF] text-sm font-medium transition-all"
              />
            </div>

            <div className="pt-2">
              <Button 
                type="primary" 
                htmlType="submit" 
                className="w-full h-12 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold text-base border-none hover:shadow-[0_0_20px_rgba(0,229,255,0.4)] transition-all" 
                loading={loading}
              >
                安全登录入口
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

const AntdCard = Card as any;
const WarningLevelTag = ({ level, className = '' }: { level: number, className?: string }) => {
  if (!level) return null;
  switch(level) {
    case 1: return <Tag color="red" className={`font-bold ${className}`}>一级 (立即关注)</Tag>;
    case 2: return <Tag color="orange" className={`font-bold ${className}`}>二级 (高频关注)</Tag>;
    case 3: return <Tag color="gold" className={className}>三级 (一般预警)</Tag>;
    case 4: return <Tag color="blue" className={className}>四级 (常态关注)</Tag>;
    default: return <Tag color="default" className={className}>{level}级</Tag>;
  }
};


function WarningCenter() {
  const navigate = useNavigate();
  const [warnings, setWarnings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [activeView, setActiveView] = useState<'cases' | 'signals' | 'students'>('signals');
  const [updateForm] = Form.useForm();
  const { user } = getAuthData();
  const userGrades: string[] = user?.assignedGrades || (user?.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []);

  const loadWarnings = () => {
    setLoading(true);
    axiosInstance.get('/students').then(res => {
      let data = Array.isArray(res.data) ? res.data.filter((s: any) => s.warningLevel > 0) : [];
      if ((user?.role === 'psychology_teacher' || user?.role === 'grade_director') && userGrades.length > 0) {
        data = data.filter((s: any) => !s.grade || userGrades.some((ug: string) => s.grade.includes(ug) || ug.includes(s.grade)));
      }
      data.sort((a: any, b: any) => a.warningLevel - b.warningLevel);
      setWarnings(data);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    loadWarnings();
  }, []);

  const getStudentRiskText = (student: any) => {
    if (!student) return '暂无详细记录';
    if (student.riskFactors && student.riskFactors.trim()) {
      return student.riskFactors;
    }
    const parts: string[] = [];
    if (student.issueSummary) parts.push(`【核心问题】${student.issueSummary}`);
    if (student.suicideRisk && student.suicideRisk !== '无风险') parts.push(`【危机等级】${student.suicideRisk}`);
    if (student.crisisPerformance) parts.push(`【危机表现】${student.crisisPerformance}`);
    if (student.lifeEvents) parts.push(`【生活事件】${student.lifeEvents}`);
    if (student.medicalTreatment) parts.push(`【医疗转介】${student.medicalTreatment}`);
    if (student.psychiatricHistory) parts.push(`【精神病史】${student.psychiatricHistory}`);

    if (parts.length > 0) return parts.join('\n');

    if (student.warningLevel === 1) return '【一级危险】极高度危机风险事件，伴随严重情绪危象与自伤言行，需24小时密切监护与紧急家校医疗联动干预。';
    if (student.warningLevel === 2) return '【二级关注】中重度情绪抑郁焦虑与社交回避，伴较重睡眠困扰及学业退步，需每周固定心理面谈及跟进。';
    if (student.warningLevel === 3) return '【三级预警】轻度适应不良、考试焦虑或情绪冲动，双周常态关怀与心理老师跟进。';
    if (student.warningLevel === 4) return '【四级常态】特殊家庭背景或过往心理困扰史，当前整体情绪平稳，保持月度常态关怀观察。';

    return '暂无详细记录';
  };

  const openUpdateModal = (student: any) => {
    setSelectedStudent(student);
    setUpdateModalVisible(true);
    updateForm.setFieldsValue({
      warningLevel: student.warningLevel,
      riskFactors: student.riskFactors || getStudentRiskText(student),
      trackingNote: ''
    });
  };

  const handleUpdate = async (values: any) => {
    try {
      await axiosInstance.post('/students', { 
        id: selectedStudent.id, 
        warningLevel: parseInt(values.warningLevel),
        riskFactors: values.riskFactors 
      });
      if (values.trackingNote) {
        await axiosInstance.post('/trackings', {
           studentId: selectedStudent.id,
           date: dayjs().format('YYYY-MM-DD'),
           type: '预警状态更新',
           description: values.trackingNote,
           uploaderId: getAuthData().user?.id || 1
        });
      }
      message.success('学生状态与风险概览更新成功');
      setUpdateModalVisible(false);
      loadWarnings();
    } catch(e) {
      message.error('操作失败');
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } }
  };

  return (
    <div className="p-4 md:p-8 bg-[#0A0D14] text-slate-100 min-h-screen font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Typography.Title level={2} className="!mb-1 font-bold text-white tracking-tight">
              预警与干预中心
            </Typography.Title>
            <p className="text-xs text-slate-400 mb-0">全校心理风险案件全生命周期闭环流转与分级预警大盘</p>
          </div>

          <div className="bg-white/[0.03] p-1 rounded-2xl border border-white/10 shadow-sm">
            <Segmented
              value={activeView}
              onChange={(val: any) => setActiveView(val)}
              options={[
                { label: '风险线索中心 (Signal 研判)', value: 'signals' },
                { label: '心理风险案件库 (Case 闭环)', value: 'cases' },
                { label: `全校预警档案大盘 (${warnings.length}人)`, value: 'students' }
              ]}
              className="font-medium text-xs"
            />
          </div>
        </div>

        {activeView === 'signals' ? (
          <RiskSignalCenter
            currentUser={user}
            onOpenStudentProfile={(id) => navigate('/students/' + id)}
            onNavigateToCase={(caseId) => {
              setActiveView('cases');
            }}
          />
        ) : activeView === 'cases' ? (
          <RiskCasePanel
            currentUser={user}
            onOpenStudentProfile={(id) => navigate('/students/' + id)}
          />
        ) : (
          <div>
            {loading ? (
                 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                   {[1, 2, 3].map(i => (
                     <div key={i} className="bg-white p-6 rounded-3xl shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-gray-100/50 animate-pulse">
                       <div className="flex justify-between items-start mb-4">
                         <div className="h-6 bg-gray-200 rounded w-1/3"></div>
                         <div className="h-6 bg-gray-200 rounded-full w-16"></div>
                       </div>
                       <div className="h-4 bg-gray-200 rounded w-1/2 mb-6"></div>
                       <div className="h-20 bg-gray-50 rounded-2xl w-full mb-4"></div>
                       <div className="flex justify-end gap-2 mt-4">
                          <div className="h-10 bg-gray-200 rounded-full w-24"></div>
                          <div className="h-10 bg-gray-200 rounded-full w-24"></div>
                       </div>
                     </div>
                   ))}
                 </div>
            ) : warnings.length === 0 ? (
               <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-white/[0.03] p-16 text-center rounded-3xl shadow-sm border border-white/10 flex flex-col items-center">
                  <div className="text-7xl mb-6 text-emerald-400">🎉</div>
                  <h3 className="text-2xl font-bold text-white mb-2">全员身心健康</h3>
                  <p className="text-gray-500 text-lg">当前校园内无预警状态学生，继续保持！</p>
               </motion.div>
            ) : (
              <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {warnings.map((student: any) => (
                  <motion.div 
                    key={student.id} 
                    variants={itemVariants}
                    whileHover={{ y: -4, boxShadow: '0 20px 25px -5px rgba(59, 130, 246, 0.1), 0 10px 10px -5px rgba(59, 130, 246, 0.04)' }}
                    className="bg-white/[0.03] rounded-3xl shadow-sm border border-white/10 overflow-hidden transition-all duration-300 flex flex-col relative"
                  >
                    {student.warningLevel === 1 && (
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-red-500 animate-pulse"></div>
                    )}
                    <div className="p-6 flex-1">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="text-xl font-bold text-white mb-1">{student.name}</h3>
                          <p className="text-gray-500 text-sm font-mono tracking-tight">{student.studentNumber} • {student.grade} {student.class}</p>
                        </div>
                        {student.warningLevel === 1 ? (
                            <div className="bg-red-50 text-red-600 px-4 py-1.5 rounded-full text-xs font-bold shadow-[0_0_15px_rgba(239,68,68,0.2)] animate-pulse border border-red-100">
                              一级危险
                            </div>
                        ) : (
                            <WarningLevelTag level={student.warningLevel} />
                        )}
                      </div>
                      <div className="space-y-4">
                         <div className="bg-amber-500/10 rounded-2xl p-4 border border-amber-500/20 shadow-inner">
                            <div className="flex items-center justify-between mb-2">
                               <span className="text-xs text-amber-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
                                 <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                                 风险概览
                               </span>
                               {student.suicideRisk && (
                                 <span className="text-xs px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-800 font-medium">
                                   {student.suicideRisk}
                                 </span>
                               )}
                            </div>
                            <div className="text-sm text-slate-200 font-medium whitespace-pre-wrap leading-relaxed">
                              {getStudentRiskText(student)}
                            </div>
                         </div>
                      </div>
                    </div>
                    <div className="px-6 py-4 border-t border-white/10 bg-white/[0.02] flex justify-end gap-3">
                       <motion.button 
                          whileTap={{ scale: 0.95 }}
                          onClick={() => openUpdateModal(student)}
                          className="px-5 py-2 bg-white/5 text-slate-300 text-sm font-medium rounded-full shadow-sm border border-white/10 hover:bg-white/10 hover:text-white transition-colors"
                       >
                          管理状态
                       </motion.button>
                       <motion.button 
                          whileTap={{ scale: 0.95 }}
                          onClick={() => navigate('/students/' + student.id)}
                          className="px-5 py-2 bg-indigo-600 text-white text-sm font-medium rounded-full shadow-sm hover:bg-indigo-700 shadow-indigo-200 transition-colors"
                       >
                          跟踪详情
                       </motion.button>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </div>
        )}

        <Modal title="更新学生预警状态与风险概览" open={updateModalVisible} onCancel={() => setUpdateModalVisible(false)} footer={null} forceRender width={600}>
            <Form form={updateForm} onFinish={handleUpdate} layout="vertical">
              <Form.Item name="warningLevel" label="最新预警等级" rules={[{required:true}]}>
                 <Select className="h-10">
                    <Option value={0}>0级 (解除预警)</Option>
                    <Option value={4}>四级 (常态关注)</Option>
                    <Option value={3}>三级 (一般预警)</Option>
                    <Option value={2}>二级 (高频关注)</Option>
                    <Option value={1}>一级 (立即关注)</Option>
                 </Select>
              </Form.Item>
              <Form.Item name="riskFactors" label="风险概览 / 预警原因说明">
                 <Input.TextArea rows={3} className="rounded-xl" placeholder="输入该生预警风险的主要因素、表现及干预重点..." />
              </Form.Item>
              <Form.Item name="trackingNote" label="处理备注 / 跟踪记录" extra="将自动同步到学生的跟踪记录中">
                 <Input.TextArea rows={3} className="rounded-xl" placeholder="输入本次跟进的详细内容..."/>
              </Form.Item>
              <Form.Item className="mb-0 text-right mt-6">
                 <Button onClick={() => setUpdateModalVisible(false)} className="mr-3 rounded-full h-10 px-6">取消</Button>
                 <Button type="primary" htmlType="submit" className="rounded-full h-10 px-8 bg-indigo-600 hover:bg-indigo-700">提交更新</Button>
              </Form.Item>
            </Form>
        </Modal>

          
      </div>
    </div>
  );
}

function TalkRecordForm({ 
  visible, 
  isOpen, 
  onClose, 
  onSubmit, 
  onSuccess, 
  grade = '', 
  className = '', 
  defaultName = '', 
  studentsList = [], 
  gradesList = [] 
}: any) {
  const isModalVisible = Boolean(visible || isOpen);
  const [category, setCategory] = useState('日常常规');
  const [moodScore, setMoodScore] = useState(5);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [availableGrades, setAvailableGrades] = useState<any[]>(gradesList || []);
  
  const [form] = Form.useForm();

  useEffect(() => {
    if (gradesList && gradesList.length > 0) {
      setAvailableGrades(gradesList);
    } else {
      axiosInstance.get('/grades').then(res => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setAvailableGrades(res.data);
        }
      }).catch(() => {});
    }
  }, [gradesList, isModalVisible]);

  useEffect(() => {
     if (isModalVisible) {
       form.resetFields();
       let initialGradeId: number | undefined = undefined;
       if (grade && availableGrades.length > 0) {
         const found = availableGrades.find((g: any) => g.name === grade || g.id === Number(grade));
         if (found) initialGradeId = found.id;
       }
       form.setFieldsValue({ 
         name: defaultName || '',
         class: className || '',
         grade: grade || '',
         gradeId: initialGradeId,
         date: new Date().toISOString().split('T')[0],
         type: '面对面谈话',
         topic: '',
         content: '',
         intervention: '',
         suggestion: ''
       });
       setCategory('日常常规');
       setMoodScore(5);
       setIsSubmitting(false);
       setIsSuccess(false);
     }
  }, [isModalVisible, defaultName, grade, className, availableGrades, form]);

  const categories = ['日常常规', '学习成绩', '违章违纪', '心理关爱'];
  
  const getEmoji = (score: number) => {
     if (score <= 3) return '😠';
     if (score <= 7) return '😐';
     return '🙂';
  };

  const getThemeColor = () => {
     if (category === '违章违纪' || category === '心理关爱') return 'text-rose-500 bg-rose-50 border-rose-200';
     return 'text-[#10B981] bg-[#ECFDF5] border-[#A7F3D0]';
  };
  const getButtonClass = () => {
     if (category === '违章违纪' || category === '心理关爱') return 'bg-rose-500 hover:bg-rose-600';
     return 'bg-[#34D399] hover:bg-[#10B981]';
  };

  const studentOptions = (studentsList || []).map((s: any) => ({
     value: s?.name || '',
     label: `${s?.name || ''} (${s?.grade || ''} ${s?.class || ''})`,
     student: s
  }));

  const wrapSubmit = async (values: any) => {
     setIsSubmitting(true);
     
     let resolvedGradeName = values.grade || '';
     let resolvedGradeId = values.gradeId ? Number(values.gradeId) : undefined;
     if (resolvedGradeId && (!resolvedGradeName || resolvedGradeName === '') && availableGrades.length > 0) {
       const found = availableGrades.find((g: any) => g.id === resolvedGradeId);
       if (found) resolvedGradeName = found.name;
     }
     if (resolvedGradeName && !resolvedGradeId && availableGrades.length > 0) {
       const found = availableGrades.find((g: any) => g.name === resolvedGradeName);
       if (found) resolvedGradeId = found.id;
     }

     const payload = {
        ...values,
        gradeId: resolvedGradeId,
        grade: resolvedGradeName,
        recordType: 'talk',
        category,
        moodScore,
        moodEmoji: getEmoji(moodScore),
        type: values.type || '面对面谈话', 
        date: values.date ? (typeof values.date === 'string' ? values.date.split('T')[0] : dayjs(values.date).format('YYYY-MM-DD')) : dayjs().format('YYYY-MM-DD')
     };
     
     try {
       if (onSubmit) {
         await onSubmit(payload);
       } else {
         await axiosInstance.post('/consultations', payload);
         message.success('谈心记录添加成功');
       }
       setIsSubmitting(false);
       setIsSuccess(true);
       if (onSuccess) {
         onSuccess();
       }
       setTimeout(() => {
          if (onClose) onClose();
       }, 1200);
     } catch(e: any) {
       setIsSubmitting(false);
       console.error('保存谈心记录失败:', e);
       message.error(e?.response?.data?.error || e?.message || '保存失败');
     }
  };

  if (!isModalVisible) return null;

  return (
     <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-sm">
        <motion.div 
           initial={{ y: '100%', opacity: 0 }}
           animate={{ y: 0, opacity: 1 }}
           exit={{ y: '100%', opacity: 0 }}
           transition={{ type: 'spring', damping: 25, stiffness: 300 }}
           className="bg-[#F5F7FA] w-full max-w-2xl h-[90vh] sm:h-auto sm:max-h-[85vh] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        >
           {/* Header */}
           <div className="bg-white px-6 py-5 border-b border-gray-100 flex justify-between items-center z-10 sticky top-0 shrink-0">
               <div>
                 <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                    <MessageCircle className="w-6 h-6 text-[#10B981]" />
                    多功能谈心谈话记录
                 </h2>
                 <p className="text-xs text-gray-400 mt-1 font-medium tracking-wide">Record of conversations</p>
               </div>
               <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
                  <CloseOutlined />
               </button>
           </div>

           {/* Content */}
           <div className="p-4 sm:p-6 sm:px-8 overflow-y-auto flex-1 custom-scrollbar pb-24">
              <div className="mb-6 bg-white p-2 rounded-2xl shadow-sm inline-block max-w-full overflow-x-auto">
                 <Segmented
                    options={categories}
                    value={category}
                    onChange={(val) => setCategory(val as string)}
                    className="!bg-transparent"
                 />
              </div>

              <div className="bg-white p-6 rounded-3xl shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-[#E7E5E4] relative overflow-hidden">
                 <AnimatePresence mode="wait">
                    <motion.div
                       key={category}
                       initial={{ opacity: 0, y: 10 }}
                       animate={{ opacity: 1, y: 0 }}
                       exit={{ opacity: 0, y: -10 }}
                       transition={{ duration: 0.2 }}
                    >
                       <Form form={form} layout="vertical" onFinish={wrapSubmit} className="space-y-5">
                          <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.1}}>
                             <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <Form.Item name="grade" label={<span className="font-semibold text-gray-700">所属年级</span>} rules={[{required:true, message:'请输入或选择年级'}]}>
                                    <AutoComplete
                                       placeholder="输入或选择年级"
                                       options={availableGrades.map((g: any) => ({
                                          value: g.name,
                                          label: g.name,
                                          id: g.id
                                       }))}
                                       onSelect={(val: string, option: any) => {
                                          form.setFieldsValue({ grade: val, gradeId: option?.id });
                                       }}
                                       onChange={(val: string) => {
                                          const matched = availableGrades.find((g: any) => g.name === val);
                                          form.setFieldsValue({ grade: val, gradeId: matched ? matched.id : undefined });
                                       }}
                                       filterOption={(inputValue, option) =>
                                          (option?.label as string || "").toUpperCase().indexOf(inputValue.toUpperCase()) !== -1
                                       }
                                    >
                                       <Input 
                                          className="rounded-xl h-12 border-gray-200 bg-gray-50 hover:bg-white focus:bg-white transition-colors text-base" 
                                          placeholder="如: 26级、高一" 
                                       />
                                    </AutoComplete>
                                 </Form.Item>
                                 <Form.Item name="gradeId" hidden><Input /></Form.Item>

                                <Form.Item name="class" label={<span className="font-semibold text-gray-700">班级</span>} rules={[{required:true, message:'请输入班级'}]}>
                                   <Input 
                                      placeholder="如: 2301班" 
                                      className="rounded-xl h-12 border-gray-200 bg-gray-50 hover:bg-white focus:bg-white transition-colors text-base" 
                                      onChange={(e) => {
                                         const val = e.target.value;
                                         if (val && availableGrades.length > 0 && !form.getFieldValue('gradeId')) {
                                            const matched = availableGrades.find((g: any) => val.includes(g.name) || val.startsWith(g.name.replace('级', '')));
                                            if (matched) {
                                               form.setFieldsValue({ gradeId: matched.id, grade: matched.name });
                                            }
                                         }
                                      }}
                                   />
                                </Form.Item>

                                <Form.Item name="name" label={<span className="font-semibold text-gray-700">学生姓名</span>} rules={[{required:true, message:'请输入姓名'}]}>
                                   <AutoComplete
                                      placeholder="输入姓名或快速选择"
                                      options={studentOptions}
                                      onSelect={(val: string, option: any) => {
                                         if (option?.student) {
                                            const st = option.student;
                                            form.setFieldsValue({
                                               name: st.name,
                                               class: st.class,
                                               grade: st.grade
                                            });
                                            const matched = availableGrades.find((g: any) => g.name === st.grade || g.id === st.gradeId);
                                            if (matched) {
                                               form.setFieldsValue({ gradeId: matched.id, grade: matched.name });
                                            }
                                         }
                                      }}
                                      filterOption={(inputValue, option) =>
                                         (option?.label as string || '').toUpperCase().indexOf(inputValue.toUpperCase()) !== -1
                                      }
                                   >
                                      <Input className="rounded-xl h-12 border-gray-200 bg-gray-50 hover:bg-white focus:bg-white transition-colors text-base" />
                                   </AutoComplete>
                                </Form.Item>
                             </div>
                          </motion.div>

                          <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.12}}>
                             <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Form.Item 
                                   name="date" 
                                   label={<span className="font-semibold text-gray-700">谈话日期</span>} 
                                   rules={[{required: true, message: '请选择日期'}]}
                                >
                                   <Input type="date" className="rounded-xl h-12 border-gray-200 bg-gray-50 hover:bg-white focus:bg-white transition-colors text-base" />
                                </Form.Item>
                                <Form.Item 
                                   name="type" 
                                   label={<span className="font-semibold text-gray-700">谈心形式</span>} 
                                >
                                   <Select className="h-12 rounded-xl">
                                      <Option value="面对面谈话">面对面谈话</Option>
                                      <Option value="电话沟通">电话沟通</Option>
                                      <Option value="微信/线上沟通">微信/线上沟通</Option>
                                      <Option value="家访面谈">家访面谈</Option>
                                      <Option value="其他形式">其他形式</Option>
                                   </Select>
                                </Form.Item>
                             </div>
                          </motion.div>

                          <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.15}}>
                             <div className="mb-2 font-semibold text-gray-700 flex justify-between items-end">
                                <label>情绪晴雨表 (1-10分)</label>
                                <span className="text-3xl filter drop-shadow-sm">{getEmoji(moodScore)}</span>
                             </div>
                             <div className="px-3 py-1 bg-gray-50 rounded-xl border border-gray-100">
                                <Slider 
                                   min={1} max={10} 
                                   value={moodScore} 
                                   onChange={setMoodScore} 
                                   trackStyle={{ backgroundColor: moodScore <= 3 ? '#F43F5E' : moodScore <= 7 ? '#FBBF24' : '#10B981' }}
                                   handleStyle={{ borderColor: moodScore <= 3 ? '#F43F5E' : moodScore <= 7 ? '#FBBF24' : '#10B981', boxShadow: 'none' }}
                                />
                             </div>
                          </motion.div>

                          <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.2}}>
                             <Form.Item name="topic" label={<span className="font-semibold text-gray-700">谈话主题 / {category === '违章违纪' ? '违纪描述' : category === '成绩分析' ? '考试分析' : '核心议题'}</span>} rules={[{required: true, message:'必填'}]}>
                                <Input className="rounded-xl h-12 border-gray-200 bg-gray-50 hover:bg-white focus:bg-white transition-colors" placeholder="一句话概括谈话核心" />
                             </Form.Item>
                          </motion.div>

                          <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.25}}>
                             <Form.Item name="content" label={<span className="font-semibold text-gray-700">谈心过程记录</span>} rules={[{required: true, message:'必填'}]}>
                                <Input.TextArea rows={4} className="rounded-xl border-gray-200 bg-gray-50 hover:bg-white focus:bg-white transition-colors !p-4 leading-relaxed" placeholder="记录学生的反应、你的引导以及达成的共识..." />
                             </Form.Item>
                          </motion.div>
                          
                          {(category === '违章违纪' || category === '学习成绩') && (
                             <motion.div initial={{opacity:0, height: 0}} animate={{opacity:1, height: 'auto'}} transition={{delay: 0.3}} className="overflow-hidden">
                                <Form.Item name="intervention" label={<span className="font-semibold text-gray-700">处理/干预措施</span>}>
                                   <Input.TextArea rows={2} className="rounded-xl border-gray-200 bg-gray-50 focus:bg-white transition-colors" placeholder="列出已采取的行动或处分结论" />
                                </Form.Item>
                             </motion.div>
                          )}

                          <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.35}}>
                             <Form.Item name="suggestion" label={<span className="font-semibold text-gray-700">后续跟踪建议</span>}>
                                <Input.TextArea rows={2} className="rounded-xl border-gray-200 bg-gray-50 focus:bg-white transition-colors" placeholder="未来的关注点或下次沟通计划" />
                             </Form.Item>
                          </motion.div>

                          {/* Hidden inputs to capture form context properly */}
                          <Form.Item name="grade" hidden><Input /></Form.Item>
                       </Form>
                    </motion.div>
                 </AnimatePresence>
              </div>
           </div>

           {/* Footer */}
           <div className="p-4 sm:px-6 sm:py-5 bg-white border-t border-gray-100 shrink-0 sticky bottom-0 z-10 flex items-center justify-between shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
              <span className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${getThemeColor()}`}>
                  {category}模式
              </span>
              <button 
                 onClick={() => form.submit()}
                 disabled={isSubmitting || isSuccess}
                 className={`${getButtonClass()} text-white rounded-full px-8 h-12 font-bold shadow-md hover:shadow-lg transition-all flex items-center justify-center min-w-[120px] disabled:opacity-70 disabled:cursor-not-allowed`}
              >
                 {isSuccess ? (
                    <motion.div initial={{scale:0}} animate={{scale:1}} className="flex items-center gap-2">
                       <CheckCircleFilled className="text-xl" /> 已保存
                    </motion.div>
                 ) : isSubmitting ? (
                    <span className="flex items-center gap-2"><Spin size="small" /> 保存中...</span>
                 ) : (
                    '保存记录'
                 )}
              </button>
           </div>
        </motion.div>
     </div>
  );
}

const TalkRecordModal = TalkRecordForm;

function Consultations() {
  const { user } = getAuthData();
  const [structure, setStructure] = useState<any[]>([]);
  const [gradesList, setGradesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [allConsultations, setAllConsultations] = useState<any[]>([]);
  const [activeGrade, setActiveGrade] = useState<string>('');
  const [selectedClassForDrawer, setSelectedClassForDrawer] = useState<{ grade: string; className: string } | null>(null);
  const [classDrawerSearch, setClassDrawerSearch] = useState('');
  
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [isTalkModalOpen, setIsTalkModalOpen] = useState(false);
  const [talkRecordVisible, setTalkRecordVisible] = useState(false);
  const [selectedRecordForDetail, setSelectedRecordForDetail] = useState<any>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editConsultationForm] = Form.useForm();
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);
  const [selectedContext, setSelectedContext] = useState({ grade: '', gradeId: undefined as number | undefined, className: '', studentName: '' });
  
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [counselingForm] = Form.useForm();

  const openEditConsultation = (record: any) => {
    if (!record) return;
    editConsultationForm.resetFields();
    let dateStr = '';
    if (record.date) {
      dateStr = typeof record.date === 'string' ? record.date.split('T')[0] : dayjs(record.date).format('YYYY-MM-DD');
    } else {
      dateStr = dayjs().format('YYYY-MM-DD');
    }
    editConsultationForm.setFieldsValue({
      date: dateStr,
      type: record.type || (record.recordType === 'talk' ? '面对面谈话' : '面谈'),
      duration: record.duration !== undefined && record.duration !== null ? record.duration : 45,
      count: record.count !== undefined && record.count !== null ? record.count : 1,
      topic: record.topic || '',
      content: record.content || '',
      behavior: record.behavior || '',
      assessment: record.assessment || '',
      intervention: record.intervention || '',
      suggestion: record.suggestion || '',
      teacherSuggestion: record.teacherSuggestion || '',
      parentSuggestion: record.parentSuggestion || '',
      crisisRisk: record.crisisRisk || '无',
      category: record.category || '日常常规',
      moodScore: record.moodScore !== undefined && record.moodScore !== null ? record.moodScore : 5,
      moodEmoji: record.moodEmoji || '🙂',
      recordType: record.recordType || 'counseling',
      isSharedWithHeadTeacher: Boolean(record.isSharedWithHeadTeacher),
      isSharedWithGradeManager: Boolean(record.isSharedWithGradeManager),
    });
    setEditModalVisible(true);
  };

  const handleEditSubmit = async (values: any) => {
    if (!selectedRecordForDetail?.id) return;
    setIsEditSubmitting(true);
    try {
      const payload = {
        date: values.date,
        type: values.type,
        duration: values.duration !== undefined && values.duration !== '' ? Number(values.duration) : null,
        count: values.count !== undefined && values.count !== '' ? Number(values.count) : null,
        topic: values.topic,
        content: values.content,
        behavior: values.behavior || null,
        assessment: values.assessment || null,
        intervention: values.intervention || null,
        suggestion: values.suggestion || null,
        teacherSuggestion: values.teacherSuggestion || null,
        parentSuggestion: values.parentSuggestion || null,
        crisisRisk: values.crisisRisk || null,
        recordType: values.recordType || selectedRecordForDetail.recordType || 'counseling',
        category: values.category || selectedRecordForDetail.category || null,
        moodScore: values.moodScore !== undefined && values.moodScore !== '' ? Number(values.moodScore) : null,
        moodEmoji: values.moodEmoji || selectedRecordForDetail.moodEmoji || null,
        isSharedWithHeadTeacher: Boolean(values.isSharedWithHeadTeacher),
        isSharedWithGradeManager: Boolean(values.isSharedWithGradeManager),
      };

      const res = await axiosInstance.put(`/consultations/${selectedRecordForDetail.id}`, payload);
      message.success('咨询记录修改成功');
      setSelectedRecordForDetail(res.data);
      setEditModalVisible(false);
      loadData();
    } catch (err: any) {
      console.error('Failed to update consultation:', err);
      message.error(err?.response?.data?.error || '修改失败，请重试');
    } finally {
      setIsEditSubmitting(false);
    }
  };

  const userGrades: string[] = user?.assignedGrades || (user?.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []);
  const isPsych = user?.role === 'psychology_teacher';
  const isAdmin = isFullBusinessRoleUI(user?.role);
  const showPsychMode = isPsych || isAdmin;
  const showTalkMode = !isPsych || isAdmin;

  const loadData = () => {
    setLoading(true);
    Promise.all([
      axiosInstance.get('/structure'),
      axiosInstance.get('/grades').catch(() => ({ data: [] })),
      axiosInstance.get('/students').catch(() => ({ data: [] })),
      axiosInstance.get('/consultations').catch(() => ({ data: [] }))
    ]).then(([structRes, gradesRes, studentsRes, consultRes]) => {
      const structData = Array.isArray(structRes.data) ? structRes.data : [];
      setStructure(structData);
      setGradesList(Array.isArray(gradesRes.data) ? gradesRes.data : []);
      setStudentsList(Array.isArray(studentsRes.data) ? studentsRes.data : []);
      setAllConsultations(Array.isArray(consultRes.data) ? consultRes.data : []);
      
      let availableGrades = structData;
      if (isPsych && userGrades.length > 0) {
        availableGrades = structData.filter((g: any) => userGrades.some((ug: string) => g.grade?.includes(ug) || ug.includes(g.grade)));
      }
      
      if (availableGrades.length > 0) {
        setActiveGrade(prev => {
          if (prev && availableGrades.some((g: any) => g.grade === prev)) return prev;
          return availableGrades[0].grade;
        });
      } else if (userGrades.length > 0) {
        setActiveGrade(userGrades[0]);
      }
      setLoading(false);
    }).catch(err => {
      console.error('Failed to load consultation archive data:', err);
      setLoading(false);
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const baseStructure = (isPsych && userGrades.length > 0)
    ? structure.filter((g: any) => userGrades.some((ug: string) => g.grade?.includes(ug) || ug.includes(g.grade)))
    : structure;

  const availableGradeOptions = baseStructure.map((g: any) => g.grade);
  if (availableGradeOptions.length === 0 && userGrades.length > 0) {
    userGrades.forEach(ug => {
      if (!availableGradeOptions.includes(ug)) availableGradeOptions.push(ug);
    });
  }

  // Active grade classes
  const currentGradeStruct = baseStructure.find((g: any) => g.grade === activeGrade) || 
    (baseStructure.length > 0 ? baseStructure[0] : null);
  const classesInCurrentGrade: any[] = currentGradeStruct?.classes || [];

  // Filter consultations & students for active grade
  const currentGradeConsultations = allConsultations.filter((c: any) => {
    const cg = c.grade?.name || c.grade || c.student?.grade;
    if (!activeGrade) return true;
    return cg === activeGrade || (cg && activeGrade && (cg.includes(activeGrade) || activeGrade.includes(cg)));
  });

  const currentGradeStudents = studentsList.filter((s: any) => {
    if (!activeGrade) return true;
    return s.grade === activeGrade || (s.grade && activeGrade && (s.grade.includes(activeGrade) || activeGrade.includes(s.grade)));
  });

  // Calculate Metrics
  const totalConsultationsCount = currentGradeConsultations.length;
  
  const now = new Date();
  const currentMonthRecords = currentGradeConsultations.filter((c: any) => {
    const d = new Date(c.date || c.createdAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  
  const uniqueStudentsTalked = new Set(
    currentGradeConsultations.map((c: any) => c.studentId || c.student?.id || c.name).filter(Boolean)
  ).size;
  
  const coverageRate = currentGradeStudents.length > 0
    ? Math.min(100, Math.round((uniqueStudentsTalked / currentGradeStudents.length) * 100))
    : 0;

  const warningStudentsCount = currentGradeStudents.filter((s: any) => (s.warningLevel || 0) > 0).length;

  // Recent records across current grade (or all user's consultations)
  const recentRecords = [...currentGradeConsultations]
    .sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime())
    .slice(0, 6);

  const columns = [
    { title: '年级/班级', key: 'gradeClass', width: 120, render: (r: any) => {
        const gradeName = r.grade?.name || r.gradeName || r.student?.grade || r.grade || '-';
        const clsName = r.student?.class || r.class || '-';
        return (
          <div className="flex items-center gap-1.5">
            <Tag color="cyan" className="font-semibold text-xs m-0">{gradeName}</Tag>
            <span className="text-xs text-gray-500 font-medium">{clsName}</span>
          </div>
        );
    }},
    { title: '学生姓名', dataIndex: ['student', 'name'], key: 'studentName', render(v:any, r:any) {
        const name = v || r.name;
        const warning = r.student?.warningLevel || 0;
        return (
          <div className="font-semibold text-gray-800 flex items-center gap-1.5">
            {name}
            {warning > 0 && (
              <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-red-100 text-red-600">
                L{warning}
              </span>
            )}
          </div>
        );
    } },
    { title: '记录类型', key: 'type', render: (r: any) => {
        if (r.recordType === 'talk') {
            if (r.category === '违章违纪' || r.category === '心理关爱') {
                return (
                   <span 
                      onClick={(e) => { e.stopPropagation(); setSelectedRecordForDetail(r); setDetailModalVisible(true); }}
                      className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold leading-none bg-red-50 text-red-600 border border-red-100 shadow-sm cursor-pointer hover:scale-105 transition-all select-none"
                   >
                       <span className="mr-1">{r.moodEmoji || '💬'}</span> {r.category}
                   </span>
                );
            }
            const colors:any = {'学习成绩':'orange', '日常常规':'green'};
            const col = colors[r.category] || 'green';
            return (
               <Tag 
                  color={col} 
                  icon={<span>{r.moodEmoji || '💬'}</span>} 
                  onClick={(e) => { e.stopPropagation(); setSelectedRecordForDetail(r); setDetailModalVisible(true); }}
                  className="px-2 py-0.5 rounded-md font-medium border-transparent cursor-pointer hover:opacity-85 transition-all select-none"
               >
                  {r.category || '谈心谈话'}
               </Tag>
            );
        }
        return (
           <span 
              onClick={(e) => { e.stopPropagation(); setSelectedRecordForDetail(r); setDetailModalVisible(true); }}
              className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold leading-none bg-indigo-50 text-indigo-600 border border-indigo-100 cursor-pointer hover:scale-105 transition-all select-none"
           >
              心理咨询 · {r.type || '面谈'}
           </span>
        );
    }},
    { title: '核心议题', dataIndex: 'topic', key: 'topic', render: (v:string) => (
      <span className="text-gray-600 truncate max-w-[180px] inline-block font-medium text-xs" title={v}>
        {v || '-'}
      </span>
    )},
    { title: '时间', dataIndex: 'date', key: 'date', render: (d: string) => (
      <span className="font-mono text-gray-500 text-xs">
        {d ? new Date(d).toLocaleDateString() : '-'}
      </span>
    )},
    { title: '操作', key: 'action', render: (r:any) => (
         <Button 
            size="small" 
            type="text" 
            className="text-indigo-600 font-semibold bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer" 
            onClick={(e)=>{
               e.stopPropagation();
               setSelectedRecordForDetail(r);
               setDetailModalVisible(true);
            }}
         >
            查阅
         </Button>
    )}
  ];

  const handleCreate = async (values: any) => {
    try {
      let resolvedGradeName = values.grade || '';
      let resolvedGradeId = values.gradeId ? Number(values.gradeId) : undefined;
      if (resolvedGradeId && (!resolvedGradeName || resolvedGradeName === '') && gradesList.length > 0) {
        const found = gradesList.find((g: any) => g.id === resolvedGradeId);
        if (found) resolvedGradeName = found.name;
      }
      if (resolvedGradeName && !resolvedGradeId && gradesList.length > 0) {
        const found = gradesList.find((g: any) => g.name === resolvedGradeName);
        if (found) resolvedGradeId = found.id;
      }

      await axiosInstance.post('/consultations', {
        ...values,
        gradeId: resolvedGradeId,
        grade: resolvedGradeName
      });
      message.success('记录添加成功');
      setCreateModalVisible(false);
      setIsTalkModalOpen(false);
      setTalkRecordVisible(false);
      
      loadData();
    } catch(err: any) {
      console.error(err);
      message.error(err?.response?.data?.error || '保存失败');
      throw err;
    }
  };

  const openTalkRecord = (grade:string = '', className:string = '', studentName: string = '') => {
      const gName = grade || activeGrade || '';
      let gradeId: number | undefined = undefined;
      if (gName && gradesList.length > 0) {
        const found = gradesList.find((g: any) => g.name === gName);
        if (found) gradeId = found.id;
      }
      setSelectedContext({ grade: gName, gradeId, className: className || '', studentName: studentName || '' });
      setIsTalkModalOpen(true);
      setTalkRecordVisible(true);
  };

  const openCounselingRecord = (grade:string = '', className:string = '') => {
      const gName = grade || activeGrade || '';
      let gradeId: number | undefined = undefined;
      if (gName && gradesList.length > 0) {
        const found = gradesList.find((g: any) => g.name === gName);
        if (found) gradeId = found.id;
      }
      setSelectedContext({ grade: gName, gradeId, className: className || '', studentName: '' });
      counselingForm.resetFields();
      counselingForm.setFieldsValue({
         grade: gName,
         gradeId,
         class: className,
         date: new Date().toISOString().split('T')[0],
         type: '面谈',
         duration: 45,
         count: 1,
         isSharedWithHeadTeacher: false,
         isSharedWithGradeManager: false
      });
      setCreateModalVisible(true);
  };

  // Selected Class Records for Drawer
  const selectedClassRecords = selectedClassForDrawer ? allConsultations.filter((c: any) => {
    const cg = c.grade?.name || c.grade || c.student?.grade;
    const cc = c.student?.class || c.class;
    const matchGrade = !selectedClassForDrawer.grade || cg === selectedClassForDrawer.grade || (cg && selectedClassForDrawer.grade && (cg.includes(selectedClassForDrawer.grade) || selectedClassForDrawer.grade.includes(cg)));
    const matchClass = cc === selectedClassForDrawer.className;
    return matchGrade && matchClass;
  }).filter((c: any) => {
    if (!classDrawerSearch.trim()) return true;
    const s = classDrawerSearch.trim().toLowerCase();
    const stName = (c.student?.name || c.name || '').toLowerCase();
    const topic = (c.topic || '').toLowerCase();
    return stName.includes(s) || topic.includes(s);
  }) : [];

  const selectedClassStudents = selectedClassForDrawer ? studentsList.filter((s: any) => {
    const matchGrade = !selectedClassForDrawer.grade || s.grade === selectedClassForDrawer.grade || (s.grade && selectedClassForDrawer.grade && (s.grade.includes(selectedClassForDrawer.grade) || selectedClassForDrawer.grade.includes(s.grade)));
    return matchGrade && s.class === selectedClassForDrawer.className;
  }) : [];

  const selectedClassWarningCount = selectedClassStudents.filter((s: any) => (s.warningLevel || 0) > 0).length;

  const pageTitle = isAdmin ? '咨询与谈心档案管理' : isPsych ? '心理咨询与谈心工作台' : '谈心谈话管理工作台';
  const pageDesc = isPsych 
    ? (userGrades.length > 0 ? `专职心理老师视角 · 负责年级 [${userGrades.join('、')}] · 全覆盖学生心理健康支持` : '专职心理老师视角 · 全校咨询与谈心支持')
    : (isAdmin ? '全校咨询与谈心档案总览 · 协同关爱支持网络' : '班级学生谈心与关爱记录管理');

  return (
    <div className="p-4 sm:p-6 md:p-8 bg-[#0A0D14] text-slate-100 min-h-screen" style={{ fontFamily: 'PingFang SC, HarmonyOS Sans, ui-sans-serif, system-ui, sans-serif' }}>
      <div className="max-w-7xl mx-auto space-y-6">
         
         {/* Top Header Section */}
         <div className="bg-white/[0.03] rounded-2xl p-6 border border-white/10 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
             <div className="flex items-center gap-4">
                <div className="w-13 h-13 bg-cyan-500/10 text-cyan-400 rounded-2xl flex items-center justify-center shrink-0 border border-cyan-500/20 shadow-sm">
                    <BrainCircuit size={28} strokeWidth={1.75} />
                </div>
                <div>
                   <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-2xl font-bold text-white tracking-tight">{pageTitle}</h1>
                      {isPsych && (
                        <span className="bg-indigo-100/80 text-indigo-700 text-xs font-bold px-2.5 py-0.5 rounded-full border border-indigo-200/60">
                          心理专职工作台
                        </span>
                      )}
                   </div>
                   <p className="text-slate-400 mt-1 text-xs sm:text-sm font-medium">{pageDesc}</p>
                </div>
             </div>
             
             <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-start md:justify-end">
                 {showTalkMode && (
                     <Button 
                        onClick={() => openTalkRecord(activeGrade, '')} 
                        size="large" 
                        className="bg-emerald-600 hover:bg-emerald-700 text-white border-none rounded-xl px-5 font-bold shadow-sm hover:shadow transition-all h-10 flex items-center gap-2 cursor-pointer text-sm" 
                     >
                        <PlusOutlined /> 录入谈心谈话
                     </Button>
                 )}
                 {showPsychMode && (
                     <Button 
                        onClick={() => openCounselingRecord(activeGrade, '')} 
                        type="primary" 
                        size="large" 
                        className="bg-indigo-600 hover:bg-indigo-700 border-none rounded-xl px-5 font-bold shadow-sm hover:shadow transition-all h-10 flex items-center gap-2 cursor-pointer text-sm" 
                     >
                        <MessageOutlined /> 新增心理咨询
                     </Button>
                 )}
             </div>
         </div>

         {/* Grade Switcher & Metric Indicator Bar */}
         <div className="space-y-4">
            {/* Grade Switcher / Lock Banner */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white/[0.03] px-5 py-3.5 rounded-2xl border border-white/10 shadow-sm">
               <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider">
                     <Layers size={15} className="text-indigo-500" />
                     <span>当前年级档案:</span>
                  </div>
                  
                  {/* If user is psych with 1 grade, show fixed badge */}
                  {isPsych && userGrades.length === 1 ? (
                     <div className="flex items-center gap-2">
                        <span className="bg-indigo-600 text-white px-3.5 py-1 rounded-xl text-sm font-bold shadow-sm">
                           {userGrades[0]}
                        </span>
                        <span className="text-xs text-slate-400 font-medium">(您当前负责该年级心理工作)</span>
                     </div>
                  ) : availableGradeOptions.length > 0 ? (
                     <Segmented
                        options={availableGradeOptions.map(g => ({
                           label: <span className="font-bold px-2 py-0.5">{g}</span>,
                           value: g
                        }))}
                        value={activeGrade}
                        onChange={(val: any) => setActiveGrade(val)}
                        className="bg-white/5 p-1 rounded-xl font-medium text-slate-200"
                     />
                  ) : (
                     <span className="text-sm font-semibold text-slate-600">{activeGrade || '全部年级'}</span>
                  )}
               </div>

               <div className="text-xs text-slate-400 font-medium flex items-center gap-2 self-end sm:self-auto">
                  <span>共 <b className="text-white font-bold">{classesInCurrentGrade.length}</b> 个行政班级</span>
                  <span>·</span>
                  <span><b className="text-white font-bold">{currentGradeStudents.length}</b> 名在册学生</span>
               </div>
            </div>

            {/* 3 Minimal Data Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
               {loading ? (
                  <>
                     <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm"><Skeleton active paragraph={{ rows: 1 }} /></div>
                     <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm"><Skeleton active paragraph={{ rows: 1 }} /></div>
                     <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm"><Skeleton active paragraph={{ rows: 1 }} /></div>
                  </>
               ) : (
                  <>
                     <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}} className="bg-white/[0.03] rounded-2xl p-5 border border-white/10 shadow-sm flex items-center justify-between relative overflow-hidden group hover:border-cyan-500/40 transition-all">
                        <div className="space-y-1">
                           <div className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                              <FolderOpen size={14} className="text-indigo-500" />
                              <span>{activeGrade ? `${activeGrade} · ` : ''}谈心总次数</span>
                           </div>
                           <div className="flex items-baseline gap-2">
                              <span className="text-3xl font-bold text-white font-mono tracking-tight">{totalConsultationsCount}</span>
                              <span className="text-xs text-slate-400 font-medium">次累计归档</span>
                           </div>
                           <div className="text-[11px] text-slate-500 font-medium pt-0.5">
                              包含多功能谈话与心理咨询
                           </div>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20">
                           <MessageCircle size={22} strokeWidth={1.75} />
                        </div>
                     </motion.div>

                     <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}} transition={{delay: 0.05}} className="bg-white/[0.03] rounded-2xl p-5 border border-white/10 shadow-sm flex items-center justify-between relative overflow-hidden group hover:border-emerald-500/40 transition-all">
                        <div className="space-y-1">
                           <div className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                              <Activity size={14} className="text-emerald-500" />
                              <span>本月活跃覆盖</span>
                           </div>
                           <div className="flex items-baseline gap-2">
                              <span className="text-3xl font-bold text-emerald-600 font-mono tracking-tight">{currentMonthRecords.length}</span>
                              <span className="text-xs text-slate-400 font-medium">次 / 覆盖率 {coverageRate}%</span>
                           </div>
                           <div className="text-[11px] text-slate-500 font-medium pt-0.5">
                              已覆盖 {uniqueStudentsTalked} 位学生
                           </div>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/20">
                           <TrendingUp size={22} strokeWidth={1.75} />
                        </div>
                     </motion.div>

                     <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}} transition={{delay: 0.1}} className="bg-white/[0.03] rounded-2xl p-5 border border-white/10 shadow-sm flex items-center justify-between relative overflow-hidden group hover:border-amber-500/40 transition-all">
                        <div className="space-y-1">
                           <div className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                              <ShieldAlert size={14} className="text-amber-500" />
                              <span>需跟进预警人数</span>
                           </div>
                           <div className="flex items-baseline gap-2">
                              <span className={`text-3xl font-bold font-mono tracking-tight ${warningStudentsCount > 0 ? 'text-amber-600' : 'text-slate-800'}`}>
                                 {warningStudentsCount}
                              </span>
                              <span className="text-xs text-slate-400 font-medium">人需要关注</span>
                           </div>
                           <div className="text-[11px] text-slate-500 font-medium pt-0.5">
                              {warningStudentsCount > 0 ? '⚠️ 包含各级心理预警学生' : '✅ 当前年级无预警学生'}
                           </div>
                        </div>
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${warningStudentsCount > 0 ? 'bg-amber-50 text-amber-600 border-amber-100/60' : 'bg-slate-50 text-slate-500 border-slate-100'}`}>
                           <ShieldAlert size={22} strokeWidth={1.75} />
                        </div>
                     </motion.div>
                  </>
               )}
            </div>
         </div>

         {/* 70/30 Workbench Layout */}
         <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Left 70% (8 cols) - Bento Class Matrix */}
            <div className="lg:col-span-8 space-y-4">
               <div className="bg-white/[0.03] rounded-2xl p-6 border border-white/10 shadow-sm space-y-5">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-2 border-b border-slate-100">
                     <div>
                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                           <LayoutGrid size={18} className="text-indigo-600" />
                           <span>【{activeGrade || '当前年级'}】班级档案矩阵</span>
                           <span className="text-xs font-semibold px-2 py-0.5 bg-white/10 text-slate-300 rounded-full">
                              {classesInCurrentGrade.length} 班级
                           </span>
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">
                           点击任意班级卡片，可快速展开该班所有学生的谈心记录与危机预警详情
                        </p>
                     </div>

                     <div className="flex items-center gap-2">
                        <Button 
                           size="small" 
                           onClick={() => openTalkRecord(activeGrade, '')}
                           className="rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-none"
                        >
                           + 快速录入
                        </Button>
                     </div>
                  </div>

                  {loading ? (
                     <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                        {[1,2,3,4,5,6,7,8].map(i => (
                           <div key={i} className="bg-slate-50/70 rounded-2xl p-4 border border-slate-100">
                              <Skeleton active paragraph={{ rows: 2 }} />
                           </div>
                        ))}
                     </div>
                  ) : classesInCurrentGrade.length === 0 ? (
                     <div className="py-12 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                        <Empty description={<span className="text-slate-400 text-sm">该年级下暂未设置班级架构</span>} />
                     </div>
                  ) : (
                     <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                        {classesInCurrentGrade.map((cls: any) => {
                           const clsConsultations = currentGradeConsultations.filter((c: any) => {
                              const cc = c.student?.class || c.class;
                              return cc === cls.name;
                           });
                           
                           const clsStudents = currentGradeStudents.filter((s: any) => s.class === cls.name);
                           const clsWarningCount = clsStudents.filter((s: any) => (s.warningLevel || 0) > 0).length;

                           return (
                              <motion.div
                                 key={cls.name}
                                 whileHover={{ y: -3, scale: 1.01 }}
                                 whileTap={{ scale: 0.99 }}
                                 onClick={() => setSelectedClassForDrawer({ grade: activeGrade, className: cls.name })}
                                 className="bg-white/[0.03] rounded-2xl p-4 border border-white/10 shadow-sm hover:border-cyan-500/40 transition-all cursor-pointer flex flex-col justify-between group min-h-[145px] relative overflow-hidden"
                              >
                                 {/* Accent top line */}
                                 <div className={`absolute top-0 left-0 right-0 h-1 ${clsWarningCount > 0 ? 'bg-amber-400' : 'bg-indigo-500'}`} />

                                 <div>
                                    <div className="flex items-center justify-between mb-2">
                                       <span className="font-bold text-white text-base group-hover:text-cyan-300 transition-colors">
                                          {cls.name}
                                       </span>
                                       <div className="w-6 h-6 rounded-lg bg-slate-50 group-hover:bg-indigo-50 text-slate-400 group-hover:text-indigo-600 flex items-center justify-center transition-colors">
                                          <Users size={13} />
                                       </div>
                                    </div>

                                    <div className="space-y-1.5 mt-2">
                                       <div className="flex items-center justify-between text-xs text-slate-500">
                                          <span>已谈心记录</span>
                                          <span className="font-bold text-slate-700 font-mono">
                                             {clsConsultations.length} 次
                                          </span>
                                       </div>

                                       <div className="flex items-center justify-between text-xs text-slate-500">
                                          <span>班级人数</span>
                                          <span className="text-slate-600 font-medium">
                                             {clsStudents.length} 人
                                          </span>
                                       </div>
                                    </div>
                                 </div>

                                 <div className="pt-3 mt-3 border-t border-slate-100/80 flex items-center justify-between">
                                    {clsWarningCount > 0 ? (
                                       <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/80">
                                          <ShieldAlert size={11} className="text-amber-600" /> {clsWarningCount} 人预警
                                       </span>
                                    ) : (
                                       <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                                          <CheckCircleFilled className="text-[10px] text-emerald-500" /> 状态平稳
                                       </span>
                                    )}

                                    <span className="text-[11px] font-bold text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                                       查看 &rarr;
                                    </span>
                                 </div>
                              </motion.div>
                           );
                        })}
                     </div>
                  )}
               </div>
            </div>

            {/* Right 30% (4 cols) - Recent Timeline & Follow-up */}
            <div className="lg:col-span-4 space-y-4">
               <div className="bg-white/[0.03] rounded-2xl p-6 border border-white/10 shadow-sm space-y-5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                     <h2 className="text-base font-bold text-white flex items-center gap-2">
                        <Activity size={17} className="text-emerald-500" />
                        <span>近期谈心动态与待跟进</span>
                     </h2>
                     <span className="text-xs font-semibold px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full">
                        最新 {recentRecords.length} 笔
                     </span>
                  </div>

                  {loading ? (
                     <div className="space-y-4">
                        <Skeleton active paragraph={{ rows: 2 }} />
                        <Skeleton active paragraph={{ rows: 2 }} />
                     </div>
                  ) : recentRecords.length === 0 ? (
                     <div className="py-10 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                        <Empty description={<span className="text-slate-400 text-xs">暂无近期谈心动态</span>} />
                     </div>
                  ) : (
                     <div className="space-y-3">
                        {recentRecords.map((r: any) => {
                           const studentName = r.student?.name || r.name || '学生';
                           const clsName = r.student?.class || r.class || '';
                           const isTalk = r.recordType === 'talk';
                           const dateStr = r.date ? new Date(r.date).toLocaleDateString() : '';

                           return (
                              <div
                                 key={r.id}
                                 onClick={() => {
                                    setSelectedRecordForDetail(r);
                                    setDetailModalVisible(true);
                                 }}
                                 className="p-3.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-cyan-500/40 hover:shadow-sm transition-all cursor-pointer space-y-2 group"
                              >
                                 <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                       <span className="text-lg leading-none">
                                          {r.moodEmoji || (isTalk ? '💬' : '🧠')}
                                       </span>
                                       <div>
                                          <div className="font-bold text-white text-xs sm:text-sm group-hover:text-cyan-300 transition-colors">
                                             {studentName}
                                             {clsName && <span className="text-xs text-slate-400 font-normal ml-1">({clsName})</span>}
                                          </div>
                                       </div>
                                    </div>

                                    <Tag color={isTalk ? (r.category === '心理关爱' ? 'error' : 'green') : 'indigo'} className="text-[10px] px-1.5 py-0 m-0 rounded-md font-bold">
                                       {r.category || (isTalk ? '谈心谈话' : `咨询 · ${r.type || '面谈'}`)}
                                    </Tag>
                                 </div>

                                 {r.topic && (
                                    <div className="text-xs text-slate-600 line-clamp-1 font-medium bg-white/80 px-2 py-1 rounded border border-slate-100/60">
                                       {r.topic}
                                    </div>
                                 )}

                                 <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                                    <span className="font-mono">{dateStr}</span>
                                    <span className="text-indigo-600 font-semibold group-hover:underline">
                                       查阅详情 &rarr;
                                    </span>
                                 </div>
                              </div>
                           );
                        })}
                     </div>
                  )}
               </div>
            </div>
         </div>

         {/* Class Records Details Drawer */}
         <Drawer
            open={!!selectedClassForDrawer}
            onClose={() => {
               setSelectedClassForDrawer(null);
               setClassDrawerSearch('');
            }}
            width={780}
            title={
               <div className="flex items-center justify-between w-full pr-4">
                  <div className="flex items-center gap-2">
                     <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                     <span className="font-bold text-lg text-slate-800">
                        {selectedClassForDrawer?.grade} · {selectedClassForDrawer?.className} 谈心与咨询档案
                     </span>
                  </div>
                  <div className="flex items-center gap-2">
                     {showTalkMode && (
                        <Button 
                           size="small"
                           onClick={() => openTalkRecord(selectedClassForDrawer?.grade, selectedClassForDrawer?.className)}
                           className="bg-emerald-600 text-white rounded-lg font-bold border-none"
                        >
                           + 录入谈心
                        </Button>
                     )}
                     {showPsychMode && (
                        <Button 
                           size="small"
                           type="primary"
                           onClick={() => openCounselingRecord(selectedClassForDrawer?.grade, selectedClassForDrawer?.className)}
                           className="bg-indigo-600 rounded-lg font-bold"
                        >
                           + 心理咨询
                        </Button>
                     )}
                  </div>
               </div>
            }
         >
            {selectedClassForDrawer && (
               <div className="space-y-5">
                  {/* Class mini dashboard */}
                  <div className="grid grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                     <div>
                        <span className="text-xs text-slate-400 block font-medium">班级在册人数</span>
                        <span className="text-xl font-bold text-slate-800 font-mono">{selectedClassStudents.length} 人</span>
                     </div>
                     <div>
                        <span className="text-xs text-slate-400 block font-medium">累计归档记录</span>
                        <span className="text-xl font-bold text-indigo-600 font-mono">{selectedClassRecords.length} 次</span>
                     </div>
                     <div>
                        <span className="text-xs text-slate-400 block font-medium">心理预警学生</span>
                        <span className={`text-xl font-bold font-mono ${selectedClassWarningCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                           {selectedClassWarningCount} 人
                        </span>
                     </div>
                  </div>

                  {/* Search bar */}
                  <div className="flex items-center gap-3">
                     <Input 
                        placeholder="按学生姓名、核心议题搜索记录..." 
                        value={classDrawerSearch}
                        onChange={e => setClassDrawerSearch(e.target.value)}
                        allowClear
                        prefix={<SearchOutlined className="text-slate-400" />}
                        className="rounded-xl h-10"
                     />
                  </div>

                  {/* Table */}
                  <Table 
                     columns={columns} 
                     dataSource={selectedClassRecords} 
                     rowKey="id" 
                     pagination={{ pageSize: 8, showTotal: (total) => `共 ${total} 条记录` }} 
                     size="small"
                     onRow={(record) => ({
                       onClick: () => {
                         setSelectedRecordForDetail(record);
                         setDetailModalVisible(true);
                       },
                       className: "cursor-pointer hover:bg-indigo-50/40 transition-colors"
                     })}
                  />
               </div>
            )}
         </Drawer>

         <TalkRecordModal 
             isOpen={isTalkModalOpen || talkRecordVisible}
             visible={isTalkModalOpen || talkRecordVisible} 
             onClose={() => {
                setIsTalkModalOpen(false);
                setTalkRecordVisible(false);
             }} 
             onSuccess={() => {
                setIsTalkModalOpen(false);
                setTalkRecordVisible(false);
                loadData();
             }}
             onSubmit={handleCreate}
             grade={selectedContext.grade}
             className={selectedContext.className}
             defaultName={selectedContext.studentName}
             studentsList={studentsList}
             gradesList={gradesList}
         />

         {/* Counseling form for psych teacher */}
         <Modal open={createModalVisible} onCancel={() => setCreateModalVisible(false)} title={<span className="font-bold text-lg">新增心理辅导咨访档案</span>} footer={null} destroyOnHidden width={700}>
            <Form form={counselingForm} layout="vertical" onFinish={handleCreate} className="mt-4 pb-4">
               <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Form.Item 
                      name="grade" 
                      label={<span className="font-semibold text-gray-700">所属年级</span>} 
                      rules={[{required: true, message: '请输入或选择年级'}]}
                   >
                      <AutoComplete
                         placeholder="输入或选择年级"
                         options={(gradesList || []).map((g: any) => ({
                            value: g.name,
                            label: g.name,
                            id: g.id
                         }))}
                         onSelect={(val: string, option: any) => {
                            counselingForm.setFieldsValue({
                               grade: val,
                               gradeId: option?.id
                            });
                         }}
                         onChange={(val: string) => {
                            const matched = (gradesList || []).find((g: any) => g.name === val);
                            counselingForm.setFieldsValue({
                               grade: val,
                               gradeId: matched ? matched.id : undefined
                            });
                         }}
                         filterOption={(inputValue, option) =>
                            (option?.label as string || "").toUpperCase().indexOf(inputValue.toUpperCase()) !== -1
                         }
                      >
                         <Input placeholder="如: 26级、高一" className="rounded-xl h-11 bg-gray-50 focus:bg-white text-base" />
                      </AutoComplete>
                   </Form.Item>
                   <Form.Item name="gradeId" hidden><Input /></Form.Item>

                  <Form.Item name="class" label={<span className="font-semibold text-gray-700">班级</span>} rules={[{required: true, message: '请输入班级'}]}>
                     <Input 
                        placeholder="如: 2301班" 
                        className="rounded-xl h-11 bg-gray-50 focus:bg-white"
                        onChange={(e) => {
                           const val = e.target.value;
                           if (val && gradesList.length > 0 && !counselingForm.getFieldValue('gradeId')) {
                              const matched = gradesList.find((g: any) => val.includes(g.name) || val.startsWith(g.name.replace('级', '')));
                              if (matched) {
                                 counselingForm.setFieldsValue({ gradeId: matched.id, grade: matched.name });
                              }
                           }
                        }}
                     />
                  </Form.Item>

                  <Form.Item name="name" label={<span className="font-semibold text-gray-700">学生姓名</span>} rules={[{required: true, message: '请输入姓名'}]}>
                     <AutoComplete
                        placeholder="输入姓名或快速选择"
                        options={(studentsList || []).map((s: any) => ({
                           value: s.name,
                           label: `${s.name} (${s.grade || ''} ${s.class || ''})`,
                           student: s
                        }))}
                        onSelect={(val: string, option: any) => {
                           if (option?.student) {
                              const st = option.student;
                              counselingForm.setFieldsValue({
                                 name: st.name,
                                 class: st.class,
                                 grade: st.grade
                              });
                              const matched = gradesList.find((g: any) => g.name === st.grade || g.id === st.gradeId);
                              if (matched) {
                                 counselingForm.setFieldsValue({ gradeId: matched.id, grade: matched.name });
                              }
                           }
                        }}
                        filterOption={(inputValue, option) =>
                           (option?.label as string || '').toUpperCase().indexOf(inputValue.toUpperCase()) !== -1
                        }
                     >
                        <Input placeholder="输入学生姓名" className="rounded-xl h-11 bg-gray-50 focus:bg-white" />
                     </AutoComplete>
                  </Form.Item>
               </div>

               <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-2">
                  <Form.Item name="date" label={<span className="font-semibold text-gray-700">辅导日期</span>} rules={[{required: true}]}>
                     <Input type="date" className="h-11 rounded-xl bg-gray-50 focus:bg-white" />
                  </Form.Item>
                  <Form.Item name="type" label={<span className="font-semibold text-gray-700">辅导形式</span>} rules={[{required: true}]} initialValue="面谈">
                     <Select className="h-11"><Option value="面谈">面谈</Option><Option value="电话">电话</Option><Option value="网络">网络</Option><Option value="其他">其他</Option></Select>
                  </Form.Item>
                  <Form.Item name="duration" label={<span className="font-semibold text-gray-700">辅导时长(分钟)</span>}>
                     <Input type="number" className="rounded-xl h-11 bg-gray-50 focus:bg-white" placeholder="45" />
                  </Form.Item>
                  <Form.Item name="count" label={<span className="font-semibold text-gray-700">第几次辅导</span>}>
                     <Input type="number" className="rounded-xl h-11 bg-gray-50 focus:bg-white" placeholder="1" />
                  </Form.Item>
               </div>
               
               <Form.Item name="topic" label={<span className="font-semibold text-gray-700">主要议题/来访原因</span>} className="col-span-2" rules={[{required: true}]}>
               <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="核心干预问题" />
               </Form.Item>
               <Form.Item name="content" label={<span className="font-semibold text-gray-700">主要倾诉与交谈内容</span>} className="col-span-2" rules={[{required: true}]}>
               <Input.TextArea rows={3} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="学生反应与自述核心..." />
               </Form.Item>
               <Form.Item name="assessment" label={<span className="font-semibold text-gray-700">评估与分析</span>} className="col-span-2">
               <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="专业视角的评估分析"/>
               </Form.Item>
               <Form.Item name="intervention" label={<span className="font-semibold text-gray-700">干预方案与指导</span>} className="col-span-2">
               <Input.TextArea rows={3} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="实际操作与安抚策略..."/>
               </Form.Item>
               <Form.Item name="suggestion" label={<span className="font-semibold text-gray-700">后续跟踪计划</span>} className="col-span-2">
               <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" />
               </Form.Item>

               {/* Hidden field for grade name sync */}
               <Form.Item name="grade" hidden><Input /></Form.Item>

               {showPsychMode && (
                  <div className="col-span-2 bg-[#F8FAFC] rounded-2xl p-5 mb-6 border border-[#E2E8F0]">
                     <div className="font-bold text-slate-800 mb-3 flex items-center gap-2"><ShareAltOutlined className="text-indigo-500" /> 记录共享与协同授权</div>
                     <p className="text-xs text-slate-500 mb-4">心理档案原则上严格保密。如需班主任或年级组长协同关注，请主动开启以下脱敏查阅授权。</p>
                     <div className="flex gap-8">
                        <Form.Item name="isSharedWithHeadTeacher" valuePropName="checked" className="mb-0">
                           <Switch checkedChildren="已开放给班主任" unCheckedChildren="不对班主任开放" className="mr-2" />
                        </Form.Item>
                        <Form.Item name="isSharedWithGradeManager" valuePropName="checked" className="mb-0">
                           <Switch checkedChildren="已开放给年级组长" unCheckedChildren="不对年级组长开放" className="mr-2" />
                        </Form.Item>
                     </div>
                  </div>
               )}

               <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                  <Button onClick={() => setCreateModalVisible(false)} className="rounded-full h-11 px-8 font-semibold">取消</Button>
                  <Button type="primary" htmlType="submit" className="rounded-full bg-indigo-600 h-11 px-10 font-bold shadow-md hover:shadow-lg transition-all">保存并专业归档</Button>
               </div>
            </Form>
         </Modal>
      

          {/* Record Detail Modal */}
          <Modal 
             open={detailModalVisible} 
             onCancel={() => setDetailModalVisible(false)} 
             title={null}
             footer={null}
             width={720}
             destroyOnHidden
             className="record-detail-modal"
          >
             {selectedRecordForDetail && (
                <div className="py-2 space-y-5">
                   {/* Top Banner */}
                   <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-gray-100">
                      <div className="flex items-center gap-3">
                         <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shadow-sm ${selectedRecordForDetail.recordType === "talk" ? "bg-emerald-50 text-emerald-600" : "bg-indigo-50 text-indigo-600"}`}>
                            {selectedRecordForDetail.moodEmoji || (selectedRecordForDetail.recordType === "talk" ? "💬" : "🧠")}
                         </div>
                         <div>
                            <div className="flex items-center gap-2">
                               <h3 className="text-xl font-bold text-gray-800">
                                  {selectedRecordForDetail.student?.name || selectedRecordForDetail.name || "学生"} 的档案记录
                               </h3>
                               <Tag color={selectedRecordForDetail.recordType === "talk" ? "emerald" : "indigo"} className="rounded-full px-2.5 font-semibold">
                                  {selectedRecordForDetail.recordType === "talk" ? "多功能谈心谈话" : "专业心理咨询"}
                               </Tag>
                            </div>
                            <p className="text-xs text-gray-400 mt-0.5">
                               记录编号: #{selectedRecordForDetail.id} · 创建于 {new Date(selectedRecordForDetail.createdAt || selectedRecordForDetail.date).toLocaleString()}
                            </p>
                         </div>
                      </div>

                      <div className="flex items-center gap-2">
                         {selectedRecordForDetail.category && (
                            <span className="px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-xs font-bold">
                               {selectedRecordForDetail.category}
                            </span>
                         )}
                         {selectedRecordForDetail.moodScore !== undefined && selectedRecordForDetail.moodScore !== null && (
                            <span className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-bold">
                               情绪指数: {selectedRecordForDetail.moodScore}/10
                            </span>
                         )}
                      </div>
                   </div>

                   {/* Basic Info Bar */}
                   <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100 text-xs">
                      <div>
                         <span className="text-gray-400 block mb-1">所属年级/班级</span>
                         <span className="font-bold text-gray-700 text-sm">
                            {selectedRecordForDetail.grade?.name || selectedRecordForDetail.grade || selectedRecordForDetail.student?.grade || "-"} · {selectedRecordForDetail.student?.class || selectedRecordForDetail.class || "-"}
                         </span>
                      </div>
                      <div>
                         <span className="text-gray-400 block mb-1">谈话/辅导日期</span>
                         <span className="font-bold text-gray-700 text-sm">
                            {selectedRecordForDetail.date ? new Date(selectedRecordForDetail.date).toLocaleDateString() : "-"}
                         </span>
                      </div>
                      <div>
                         <span className="text-gray-400 block mb-1">形式与时长</span>
                         <span className="font-bold text-gray-700 text-sm">
                            {selectedRecordForDetail.type || "面对面谈话"} {selectedRecordForDetail.duration ? `(${selectedRecordForDetail.duration}分钟)` : ""}
                         </span>
                      </div>
                      <div>
                         <span className="text-gray-400 block mb-1">辅导轮次</span>
                         <span className="font-bold text-gray-700 text-sm">
                            第 {selectedRecordForDetail.count || 1} 次谈话
                         </span>
                      </div>
                   </div>

                   {/* Creator & Last Modified Info Bar */}
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100 text-xs">
                      <div>
                         <span className="text-gray-400 block mb-1">档案创建人</span>
                         <span className="font-bold text-gray-700 text-sm">
                            {selectedRecordForDetail.teacherName || (selectedRecordForDetail.teacherId === user?.id ? (user?.name || user?.username) : `教师 (ID:${selectedRecordForDetail.teacherId})`)}
                         </span>
                      </div>
                      <div>
                         <span className="text-gray-400 block mb-1">最后修改</span>
                         <span className="font-bold text-gray-700 text-sm">
                            {selectedRecordForDetail.lastModifiedById || selectedRecordForDetail.lastModifiedByName ? (
                               <span className="text-indigo-700 font-semibold">
                                  {new Date(selectedRecordForDetail.updatedAt).toLocaleString('zh-CN', { hour12: false })} · {selectedRecordForDetail.lastModifiedByName || `教师(ID:${selectedRecordForDetail.lastModifiedById})`}
                               </span>
                            ) : (
                               <span className="text-slate-400 font-normal">尚未修改</span>
                            )}
                         </span>
                      </div>
                   </div>

                   {/* Content Blocks */}
                   <div className="space-y-4">
                      {selectedRecordForDetail.topic && (
                         <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                            <div className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-1.5 flex items-center gap-1.5">
                               <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span> 核心议题 / 谈话主题
                            </div>
                            <div className="text-gray-800 font-semibold text-base">{selectedRecordForDetail.topic}</div>
                         </div>
                      )}

                      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                         <div className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-1.5 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> 谈话记录与主要倾诉内容
                         </div>
                         <div className="text-gray-700 whitespace-pre-wrap text-sm leading-relaxed bg-slate-50/50 p-3 rounded-xl">
                            {selectedRecordForDetail.content || "暂无详细记录内容"}
                         </div>
                      </div>

                      {selectedRecordForDetail.behavior && (
                         <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                            <div className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-1.5 flex items-center gap-1.5">
                               <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> 情绪状态与行为表现观察
                            </div>
                            <div className="text-gray-700 whitespace-pre-wrap text-sm leading-relaxed">
                               {selectedRecordForDetail.behavior}
                            </div>
                         </div>
                      )}

                      {selectedRecordForDetail.assessment && (
                         <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                            <div className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-1.5 flex items-center gap-1.5">
                               <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span> 专业评估与原因分析
                            </div>
                            <div className="text-gray-700 whitespace-pre-wrap text-sm leading-relaxed">
                               {selectedRecordForDetail.assessment}
                            </div>
                         </div>
                      )}

                      {selectedRecordForDetail.intervention && (
                         <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                            <div className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-1.5 flex items-center gap-1.5">
                               <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> 干预方案与指导措施
                            </div>
                            <div className="text-gray-700 whitespace-pre-wrap text-sm leading-relaxed">
                               {selectedRecordForDetail.intervention}
                            </div>
                         </div>
                      )}

                      {selectedRecordForDetail.suggestion && (
                         <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                            <div className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-1.5 flex items-center gap-1.5">
                               <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span> 后续跟踪与建议计划
                            </div>
                            <div className="text-gray-700 whitespace-pre-wrap text-sm leading-relaxed">
                               {selectedRecordForDetail.suggestion}
                            </div>
                         </div>
                      )}

                      {/* Sharing & Privacy Banner */}
                      <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/60 flex items-center justify-between text-xs text-gray-600">
                         <div className="flex items-center gap-2">
                            <span className="font-bold text-gray-700">协同授权状态:</span>
                            <span>{selectedRecordForDetail.isSharedWithHeadTeacher ? "✅ 已抄送班主任" : "🔒 未对班主任开放"}</span>
                            <span>·</span>
                            <span>{selectedRecordForDetail.isSharedWithGradeManager ? "✅ 已抄送年级组长" : "🔒 未对年级组长开放"}</span>
                         </div>
                         <span className="text-gray-400 font-mono">严格遵循保密规范</span>
                      </div>
                   </div>

                   {/* Footer */}
                   <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 pt-3 border-t border-gray-100">
                      <Button 
                         onClick={() => {
                            window.print();
                         }} 
                         icon={<FileTextOutlined />} 
                         className="rounded-full font-medium"
                      >
                         打印/导出本条记录
                      </Button>
                      <div className="flex items-center gap-2 justify-end">
                         {user?.role === 'psychology_teacher' && selectedRecordForDetail.teacherId === user.id && (
                            <Button 
                               type="default" 
                               icon={<EditOutlined />} 
                               onClick={() => openEditConsultation(selectedRecordForDetail)} 
                               className="rounded-full px-5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200 font-bold shadow-sm"
                            >
                               编辑咨询记录
                            </Button>
                         )}
                         <Button 
                            type="primary" 
                            onClick={() => setDetailModalVisible(false)} 
                            className="rounded-full px-8 bg-indigo-600 font-bold"
                         >
                            关闭
                         </Button>
                      </div>
                   </div>
                </div>
             )}
          </Modal>

          {/* Edit Consultation Modal */}
          <Modal 
             open={editModalVisible} 
             onCancel={() => setEditModalVisible(false)} 
             title={<span className="font-bold text-lg">编辑心理咨询/谈心记录</span>} 
             footer={null} 
             destroyOnHidden 
             width={720}
          >
             {selectedRecordForDetail && (
                <Form 
                   form={editConsultationForm} 
                   layout="vertical" 
                   onFinish={handleEditSubmit} 
                   className="mt-4 pb-2 space-y-4"
                >
                   {/* Read-only Student & Creator Info Box */}
                   <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                      <div className="flex items-center justify-between text-xs text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 font-medium">
                         <span>ℹ️ 学生身份及档案归属信息已被系统严格锁定，不可篡改；仅支持修改咨询与干预记录内容。</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                         <div>
                            <span className="text-gray-400 block mb-0.5">学生姓名 (只读)</span>
                            <span className="font-bold text-gray-800 text-sm">
                               {selectedRecordForDetail.student?.name || selectedRecordForDetail.name || '-'}
                            </span>
                         </div>
                         <div>
                            <span className="text-gray-400 block mb-0.5">所属年级/班级 (只读)</span>
                            <span className="font-bold text-gray-800 text-sm">
                               {selectedRecordForDetail.grade?.name || selectedRecordForDetail.grade || selectedRecordForDetail.student?.grade || '-'} · {selectedRecordForDetail.student?.class || selectedRecordForDetail.class || '-'}
                            </span>
                         </div>
                         <div>
                            <span className="text-gray-400 block mb-0.5">档案创建人 (只读)</span>
                            <span className="font-bold text-gray-800 text-sm">
                               {selectedRecordForDetail.teacherName || (selectedRecordForDetail.teacherId === user?.id ? (user?.name || user?.username) : `教师 (ID:${selectedRecordForDetail.teacherId})`)}
                            </span>
                         </div>
                      </div>
                   </div>

                   {/* Basic Session Config */}
                   <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <Form.Item name="date" label={<span className="font-semibold text-gray-700">谈话/辅导日期</span>} rules={[{required: true, message: '请选择日期'}]}>
                         <Input type="date" className="h-10 rounded-xl bg-gray-50 focus:bg-white" />
                      </Form.Item>
                      <Form.Item name="type" label={<span className="font-semibold text-gray-700">形式</span>} rules={[{required: true, message: '请选择形式'}]}>
                         <Select className="h-10">
                            <Option value="面谈">面谈</Option>
                            <Option value="面对面谈话">面对面谈话</Option>
                            <Option value="电话">电话</Option>
                            <Option value="网络">网络</Option>
                            <Option value="其他">其他</Option>
                         </Select>
                      </Form.Item>
                      <Form.Item name="duration" label={<span className="font-semibold text-gray-700">时长(分钟)</span>}>
                         <Input type="number" className="rounded-xl h-10 bg-gray-50 focus:bg-white" placeholder="45" />
                      </Form.Item>
                      <Form.Item name="count" label={<span className="font-semibold text-gray-700">第几次辅导</span>}>
                         <Input type="number" className="rounded-xl h-10 bg-gray-50 focus:bg-white" placeholder="1" />
                      </Form.Item>
                   </div>

                   {selectedRecordForDetail.recordType === 'talk' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                         <Form.Item name="category" label={<span className="font-semibold text-gray-700">谈话分类</span>}>
                            <Select className="h-10">
                               <Option value="日常常规">日常常规</Option>
                               <Option value="学习成绩">学习成绩</Option>
                               <Option value="违章违纪">违章违纪</Option>
                               <Option value="心理关爱">心理关爱</Option>
                            </Select>
                         </Form.Item>
                         <Form.Item name="moodScore" label={<span className="font-semibold text-gray-700">情绪指数 (1-10)</span>}>
                            <Input type="number" min={1} max={10} className="rounded-xl h-10 bg-gray-50 focus:bg-white" placeholder="5" />
                         </Form.Item>
                      </div>
                   )}

                   {/* Content Fields */}
                   <Form.Item name="topic" label={<span className="font-semibold text-gray-700">主要议题 / 来访原因</span>} rules={[{required: true, message: '请输入主要议题'}]}>
                      <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="核心干预问题..." />
                   </Form.Item>

                   <Form.Item name="content" label={<span className="font-semibold text-gray-700">谈话记录与主要倾诉内容</span>} rules={[{required: true, message: '请输入倾诉内容'}]}>
                      <Input.TextArea rows={3} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="学生反应与自述核心..." />
                   </Form.Item>

                   <Form.Item name="behavior" label={<span className="font-semibold text-gray-700">情绪状态与行为表现观察</span>}>
                      <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="如：神情焦虑、眼神闪躲、表达条理清晰等..." />
                   </Form.Item>

                   <Form.Item name="assessment" label={<span className="font-semibold text-gray-700">专业评估与原因分析</span>}>
                      <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="专业视角的评估分析..." />
                   </Form.Item>

                   <Form.Item name="intervention" label={<span className="font-semibold text-gray-700">干预方案与指导措施</span>}>
                      <Input.TextArea rows={3} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="实际操作与安抚策略..." />
                   </Form.Item>

                   <Form.Item name="suggestion" label={<span className="font-semibold text-gray-700">后续跟踪与建议计划 (对学生)</span>}>
                      <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="后续关爱跟踪计划..." />
                   </Form.Item>

                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Form.Item name="teacherSuggestion" label={<span className="font-semibold text-gray-700">对班主任/学校的协同建议</span>}>
                         <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="如需班主任协同关注请填写..." />
                      </Form.Item>
                      <Form.Item name="parentSuggestion" label={<span className="font-semibold text-gray-700">对家长的协同建议</span>}>
                         <Input.TextArea rows={2} className="rounded-xl bg-gray-50 focus:bg-white" placeholder="如需家校协同请填写..." />
                      </Form.Item>
                   </div>

                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Form.Item name="crisisRisk" label={<span className="font-semibold text-gray-700">危机风险评估</span>}>
                         <Select className="h-10">
                            <Option value="无">无危机风险</Option>
                            <Option value="低">低度关注</Option>
                            <Option value="中">中度关注</Option>
                            <Option value="较高">较高风险</Option>
                            <Option value="极高">极高危预警</Option>
                         </Select>
                      </Form.Item>
                   </div>

                   {/* Sharing Switch */}
                   <div className="bg-[#F8FAFC] rounded-2xl p-4 border border-[#E2E8F0]">
                      <div className="font-bold text-slate-800 mb-2 flex items-center gap-2 text-xs">
                         <ShareAltOutlined className="text-indigo-500" /> 记录共享与协同授权
                      </div>
                      <div className="flex gap-6">
                         <Form.Item name="isSharedWithHeadTeacher" valuePropName="checked" className="mb-0">
                            <Switch checkedChildren="已开放给班主任" unCheckedChildren="不对班主任开放" className="mr-2" />
                         </Form.Item>
                         <Form.Item name="isSharedWithGradeManager" valuePropName="checked" className="mb-0">
                            <Switch checkedChildren="已开放给年级组长" unCheckedChildren="不对年级组长开放" className="mr-2" />
                         </Form.Item>
                      </div>
                   </div>

                   {/* Footer Buttons */}
                   <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
                      <Button onClick={() => setEditModalVisible(false)} className="rounded-full h-10 px-6 font-semibold">取消</Button>
                      <Button type="primary" htmlType="submit" loading={isEditSubmitting} className="rounded-full bg-indigo-600 h-10 px-8 font-bold shadow-md hover:shadow-lg transition-all">
                         保存修改
                      </Button>
                   </div>
                </Form>
             )}
          </Modal>
      </div>
    </div>
  );
}

function PsychologicalTests() {
  const { user } = getAuthData();
  const [tests, setTests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [onlineTestVisible, setOnlineTestVisible] = useState(false);
  const [testForm] = Form.useForm();
  const [testResult, setTestResult] = useState<any>(null);
  const [studentsList, setStudentsList] = useState<any[]>([]);

  const loadData = () => {
    setLoading(true);
    axiosInstance.get('/tests').then(res => {
      setTests(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
    axiosInstance.get('/students').then(res => {
        setStudentsList(Array.isArray(res.data) ? res.data : []);
    });
  }, []);

  const columns = [
    { title: '学生', dataIndex: ['student', 'name'], key: 'studentName' },
    { title: '年级', dataIndex: ['student', 'grade'], key: 'grade' },
    { title: '班级', dataIndex: ['student', 'class'], key: 'class' },
    { title: '测试名称', dataIndex: 'testName', key: 'testName', render: (v: string) => <Tag color="blue">{v}</Tag> },
    { title: '分数', dataIndex: 'score', key: 'score', render: (v: number) => <span className="font-mono font-bold text-lg">{v}</span> },
    {
      title: '评估等级',
      key: 'evaluationLevel',
      render: (_: any, r: any) => {
        const level = r.evaluationLevel || r.level || (r.alertScore === 1 ? '一级预警' : r.alertScore === 2 ? '二级预警' : r.alertScore === 3 ? '三级预警' : '正常/低风险');
        const color = r.alertScore === 1 ? 'red' : r.alertScore === 2 ? 'orange' : r.alertScore === 3 ? 'gold' : 'green';
        return <Tag color={color}>{level}</Tag>;
      }
    },
    { title: '建议', dataIndex: 'suggestion', key: 'suggestion' },
    { title: '日期', dataIndex: 'date', key: 'date', render: (d: string) => new Date(d).toLocaleDateString() },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: any) => (
        <Button 
          type="link" 
          onClick={() => setTestResult({
            ...record,
            studentName: record.student?.name || record.studentName,
            grade: record.student?.grade,
            class: record.student?.class,
            level: record.evaluationLevel || record.level || (record.alertScore === 1 ? '一级预警' : record.alertScore === 2 ? '二级预警' : record.alertScore === 3 ? '三级预警' : '正常/低风险'),
            alertScore: record.alertScore !== undefined ? record.alertScore : 0
          })}
        >
          查看详情/AI解读
        </Button>
      )
    }
  ];

  const findOrCreateStudent = async (nameInput: string, classInput: string, gradeInput?: string, studentIdInput?: number, studentNumInput?: string) => {
    const cleanName = nameInput?.trim() || '';
    const cleanClass = classInput?.trim() || '';
    const cleanGrade = gradeInput?.trim() || '';

    // 1. Priority: studentId
    if (studentIdInput) {
      const found = studentsList.find((s: any) => s.id === studentIdInput);
      if (found) return found;
    }

    // 2. Priority: studentNumber
    if (studentNumInput?.trim()) {
      const found = studentsList.find((s: any) => s.studentNumber === studentNumInput.trim());
      if (found) return found;
    }

    // 3. Priority: 姓名 + 年级 + 班级 (Strict match)
    let st = studentsList.find((s: any) => {
      const matchName = s.name?.trim() === cleanName;
      const matchClass = s.class?.trim() === cleanClass || (cleanClass && s.class?.replace(/[^\d]/g, '') === cleanClass.replace(/[^\d]/g, ''));
      const matchGrade = !cleanGrade || s.grade?.trim() === cleanGrade || s.grade?.replace(/[^\d]/g, '') === cleanGrade.replace(/[^\d]/g, '');
      return matchName && matchClass && matchGrade;
    });

    if (!st) {
      if (!cleanGrade) {
        throw new Error('新建学生档案必须提供年级信息（如：26级）');
      }
      if (!cleanClass) {
        throw new Error('新建学生档案必须提供班级信息（如：2601班）');
      }
      const res = await axiosInstance.post('/students', { 
        name: cleanName, 
        class: cleanClass, 
        grade: cleanGrade 
      });
      st = res.data;
    }

    return st;
  };

  const handleCreate = async (values: any) => {
    try {
      const st = await findOrCreateStudent(values.name, values.class, values.grade);
      if (!st || !st.id) {
        throw new Error('未关联到有效学生档案');
      }
      
      const payload = { ...values, studentId: st.id };
      delete payload.name;
      delete payload.class;
      delete payload.grade;

      if (payload.score) payload.score = parseFloat(payload.score);
      await axiosInstance.post('/tests', payload);
      message.success('测评添加成功');
      setCreateModalVisible(false);
      loadData();
    } catch(err: any) {
      console.error('保存测评失败:', err);
      const msg = err.response?.data?.error || err.message || '保存失败';
      message.error(`保存失败: ${msg}`);
    }
  };

  const handleOnlineTestSubmit = async (values: any) => {
      try {
          const st = await findOrCreateStudent(values.name, values.class, values.grade);
          if (!st || !st.id) {
            throw new Error('未关联到有效学生档案');
          }

          const testDef = PSYCHO_TESTS[values.testType];
          if(!testDef) return;

          const evaluation = testDef.evaluate(values);

          const resultPayload = {
              studentId: st.id,
              studentName: st.name || values.name,
              grade: st.grade || values.grade,
              class: st.class || values.class,
              testName: values.testType,
              scaleId: testDef.id,
              score: evaluation.totalScore,
              suggestion: `结果：${evaluation.level}\n分析建议：${evaluation.tip}`,
              detailReport: evaluation.detailReport,
              evaluationLevel: evaluation.level,
              alertScore: evaluation.alertScore,
              scores: evaluation.dimensionScores,
              dimensions: evaluation.dimensionScores,
              answers: values,
              rawAnswers: values,
              date: new Date().toISOString()
          };

          const res = await axiosInstance.post('/assessments/submit', resultPayload);
          const savedData = res.data?.result || res.data;

          message.success(`测评完成！评估等级: ${evaluation.level}`);
          setTestResult({ 
            ...resultPayload,
            id: savedData?.id,
            studentName: st.name || values.name, 
            grade: st.grade || values.grade, 
            class: st.class || values.class, 
            level: evaluation.level, 
            alertScore: evaluation.alertScore,
            detailReport: evaluation.detailReport,
            dimensionScores: evaluation.dimensionScores
          });
          setOnlineTestVisible(false);
          testForm.resetFields();
          loadData();
      } catch(err: any) {
          console.error('测评提交失败:', err);
          const msg = err.response?.data?.message || err.response?.data?.error || err.message || '测评提交失败';
          message.error(`测评提交失败: ${msg}`);
      }
  };

  const handleOpenStudentAssessment = (scaleIdName = 'scl-90') => {
    window.open(`/assessment/fill/${scaleIdName}`, '_blank');
  };

  const handleCopyStudentLink = (scaleIdName = 'scl-90') => {
    const url = `${window.location.origin}/assessment/fill/${scaleIdName}`;
    navigator.clipboard.writeText(url).then(() => {
      message.success(`已复制学生答题专属链接：${url}`);
    }).catch(() => {
      message.info(`学生答题链接：${url}`);
    });
  };

  return (
    <div className="p-6">
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4 mb-6">
        <div>
           <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold text-slate-800">心理测评库与量表中心</h2>
              <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold rounded-full">
                7套国家标准量表
              </span>
           </div>
           <p className="text-gray-500 mt-1 text-xs sm:text-sm">
             支持“学生纯净沉浸式答题通道”、教师在线测评、纸质成绩快速录入，自动化归档入学生一生一策。
           </p>
        </div>
        <Space wrap>
           <Button 
              type="primary" 
              onClick={() => handleOpenStudentAssessment('scl-90')} 
              size="large" 
              className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 font-bold border-none shadow-md"
              icon={<Sparkles className="w-4 h-4 inline-block mr-1" />}
           >
              进入学生沉浸式答题模式
           </Button>
           <Button 
              onClick={() => handleCopyStudentLink('scl-90')} 
              size="large" 
              className="bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
              icon={<ShareAltOutlined />}
           >
              复制学生作答链接
           </Button>
           {user?.role !== 'head_teacher' && (
              <>
                 <Button onClick={() => setOnlineTestVisible(true)} size="large" className="bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100" icon={<FileTextOutlined />}>教师协助在线测评</Button>
                 <Button onClick={() => setCreateModalVisible(true)} size="large" icon={<UploadOutlined />}>直接录入成绩</Button>
              </>
           )}
        </Space>
      </div>
      <div className="bg-white overflow-hidden p-2 rounded shadow-sm border border-gray-100">
        <Table dataSource={tests} columns={columns} rowKey="id" loading={loading} />
      </div>

      {/* Manual Input Modal */}
      <Modal open={createModalVisible} onCancel={() => setCreateModalVisible(false)} title="快速录入纸质/第三方测评成绩" footer={null} forceRender>
        <Form layout="vertical" onFinish={handleCreate}>
           <div className="grid grid-cols-2 gap-4">
               <Form.Item name="name" label="学生姓名" rules={[{required: true, message: '请输入学生姓名'}]}><Input placeholder="输入学生姓名"/></Form.Item>
               <Form.Item name="class" label="班级 (如:2601班)" rules={[{required: true, message: '请输入班级'}]}><Input placeholder="如: 2601班"/></Form.Item>
               <Form.Item name="grade" label="年级 (如:26级)" rules={[{required: true, message: '请输入年级'}]}><Input placeholder="如: 26级"/></Form.Item>
               <Form.Item name="testName" label="测评表单 (如: SAS, SCL-90)" rules={[{required: true, message: '请输入测评名称'}]}><Input placeholder="例如: SCL-90"/></Form.Item>
           </div>
           
           <Form.Item name="score" label="量表得分" rules={[{required: true}]}><Input type="number" step="0.1"/></Form.Item>
           <Form.Item name="suggestion" label="干预建议" rules={[{required: true}]}><Input.TextArea/></Form.Item>
           <Form.Item>
             <Button type="primary" htmlType="submit" className="w-full">保存档案记录</Button>
           </Form.Item>
        </Form>
      </Modal>

      {/* Online Test Modal */}
      {/* Online Test Result Modal */}
      <Modal 
        open={!!testResult} 
        onCancel={() => setTestResult(null)} 
        title="测评结果与 AI 解读分析" 
        width={780} 
        footer={<Button type="primary" onClick={() => setTestResult(null)}>关闭</Button>}
      >
        {testResult && (
           <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                 <div><span className="text-gray-500">学生姓名：</span><span className="font-bold">{testResult.studentName || testResult.student?.name}</span></div>
                 <div><span className="text-gray-500">测试量表：</span><span className="font-bold">{testResult.testName}</span></div>
                 <div><span className="text-gray-500">测试总分：</span><span className="font-mono font-bold text-blue-600">{testResult.score}分</span></div>
              </div>
              <div className="bg-gray-50 p-3 border rounded-xl text-xs text-gray-700 leading-relaxed whitespace-pre-wrap">
                 <div className="font-bold text-gray-500 mb-1">原始数据与结论:</div>
                 {testResult.suggestion}
              </div>

              {/* AI Psychological Assessment Interpretation Card */}
              <AIInterpretationCard 
                key={`${testResult.studentId || testResult.student?.id}:${testResult.id}`}
                studentId={testResult.studentId || testResult.student?.id}
                testResultId={testResult.id}
                scaleData={testResult} 
              />
           </div>
        )}
      </Modal>

      {/* Online Test Modal */}
      <Modal open={onlineTestVisible} onCancel={() => setOnlineTestVisible(false)} title="标准化心理测评系统" width={800} footer={null} forceRender>
          <div className="bg-blue-50 text-blue-700 p-3 rounded mb-4 text-sm border border-blue-100 flex gap-2">
             <span className="text-lg">ℹ️</span> 注意：本平台使用临床标准完整版量表。系统自动完成计分与危险程度评估，评估结果将直接归档入学生个人一生一策记录。
          </div>
          <Form form={testForm} layout="vertical" onFinish={handleOnlineTestSubmit} initialValues={{ testType: 'PHQ-9 抑郁症筛查量表' }}>
             <div className="grid grid-cols-3 gap-4 bg-gray-50 p-4 rounded-lg mb-6 border border-gray-200">
                <Form.Item name="name" label="测评学生姓名" rules={[{required: true}]} className="mb-0"><Input placeholder="如：李悦然" /></Form.Item>
                <Form.Item name="grade" label="年级 (如:23级)" rules={[{required: true}]} className="mb-0"><Input placeholder="如：23级" /></Form.Item>
                <Form.Item name="class" label="班级 (如:2301班)" rules={[{required: true}]} className="mb-0"><Input placeholder="如：2301班" /></Form.Item>
             </div>

             <Form.Item name="testType" label="选择测评量表" rules={[{required: true}]}>
                <Select>
                    {Object.keys(PSYCHO_TESTS).map(k => <Option key={k} value={k}>{k}</Option>)}
                </Select>
             </Form.Item>

             <Form.Item noStyle dependencies={['testType']}>
                {() => {
                   const currType = testForm.getFieldValue('testType') || 'PHQ-9 抑郁症筛查量表';
                   const testDef = PSYCHO_TESTS[currType];
                   if (!testDef) return null;
                   return (
                      <div className="space-y-6 pt-4 border-t border-gray-100">
                          <h4 className="font-bold text-lg text-gray-800">指引：{testDef.desc}</h4>
                          <div className="space-y-4">
                             {testDef.questions.map((q: string, idx: number) => (
                                <div key={idx} className="p-3 bg-white border border-gray-100 rounded-md hover:shadow-sm transition">
                                    <Form.Item name={`q${idx}`} label={<span className="font-medium text-gray-700">{q}</span>} rules={[{required: true, message: '此题必填'}]} className="mb-1">
                                        <Radio.Group className="w-full">
                                           <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-2">
                                              {testDef.options.map((opt: any) => (
                                                 <Radio key={opt.value} value={opt.value} className="border p-2 rounded-md flex justify-center bg-gray-50 hover:bg-white m-0 text-center">{opt.label}</Radio>
                                              ))}
                                           </div>
                                        </Radio.Group>
                                    </Form.Item>
                                </div>
                             ))}
                          </div>
                      </div>
                   )
                }}
             </Form.Item>

             <Form.Item className="mt-8">
                 <Button type="primary" htmlType="submit" size="large" className="w-full">提交评测并生成报告</Button>
             </Form.Item>
          </Form>
      </Modal>
    </div>
  );
}

function HighRiskTracking() {
  const [trackings, setTrackings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [selectedStudentForDrawer, setSelectedStudentForDrawer] = useState<any | null>(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(null);
  const [previewImageError, setPreviewImageError] = useState(false);
  const [prefilledStudent, setPrefilledStudent] = useState<any | null>(null);

  // Search and Filter states
  const [searchName, setSearchName] = useState('');
  const [searchNumber, setSearchNumber] = useState('');
  const [filterGrade, setFilterGrade] = useState<string>('ALL');
  const [searchClass, setSearchClass] = useState('');
  const [filterRisk, setFilterRisk] = useState<string>('ALL');

  const [form] = Form.useForm();

  const loadData = () => {
    setLoading(true);
    axiosInstance.get('/trackings').then(res => {
      const data = Array.isArray(res.data) ? res.data : [];
      setTrackings(data);
      setLoading(false);
      // Update selected drawer student if currently open
      if (selectedStudentForDrawer) {
        const studentId = selectedStudentForDrawer.studentId;
        const studentName = selectedStudentForDrawer.name;
        const studentClass = selectedStudentForDrawer.class;
        const matchingTracks = data.filter((t: any) => 
          (studentId && t.studentId === studentId) || 
          (t.student?.name === studentName && t.student?.class === studentClass) ||
          (t.name === studentName && t.class === studentClass)
        );
        setSelectedStudentForDrawer((prev: any) => prev ? { ...prev, records: matchingTracks } : null);
      }
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
    axiosInstance.get('/students').then(res => {
      setStudentsList(Array.isArray(res.data) ? res.data : []);
    });
  }, []);

  const isImageAttachment = (url?: string | null) => {
    if (!url) return false;
    const str = String(url).trim();
    if (str.startsWith('data:image/') || str.includes('data:image')) return true;
    if (str.includes('/uploads/')) return true;
    if (/\.(jpeg|jpg|gif|png|webp|svg|bmp|ico|heic)(\?.*)?$/i.test(str)) return true;
    return false;
  };

  // Group raw tracking records by student (Tier 1 Overview)
  const groupedStudents = React.useMemo(() => {
    const map = new Map<string, any>();

    trackings.forEach(track => {
      const sId = track.studentId;
      const key = sId ? `id_${sId}` : `name_${track.student?.name || track.name}_${track.student?.class || track.class}`;
      
      if (!map.has(key)) {
        const matchedStudent = studentsList.find(s => 
          (sId && s.id === sId) || 
          (s.name === (track.student?.name || track.name) && s.class === (track.student?.class || track.class))
        ) || {};

        map.set(key, {
          key,
          studentId: sId || matchedStudent.id || null,
          name: track.student?.name || track.name || matchedStudent.name || '未知学生',
          studentNumber: matchedStudent.studentNumber || (track.student as any)?.studentNumber || '-',
          grade: track.student?.grade || track.grade || matchedStudent.grade || '-',
          class: track.student?.class || track.class || matchedStudent.class || '-',
          campus: matchedStudent.campus || '-',
          gender: matchedStudent.gender || '-',
          warningLevel: matchedStudent.warningLevel !== undefined ? matchedStudent.warningLevel : (track.riskLevel?.includes('高危') || track.riskLevel?.includes('一级') ? 1 : track.riskLevel?.includes('中度') || track.riskLevel?.includes('二级') ? 2 : 0),
          avatar: matchedStudent.avatar || matchedStudent.photoUrl || null,
          records: []
        });
      }

      map.get(key).records.push(track);
    });

    // Sort records descending by date for each student
    const list = Array.from(map.values()).map(item => {
      const sorted = [...item.records].sort((a, b) => {
        const timeA = new Date(a.date || a.createdAt || 0).getTime();
        const timeB = new Date(b.date || b.createdAt || 0).getTime();
        return timeB - timeA;
      });

      const latest = sorted[0] || {};
      return {
        ...item,
        records: sorted,
        latestRecord: latest,
        latestDate: latest.date || latest.createdAt || null,
        latestType: latest.type || '常规追踪',
        trackingCount: sorted.length
      };
    });

    // Sort overview by latest tracking date descending
    return list.sort((a, b) => {
      const timeA = new Date(a.latestDate || 0).getTime();
      const timeB = new Date(b.latestDate || 0).getTime();
      return timeB - timeA;
    });
  }, [trackings, studentsList]);

  // Filtered students for Tier 1
  const filteredStudents = React.useMemo(() => {
    return groupedStudents.filter(item => {
      if (searchName.trim() && !item.name.toLowerCase().includes(searchName.trim().toLowerCase())) {
        return false;
      }
      if (searchNumber.trim() && item.studentNumber !== '-' && !item.studentNumber.toLowerCase().includes(searchNumber.trim().toLowerCase())) {
        return false;
      }
      if (filterGrade !== 'ALL' && !item.grade.includes(filterGrade)) {
        return false;
      }
      if (searchClass.trim() && !item.class.toLowerCase().includes(searchClass.trim().toLowerCase())) {
        return false;
      }
      if (filterRisk !== 'ALL') {
        if (filterRisk === '1' && item.warningLevel !== 1) return false;
        if (filterRisk === '2' && item.warningLevel !== 2) return false;
        if (filterRisk === '3' && item.warningLevel !== 3) return false;
        if (filterRisk === '0' && item.warningLevel !== 0) return false;
      }
      return true;
    });
  }, [groupedStudents, searchName, searchNumber, filterGrade, searchClass, filterRisk]);

  // Distinct grades for filter
  const distinctGrades = React.useMemo(() => {
    const grades = new Set<string>();
    groupedStudents.forEach(s => {
      if (s.grade && s.grade !== '-') grades.add(s.grade);
    });
    return Array.from(grades);
  }, [groupedStudents]);

  const renderRiskTag = (warningLevel: number, fallbackRiskLevel?: string, latestType?: string) => {
    if (warningLevel === 1) {
      return <Tag color="error" className="font-bold border-red-500/30 px-2.5 py-0.5 rounded-full text-xs">🔴 一级预警 / 高危</Tag>;
    }
    if (warningLevel === 2) {
      return <Tag color="warning" className="font-bold border-orange-500/30 px-2.5 py-0.5 rounded-full text-xs">🟠 二级关注 / 中度</Tag>;
    }
    if (warningLevel === 3) {
      return <Tag color="gold" className="font-bold border-yellow-500/30 px-2.5 py-0.5 rounded-full text-xs">🟡 三级预警 / 关注</Tag>;
    }
    if (warningLevel === 4) {
      return <Tag color="blue" className="font-bold border-blue-500/30 px-2.5 py-0.5 rounded-full text-xs">🔵 四级常态</Tag>;
    }
    if (fallbackRiskLevel) {
      const isHigh = fallbackRiskLevel.includes('高危') || fallbackRiskLevel.includes('三级') || fallbackRiskLevel.includes('一级') || fallbackRiskLevel.includes('协议');
      const isMed = fallbackRiskLevel.includes('中度') || fallbackRiskLevel.includes('二级') || fallbackRiskLevel.includes('家访');
      return (
        <Tag color={isHigh ? 'error' : isMed ? 'warning' : 'default'} className="font-bold px-2.5 py-0.5 rounded-full text-xs">
          {isHigh ? '🔴 ' : isMed ? '🟠 ' : '⚪ '}{fallbackRiskLevel}
        </Tag>
      );
    }
    if (latestType?.includes('协议')) {
      return <Tag color="error" className="font-bold px-2.5 py-0.5 rounded-full text-xs">🔴 安全协议</Tag>;
    }
    if (latestType?.includes('家访')) {
      return <Tag color="warning" className="font-bold px-2.5 py-0.5 rounded-full text-xs">🟠 家访重点</Tag>;
    }
    return <Tag color="default" className="text-slate-400 border-slate-700 px-2.5 py-0.5 rounded-full text-xs">⚪ 常态追踪</Tag>;
  };

  const handleOpenDrawer = (studentItem: any) => {
    setSelectedStudentForDrawer(studentItem);
    setDrawerVisible(true);
  };

  const handleOpenCreateModal = (studentItem?: any) => {
    form.resetFields();
    if (studentItem) {
      setPrefilledStudent(studentItem);
      form.setFieldsValue({
        name: studentItem.name,
        class: studentItem.class,
        grade: studentItem.grade !== '-' ? studentItem.grade : undefined,
        date: dayjs().format('YYYY-MM-DD'),
        type: '家访记录'
      });
    } else {
      setPrefilledStudent(null);
      form.setFieldsValue({
        date: dayjs().format('YYYY-MM-DD'),
        type: '家访记录'
      });
    }
    setCreateModalVisible(true);
  };

  const handleCreate = async (values: any) => {
    try {
      let st = studentsList.find(s => s.name === values.name && s.class === values.class);
      if (!st) {
        const res = await axiosInstance.post('/students', { name: values.name, class: values.class, grade: values.grade || '未知年级' });
        st = res.data;
      }
      
      let attachmentsUrl = values.attachments;
      
      if (!attachmentsUrl && values.fileUpload && values.fileUpload[0]?.originFileObj) {
        const file = values.fileUpload[0].originFileObj;
        const base64 = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(file);
        });
        attachmentsUrl = base64;
      } else if (!attachmentsUrl && (!values.fileUpload || values.fileUpload.length === 0)) {
        message.error('请上传必填附件凭证');
        return;
      }
      
      values.attachments = attachmentsUrl;
      if (values.date) values.date = typeof values.date === 'string' ? values.date.split('T')[0] : dayjs(values.date).format('YYYY-MM-DD');
      values.uploaderId = getAuthData().user?.id || 1;
      values.recorder = getAuthData().user?.name || getAuthData().user?.username || '专职心理教师';
      
      const payload = { ...values, studentId: st.id };
      delete payload.name;
      delete payload.class;
      delete payload.grade;
      delete payload.fileUpload;
      
      await axiosInstance.post('/trackings', payload);
      message.success('高危跟踪 / 家访记录添加成功');
      setCreateModalVisible(false);
      form.resetFields();
      loadData();
    } catch(err) {
      message.error('保存失败，请检查字段');
    }
  };

  const customUpload = async (options: any) => {
    const { file, onSuccess, onError } = options;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axiosInstance.post('/upload', formData);
      message.success('凭证文件上传成功！');
      form.setFieldsValue({ attachments: res.data.url });
      onSuccess("ok");
    } catch(err) {
      message.error('附件上传失败，请检查网络');
      onError(err);
    }
  };

  const overviewColumns = [
    {
      title: '学生姓名',
      key: 'studentName',
      render: (_: any, r: any) => (
        <div className="flex items-center gap-3 py-1">
          <Avatar 
            src={r.avatar ? getFileUrl(r.avatar) : undefined} 
            icon={<UserOutlined />} 
            className="bg-indigo-600/30 text-indigo-400 border border-indigo-500/30 shrink-0" 
            size={36} 
          />
          <div>
            <div className="font-bold text-white text-sm hover:text-[#00E5FF] transition-colors cursor-pointer" onClick={() => handleOpenDrawer(r)}>
              {r.name}
            </div>
            <div className="text-xs text-slate-400 font-mono">
              {r.studentNumber && r.studentNumber !== '-' ? `学号: ${r.studentNumber}` : '学号未登记'}
            </div>
          </div>
        </div>
      )
    },
    {
      title: '学号',
      dataIndex: 'studentNumber',
      key: 'studentNumber',
      className: 'font-mono text-xs text-slate-300'
    },
    {
      title: '年级',
      dataIndex: 'grade',
      key: 'grade',
      render: (v: string) => <span className="text-slate-200 text-xs font-medium">{v}</span>
    },
    {
      title: '班级',
      dataIndex: 'class',
      key: 'class',
      render: (v: string) => <span className="text-slate-200 text-xs font-medium">{v}</span>
    },
    {
      title: '当前风险级别',
      key: 'riskLevel',
      render: (_: any, r: any) => renderRiskTag(r.warningLevel, r.latestRecord?.riskLevel, r.latestType)
    },
    {
      title: '最近跟踪日期',
      dataIndex: 'latestDate',
      key: 'latestDate',
      render: (d: string) => d ? (
        <span className="font-mono text-xs text-slate-300">
          {dayjs(d).format('YYYY/MM/DD')}
        </span>
      ) : <span className="text-slate-500 text-xs">-</span>
    },
    {
      title: '历史跟踪次数',
      dataIndex: 'trackingCount',
      key: 'trackingCount',
      align: 'center' as const,
      render: (count: number) => (
        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-bold font-mono bg-cyan-500/10 text-[#00E5FF] border border-cyan-500/20">
          {count} 次
        </span>
      )
    },
    {
      title: '最近一次跟踪类型',
      dataIndex: 'latestType',
      key: 'latestType',
      render: (t: string) => (
        <Tag color="processing" className="bg-slate-800 text-slate-300 border-slate-700 text-xs px-2 py-0.5 rounded-md">
          {t || '常规追踪'}
        </Tag>
      )
    },
    {
      title: '操作',
      key: 'action',
      align: 'right' as const,
      render: (_: any, r: any) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="primary"
            size="small"
            onClick={() => handleOpenDrawer(r)}
            className="bg-indigo-600/80 hover:bg-indigo-500 text-white text-xs rounded-lg border-none shadow-sm flex items-center gap-1 font-medium"
          >
            <FileTextOutlined /> 查看跟踪档案
          </Button>
          <Button
            size="small"
            type="default"
            onClick={() => handleOpenCreateModal(r)}
            className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs rounded-lg border-slate-700"
          >
            + 追加记录
          </Button>
        </div>
      )
    }
  ];

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900/60 p-6 rounded-2xl border border-white/10 backdrop-blur-md">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-rose-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-rose-500/20">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-white tracking-wide flex items-center gap-2">
                高危跟踪 / 家访记录
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                专职心理教师与班主任联合跟踪管理中心 · 穿透式学生全周期家访与高危干预档案
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => handleOpenCreateModal()}
            className="bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white font-bold h-10 px-5 rounded-xl border-none shadow-lg shadow-rose-600/20 active:scale-95 transition-all flex items-center gap-1.5"
          >
            添加跟踪记录
          </Button>
        </div>
      </div>

      {/* Tier 1: Search & Filter Toolbar */}
      <div className="bg-slate-900/40 p-5 rounded-2xl border border-white/5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1.5">学生姓名</label>
            <Input
              placeholder="按姓名搜索..."
              prefix={<SearchOutlined className="text-slate-500" />}
              value={searchName}
              onChange={e => setSearchName(e.target.value)}
              allowClear
              className="bg-slate-950/60 border-slate-700 text-white rounded-xl placeholder-slate-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1.5">学号</label>
            <Input
              placeholder="按学号检索..."
              value={searchNumber}
              onChange={e => setSearchNumber(e.target.value)}
              allowClear
              className="bg-slate-950/60 border-slate-700 text-white rounded-xl placeholder-slate-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1.5">年级筛选</label>
            <Select
              value={filterGrade}
              onChange={setFilterGrade}
              className="w-full"
              popupClassName="bg-slate-900 border border-slate-700 text-slate-200"
            >
              <Option value="ALL">全部年级</Option>
              {distinctGrades.map(g => (
                <Option key={g} value={g}>{g}</Option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1.5">班级</label>
            <Input
              placeholder="如: 2301班"
              value={searchClass}
              onChange={e => setSearchClass(e.target.value)}
              allowClear
              className="bg-slate-950/60 border-slate-700 text-white rounded-xl placeholder-slate-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1.5">风险级别</label>
            <Select
              value={filterRisk}
              onChange={setFilterRisk}
              className="w-full"
              popupClassName="bg-slate-900 border border-slate-700 text-slate-200"
            >
              <Option value="ALL">全部风险级别</Option>
              <Option value="1">🔴 一级预警 (高危)</Option>
              <Option value="2">🟠 二级关注 (中度)</Option>
              <Option value="3">🟡 三级预警 (关注)</Option>
              <Option value="0">⚪ 常规跟进 (正常)</Option>
            </Select>
          </div>
        </div>

        {/* Status Indicators & Summary */}
        <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 pt-2 border-t border-white/5 gap-2">
          <div className="flex items-center gap-4">
            <span>跟踪学生总数: <strong className="text-white font-mono">{groupedStudents.length}</strong> 人</span>
            <span>筛选结果: <strong className="text-[#00E5FF] font-mono">{filteredStudents.length}</strong> 人</span>
            <span>累计跟踪与家访总记录: <strong className="text-indigo-400 font-mono">{trackings.length}</strong> 条</span>
          </div>

          {(searchName || searchNumber || filterGrade !== 'ALL' || searchClass || filterRisk !== 'ALL') && (
            <Button
              size="small"
              type="text"
              onClick={() => {
                setSearchName('');
                setSearchNumber('');
                setFilterGrade('ALL');
                setSearchClass('');
                setFilterRisk('ALL');
              }}
              className="text-slate-400 hover:text-white p-0 text-xs"
            >
              清空筛选条件
            </Button>
          )}
        </div>
      </div>

      {/* Tier 1 Table */}
      <div className="bg-slate-900/40 rounded-2xl border border-white/5 overflow-hidden shadow-xl">
        <Table
          columns={overviewColumns}
          dataSource={filteredStudents}
          rowKey="key"
          loading={loading}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50'],
            showTotal: (total) => `共 ${total} 位跟踪学生`
          }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={<span className="text-slate-400 text-sm">暂无符合条件的跟踪学生记录</span>}
              />
            )
          }}
          className="ant-table-dark-custom"
        />
      </div>

      {/* Tier 2: Individual Student Tracking Timeline Drawer */}
      <Drawer
        title={
          selectedStudentForDrawer ? (
            <div className="flex items-center justify-between w-full pr-6">
              <div className="flex items-center gap-3">
                <Avatar 
                  src={selectedStudentForDrawer.avatar ? getFileUrl(selectedStudentForDrawer.avatar) : undefined} 
                  icon={<UserOutlined />} 
                  className="bg-indigo-600/40 text-indigo-300 border border-indigo-500/30"
                  size={42} 
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold text-white">{selectedStudentForDrawer.name}</span>
                    {selectedStudentForDrawer.gender && selectedStudentForDrawer.gender !== '-' && (
                      <span className="text-xs text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                        {selectedStudentForDrawer.gender}
                      </span>
                    )}
                    {renderRiskTag(selectedStudentForDrawer.warningLevel)}
                  </div>
                  <div className="text-xs text-slate-400 font-mono mt-0.5">
                    {selectedStudentForDrawer.grade} {selectedStudentForDrawer.class} · 学号: {selectedStudentForDrawer.studentNumber || '未登记'} · 校区: {selectedStudentForDrawer.campus || '本部'}
                  </div>
                </div>
              </div>
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => handleOpenCreateModal(selectedStudentForDrawer)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold"
              >
                追加记录
              </Button>
            </div>
          ) : '学生跟踪档案'
        }
        placement="right"
        width={720}
        onClose={() => {
          setDrawerVisible(false);
          setSelectedStudentForDrawer(null);
        }}
        open={drawerVisible}
        className="bg-slate-950 text-slate-100"
        bodyStyle={{ backgroundColor: '#0B132B', padding: '24px' }}
        headerStyle={{ backgroundColor: '#0f172a', borderBottom: '1px solid rgba(255,255,255,0.08)' }}
      >
        {selectedStudentForDrawer && (
          <div className="space-y-6">
            {/* Student Summary Stats Cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-slate-900/80 p-3.5 rounded-xl border border-white/5 text-center">
                <div className="text-xs text-slate-400">累计跟踪次数</div>
                <div className="text-xl font-bold font-mono text-[#00E5FF] mt-1">
                  {selectedStudentForDrawer.records?.length || 0} <span className="text-xs font-normal text-slate-400">次</span>
                </div>
              </div>

              <div className="bg-slate-900/80 p-3.5 rounded-xl border border-white/5 text-center">
                <div className="text-xs text-slate-400">最近跟进日期</div>
                <div className="text-sm font-bold font-mono text-slate-200 mt-1.5">
                  {selectedStudentForDrawer.latestDate ? dayjs(selectedStudentForDrawer.latestDate).format('YYYY-MM-DD') : '暂无'}
                </div>
              </div>

              <div className="bg-slate-900/80 p-3.5 rounded-xl border border-white/5 text-center">
                <div className="text-xs text-slate-400">档案状态</div>
                <div className="text-xs font-bold text-emerald-400 mt-2 flex items-center justify-center gap-1">
                  <CheckCircleFilled /> 在册监控中
                </div>
              </div>
            </div>

            {/* Timeline Section */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                  跟踪与家访完整时间轴 (共 {selectedStudentForDrawer.records?.length || 0} 条记录)
                </h3>
                <span className="text-[11px] text-slate-400">按日期倒序排列（最新在最前）</span>
              </div>

              {selectedStudentForDrawer.records && selectedStudentForDrawer.records.length > 0 ? (
                <Timeline
                  mode="left"
                  className="tracking-timeline-custom"
                  items={selectedStudentForDrawer.records.map((rec: any, idx: number) => {
                    const hasAttachment = Boolean(rec.attachments);
                    const isImg = hasAttachment && isImageAttachment(rec.attachments);
                    const isHighRisk = rec.riskLevel?.includes('高危') || rec.riskLevel?.includes('一级') || rec.type?.includes('协议');
                    const isMedRisk = rec.riskLevel?.includes('中度') || rec.riskLevel?.includes('二级') || rec.type?.includes('家访');

                    return {
                      color: isHighRisk ? '#EF4444' : isMedRisk ? '#F59E0B' : '#0284C7',
                      label: (
                        <div className="text-right pr-2">
                          <div className="font-mono text-sm font-bold text-white">
                            {rec.date ? dayjs(rec.date).format('YYYY/MM/DD') : dayjs(rec.createdAt).format('YYYY/MM/DD')}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {rec.createdAt ? dayjs(rec.createdAt).format('HH:mm') : ''}
                          </div>
                        </div>
                      ),
                      children: (
                        <div className="bg-slate-900/90 rounded-xl p-4 border border-white/10 shadow-md space-y-3 mb-4 hover:border-cyan-500/30 transition-all">
                          {/* Record Top Bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Tag color={isHighRisk ? 'error' : isMedRisk ? 'warning' : 'processing'} className="font-bold px-2 py-0.5 rounded-md text-xs m-0">
                                {rec.type || '家访记录'}
                              </Tag>

                              {rec.riskLevel && (
                                <Tag color={isHighRisk ? 'error' : isMedRisk ? 'warning' : 'default'} className="text-xs px-2 py-0.5 rounded-md m-0">
                                  {rec.riskLevel}
                                </Tag>
                              )}

                              {idx === 0 && (
                                <span className="bg-cyan-500/20 text-[#00E5FF] text-[10px] px-1.5 py-0.5 rounded font-bold">
                                  最新
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-slate-400">
                              记录人: <span className="text-slate-200 font-medium">{rec.recorder || rec.uploader?.name || '心理教师'}</span>
                            </div>
                          </div>

                          {/* Record Description */}
                          <div className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap bg-slate-950/50 p-3 rounded-lg border border-white/5 font-sans">
                            {rec.description || rec.content || '无详细描述'}
                          </div>

                          {/* Plan or Notes if exist */}
                          {rec.plan && (
                            <div className="text-xs bg-indigo-950/30 p-2.5 rounded-lg border border-indigo-500/20 text-indigo-300">
                              <strong className="text-indigo-200">后续方案/跟进措施：</strong> {rec.plan}
                            </div>
                          )}

                          {/* Attachment Row */}
                          <div className="flex items-center justify-between pt-1 text-xs">
                            <div className="flex items-center gap-2">
                              {hasAttachment ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewImageError(false);
                                      setPreviewAttachmentUrl(rec.attachments);
                                    }}
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00E5FF] bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <FileTextOutlined /> 📎 有凭证 (点击查看)
                                  </button>

                                  {isImg && (
                                    <span className="text-[10px] text-slate-400">包含诊疗单 / 协议照片</span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-500 text-xs italic">无附件凭证</span>
                              )}
                            </div>

                            {rec.createdAt && (
                              <span className="text-[10px] text-slate-500 font-mono">
                                归档于: {dayjs(rec.createdAt).format('YYYY-MM-DD HH:mm')}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    };
                  })}
                />
              ) : (
                <div className="text-center py-12 bg-slate-900/40 rounded-2xl border border-white/5 text-slate-400 text-sm">
                  暂无历史跟踪记录
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Add High Risk Tracking Modal */}
      <Modal 
        title={
          <div className="flex items-center gap-2 text-white">
            <ShieldAlert size={18} className="text-rose-500" />
            <span className="font-bold text-base">
              {prefilledStudent ? `为学生 [${prefilledStudent.name}] 添加跟踪记录` : '添加高危跟踪 / 家访记录'}
            </span>
          </div>
        } 
        open={createModalVisible} 
        onCancel={() => {
          setCreateModalVisible(false);
          setPrefilledStudent(null);
        }} 
        footer={null} 
        forceRender
        centered
        width={620}
      >
        <Form form={form} layout="vertical" onFinish={handleCreate} className="mt-4">
          <div className="grid grid-cols-2 gap-4">
            <Form.Item name="name" label={<span className="text-slate-300 font-medium">学生姓名</span>} rules={[{required: true, message: '请输入学生姓名'}]}>
              <Input placeholder="输入学生姓名" disabled={Boolean(prefilledStudent)} className="bg-slate-950 border-slate-700 text-white rounded-xl" />
            </Form.Item>
            <Form.Item name="class" label={<span className="text-slate-300 font-medium">班级 (如:2301班)</span>} rules={[{required: true, message: '请输入班级'}]}>
              <Input placeholder="如: 2301班" disabled={Boolean(prefilledStudent)} className="bg-slate-950 border-slate-700 text-white rounded-xl" />
            </Form.Item>
            <Form.Item name="grade" label={<span className="text-slate-300 font-medium">年级</span>}>
              <Input placeholder="如: 23级" disabled={Boolean(prefilledStudent)} className="bg-slate-950 border-slate-700 text-white rounded-xl" />
            </Form.Item>
            <Form.Item name="date" label={<span className="text-slate-300 font-medium">记录日期</span>} rules={[{required: true, message: '请选择记录日期'}]}>
              <Input type="date" className="bg-slate-950 border-slate-700 text-white rounded-xl" />
            </Form.Item>
          </div>
          
          <Form.Item name="type" label={<span className="text-slate-300 font-medium">跟踪类型 (如: 家访记录、安全协议签署、日常心理面谈)</span>} rules={[{required: true, message: '请选择或填写跟踪类型'}]}>
            <AutoComplete
              options={[
                { value: '家访记录' },
                { value: '安全协议签署' },
                { value: '危机干预跟进' },
                { value: '日常心理面谈' },
                { value: '家校联合回访' },
                { value: '医院复诊结果跟进' },
              ]}
              placeholder="请选择或输入跟踪类型"
              className="w-full"
            />
          </Form.Item>

          <Form.Item name="description" label={<span className="text-slate-300 font-medium">详细描述 (家访交谈情况、学生情绪变化、监护人配合度等)</span>} rules={[{required: true, message: '请填写详细描述'}]}>
            <Input.TextArea rows={4} placeholder="记录本次家访或高危跟踪的具体过程、反馈与评估..." className="bg-slate-950 border-slate-700 text-white rounded-xl" />
          </Form.Item>

          <Form.Item name="attachments" hidden><Input /></Form.Item>
          
          <Form.Item 
            label={<span className="text-slate-300 font-medium">附件凭证上传 (诊疗单/协议照片/谈话记录)</span>} 
            name="fileUpload" 
            valuePropName="fileList" 
            getValueFromEvent={(e) => Array.isArray(e) ? e : e?.fileList} 
            rules={[{required: true, message: '必须上传至少一份有效附件凭证'}]}
          >
            <Upload.Dragger 
              customRequest={customUpload} 
              maxCount={1} 
              listType="picture" 
              className="bg-slate-950/60 border-dashed border-slate-700 hover:border-cyan-500 hover:bg-slate-900 transition-all rounded-xl p-4"
            >
              <p className="ant-upload-drag-icon text-center">
                <InboxOutlined className="text-4xl text-[#00E5FF]" />
              </p>
              <p className="ant-upload-text text-slate-200 font-medium mt-2 text-center">点击或将文件拖拽到此区域上传</p>
              <p className="ant-upload-hint text-slate-400 text-xs mt-1 text-center">支持 JPG, PNG, PDF, DOC 等诊断材料与签名协议</p>
            </Upload.Dragger>
          </Form.Item>

          <Form.Item className="mb-0 pt-2">
            <Button type="primary" htmlType="submit" className="w-full h-11 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white font-bold rounded-xl border-none shadow-lg shadow-rose-600/20 active:scale-95 transition-all">
              保存跟踪记录
            </Button>
          </Form.Item>
        </Form>
      </Modal>

      {/* Attachment Preview Modal (No about:blank!) */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-white">
            <FileTextOutlined className="text-[#00E5FF]" />
            <span className="font-bold text-base">高危跟踪 / 家访凭证附件查看</span>
          </div>
        }
        open={Boolean(previewAttachmentUrl)}
        onCancel={() => {
          setPreviewAttachmentUrl(null);
          setPreviewImageError(false);
        }}
        footer={null}
        centered
        width={720}
        destroyOnClose
      >
        <div className="p-4 text-center">
          {previewAttachmentUrl && isImageAttachment(previewAttachmentUrl) && !previewImageError ? (
            <div className="space-y-4">
              <div className="rounded-2xl overflow-hidden border border-white/10 bg-slate-950 flex items-center justify-center p-3 min-h-[300px] max-h-[70vh] shadow-inner">
                <AntImage
                  src={getFileUrl(previewAttachmentUrl)}
                  alt="附件凭证"
                  className="max-h-[65vh] max-w-full object-contain rounded-xl shadow-lg"
                  onError={(e: any) => {
                    console.error('凭证图片加载失败:', e, previewAttachmentUrl);
                    setPreviewImageError(true);
                  }}
                  preview={{
                    mask: (
                      <div className="text-xs font-bold flex items-center justify-center gap-1 text-white bg-black/60 px-3 py-1.5 rounded-full cursor-pointer hover:bg-black/80 transition-colors">
                        🔍 点击全屏无损放大查看
                      </div>
                    )
                  }}
                />
              </div>
              <div className="flex justify-between items-center text-xs text-slate-400 px-2">
                <span>💡 提示：点击图片上方可全屏缩放、旋转查看原图细节</span>
                <Button 
                  size="small" 
                  type="text" 
                  className="text-slate-400 hover:text-white"
                  onClick={() => {
                    setPreviewAttachmentUrl(null);
                    setPreviewImageError(false);
                  }}
                >
                  关闭预览
                </Button>
              </div>
            </div>
          ) : previewImageError ? (
            <div className="p-8 text-center space-y-4 bg-red-500/10 rounded-2xl border border-red-500/20">
              <div className="text-red-400 font-bold text-base flex items-center justify-center gap-2">
                <WarningOutlined /> 凭证加载失败
              </div>
              <p className="text-slate-300 text-xs max-w-md mx-auto">
                图片格式不兼容或资源连接中断。您可以尝试在新窗口直接打开源文件或关闭弹窗。
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  type="default"
                  onClick={() => {
                    setPreviewAttachmentUrl(null);
                    setPreviewImageError(false);
                  }}
                  className="rounded-xl"
                >
                  关闭
                </Button>
                {previewAttachmentUrl && (
                  <Button
                    type="primary"
                    danger
                    onClick={() => {
                      if (previewAttachmentUrl.startsWith('data:')) {
                        const w = window.open('');
                        if (w) {
                          w.document.write(`<iframe src="${previewAttachmentUrl}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                        }
                      } else {
                        window.open(getFileUrl(previewAttachmentUrl), '_blank');
                      }
                    }}
                    className="rounded-xl"
                  >
                    尝试在新窗口打开 / 下载
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-8 text-center space-y-4">
              <p className="text-slate-300 font-medium">该附件包含文档、协议或外部扩展资料</p>
              <Button
                type="primary"
                onClick={() => {
                  if (previewAttachmentUrl && previewAttachmentUrl.startsWith('data:')) {
                    const w = window.open('');
                    if (w) {
                      w.document.write(`<iframe src="${previewAttachmentUrl}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                    }
                  } else {
                    window.open(getFileUrl(previewAttachmentUrl || ''), '_blank');
                  }
                }}
                className="px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-xl font-bold shadow-md hover:from-cyan-400 hover:to-blue-500 active:scale-95 transition-all border-none"
              >
                📥 打开 / 下载附件文件
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

function IncidentUpload() {
  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [studentType, setStudentType] = useState<'existing' | 'new'>('existing');
  const [sopModalVisible, setSopModalVisible] = useState(false);
  const [selectedIncidentForSop, setSelectedIncidentForSop] = useState<any>(null);
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(null);
  const [previewImageError, setPreviewImageError] = useState(false);
  const [form] = Form.useForm();

  const isImageAttachment = (url?: string | null) => {
    if (!url) return false;
    const str = String(url).trim();
    if (str.startsWith('data:image/') || str.includes('data:image')) return true;
    if (str.includes('/uploads/')) return true;
    if (/\.(jpeg|jpg|gif|png|webp|svg|bmp|ico|heic)(\?.*)?$/i.test(str)) return true;
    return false;
  };

  const loadData = () => {
    setLoading(true);
    axiosInstance.get('/incidents').then(res => {
      setIncidents(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  const loadStudents = () => {
    axiosInstance.get('/students').then(res => {
      setStudentsList(Array.isArray(res.data) ? res.data : []);
    });
  };

  useEffect(() => {
    loadData();
    loadStudents();
  }, []);

  const columns = [
    { title: '学生', dataIndex: ['student', 'name'], key: 'studentName', render: (text: string) => <span className="font-bold text-white">{text || '高危学生'}</span> },
    { title: '年级', dataIndex: ['student', 'grade'], key: 'grade', render: (text: string) => <Tag color="blue">{text || '26级'}</Tag> },
    { title: '班级', dataIndex: ['student', 'class'], key: 'class', render: (text: string) => <span className="text-slate-300 font-mono">{text || '2601班'}</span> },
    { title: '事件类型', dataIndex: 'type', key: 'type', render: (t: string) => <Tag color="red" className="font-bold">{t}</Tag> },
    { title: '日期', dataIndex: 'date', key: 'date', render: (d: string) => d ? <span className="text-slate-400 font-mono">{new Date(d).toLocaleDateString()}</span> : '-' },
    { title: '详细说明', dataIndex: 'description', key: 'description', render: (text: string) => <span className="text-slate-300 text-xs">{text}</span> },
    { 
      title: '应急响应与凭证', 
      key: 'actions', 
      render: (_: any, record: any) => (
        <div className="flex items-center gap-2">
          <Button 
            size="small" 
            type="primary" 
            danger 
            onClick={() => { setSelectedIncidentForSop(record); setSopModalVisible(true); }} 
            className="bg-red-600 hover:bg-red-500 rounded-lg text-xs font-bold flex items-center gap-1 border-none"
          >
            <ShieldAlert size={12} /> 进入 SOP 指挥
          </Button>
          {record.attachments && (
            <Button 
              size="small" 
              type="link" 
              onClick={() => {
                setPreviewImageError(false);
                setPreviewAttachmentUrl(record.attachments);
              }} 
              className="text-[#00E5FF] hover:underline p-0 text-xs flex items-center gap-1 font-medium"
            >
              <FileTextOutlined /> 查看凭证
            </Button>
          )}
        </div>
      ) 
    }
  ];

  const handleCreate = async (values: any) => {
    try {
      let studentId = values.studentId;
      if (studentType === 'new') {
        if (!values.name || !values.class) {
          message.error('请输入学生姓名和班级');
          return;
        }
        const res = await axiosInstance.post('/students', {
          name: values.name,
          grade: values.grade || '25级',
          class: values.class,
          gender: values.gender || '未知'
        });
        studentId = res.data.id;
        message.info(`已自动建立【${values.name}】的学生个人档案`);
      }

      const payload = {
        studentId,
        type: values.type,
        description: values.description,
        attachments: values.attachments,
        date: values.date ? (typeof values.date === 'string' ? values.date.split('T')[0] : dayjs(values.date).format('YYYY-MM-DD')) : dayjs().format('YYYY-MM-DD')
      };

      const res = await axiosInstance.post('/incidents', payload);
      message.success('危机事件记录上传成功');
      setCreateModalVisible(false);
      form.resetFields();
      setStudentType('existing');
      loadData();
      loadStudents();

      // Trigger SOP immediately for new incidents
      setSelectedIncidentForSop({
        id: res.data.id,
        type: values.type,
        description: values.description,
        studentName: studentType === 'new' ? values.name : (studentsList.find(s=>s.id===studentId)?.name || '危机个案'),
        class: studentType === 'new' ? values.class : (studentsList.find(s=>s.id===studentId)?.class || '2601班')
      });
      setSopModalVisible(true);
    } catch(e: any) {
      console.error(e);
      message.error(e?.response?.data?.error || '保存失败');
    }
  };

  const customUpload = async (options: any) => {
    const { file, onSuccess, onError } = options;
    const formData = new FormData();
    formData.append('file', file);
    try {
        const res = await axiosInstance.post('/upload', formData);
        form.setFieldsValue({ attachments: res.data.url });
        onSuccess(res.data);
        message.success('凭证文件上传成功');
    } catch(err) {
        message.error('附件上传失败，请检查网络');
        onError(err);
    }
  };

  return (
    <div className="p-6 md:p-10 font-sans min-h-screen space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 max-w-7xl mx-auto">
        <div>
          <h2 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <WarningOutlined className="text-red-500" />
            危机 / 突发事件记录与 SOP 应急指挥
            <span className="text-xs px-2.5 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 font-mono font-normal">SOP CLOSED LOOP</span>
          </h2>
          <p className="text-slate-400 text-sm mt-1">记录重大危机、诊疗建议、安全协议，并一键启动全校级 4-Node 应急响应 SOP</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button 
            type="primary" 
            danger 
            onClick={() => { 
              setSelectedIncidentForSop(incidents[0] || { studentName: '危机个案', class: '2602班', type: '突发情绪极端失控与自伤风险' }); 
              setSopModalVisible(true); 
            }} 
            className="bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 border-none font-bold text-white rounded-xl h-11 px-5 shadow-[0_0_25px_rgba(255,59,48,0.4)] flex items-center gap-2 transition-transform hover:scale-105 active:scale-95"
          >
            <ShieldAlert size={18} /> 【一键拉响危机响应】 (SOP 应急指挥)
          </Button>
          <Button 
            type="primary" 
            className="bg-[#00E5FF] hover:bg-[#00E5FF]/80 text-black font-bold rounded-xl h-11 px-5 border-none shadow-[0_0_15px_rgba(0,229,255,0.3)] flex items-center gap-1" 
            onClick={() => { setCreateModalVisible(true); form.resetFields(); setStudentType('existing'); }}
          >
            + 上传新危机事件
          </Button>
        </div>
      </div>

      <div className="glass-card p-6 rounded-3xl border border-white/10 max-w-7xl mx-auto shadow-[0_8px_32px_rgba(0,0,0,0.3)]">
        <Table columns={columns} dataSource={incidents} rowKey="id" loading={loading} pagination={{ pageSize: 10 }} />
      </div>

      {/* Incident Upload Modal */}
      <Modal title={<span className="font-bold text-lg text-white">新增危机/突发事件归档</span>} open={createModalVisible} onCancel={() => setCreateModalVisible(false)} footer={null} forceRender>
        <Form form={form} layout="vertical" onFinish={handleCreate} className="mt-4 space-y-4">
           <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">选择学生建立事件关联</label>
              <Segmented
                 value={studentType}
                 onChange={(v) => setStudentType(v as 'existing' | 'new')}
                 options={[
                   { label: '选择已建档学生', value: 'existing' },
                   { label: '新建未建档学生档案', value: 'new' }
                 ]}
                 block
                 className="mb-3"
              />
           </div>

           {studentType === 'existing' ? (
             <div className="grid grid-cols-2 gap-4">
                 <Form.Item name="studentId" label={<span className="text-slate-300 font-medium">选择学生</span>} rules={[{required: true, message: '请选择学生'}]}>
                    <Select placeholder="选择学生" showSearch optionFilterProp="children" className="h-11">
                       {studentsList.map(s => <Option key={s.id} value={s.id}>{s.name} ({s.grade}{s.class})</Option>)}
                    </Select>
                 </Form.Item>
                 <Form.Item name="date" label={<span className="text-slate-300 font-medium">发生日期</span>} rules={[{required: true, message: '请选择日期'}]}><Input type="date" className="rounded-xl h-11" /></Form.Item>
             </div>
           ) : (
             <div>
                <div className="grid grid-cols-3 gap-3 mb-1">
                   <Form.Item name="name" label={<span className="text-slate-300 font-medium">学生姓名</span>} rules={[{required: true, message: '请输入学生姓名'}]}>
                      <Input placeholder="如: 张三" className="rounded-xl h-11" />
                   </Form.Item>
                   <Form.Item name="grade" label={<span className="text-slate-300 font-medium">年级</span>} rules={[{required: true, message: '请选择年级'}]}>
                      <Select placeholder="年级" className="h-11" options={[
                         { label: '23级 (2023年入学)', value: '23级' },
                         { label: '24级 (2024年入学)', value: '24级' },
                         { label: '25级 (2025年入学)', value: '25级' },
                         { label: '26级 (2026年入学)', value: '26级' }
                      ]} />
                   </Form.Item>
                   <Form.Item name="class" label={<span className="text-slate-300 font-medium">班级</span>} rules={[{required: true, message: '请输入班级'}]}>
                      <Input placeholder="如: 2501班" className="rounded-xl h-11" />
                   </Form.Item>
                </div>
                <Form.Item name="date" label={<span className="text-slate-300 font-medium">发生日期</span>} rules={[{required: true, message: '请选择日期'}]}><Input type="date" className="rounded-xl h-11" /></Form.Item>
             </div>
           )}

           <Form.Item name="type" label={<span className="text-slate-300 font-medium">事件类型</span>} rules={[{required: true, message: '请输入事件类型'}]} initialValue="突发情绪失控与自伤倾向">
              <Select className="h-11">
                <Option value="突发情绪失控与自伤倾向">突发情绪失控与自伤倾向</Option>
                <Option value="精神专科医院诊疗建议与开药">精神专科医院诊疗建议与开药</Option>
                <Option value="家校校外监护协议签署">家校校外监护协议签署</Option>
                <Option value="严重同伴冲突与校园欺凌预警">严重同伴冲突与校园欺凌预警</Option>
              </Select>
           </Form.Item>
           <Form.Item name="description" label={<span className="text-slate-300 font-medium">事件详细描述与处置摘要</span>} rules={[{required: true, message: '请输入详细描述'}]}><Input.TextArea rows={3} className="rounded-xl" placeholder="请详细描述现场情况、各方处置动作与后续跟进方向" /></Form.Item>
           
           <Form.Item name="attachments" label={<span className="text-slate-300 font-medium">附件凭证 (诊疗单/协议照片)</span>}>
              <div className="space-y-2">
                 <Upload.Dragger customRequest={customUpload} maxCount={1} showUploadList={false} className="p-3 bg-white/5 border-dashed border-white/20 hover:border-[#00E5FF] rounded-xl">
                    <p className="text-slate-400 text-xs">点击或拖拽诊疗凭证/安全协议图片到此处上传</p>
                 </Upload.Dragger>
              </div>
           </Form.Item>
           
           <Form.Item className="mt-6 mb-0">
             <Button type="primary" htmlType="submit" className="w-full rounded-2xl h-12 bg-gradient-to-r from-red-600 to-amber-600 font-bold text-base border-none shadow-[0_0_20px_rgba(255,59,48,0.4)]">
               保存危机记录并自动拉响 SOP 指挥 ➔
             </Button>
           </Form.Item>
        </Form>
      </Modal>

      {/* 4-Node Crisis SOP Interactive Modal */}
      <CrisisSOPModal 
        visible={sopModalVisible} 
        incident={selectedIncidentForSop} 
        onClose={() => setSopModalVisible(false)} 
      />

      {/* Evidence / Attachment Preview Modal */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-white">
            <FileTextOutlined className="text-[#00E5FF]" />
            <span className="font-bold text-base">危机事件证据与诊疗凭证预览</span>
          </div>
        }
        open={Boolean(previewAttachmentUrl)}
        onCancel={() => {
          setPreviewAttachmentUrl(null);
          setPreviewImageError(false);
        }}
        footer={null}
        centered
        width={720}
        destroyOnClose
      >
        <div className="p-4 text-center">
          {previewAttachmentUrl && isImageAttachment(previewAttachmentUrl) && !previewImageError ? (
            <div className="space-y-4">
              <div className="rounded-2xl overflow-hidden border border-white/10 bg-slate-950 flex items-center justify-center p-3 min-h-[300px] max-h-[70vh] shadow-inner">
                <AntImage
                  src={getFileUrl(previewAttachmentUrl)}
                  alt="危机凭证照片"
                  className="max-h-[65vh] max-w-full object-contain rounded-xl shadow-lg"
                  onError={(e: any) => {
                    console.error('危机凭证图片加载失败:', e, previewAttachmentUrl);
                    setPreviewImageError(true);
                  }}
                  preview={{
                    mask: (
                      <div className="text-xs font-bold flex items-center justify-center gap-1 text-white bg-black/60 px-3 py-1.5 rounded-full cursor-pointer hover:bg-black/80 transition-colors">
                        🔍 点击全屏无损放大查看
                      </div>
                    )
                  }}
                />
              </div>
              <div className="flex justify-between items-center text-xs text-slate-400 px-2">
                <span>💡 提示：点击图片上方可全屏缩放、旋转查看原图细节</span>
                <Button 
                  size="small" 
                  type="text" 
                  className="text-slate-400 hover:text-white"
                  onClick={() => {
                    setPreviewAttachmentUrl(null);
                    setPreviewImageError(false);
                  }}
                >
                  关闭预览
                </Button>
              </div>
            </div>
          ) : previewImageError ? (
            <div className="p-8 text-center space-y-4 bg-red-500/10 rounded-2xl border border-red-500/20">
              <div className="text-red-400 font-bold text-base flex items-center justify-center gap-2">
                <WarningOutlined /> 凭证加载失败
              </div>
              <p className="text-slate-300 text-xs max-w-md mx-auto">
                图片格式不兼容或资源连接中断。您可以尝试在新窗口直接打开源文件或关闭弹窗。
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  type="default"
                  onClick={() => {
                    setPreviewAttachmentUrl(null);
                    setPreviewImageError(false);
                  }}
                  className="rounded-xl"
                >
                  关闭
                </Button>
                {previewAttachmentUrl && (
                  <Button
                    type="primary"
                    danger
                    onClick={() => {
                      if (previewAttachmentUrl.startsWith('data:')) {
                        const w = window.open('');
                        if (w) {
                          w.document.write(`<iframe src="${previewAttachmentUrl}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                        }
                      } else {
                        window.open(getFileUrl(previewAttachmentUrl), '_blank');
                      }
                    }}
                    className="rounded-xl"
                  >
                    尝试在新窗口打开 / 下载
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-8 text-center space-y-4">
              <p className="text-slate-300 font-medium">该附件包含文档、协议或外部扩展资料</p>
              <Button
                type="primary"
                onClick={() => {
                  if (previewAttachmentUrl && previewAttachmentUrl.startsWith('data:')) {
                    const w = window.open('');
                    if (w) {
                      w.document.write(`<iframe src="${previewAttachmentUrl}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                    }
                  } else {
                    window.open(getFileUrl(previewAttachmentUrl || ''), '_blank');
                  }
                }}
                className="px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-xl font-bold shadow-md hover:from-cyan-400 hover:to-blue-500 active:scale-95 transition-all border-none"
              >
                📥 打开 / 下载附件文件
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

function SchoolStructure() {
  const { user } = getAuthData();
  const navigate = useNavigate();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const initialTab = queryParams.get('tab') || 'structure';

  const [mainTab, setMainTab] = useState<string>(initialTab);
  const [structure, setStructure] = useState<any[]>([]);
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCampus, setActiveCampus] = useState<'普高' | '高复'>('普高');
  
  const [batchTransferVisible, setBatchTransferVisible] = useState(false);
  const [createGradeVisible, setCreateGradeVisible] = useState(false);
  const [createClassVisible, setCreateClassVisible] = useState(false);
  const [gradeForm] = Form.useForm();
  const [classForm] = Form.useForm();

  // Navigation Drill-down State
  const [selectedGrade, setSelectedGrade] = useState<any>(null);
  const [selectedClass, setSelectedClass] = useState<any>(null);
  
  // Students in selected class (Level 3 - 学生个人档案)
  const [classStudents, setClassStudents] = useState<any[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      axiosInstance.get('/structure'),
      axiosInstance.get('/students')
    ]).then(([structRes, studentsRes]) => {
      setStructure(Array.isArray(structRes.data) ? structRes.data : []);
      setStudentsList(Array.isArray(studentsRes.data) ? studentsRes.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleBatchTransfer = async (values: any) => {
     try {
         const res = await axiosInstance.post('/students/batch-transfer', values);
         message.success(`成功转移 ${res.data.count} 名学生的档案`);
         setBatchTransferVisible(false);
         loadData();
     } catch (e) {
         message.error('转移失败');
     }
  };

  const handleCreateGrade = async (values: any) => {
    try {
      await axiosInstance.post('/structure/grade', values);
      message.success('年级创建成功');
      setCreateGradeVisible(false);
      gradeForm.resetFields();
      loadData();
    } catch (e: any) {
      message.error(e.response?.data?.error || '年级创建失败');
    }
  };

  const handleCreateClass = async (values: any) => {
    try {
      const res = await axiosInstance.post('/structure/class/batch', values);
      if (res.data.count === 0 && res.data.skipped > 0) {
          message.success(`自动合并，共跳过 ${res.data.skipped} 个已存在的班级`);
      } else if (res.data.count > 0 && res.data.skipped > 0) {
          message.success(`创建了 ${res.data.count} 个班级，合并了 ${res.data.skipped} 个已存在班级`);
      } else {
          message.success(`成功创建了 ${res.data.count} 个班级`);
      }
      setCreateClassVisible(false);
      classForm.resetFields();
      loadData();
      
      if (selectedGrade) {
          const updatedGrade = structure.find(g => g.grade === selectedGrade.grade);
          if (updatedGrade) setSelectedGrade(updatedGrade);
      }
    } catch (e: any) {
      message.error(e.response?.data?.error || '班级创建失败');
    }
  };

  const handleDeleteGrade = async (grade: string) => {
    Modal.confirm({
      title: '危险操作：删除整个年级',
      content: `确定要删除 "${grade}" 及其所有关联的班级结构吗？这不会删除学生档案信息，仅删除系统结构中的预设选项。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await axiosInstance.delete(`/structure/grade?name=${encodeURIComponent(grade)}`);
          message.success('年级已删除');
          loadData();
        } catch(e) {
          message.error('删除年级失败');
        }
      }
    });
  };

  const handleDeleteClass = async (grade: string, name: string) => {
    Modal.confirm({
      title: '删除班级',
      content: `确定要删除 ${name} 吗？此操作仅删除系统架构节点中的选项，不会删除学生档案信息。`,
      onOk: async () => {
        try {
          await axiosInstance.delete(`/structure/class?grade=${encodeURIComponent(grade)}&name=${encodeURIComponent(name)}`);
          message.success('班级已删除');
          loadData();
          if (selectedGrade) {
             const newClasses = selectedGrade.classes.filter((c:any) => c.name !== name);
             setSelectedGrade({...selectedGrade, classes: newClasses});
          }
        } catch (e: any) {
             message.error('删除失败');
        }
      }
    });
  };

  const loadStudentsForClass = (grade: string, className: string) => {
      setLoadingStudents(true);
      axiosInstance.get('/students').then(res => {
         const allStudents = Array.isArray(res.data) ? res.data : [];
         const filtered = allStudents.filter((s:any) => s.grade === grade && s.class === className);
         setClassStudents(filtered);
         setSelectedStudentIds([]);
         setLoadingStudents(false);
      });
  };

  const handleSelectedStudentTransfer = async (values: any) => {
      if (selectedStudentIds.length === 0) return message.warning('请先选择学生');
      try {
          const payloadList = selectedStudentIds.map((id: number) => ({
             id,
             toGrade: values.targetGrade,
             toClass: values.targetClass,
             reason: '组织架构与班级微调'
          }));
          const res = await axiosInstance.post('/students/batch-transfer', {
             studentsList: payloadList,
             reason: '组织架构与班级微调'
          });
          message.success(`成功为 ${res.data.count || selectedStudentIds.length} 名学生调班`);
          setBatchTransferVisible(false);
          if (selectedGrade && selectedClass) {
             loadStudentsForClass(selectedGrade.grade, selectedClass.name);
          }
          loadData();
      } catch(e: any) {
          message.error(e?.response?.data?.error || '调班出现部分失败');
      }
  };

  // Campus Data Filtering
  const campusStructure = structure.filter((s: any) => (s.campus || getDefaultCampusForGrade(s.grade)) === activeCampus);
  
  // Campus Stats
  const campusGradeCount = campusStructure.length;
  const campusClassCount = campusStructure.reduce((acc: number, curr: any) => acc + (curr.classes?.length || 0), 0);
  const campusStudentCount = campusStructure.reduce((acc: number, curr: any) => acc + (curr.totalStudents || 0), 0);
  const campusWarningCount = campusStructure.reduce((acc: number, curr: any) => acc + (curr.totalWarnings || 0), 0);

  const containerVariants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } };
  const itemVariants = { hidden: { opacity: 0, scale: 0.95 }, show: { opacity: 1, scale: 1, transition: { type: 'spring' } } };

  return (
    <div className="p-4 md:p-8 font-sans min-h-screen space-y-6">
      {/* Top Navigation Bar for School Structure Sub-Modules */}
      <div className="glass-card p-2 rounded-2xl border border-white/10 flex flex-wrap items-center justify-between gap-4 max-w-7xl mx-auto shadow-lg bg-black/40 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-2">
          <button 
            type="button"
            onClick={() => setMainTab('structure')}
            className={`px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${mainTab === 'structure' ? 'bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black shadow-[0_0_15px_rgba(0,229,255,0.4)]' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}
          >
            <TeamOutlined /> 🏫 学校组织架构与班级配置
          </button>
          <button 
            type="button"
            onClick={() => setMainTab('transfers')}
            className={`px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${mainTab === 'transfers' ? 'bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black shadow-[0_0_15px_rgba(0,229,255,0.4)]' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}
          >
            <SwapRightOutlined /> 🔄 选课走班与调班工作台
          </button>
          <button 
            type="button"
            onClick={() => setMainTab('decryption')}
            className={`px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${mainTab === 'decryption' ? 'bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black shadow-[0_0_15px_rgba(0,229,255,0.4)]' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}
          >
            <LockKeyhole size={16} /> 🛡️ 防标签化解密审批与冷存
          </button>
        </div>

        <div className="text-xs font-mono text-slate-400 px-3 hidden lg:block">
          K12 SCHOOL STRUCTURE & TRANSFERS
        </div>
      </div>

      {/* View 1: 选课走班与调班工作台 */}
      {mainTab === 'transfers' && (
        <div className="max-w-7xl mx-auto">
          <ClassTransferWorkbench />
        </div>
      )}

      {/* View 2: 防标签化解密与冷存 */}
      {mainTab === 'decryption' && (
        <div className="max-w-7xl mx-auto">
          <DecryptionAndArchiveFlow 
            axiosInstance={axiosInstance} 
            studentsList={studentsList} 
            onRefreshData={loadData} 
          />
        </div>
      )}

      {/* View 3: 默认学校组织架构 */}
      {mainTab === 'structure' && (
        <div className="max-w-7xl mx-auto space-y-6">
        {/* Header with Title and Actions */}
        <div className="glass-card rounded-3xl p-6 shadow-sm border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-6">
           <div>
              <Typography.Title level={2} className="!mb-1 font-bold tracking-tight text-white flex items-center gap-3">
                 🏫 学校组织架构
              </Typography.Title>
              <div className="text-slate-400 text-sm font-medium">包含 <b>普高</b> 与 <b>高复</b> 两大板块，三级穿透式管理（校区板块 ➔ 年级 ➔ 班级 ➔ 学生个人档案）</div>
           </div>
           <div className="flex flex-wrap items-center gap-3">
                 {(user?.role === 'admin' || user?.role === 'grade_director' || user?.role === 'grade_admin' || user?.role === 'moral_leader') && (
                   <>
                     <motion.button whileTap={{ scale: 0.95 }} onClick={() => { gradeForm.setFieldsValue({ campus: activeCampus }); setCreateGradeVisible(true); }} className="px-5 py-2.5 bg-white/5 border border-white/10 hover:border-cyan-500/40 shadow-sm text-slate-300 text-sm font-medium rounded-full transition-all">＋ 新建年级</motion.button>
                     <motion.button whileTap={{ scale: 0.95 }} onClick={() => { classForm.setFieldsValue({ campus: activeCampus }); setCreateClassVisible(true); }} className="px-5 py-2.5 bg-white/5 border border-white/10 hover:border-cyan-500/40 shadow-sm text-slate-300 text-sm font-medium rounded-full transition-all">＋ 批量新建班级</motion.button>
                     <motion.button whileTap={{ scale: 0.95 }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-full shadow-md transition-all shadow-indigo-200" onClick={() => { setBatchTransferVisible(true); setSelectedStudentIds([]); }}>跨校区/升降级调班</motion.button>
                   </>
                 )}
           </div>
        </div>

        {/* Campus Switcher Segmented Bar */}
        <div className="bg-white/[0.03] p-2 rounded-2xl border border-white/10 shadow-sm mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
           <Segmented
              value={activeCampus}
              onChange={(val) => { setActiveCampus(val as any); setSelectedGrade(null); setSelectedClass(null); }}
              options={[
                 {
                    label: (
                       <div className="flex items-center gap-2 px-6 py-2.5 text-base font-bold">
                          <span>🏫 普高板块 (普通高中部)</span>
                          <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-xs font-mono">{structure.filter(s => (s.campus || getDefaultCampusForGrade(s.grade)) === '普高').length}年级</span>
                       </div>
                    ),
                    value: '普高'
                 },
                 {
                    label: (
                       <div className="flex items-center gap-2 px-6 py-2.5 text-base font-bold">
                          <span>🎓 高复板块 (高考复读部)</span>
                          <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full text-xs font-mono">{structure.filter(s => (s.campus || getDefaultCampusForGrade(s.grade)) === '高复').length}年级</span>
                       </div>
                    ),
                    value: '高复'
                 }
              ]}
              className="w-full md:w-auto p-1 bg-white/5 rounded-xl"
           />

           <div className="flex items-center gap-6 px-4 text-xs font-medium text-slate-400">
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-indigo-500"></span>年级: <b className="text-white text-sm">{campusGradeCount}</b> 个</div>
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500"></span>班级: <b className="text-white text-sm">{campusClassCount}</b> 个</div>
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500"></span>学生档案: <b className="text-white text-sm">{campusStudentCount}</b> 人</div>
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>重点预警: <b className="text-red-600 text-sm">{campusWarningCount}</b> 人</div>
           </div>
        </div>

        {/* Level 1: Grade Cards in Active Campus */}
        {loading ? (
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
               {[1,2,3].map(i => (
                 <div key={i} className="bg-white p-6 rounded-3xl border border-gray-100 animate-pulse">
                   <div className="h-6 bg-gray-200 rounded w-1/3 mb-4"></div>
                   <div className="h-4 bg-gray-100 rounded w-1/2 mb-6"></div>
                   <div className="flex gap-2"><div className="h-8 w-20 bg-gray-100 rounded-lg"></div><div className="h-8 w-20 bg-gray-100 rounded-lg"></div></div>
                 </div>
               ))}
             </div>
        ) : campusStructure.length === 0 ? (
             <motion.div initial={{opacity:0}} animate={{opacity:1}} className="text-center py-20 bg-white/[0.03] rounded-3xl border border-white/10 border-dashed">
                <div className="text-5xl text-gray-300 mb-4">{activeCampus === '普高' ? '🏫' : '🎓'}</div>
                <h3 className="text-xl font-bold text-white mb-2">{activeCampus}板块暂无年级架构</h3>
                <p className="text-gray-400 text-sm mb-4">点击右上角“新建年级”为{activeCampus}添加年级，或在批量新建班级中建立对应年级班级体系。</p>
                <Button type="primary" className="rounded-full bg-indigo-600 font-bold" onClick={() => { gradeForm.setFieldsValue({ campus: activeCampus }); setCreateGradeVisible(true); }}>+ 新建{activeCampus}年级</Button>
             </motion.div>
        ) : (
             <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {campusStructure.map((item: any) => (
                   <motion.div key={item.grade} variants={itemVariants} 
                      className="bg-white/[0.03] p-6 rounded-3xl shadow-sm border border-white/10 hover:border-cyan-500/40 hover:shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
                      onClick={() => setSelectedGrade(item)}
                   >
                     <div>
                       <div className="flex justify-between items-start mb-3">
                          <div>
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-600 mb-1 inline-block">{item.campus || activeCampus}</span>
                            <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                               {item.grade}
                            </h3>
                          </div>
                          <div className="flex items-center gap-2">
                             {item.totalWarnings > 0 && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-md font-bold shadow-sm">{item.totalWarnings}预警</span>}
                             {isFullBusinessRoleUI(user?.role) && (
                                <Button size="small" type="text" danger onClick={(e) => { e.stopPropagation(); handleDeleteGrade(item.grade); }} className="opacity-0 group-hover:opacity-100 transition-opacity">删除</Button>
                             )}
                             <div className="text-gray-300 group-hover:text-indigo-600 transition-colors text-lg font-bold">↗</div>
                          </div>
                       </div>
                       <div className="flex items-center gap-4 text-xs font-medium text-slate-400 mb-5">
                          <span>包含 <b>{item.classes.length}</b> 个班级</span>
                          <span>•</span>
                          <span>已入档 <b>{item.totalStudents || 0}</b> 名学生</span>
                       </div>
                     </div>
                     <div>
                       <div className="text-xs text-gray-400 mb-2 font-medium">班级列表 preview:</div>
                       <div className="flex flex-wrap gap-2">
                          {item.classes.slice(0, 6).map((cls:any) => (
                             <div key={cls.name} className="px-3 py-1 bg-white/5 text-slate-300 rounded-lg text-xs font-mono font-medium border border-white/10 group-hover:bg-cyan-500/10 group-hover:border-cyan-500/20 transition-colors">
                                {cls.name} {cls.studentCount ? <span className="text-gray-400 font-normal">({cls.studentCount}人)</span> : null}
                             </div>
                          ))}
                          {item.classes.length > 6 && <div className="px-3 py-1 bg-gray-50 text-gray-400 rounded-lg text-xs font-mono font-medium border border-gray-100">+{item.classes.length - 6}</div>}
                       </div>
                     </div>
                   </motion.div>
                ))}
             </motion.div>
        )}

        {/* Level 2 & Level 3 Drawer: Grade -> Class -> Student Profiles */}
        <Drawer
            title={
               <div className="flex items-center gap-3">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-600">{selectedGrade?.campus || activeCampus}</span>
                  <span className="text-xl font-bold">{selectedGrade?.grade} - 组织架构穿透（班级与学生档案）</span>
               </div>
            }
            placement="right"
            size={720}
            onClose={() => { setSelectedGrade(null); setSelectedClass(null); }}
            open={!!selectedGrade}
            styles={{ body: { padding: '24px', backgroundColor: '#0B0F17' } }}
        >
             {selectedClass ? (
                 /* Level 3: 学生个人档案列表 (Student Profile Cards) */
                 <motion.div initial={{opacity:0, x:20}} animate={{opacity:1, x:0}} className="flex flex-col h-full pb-6">
                     <div className="mb-6 bg-white/[0.03] p-5 rounded-2xl border border-white/10 shadow-sm flex justify-between items-center">
                        <div>
                           <Button type="text" onClick={() => setSelectedClass(null)} className="mb-2 text-gray-500 font-medium flex items-center -ml-2 hover:text-indigo-600">
                              <span className="text-lg mr-1">←</span> 返回 {selectedGrade?.grade} 班级列表
                           </Button>
                           <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                              {selectedGrade?.grade} {selectedClass.name}
                              <Tag color="blue" className="rounded-full px-3">{classStudents.length} 名学生全员档案</Tag>
                           </h3>
                        </div>
                        <Button type="primary" onClick={() => { classForm.setFieldsValue({ grade: selectedGrade?.grade, campus: selectedGrade?.campus || activeCampus }); setCreateClassVisible(true); }} className="rounded-full bg-indigo-600 font-bold">
                           新建/调整班级
                        </Button>
                     </div>
                     
                     <div className="flex justify-between items-center mb-4 bg-white/[0.03] px-4 py-3 rounded-xl border border-white/10 shadow-sm">
                         <Checkbox 
                            onChange={(e) => setSelectedStudentIds(e.target.checked ? classStudents.map(s=>s.id) : [])}
                            checked={selectedStudentIds.length > 0 && selectedStudentIds.length === classStudents.length}
                            indeterminate={selectedStudentIds.length > 0 && selectedStudentIds.length < classStudents.length}
                            className="font-medium text-gray-700"
                         >全选当班学生 ({selectedStudentIds.length}/{classStudents.length})</Checkbox>
                         <Button type="primary" disabled={selectedStudentIds.length===0} onClick={()=>setBatchTransferVisible(true)} className="rounded-full shadow-sm bg-indigo-600 font-bold">
                            批量调班 / 升级 ({selectedStudentIds.length})
                         </Button>
                     </div>

                     <div className="flex-1 overflow-y-auto pr-1">
                        {loadingStudents ? <div className="p-12 text-center"><Spin size="large"/></div> : classStudents.length === 0 ? (
                            <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-gray-200 text-gray-400">
                               <div className="text-3xl mb-2">📁</div>
                               <div>该班级暂无学生档案数据</div>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {classStudents.map((s: any) => {
                                   const getBadge = (lvl: number) => {
                                      if (lvl === 1) return <Tag color="red" className="font-bold">一级关注 (重度)</Tag>;
                                      if (lvl === 2) return <Tag color="orange" className="font-bold">二级关注 (中度)</Tag>;
                                      if (lvl === 3) return <Tag color="gold" className="font-bold">三级预警 (轻度)</Tag>;
                                      if (lvl === 4) return <Tag color="blue" className="font-bold">四级常态 (关注)</Tag>;
                                      return <Tag color="green">健康常态</Tag>;
                                   };
                                   return (
                                      <div key={s.id} className="p-4 bg-white/[0.03] rounded-2xl shadow-sm border border-white/10 hover:border-cyan-500/40 hover:shadow-md transition-all flex items-start gap-4 group">
                                         <Checkbox 
                                            checked={selectedStudentIds.includes(s.id)} 
                                            onChange={(e) => {
                                               if (e.target.checked) setSelectedStudentIds([...selectedStudentIds, s.id]);
                                               else setSelectedStudentIds(selectedStudentIds.filter(id => id !== s.id));
                                            }}
                                            className="mt-2"
                                         />
                                         <Avatar className="bg-indigo-100 text-indigo-700 font-bold border border-indigo-200 mt-1" size={42}>{s.name[0]}</Avatar>
                                         <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-2 mb-1">
                                               <div className="flex items-center gap-2">
                                                  <span className="font-bold text-white text-base">{s.name}</span>
                                                  <span className="text-xs font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/10">{s.studentNumber}</span>
                                                  <span className="text-xs text-gray-500">{s.gender}</span>
                                               </div>
                                               {getBadge(s.warningLevel || 0)}
                                            </div>
                                            <div className="text-xs text-slate-400 mb-2 flex items-center gap-3">
                                               <span>校区: <b>{s.campus || activeCampus}</b></span>
                                               <span>•</span>
                                               <span>年级: <b>{s.grade}</b></span>
                                               <span>•</span>
                                               <span>班级: <b>{s.class}</b></span>
                                            </div>
                                            {s.riskOverview && (
                                               <div className="text-xs bg-rose-500/10 text-rose-300 p-2 rounded-lg border border-rose-500/20 font-medium mb-2">
                                                  <b>预警风险概览:</b> {s.riskOverview}
                                               </div>
                                            )}
                                            <div className="flex items-center gap-2 pt-1 border-t border-white/10 mt-2">
                                               <Button size="small" type="link" className="p-0 font-bold text-cyan-400 hover:text-cyan-300" onClick={() => navigate(`/students/${s.id}`)}>
                                                  查看“一生一策”完整档案 ↗
                                               </Button>
                                               <span className="text-gray-200">|</span>
                                               <Button size="small" type="text" className="p-0 text-slate-400 hover:text-white" onClick={() => { setSelectedStudentIds([s.id]); setBatchTransferVisible(true); }}>
                                                  快速调班
                                               </Button>
                                            </div>
                                         </div>
                                      </div>
                                   );
                                })}
                            </div>
                        )}
                     </div>
                 </motion.div>
             ) : (
                 /* Level 2: 班级列表 Cards */
                 <motion.div initial={{opacity:0, x: -20}} animate={{opacity:1, x:0}}>
                    <div className="flex justify-between items-center mb-6 bg-white/[0.03] p-5 rounded-2xl border border-white/10 shadow-sm">
                       <div>
                          <h3 className="text-lg font-bold text-white">{selectedGrade?.grade} - 下属所有班级</h3>
                          <p className="text-xs text-gray-400 mt-0.5">点击具体班级卡片，穿透查看该班级学生个人档案列表</p>
                       </div>
                       <Button type="dashed" size="small" className="rounded-full" onClick={() => { classForm.setFieldsValue({ grade: selectedGrade?.grade, campus: selectedGrade?.campus || activeCampus }); setCreateClassVisible(true); }}>+ 新增班级</Button>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                       {selectedGrade?.classes.length === 0 && (
                          <div className="text-slate-400 col-span-2 text-center py-12 bg-white/[0.03] rounded-2xl border border-dashed border-white/10">
                             <div className="text-2xl mb-2">🏫</div>
                             该年级暂无班级数据，点击右上角新增
                          </div>
                       )}
                       {selectedGrade?.classes.map((cls:any) => (
                           <div key={cls.name} className="bg-white/[0.03] border border-white/10 hover:border-cyan-500/40 shadow-sm hover:shadow-md transition-all rounded-2xl p-5 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                onClick={() => { setSelectedClass(cls); loadStudentsForClass(selectedGrade.grade, cls.name); }}
                           >
                              <div className="flex justify-between items-start mb-3">
                                  <div>
                                     <div className="font-bold text-xl text-white group-hover:text-cyan-300 transition-colors flex items-center gap-2">
                                        {cls.name}
                                     </div>
                                     <div className="text-xs text-gray-400 mt-1 font-mono">
                                        {cls.studentCount !== undefined ? `已有 ${cls.studentCount} 名学生` : '包含学生档案'}
                                     </div>
                                  </div>
                                  <Button type="text" danger size="small" className="opacity-0 group-hover:opacity-100 h-6 w-6 p-0 rounded-full bg-red-50 hover:bg-red-500 hover:text-white transition-all transform hover:scale-110 flex items-center justify-center z-10"
                                      onClick={(e) => { e.stopPropagation(); handleDeleteClass(selectedGrade.grade, cls.name); }}
                                  >×</Button>
                              </div>

                              <div className="flex justify-between items-center pt-2 border-t border-white/10 mt-2">
                                 {cls.warningCount > 0 ? (
                                    <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-md">
                                       预警人数: {cls.warningCount}
                                    </span>
                                 ) : (
                                    <span className="text-xs text-gray-400">运行正常</span>
                                 )}
                                 <span className="text-xs font-bold text-indigo-600 group-hover:translate-x-1 transition-transform flex items-center gap-1">
                                    查看全班个人档案 ➔
                                 </span>
                              </div>
                           </div>
                       ))}
                    </div>
                 </motion.div>
             )}
        </Drawer>

        {/* Batch Transfer / Promotion Modal */}
        <Modal 
           open={batchTransferVisible} 
           onCancel={() => setBatchTransferVisible(false)} 
           title={<span className="font-bold text-lg">{selectedStudentIds.length > 0 ? `为选中的 ${selectedStudentIds.length} 名学生调班` : '跨校区/整体升降级与调班'}</span>} 
           footer={null} 
           forceRender
        >
           {selectedStudentIds.length === 0 && (
              <div className="bg-gradient-to-r from-amber-50 to-orange-50/30 text-amber-800 p-4 rounded-2xl mb-6 text-sm border border-amber-100 shadow-inner">
                 <h4 className="font-bold mb-1 flex items-center"><SwapRightOutlined className="mr-2"/> 操作说明</h4>
                 支持跨校区（普高/高复）调班或整体升学调班。目标年级填写例如“24级”或“毕业库”，即可完成学生档案全量转移。
              </div>
           )}
           <Form layout="vertical" onFinish={selectedStudentIds.length > 0 ? handleSelectedStudentTransfer : handleBatchTransfer}>
              {selectedStudentIds.length === 0 && (
                 <div className="grid grid-cols-2 gap-4 bg-gray-50/80 p-5 rounded-2xl mb-4 border border-gray-100">
                    <div className="col-span-2 text-gray-600 font-bold mb-1 border-b pb-2 flex items-center"><span className="w-2 h-2 rounded-full bg-gray-400 mr-2"></span>当前层级</div>
                    <Form.Item name="sourceGrade" label="原年级" rules={[{required: true}]} className="mb-0"><Input placeholder="如: 23级" className="rounded-xl h-11" /></Form.Item>
                    <Form.Item name="sourceClass" label="原班级 (选填)" className="mb-0"><Input placeholder="不填则影响整个年级" className="rounded-xl h-11" /></Form.Item>
                 </div>
              )}
              
              <div className="grid grid-cols-2 gap-4 bg-indigo-50/50 p-5 border border-indigo-100 rounded-2xl mb-8">
                 <div className="col-span-2 text-indigo-700 font-bold mb-1 border-b border-indigo-100/50 pb-2 flex items-center"><span className="w-2 h-2 rounded-full bg-indigo-500 mr-2 animate-pulse"></span>目标层级</div>
                 <Form.Item name="targetGrade" label="目标年级" rules={[{required: true}]} className="mb-0"><Input placeholder="如: 24级, 27级或毕业库" className="rounded-xl h-11" /></Form.Item>
                 <Form.Item name="targetClass" label="目标班级 (选填)" className="mb-0"><Input placeholder={selectedStudentIds.length > 0 ? "输入目标班级" : "不填则保持原班数字"} className="rounded-xl h-11" /></Form.Item>
              </div>
              
              <Form.Item className="mb-0">
                 <Button type="primary" htmlType="submit" className="w-full rounded-full h-12 shadow-sm font-bold text-base hover:shadow-md transition-all">执行调班操作</Button>
              </Form.Item>
           </Form>
        </Modal>

        {/* Create Grade Modal */}
        <Modal open={createGradeVisible} onCancel={() => setCreateGradeVisible(false)} title={<span className="font-bold text-lg">新建年级</span>} footer={null} forceRender >
           <Form form={gradeForm} layout="vertical" onFinish={handleCreateGrade} className="mt-4" initialValues={{ campus: activeCampus }}>
             <Form.Item name="campus" label="所属板块 (校区)" rules={[{required: true}]}>
                <Radio.Group buttonStyle="solid" className="w-full flex">
                   <Radio.Button value="普高" className="flex-1 text-center font-bold">🏫 普通高中部 (普高)</Radio.Button>
                   <Radio.Button value="高复" className="flex-1 text-center font-bold">🎓 高考复读部 (高复)</Radio.Button>
                </Radio.Group>
             </Form.Item>
             <Form.Item name="name" label="年级名称" rules={[{required: true}]} extra="建议使用规范年级命名（如 '27级'、'26级'），校区请在上方独立选择，系统将根据年份动态识别默认校区。">
                <Input placeholder="输入年级名称 (如: 27级)" className="rounded-xl h-12 bg-gray-50 hover:bg-white border-transparent hover:border-gray-300 transition-all focus:bg-white" />
             </Form.Item>
             <Form.Item className="mb-0 mt-8">
                <Button type="primary" htmlType="submit" className="w-full rounded-full h-12 font-bold text-base shadow-sm">保存年级记录</Button>
             </Form.Item>
           </Form>
        </Modal>

        {/* Create Class Modal */}
        <Modal open={createClassVisible} onCancel={() => setCreateClassVisible(false)} title={<span className="font-bold text-lg">批量新建班级</span>} footer={null} forceRender width={480}>
           <Form form={classForm} layout="vertical" onFinish={handleCreateClass} className="mt-4" initialValues={{ campus: activeCampus }}>
             <Form.Item name="campus" label="所属板块 (校区)" rules={[{required: true}]}>
                <Radio.Group buttonStyle="solid" className="w-full flex">
                   <Radio.Button value="普高" className="flex-1 text-center font-bold">🏫 普高板块</Radio.Button>
                   <Radio.Button value="高复" className="flex-1 text-center font-bold">🎓 高复板块</Radio.Button>
                </Radio.Group>
             </Form.Item>
             <Form.Item name="grade" label="所属年级" rules={[{required: true}]} extra="说明：系统将自动提取年级名称中的数字前缀以命名班级。">
                <Select placeholder="选择年级" className="h-12 w-full" showSearch>
                   {structure.map(g => <Option key={g.grade} value={g.grade}>{g.grade} ({g.campus || '普高'})</Option>)}
                </Select>
             </Form.Item>
             <div className="grid grid-cols-2 gap-4">
               <Form.Item name="startClass" label="起始班级序号" rules={[{required: true}]}>
                  <Input type="number" min={1} placeholder="如: 1" className="rounded-xl h-12 bg-gray-50 border-transparent focus:bg-white transition-all"/>
               </Form.Item>
               <Form.Item name="endClass" label="结束班级序号" rules={[{required: true}]}>
                  <Input type="number" min={1} placeholder="如: 20" className="rounded-xl h-12 bg-gray-50 border-transparent focus:bg-white transition-all"/>
               </Form.Item>
             </div>
             <p className="text-xs text-gray-500 bg-gray-50 p-3 rounded-lg mb-6 leading-relaxed">
               如需新建由1班到20班（即2301班到2320班）的架构，起始填 <b>1</b>，结束填 <b>20</b>。<br/>
               系统将自动排查重复项并进行合并，不会覆盖原有数据。
             </p>
             <Form.Item className="mb-0">
                <Button type="primary" htmlType="submit" className="w-full rounded-full h-12 font-bold text-base shadow-sm hover:shadow-md transition-all bg-indigo-600 hover:bg-indigo-700 border-none">建立班级体系</Button>
             </Form.Item>
           </Form>
        </Modal>
        </div>
      )}
    </div>
  );
}

function UserManagement() {
  const [users, setUsers] = useState<any[]>([]);
  const [structure, setStructure] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isBatchModalVisible, setIsBatchModalVisible] = useState(false);
  const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
  const [editUserModalVisible, setEditUserModalVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [editForm] = Form.useForm();
  
  const handleEditUserStart = (record: any) => {
      setEditingUser(record);
      setSelectedRole(record.role);
      let initialGrades: any;
      if (record.role === 'psychology_teacher') {
          initialGrades = record.assignedGrades || (record.grade ? record.grade.split(',').map((s: string) => s.trim()).filter(Boolean) : []);
      } else {
          initialGrades = Array.isArray(record.assignedGrades) ? record.assignedGrades[0] : (record.grade ? record.grade.split(',')[0].trim() : record.grade);
      }
      const firstGrade = Array.isArray(initialGrades) ? initialGrades[0] : initialGrades;
      setSelectedGradeForClass(firstGrade);
      editForm.setFieldsValue({
          role: record.role,
          name: record.name,
          username: record.username,
          grade: initialGrades,
          class: record.class
      });
      setEditUserModalVisible(true);
  };
  
  const handleEditUserSubmit = async (values: any) => {
      try {
          const payload = { ...values };

          let assignedGrades: string[] = [];
          if (payload.role === 'psychology_teacher') {
              if (Array.isArray(payload.grade)) {
                  assignedGrades = payload.grade;
              } else if (typeof payload.grade === 'string' && payload.grade.trim()) {
                  assignedGrades = payload.grade.split(',').map((s: string) => s.trim()).filter(Boolean);
              }
              if (assignedGrades.length === 0) {
                  message.warning("专职心理老师必须至少勾选分配一个负责年级！");
                  return;
              }
              payload.grade = assignedGrades.join(',');
              payload.assignedGrades = [...assignedGrades];
          } else {
              const singleGrade = Array.isArray(payload.grade) ? payload.grade[0] : payload.grade;
              payload.grade = singleGrade || '';
              payload.assignedGrades = singleGrade ? [singleGrade] : [];
          }

          const res = await axiosInstance.put(`/users/${editingUser.id}`, payload);
          const updatedUser = res.data;

          // 1. Update userList (users) state
          setUsers(prev => prev.map(u => {
              if (u.id === editingUser.id) {
                  return {
                      ...u,
                      ...updatedUser,
                      assignedGrades: payload.assignedGrades
                  };
              }
              return u;
          }));

          // 2. If editing current logged-in user, sync currentUser in localStorage
          const authData = getAuthData();
          if (authData.user && authData.user.id === editingUser.id) {
              const updatedCurrentUser = {
                  ...authData.user,
                  ...updatedUser,
                  assignedGrades: payload.assignedGrades
              };
              localStorage.setItem('user', JSON.stringify(updatedCurrentUser));
          }

          // 3. Close modal and show feedback toast
          setEditUserModalVisible(false);
          message.success("账号权限与负责年级已成功更新生效！");
          loadUsers();
      } catch(e: any) {
          message.error(e?.response?.data?.error || '编辑失败');
      }
  };
  const [form] = Form.useForm();
  const [selectedRole, setSelectedRole] = useState('admin');
  const [selectedGradeForClass, setSelectedGradeForClass] = useState<string | null>(null);

  const loadUsers = () => {
    setLoading(true);
    axiosInstance.get('/users').then(res => {
      const list = Array.isArray(res.data) ? res.data : [];
      const formatted = list.map((u: any) => ({
        ...u,
        assignedGrades: u.assignedGrades || (u.grade ? u.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : [])
      }));
      setUsers(formatted);
      setLoading(false);
    }).catch(err => {
      setLoading(false);
    });
  };

  useEffect(() => {
    loadUsers();
    axiosInstance.get('/structure').then(res => {
       setStructure(Array.isArray(res.data) ? res.data : []);
    });
  }, []);

  const handleToggleLock = async (user: any) => {
    try {
      await axiosInstance.put(`/users/${user.id}`, { isLocked: !user.isLocked });
      message.success('状态已更新');
      loadUsers();
    } catch(e) {
      message.error('操作失败');
    }
  };

  const handleUserDelete = async (id: number) => {
    Modal.confirm({
      title: '确认删除用户?',
      content: '删除后无法恢复，确定操作吗？',
      okText: '确认',
      cancelText: '取消',
      onOk: async () => {
        try {
          await axiosInstance.delete(`/users/${id}`);
          message.success('用户已删除');
          loadUsers();
        } catch (e) {
          message.error('删除失败');
        }
      }
    });
  };

  const handleResetPassword = async (user: any) => {
    Modal.confirm({
      title: '重置密码',
      content: `确定要将 ${user.name} 的密码重置为 123456 吗？`,
      onOk: async () => {
        try {
          await axiosInstance.put(`/users/${user.id}`, { password: '123456' });
          message.success('密码已重置');
        } catch(e) {
          message.error('重置失败');
        }
      }
    });
  };

  const handleBatchSubmit = async (values: any) => {
    try {
       const { grade } = values;
       const gradeInfo = structure.find(s => s.grade === grade);
       if (!gradeInfo || !gradeInfo.classes || gradeInfo.classes.length === 0) {
           return message.warning('该年级下没有已有班级，请先在学校架构中新建班级');
       }
       const classesToCreate = gradeInfo.classes;
       let successCount = 0;
       for (const cls of classesToCreate) {
          const className = cls.name;
          try {
              await axiosInstance.post('/users', {
                  username: className,
                  name: `${grade}${className}班主任`,
                  password: '123456',
                  role: 'head_teacher',
                  grade: grade,
                  class: className
              });
              successCount++;
          } catch(e) {
              // ignore duplicate
          }
       }
       message.success(`成功为您已建班级生成 ${successCount} 个班主任账号`);
       setIsBatchModalVisible(false);
       loadUsers();
    } catch(e) {
       message.error('批量生成失败');
    }
  };

  const handleCreateSubmit = async (values: any) => {
     try {
       const payload = { ...values };

       let assignedGrades: string[] = [];
       if (payload.role === 'psychology_teacher') {
           if (Array.isArray(payload.grade)) {
               assignedGrades = payload.grade;
           } else if (typeof payload.grade === 'string' && payload.grade.trim()) {
               assignedGrades = payload.grade.split(',').map((s: string) => s.trim()).filter(Boolean);
           }
           if (assignedGrades.length === 0) {
               message.warning("心理老师必须至少勾选分配一个负责年级！");
               return;
           }
           payload.grade = assignedGrades.join(',');
           payload.assignedGrades = [...assignedGrades];
       } else if (payload.role === 'grade_director' || payload.role === 'head_teacher') {
           const singleGrade = Array.isArray(payload.grade) ? payload.grade[0] : payload.grade;
           payload.grade = singleGrade || '';
           payload.assignedGrades = singleGrade ? [singleGrade] : [];
       }

       if (payload.role === 'head_teacher') {
          payload.username = payload.class; // Class ID is username
          payload.password = payload.password || '123456';
       }

       await axiosInstance.post('/users', payload);
       message.success('用户账号创建成功！');
       setIsCreateModalVisible(false);
       loadUsers();
       form.resetFields();
     } catch(e: any) {
       message.error(e?.response?.data?.error || '创建失败，账号可能已存在');
     }
  };

  const columns = [
    { title: '登录账号', dataIndex: 'username', key: 'username' },
    { title: '姓名', dataIndex: 'name', key: 'name' },
    { title: '角色', dataIndex: 'role', key: 'role', render: (role: string) => {
        const roleMap: any = { admin: '系统管理员', psychology_teacher: '心理教师', head_teacher: '班主任', grade_director: '年级主任' };
        return roleMap[role] || role;
    }},
    { title: '管辖范围 / 年级班级', key: 'scope', render: (_: any, record: any) => {
        if (record.class) return <Tag color="geekblue">{record.grade} {record.class}</Tag>;
        if (record.grade) {
            const grades = record.grade.split(',').map((g: string) => g.trim()).filter(Boolean);
            if (grades.length > 1) {
                return (
                   <Space size={4} wrap>
                      <Tag color="purple" className="font-bold">跨年级 ({grades.length}个年级)</Tag>
                      {grades.map((g: string) => <Tag key={g} color="blue">{g}</Tag>)}
                   </Space>
                );
            }
            return <Tag color="blue">{record.grade}</Tag>;
        }
        return <Tag color="green">全校范围</Tag>;
    }},
    { title: '状态', dataIndex: 'isLocked', key: 'isLocked', render: (locked: boolean) => <Tag color={locked ? 'red' : 'green'}>{locked ? '锁定' : '正常'}</Tag> },
    { title: '操作', key: 'action', render: (_: any, record: any) => (
      <Space>
        {record.role !== 'admin' && <Button size="small" onClick={() => handleEditUserStart(record)}>编辑权限</Button>}
        <Button size="small" type="dashed" onClick={() => handleResetPassword(record)}>重置密码</Button>
        <Button size="small" danger={!record.isLocked} onClick={() => handleToggleLock(record)}>{record.isLocked ? '解锁' : '锁定'}</Button>
        {record.role !== 'admin' && <Button size="small" danger onClick={() => handleUserDelete(record.id)}>删除</Button>}
      </Space>
    )}
  ];

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white">用户管理</h2>
          <p className="text-gray-500 text-sm mt-1">支持心理老师、年级主任跨多年级管理配置</p>
        </div>
        <Space>
          <Button type="primary" onClick={() => { form.resetFields(); setIsCreateModalVisible(true); }}>新增用户</Button>
          <Button onClick={() => setIsBatchModalVisible(true)}>批量生成班主任账号</Button>
        </Space>
      </div>
      <div className="bg-white/[0.03] rounded-2xl shadow-sm border border-white/10 overflow-hidden" style={{ minHeight: 400 }}>
         {/* @ts-ignore - bypassing antd nested types issue */}
        <Table dataSource={users} columns={columns} rowKey="id" loading={loading} />
      </div>

      <Modal title="编辑用户权限" open={editUserModalVisible} onCancel={() => setEditUserModalVisible(false)} footer={null} forceRender>
        <Form layout="vertical" form={editForm} onFinish={handleEditUserSubmit} onValuesChange={(c, v) => { 
            if (c.role) setSelectedRole(c.role); 
            if (c.grade) {
                const firstG = Array.isArray(c.grade) ? c.grade[0] : c.grade;
                setSelectedGradeForClass(firstG);
            } 
        }}>
             <Form.Item name="name" label="姓名 (真实姓名)" rules={[{required: true}]}><Input/></Form.Item>
             <Form.Item name="role" label="角色权限" rules={[{required: true}]}>
              <Select>
                 <Option value="psychology_teacher">专职心理教师</Option>
                 <Option value="grade_director">年级主任</Option>
                 <Option value="head_teacher">班主任</Option>
              </Select>
           </Form.Item>
           
           {selectedRole === 'psychology_teacher' && (
               <Form.Item name="grade" label="负责年级 (支持勾选跨多个年级)" rules={[{required: true, message: '请至少勾选一个负责年级'}]} extra="心理老师专属：可同时勾选管理多个年级（例如：同时勾选26级、25级）">
                 <Checkbox.Group className="w-full grid grid-cols-2 gap-2">
                   {structure.map((g: any) => (
                     <div key={g.grade} className="border border-slate-200 p-2.5 rounded-xl hover:border-cyan-500 bg-slate-50/60 hover:bg-white transition-all flex items-center">
                       <Checkbox value={g.grade} className="font-bold text-slate-800 text-xs">
                         {g.grade} <span className="text-[10px] text-slate-400 font-normal">({g.campus || '普高'})</span>
                       </Checkbox>
                     </div>
                   ))}
                 </Checkbox.Group>
               </Form.Item>
           )}

           {selectedRole === 'grade_director' && (
               <Form.Item name="grade" label="管辖年级 (单选限定)" rules={[{required: true, message: '请选择管辖年级'}]} extra="年级主任权限边界：严格限定单选绑定单一管辖年级">
                 <Select placeholder="选择管辖单年级" showSearch>
                   {structure.map((g: any) => <Option key={g.grade} value={g.grade}>{g.grade}</Option>)}
                 </Select>
               </Form.Item>
           )}

           {selectedRole === 'head_teacher' && (
              <>
                <Form.Item name="grade" label="所属年级" rules={[{required: true}]}>
                   <Select placeholder="选择单项年级" showSearch onChange={(val) => setSelectedGradeForClass(val)}>
                      {structure.map(g => <Option key={g.grade} value={g.grade}>{g.grade}</Option>)}
                   </Select>
                </Form.Item>
                <Form.Item name="class" label="负责班级" rules={[{required: true}]}>
                   <Select showSearch placeholder="选择负责班级">
                      {structure.find(g => g.grade === selectedGradeForClass)?.classes.map((c: any) => <Option key={c.name} value={c.name}>{c.name}</Option>)}
                   </Select>
                </Form.Item>
              </>
           )}
           <Form.Item className="mt-6 mb-0">
              <Button type="primary" htmlType="submit" className="w-full rounded-full h-11 font-bold">保存更改</Button>
           </Form.Item>
        </Form>
      </Modal>

      <Modal title="新增系统用户" open={isCreateModalVisible} onCancel={() => setIsCreateModalVisible(false)} footer={null} forceRender>
        <Form layout="vertical" form={form} onFinish={handleCreateSubmit} onValuesChange={(c, v) => { 
            if (c.role) setSelectedRole(c.role); 
            if (c.grade) {
                const firstG = Array.isArray(c.grade) ? c.grade[0] : c.grade;
                setSelectedGradeForClass(firstG);
            } 
        }} initialValues={{ role: 'admin' }}>
           <Form.Item name="role" label="角色权限" rules={[{required: true}]}>
              <Select>
                 <Option value="admin">系统管理员</Option>
                 <Option value="psychology_teacher">专职心理教师</Option>
                 <Option value="grade_director">年级主任</Option>
                 <Option value="head_teacher">班主任</Option>
              </Select>
           </Form.Item>
           
           {selectedRole !== 'head_teacher' && (
              <>
                 <Form.Item name="username" label="登录账号 (不可重复)" rules={[{required: true}]}><Input placeholder="例如: teacher_zhang"/></Form.Item>
                 <Form.Item name="password" label="初始密码" rules={[{required: true}]}><Input.Password placeholder="设置初始密码"/></Form.Item>
              </>
           )}

           <Form.Item name="name" label="姓名 (真实姓名)" rules={[{required: true}]}><Input placeholder="例如: 张老师"/></Form.Item>

           {selectedRole === 'psychology_teacher' && (
               <Form.Item name="grade" label="负责年级 (支持勾选跨多个年级)" rules={[{required: true, message: '请至少勾选一个负责年级'}]} extra="心理老师专属：可同时勾选管理多个年级（例如：同时勾选26级、25级）">
                 <Checkbox.Group className="w-full grid grid-cols-2 gap-2">
                   {structure.map((item: any) => (
                     <div key={item.grade} className="border border-slate-200 p-2.5 rounded-xl hover:border-cyan-500 bg-slate-50/60 hover:bg-white transition-all flex items-center">
                       <Checkbox value={item.grade} className="font-bold text-slate-800 text-xs">
                         {item.grade} <span className="text-[10px] text-slate-400 font-normal">({item.campus || '普高'})</span>
                       </Checkbox>
                     </div>
                   ))}
                 </Checkbox.Group>
               </Form.Item>
           )}

           {selectedRole === 'grade_director' && (
               <Form.Item name="grade" label="管辖年级 (单选限定)" rules={[{required: true, message: '请选择管辖年级'}]} extra="年级主任权限边界：严格限定单选绑定单一管辖年级">
                 <Select placeholder="选择管辖单年级" showSearch>
                   {structure.map((item: any) => <Option key={item.grade} value={item.grade}>{item.grade}</Option>)}
                 </Select>
               </Form.Item>
           )}

           {selectedRole === 'head_teacher' && (
              <>
                 <Form.Item name="grade" label="所属年级" rules={[{required: true}]}>
                    <Select placeholder="选择所属年级" onChange={(val) => setSelectedGradeForClass(val)}>
                        {structure.map((item: any) => <Option key={item.grade} value={item.grade}>{item.grade}</Option>)}
                    </Select>
                 </Form.Item>
                 <Form.Item name="class" label="负责班级" rules={[{required: true}]}>
                    <Select placeholder="选择负责班级">
                        {(structure.find((s:any)=>s.grade===selectedGradeForClass)?.classes || []).map((cls: any) => 
                           <Option key={cls.name} value={cls.name}>{cls.name}</Option>
                        )}
                    </Select>
                 </Form.Item>
                 <div className="bg-blue-50 text-blue-600 p-3 rounded mb-4 text-sm font-medium">
                    提示：班主任的登录账号将自动设置为班级号，初始密码默认为 123456。
                 </div>
              </>
           )}

           <Form.Item className="mt-6 mb-0">
             <Button type="primary" htmlType="submit" className="w-full rounded-full h-11 font-bold">创建用户账号</Button>
           </Form.Item>
        </Form>
      </Modal>

      <Modal 
         title="批量生成班主任账号" 
         open={isBatchModalVisible} 
         onCancel={() => setIsBatchModalVisible(false)}
         footer={null}
      >
         <Form onFinish={handleBatchSubmit} layout="vertical">
            <Form.Item label="目标年级" name="grade" rules={[{ required: true }]} extra="系统将为该年级下所有未分配的已建班级生成班主任账号。">
               <Select placeholder="请选择年级">
                   {structure.map((item: any) => <Option key={item.grade} value={item.grade}>{item.grade}</Option>)}
               </Select>
            </Form.Item>
            <Form.Item>
               <Button type="primary" htmlType="submit" className="w-full">为已建班级生成账号</Button>
            </Form.Item>
         </Form>
      </Modal>
    </div>
  );
}

function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);

  // Filters
  const [actionFilter, setActionFilter] = useState<string>('');
  const [targetTypeFilter, setTargetTypeFilter] = useState<string>('');
  const [actorNameFilter, setActorNameFilter] = useState<string>('');
  const [requestIdFilter, setRequestIdFilter] = useState<string>('');
  const [exporting, setExporting] = useState(false);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { page, pageSize };
      if (actionFilter) params.action = actionFilter;
      if (targetTypeFilter) params.targetType = targetTypeFilter;
      if (actorNameFilter.trim()) params.actorName = actorNameFilter.trim();
      if (requestIdFilter.trim()) params.requestId = requestIdFilter.trim();

      const res = await axiosInstance.get('/audit-logs', { params });
      if (res.data) {
        setLogs(res.data.logs || []);
        setTotal(res.data.total || 0);
      }
    } catch (err: any) {
      // Fallback to legacy endpoint if needed
      try {
        const fallbackRes = await axiosInstance.get('/audit');
        const list = Array.isArray(fallbackRes.data) ? fallbackRes.data : [];
        setLogs(list);
        setTotal(list.length);
      } catch {
        message.error('加载审计日志失败');
      }
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, actionFilter, targetTypeFilter, actorNameFilter, requestIdFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleExport = async (format: 'json' | 'csv' = 'json') => {
    setExporting(true);
    try {
      const params: any = { format };
      if (actionFilter) params.action = actionFilter;
      if (targetTypeFilter) params.targetType = targetTypeFilter;
      if (actorNameFilter.trim()) params.actorName = actorNameFilter.trim();
      if (requestIdFilter.trim()) params.requestId = requestIdFilter.trim();

      const res = await axiosInstance.get('/audit-logs/export', { params, responseType: 'blob' });
      const blob = new Blob([res.data], { type: format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-${dayjs().format('YYYYMMDD-HHmmss')}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      message.success('审计日志已导出');
    } catch {
      message.error('导出审计日志失败');
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    {
      title: '时间 / Request ID',
      key: 'timeReq',
      width: 220,
      render: (_: any, r: any) => (
        <div>
          <div className="font-mono text-xs text-white">
            {r.timestamp ? new Date(r.timestamp).toLocaleString('zh-CN', { hour12: false }) : '-'}
          </div>
          {r.requestId && (
            <Tag color="geekblue" className="text-[10px] font-mono mt-1">
              req: {r.requestId.slice(0, 8)}...
            </Tag>
          )}
        </div>
      )
    },
    {
      title: '操作人',
      key: 'actor',
      width: 170,
      render: (_: any, r: any) => (
        <div>
          <div className="font-bold text-white text-xs">
            {r.actorNameSnapshot || r.user?.name || '系统 / 未知'}
          </div>
          <div className="text-[11px] text-slate-400">
            {r.actorRoleSnapshot || r.user?.role || '-'}
          </div>
        </div>
      )
    },
    {
      title: '动作',
      dataIndex: 'action',
      key: 'action',
      width: 130,
      render: (val: string) => {
        const color = val?.includes('DELETE') || val?.includes('REJECT')
          ? 'red'
          : val?.includes('CREATE') || val?.includes('APPROVE')
          ? 'green'
          : 'cyan';
        return <Tag color={color} className="font-bold">{val}</Tag>;
      }
    },
    {
      title: '目标实体',
      key: 'target',
      width: 130,
      render: (_: any, r: any) => (
        <div>
          <Tag color="default">{r.targetType || '-'}</Tag>
          {r.targetId && <span className="font-mono text-xs text-slate-400">#{r.targetId}</span>}
        </div>
      )
    },
    {
      title: '详细说明 / 事由',
      dataIndex: 'details',
      key: 'details',
      render: (val: string, r: any) => (
        <div className="text-xs text-slate-300 max-w-md">
          <span>{val || '-'}</span>
          {r.extra && typeof r.extra === 'object' && Object.keys(r.extra).length > 0 && (
            <div className="mt-1 p-1.5 bg-black/40 rounded border border-white/5 font-mono text-[10px] text-slate-400 overflow-x-auto">
              {JSON.stringify(r.extra)}
            </div>
          )}
        </div>
      )
    },
    {
      title: '状态',
      key: 'status',
      width: 100,
      render: (_: any, r: any) => {
        const isOk = r.success !== false && (!r.statusCode || r.statusCode < 400);
        return (
          <Tag color={isOk ? 'green' : 'red'} className="font-bold">
            {r.statusCode || (isOk ? '200' : 'ERR')}
          </Tag>
        );
      }
    },
    {
      title: 'IP 地址',
      dataIndex: 'ipAddress',
      key: 'ipAddress',
      width: 130,
      render: (v: string) => <span className="font-mono text-xs text-slate-500">{v || '-'}</span>
    }
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-white/10">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <FileTextOutlined className="text-[#00E5FF]" /> 系统全景安全与审计日志
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            不可篡改的安全审计日志：记录所有敏感档案调阅、两级解密审批、微上报流转、异常访问与管理操作。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => handleExport('json')}
            loading={exporting}
            className="bg-white/10 hover:bg-white/20 text-white rounded-xl border-white/20 text-xs"
          >
            导出 JSON
          </Button>
          <Button
            type="primary"
            onClick={() => handleExport('csv')}
            loading={exporting}
            className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold rounded-xl border-none text-xs"
          >
            导出 CSV
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="glass-card p-4 rounded-2xl border border-white/10 flex flex-wrap items-center gap-3">
        <Input
          placeholder="搜索操作人姓名"
          value={actorNameFilter}
          onChange={e => setActorNameFilter(e.target.value)}
          onPressEnter={fetchLogs}
          className="w-40 rounded-xl text-xs"
          allowClear
        />
        <Input
          placeholder="搜索 Request ID"
          value={requestIdFilter}
          onChange={e => setRequestIdFilter(e.target.value)}
          onPressEnter={fetchLogs}
          className="w-48 rounded-xl text-xs font-mono"
          allowClear
        />
        <Select
          placeholder="操作动作筛选"
          value={actionFilter || undefined}
          onChange={val => setActionFilter(val || '')}
          className="w-44"
          allowClear
          options={[
            { value: 'VIEW', label: 'VIEW (查看档案)' },
            { value: 'CREATE_ARCHIVE_ACCESS_REQUEST', label: 'CREATE_ARCHIVE_ACCESS_REQUEST (调阅申请)' },
            { value: 'PSYCHOLOGY_REVIEW_ARCHIVE_ACCESS', label: 'PSYCHOLOGY_REVIEW (初审)' },
            { value: 'ADMIN_REVIEW_ARCHIVE_ACCESS', label: 'ADMIN_REVIEW (终审)' },
            { value: 'CREATE_MICRO_REPORT', label: 'CREATE_MICRO_REPORT (3秒微上报)' },
            { value: 'UPDATE', label: 'UPDATE (更新)' },
            { value: 'DELETE', label: 'DELETE (删除)' },
          ]}
        />
        <Select
          placeholder="目标实体筛选"
          value={targetTypeFilter || undefined}
          onChange={val => setTargetTypeFilter(val || '')}
          className="w-40"
          allowClear
          options={[
            { value: 'student', label: 'student (学生档案)' },
            { value: 'ArchiveAccessRequest', label: 'ArchiveAccessRequest (调阅申请)' },
            { value: 'ObservationRecord', label: 'ObservationRecord (微上报)' },
            { value: 'Consultation', label: 'Consultation (咨询记录)' },
            { value: 'user', label: 'user (系统账号)' },
          ]}
        />
        <Button
          type="primary"
          onClick={fetchLogs}
          className="bg-[#00E5FF] text-black font-bold rounded-xl border-none text-xs"
        >
          查询
        </Button>
        <Button
          onClick={() => {
            setActionFilter('');
            setTargetTypeFilter('');
            setActorNameFilter('');
            setRequestIdFilter('');
          }}
          className="rounded-xl border-white/20 text-slate-300 text-xs"
        >
          重置
        </Button>
      </div>

      <div className="glass-card p-4 rounded-3xl border border-white/10 overflow-hidden">
        <Table
          dataSource={logs}
          columns={columns}
          rowKey="id"
          loading={loading}
          size="middle"
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            }
          }}
          className="custom-table"
        />
      </div>
    </div>
  );
}

function ClassTransferWorkbench() {
  const { user } = getAuthData();
  const [activeTab, setActiveTab] = useState<'excel' | 'single' | 'logs' | 'rbac'>('excel');
  const [students, setStudents] = useState<any[]>([]);
  const [structure, setStructure] = useState<any[]>([]);
  const [transferLogs, setTransferLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Single Transfer Form
  const [singleForm] = Form.useForm();
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [searchKw, setSearchKw] = useState('');

  // Excel Upload State
  const [excelData, setExcelData] = useState<any[]>([]);
  const [excelLoading, setExcelLoading] = useState(false);
  const [excelBatchReason, setExcelBatchReason] = useState('年级选课走班批量分班调整');

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [stuRes, structRes, transferLogsRes, auditRes] = await Promise.all([
        axiosInstance.get('/students'),
        axiosInstance.get('/structure'),
        axiosInstance.get('/transfer-logs').catch(() => ({ data: [] })),
        axiosInstance.get('/audit').catch(() => ({ data: [] }))
      ]);
      const stuList = Array.isArray(stuRes.data) ? stuRes.data : [];
      setStudents(stuList);
      setStructure(Array.isArray(structRes.data) ? structRes.data : []);

      const logsFromDb = Array.isArray(transferLogsRes.data) ? transferLogsRes.data : [];
      setTransferLogs(logsFromDb);
    } catch(e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const downloadExcelTemplate = () => {
    const templateData = [
      { '学号': '2025001', '姓名': '张三', '原班级': '2501班', '新年级': '25级', '新班级': '2503班', '调班原因': '选课走班物化生组合' },
      { '学号': '2025002', '姓名': '李四', '原班级': '2501班', '新年级': '25级', '新班级': '2505班', '调班原因': '选课走班政史地组合' },
      { '学号': '2025003', '姓名': '王五', '原班级': '2502班', '新年级': '25级', '新班级': '2502班', '调班原因': '选科组合微调' }
    ];
    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "选课分班导入模板");
    XLSX.writeFile(wb, "选课走班批量分班导入模板.xlsx");
  };

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet);

        const parsedRows = jsonData.map((row, idx) => {
          const studentNumber = row['学号'] || row['身份证号'] || row['学籍号'] || '';
          const name = row['姓名'] || row['学生姓名'] || '';
          const toGrade = row['新年级'] || row['目标年级'] || row['年级'] || '25级';
          const toClass = row['新班级'] || row['目标班级'] || row['班级'] || '';
          const fromClass = row['原班级'] || '';
          const reason = row['调班原因'] || row['异动原因'] || row['备注'] || excelBatchReason;

          let matched = null;
          if (studentNumber) {
            matched = students.find(s => String(s.studentNumber) === String(studentNumber));
          }
          if (!matched && name) {
            const matches = students.filter(s => s.name === name);
            if (matches.length === 1) matched = matches[0];
            else if (matches.length > 1 && fromClass) {
              matched = matches.find(s => (s.class && s.class.includes(fromClass)) || (fromClass && fromClass.includes(s.class)));
            }
          }

          return {
            key: idx,
            studentNumber: studentNumber || matched?.studentNumber || '-',
            name: name || matched?.name || '未知',
            fromGrade: matched?.grade || row['原年级'] || '未知年级',
            fromClass: matched?.class || fromClass || '原班级',
            toGrade,
            toClass,
            reason,
            matchedStudentId: matched?.id || null,
            status: matched ? 'matched' : (name ? 'new_student' : 'invalid')
          };
        });

        setExcelData(parsedRows);
        message.success(`成功解析 Excel 选课分班表，共计 ${parsedRows.length} 条有效记录`);
      } catch(err) {
        message.error('Excel 文件格式解析失败，请检查文件编码与文件结构');
      }
    };
    reader.readAsArrayBuffer(file);
    return false;
  };

  const executeExcelBatchTransfer = async () => {
    if (excelData.length === 0) {
      return message.warning('请先导入选课分班 Excel 文件');
    }
    setExcelLoading(true);
    try {
      const payloadList = excelData.map(d => ({
        id: d.matchedStudentId,
        studentNumber: d.studentNumber,
        name: d.name,
        fromClass: d.fromClass,
        toGrade: d.toGrade,
        toClass: d.toClass,
        reason: d.reason || excelBatchReason
      }));

      const res = await axiosInstance.post('/students/batch-transfer', {
        studentsList: payloadList,
        reason: excelBatchReason
      });

      message.success(`选课走班分班调整成功！已为 ${res.data.count || 0} 名学生更新班级及心理档案关联`);
      setExcelData([]);
      loadAllData();
    } catch(e: any) {
      message.error(e?.response?.data?.error || '批量分班处理失败');
    } finally {
      setExcelLoading(false);
    }
  };

  const handleSingleTransfer = async (values: any) => {
    if (!selectedStudent) return message.warning('请选择要调班的学生');
    try {
      await axiosInstance.post(`/students/${selectedStudent.id}/transfer`, {
        toGrade: values.toGrade,
        toClass: values.toClass,
        reason: values.reason
      });
      message.success(`调班成功：【${selectedStudent.name}】已成功调至 ${values.toGrade || selectedStudent.grade} ${values.toClass}`);
      singleForm.resetFields();
      setSelectedStudent(null);
      loadAllData();
    } catch(e: any) {
      message.error(e?.response?.data?.error || '办理学籍调班失败');
    }
  };

  const filteredStudents = searchKw.trim() 
    ? students.filter(s => (s.name || '').includes(searchKw) || String(s.studentNumber || '').includes(searchKw) || (s.class || '').includes(searchKw))
    : [];

  const excelColumns = [
    { title: '匹配状态', dataIndex: 'status', key: 'status', render: (st: string) => {
        if (st === 'matched') return <Tag color="green">✓ 匹配已有库档案 (档案随人走)</Tag>;
        if (st === 'new_student') return <Tag color="blue">+ 新建档案并分配班级</Tag>;
        return <Tag color="red">! 无法匹配</Tag>;
    }},
    { title: '学号 / 标识', dataIndex: 'studentNumber', key: 'studentNumber', render: (v: string) => <span className="font-mono text-cyan-400">{v}</span> },
    { title: '学生姓名', dataIndex: 'name', key: 'name', render: (v: string) => <span className="font-bold text-white">{v}</span> },
    { title: '原班级', key: 'from', render: (_: any, r: any) => <Tag color="default" className="bg-white/10 text-slate-300 border-white/20">{r.fromGrade} {r.fromClass}</Tag> },
    { title: '目标班级 (走班/新班)', key: 'to', render: (_: any, r: any) => <Tag color="cyan" className="font-bold bg-[#00E5FF]/20 text-[#00E5FF] border-[#00E5FF]/40">{r.toGrade || '25级'} {r.toClass}</Tag> },
    { title: '调班/选课原因', dataIndex: 'reason', key: 'reason', render: (r: string) => <span className="text-xs text-slate-400">{r}</span> }
  ];

  return (
    <div className="p-6 md:p-8 min-h-screen">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="glass-card p-6 rounded-3xl border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
           <div>
              <div className="flex items-center gap-3">
                 <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#00E5FF] to-[#00E676] text-black flex items-center justify-center font-bold shadow-[0_0_15px_rgba(0,229,255,0.4)]">
                    <SwapRightOutlined className="text-xl" />
                 </div>
                 <div>
                    <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
                      学籍异动与选课走班管理系统
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/30 font-mono font-normal">K12-MODULE</span>
                    </h1>
                    <p className="text-slate-400 text-xs mt-1">支持选课分班批量 Excel 导入、个别调班履历追踪与年级组数据隔离安全权限</p>
                 </div>
              </div>
           </div>
           
           <div className="flex flex-wrap items-center gap-2 bg-white/5 p-1.5 rounded-2xl border border-white/10">
              <button 
                 onClick={() => setActiveTab('excel')}
                 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'excel' ? 'bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}
              >
                 📊 选课批量分班
              </button>
              <button 
                 onClick={() => setActiveTab('single')}
                 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'single' ? 'bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}
              >
                 👤 日常单人转班办理
              </button>
              <button 
                 onClick={() => setActiveTab('logs')}
                 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'logs' ? 'bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}
              >
                 📜 异动调班履历全库
              </button>
              <button 
                 onClick={() => setActiveTab('rbac')}
                 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'rbac' ? 'bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}
              >
                 🛡️ 年级组数据隔离权限
              </button>
           </div>
        </div>

        {/* Tab 1: Excel Batch Reorganization */}
        {activeTab === 'excel' && (
           <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                 <div className="md:col-span-2 glass-card p-6 rounded-3xl border border-white/10 space-y-4">
                    <div className="flex justify-between items-center pb-3 border-b border-white/10">
                       <h3 className="font-bold text-white flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]"></span>
                          上传选课走班分班 Excel 文件
                       </h3>
                       <Button onClick={downloadExcelTemplate} icon={<FileText size={14}/>} type="dashed" className="rounded-xl text-xs font-medium border-white/20 text-slate-300 hover:text-white hover:border-[#00E5FF]">
                          下载标准分班 Excel 模板
                       </Button>
                    </div>

                    <Upload.Dragger
                       beforeUpload={handleFileUpload}
                       showUploadList={false}
                       className="p-8 bg-white/[0.02] border-2 border-dashed border-white/20 hover:border-[#00E5FF] rounded-3xl transition-all"
                    >
                       <p className="ant-upload-drag-icon text-[#00E5FF] mb-2 flex justify-center">
                          <InboxOutlined className="text-4xl text-[#00E5FF]"/>
                       </p>
                       <p className="text-sm font-bold text-white">点击或拖拽选课走班 Excel 表格到此处</p>
                       <p className="text-xs text-slate-400 mt-1">支持 .xlsx / .xls 表格，自动读取【学号/身份证号】、【姓名】、【原班级】与【新班级】</p>
                    </Upload.Dragger>
                 </div>

                 <div className="glass-card p-6 rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-[#00E5FF]/10 to-transparent shadow-[0_0_30px_rgba(0,229,255,0.1)] flex flex-col justify-between relative overflow-hidden">
                    <div className="relative z-10 space-y-3">
                       <div className="px-3 py-1 bg-[#00E5FF]/20 border border-[#00E5FF]/30 rounded-full text-xs font-bold w-fit text-[#00E5FF] font-mono">
                          “档案随人走”保障机制
                       </div>
                       <h3 className="text-lg font-bold text-white">精准防错与历史绑定</h3>
                       <p className="text-xs text-slate-300 leading-relaxed">
                          选课走班调整后，学生的心理测评记录、预警等级、谈心谈话与危机记录将无缝与【学生身份证/学号】深度锁定，原班主任保留历史查看，新班主任自动继承当前心理护航管理权限。
                       </p>
                    </div>
                    <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-400 font-mono">
                       <span>数据隔离保护等级: AA+</span>
                       <span>适配 K12 走班模式</span>
                    </div>
                 </div>
              </div>

              {/* Excel Preview Table */}
              {excelData.length > 0 && (
                 <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-white/10">
                       <div>
                          <h3 className="font-bold text-white text-base">待导入分班预览 ({excelData.length} 人)</h3>
                          <p className="text-xs text-slate-400 mt-0.5">系统已完成自动身份匹配与唯一ID比对</p>
                       </div>
                       <div className="flex items-center gap-3">
                          <Button onClick={() => setExcelData([])} className="rounded-xl border-white/20 text-slate-300">清空重载</Button>
                          <Button 
                             type="primary" 
                             loading={excelLoading} 
                             onClick={executeExcelBatchTransfer}
                             className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold rounded-xl h-10 px-6 border-none shadow-[0_0_15px_rgba(0,229,255,0.4)]"
                          >
                             一键执行选课批量分班
                          </Button>
                       </div>
                    </div>

                    <Table 
                       columns={excelColumns} 
                       dataSource={excelData} 
                       rowKey="key" 
                       pagination={{ pageSize: 10 }}
                       size="small"
                    />
                 </div>
              )}
           </div>
        )}

        {/* Tab 2: Single Transfer Form */}
        {activeTab === 'single' && (
           <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-5">
                 <h3 className="font-bold text-white text-base flex items-center gap-2 pb-3 border-b border-white/10">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00E5FF]"></span>
                    第一步：搜索要转班的学生
                 </h3>

                 <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">输入学生姓名或学号进行快速检索</label>
                    <Input 
                       prefix={<SearchOutlined className="text-slate-400" />}
                       placeholder="如: 张三 / S2025001" 
                       value={searchKw}
                       onChange={(e) => setSearchKw(e.target.value)}
                       className="rounded-xl h-11 bg-white/[0.05] border-white/10 text-white placeholder-slate-500"
                    />
                 </div>

                 {searchKw.trim() && (
                    <div className="max-h-60 overflow-y-auto space-y-2 pt-2 custom-scrollbar">
                       {filteredStudents.length > 0 ? filteredStudents.map(stu => (
                          <div 
                             key={stu.id}
                             onClick={() => setSelectedStudent(stu)}
                             className={`p-3 rounded-2xl cursor-pointer border transition-all flex items-center justify-between ${selectedStudent?.id === stu.id ? 'bg-[#00E5FF]/10 border-[#00E5FF]' : 'bg-white/[0.03] border-white/10 hover:border-white/30'}`}
                          >
                             <div>
                                <div className="font-bold text-sm text-white">{stu.name}</div>
                                <div className="text-xs text-slate-400 mt-0.5">{stu.grade} {stu.class} | 学号: {stu.studentNumber}</div>
                             </div>
                             {selectedStudent?.id === stu.id && <Tag color="cyan">已选择</Tag>}
                          </div>
                       )) : (
                          <div className="text-center py-6 text-xs text-slate-500">未找到匹配的学生记录</div>
                       )}
                    </div>
                 )}

                 {selectedStudent && (
                    <div className="p-4 bg-[#00E5FF]/10 rounded-2xl border border-[#00E5FF]/30 space-y-2 text-xs">
                       <div className="font-bold text-[#00E5FF] text-sm">{selectedStudent.name} (已锁定档案)</div>
                       <div className="text-slate-300">当前层级: <b>{selectedStudent.grade} {selectedStudent.class}</b></div>
                       <div className="text-slate-300">身份证/学号: <span className="font-mono text-cyan-400">{selectedStudent.studentNumber}</span></div>
                       <div className="text-slate-300">预警级别: <Tag color={selectedStudent.warningLevel > 0 ? 'red' : 'green'}>{selectedStudent.warningLevel > 0 ? `${selectedStudent.warningLevel}级预警` : '常规'}</Tag></div>
                    </div>
                 )}
              </div>

              <div className="md:col-span-2 glass-card p-6 rounded-3xl border border-white/10 space-y-5">
                 <h3 className="font-bold text-white text-base flex items-center gap-2 pb-3 border-b border-white/10">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00E676]"></span>
                    第二步：选择目标班级并提交学籍调班
                 </h3>

                 <Form form={singleForm} layout="vertical" onFinish={handleSingleTransfer}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                       <Form.Item name="toGrade" label={<span className="text-slate-300 font-semibold">目标年级 (严格按规范命名)</span>} rules={[{required: true, message: '请选择目标年级'}]}>
                          <Select placeholder="选择目标年级" className="h-11">
                             <Option value="23级">23级 (2023年入学)</Option>
                             <Option value="24级">24级 (2024年入学)</Option>
                             <Option value="25级">25级 (2025年入学)</Option>
                             <Option value="26级">26级 (2026年入学)</Option>
                             <Option value="27级">27级 (2027年毕业/高复)</Option>
                          </Select>
                       </Form.Item>

                       <Form.Item name="toClass" label={<span className="text-slate-300 font-semibold">目标班级 (格式: 年级+01, 如: 2503班)</span>} rules={[{required: true, message: '请输入目标班级'}]}>
                          <Input placeholder="如: 2503班" className="rounded-xl h-11" />
                       </Form.Item>
                    </div>

                    <Form.Item name="reason" label={<span className="text-slate-300 font-semibold">调班/异动原由</span>} rules={[{required: true, message: '请输入调班原因'}]} initialValue="日常个别学籍调班/选课走班微调">
                       <Select placeholder="选择或输入异动原因" className="h-11">
                          <Option value="选课走班物化生组合调整">选课走班物化生组合调整</Option>
                          <Option value="选课走班政史地组合调整">选课走班政史地组合调整</Option>
                          <Option value="艺术体育特长班分流调班">艺术体育特长班分流调班</Option>
                          <Option value="学生心理适应与同伴关系微调">学生心理适应与同伴关系微调</Option>
                          <Option value="高考复读部班级重新组合">高考复读部班级重新组合</Option>
                       </Select>
                    </Form.Item>

                    <div className="bg-amber-500/10 p-4 rounded-2xl border border-amber-500/30 text-xs text-amber-300 space-y-1 mb-6">
                       <div className="font-bold flex items-center gap-1.5"><ShieldAlert size={14}/> 学籍异动权限与数据联动逻辑</div>
                       <div>1. 提交后系统将自动生成【ClassTransferLog】履历记录，并写入学生档案库。</div>
                       <div>2. 原班主任的档案查阅权限将被设为【仅历史区间】，新班主任自动获得该生全套心理健康档案。</div>
                    </div>

                    <Form.Item className="mb-0">
                       <Button 
                          type="primary" 
                          htmlType="submit" 
                          disabled={!selectedStudent}
                          className="w-full rounded-2xl h-12 bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold text-base border-none shadow-[0_0_20px_rgba(0,229,255,0.4)]"
                       >
                          {selectedStudent ? `确认将【${selectedStudent.name}】调至新班级` : '请先在左侧选择学生'}
                       </Button>
                    </Form.Item>
                 </Form>
              </div>
           </div>
        )}

        {/* Tab 3: Transfer History Logs */}
        {activeTab === 'logs' && (
           <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-6">
              <div className="flex justify-between items-center pb-4 border-b border-white/10">
                 <div>
                    <h3 className="font-bold text-white text-base">全校学籍异动与调班历史日志</h3>
                    <p className="text-xs text-slate-400 mt-0.5">按时间倒序追踪全校每一笔选课走班与单人调班履历</p>
                 </div>
                 <Button onClick={loadAllData} className="rounded-xl border-white/20 text-slate-300">刷新日志</Button>
              </div>

              <div className="space-y-4">
                 {transferLogs.length > 0 ? (
                    <Timeline mode="alternate">
                       {transferLogs.map((log, i) => {
                          const studentName = log.student?.name || (log.details ? '' : `学生ID: ${log.studentId}`);
                          const title = log.details || `【${studentName}】从 ${log.fromGrade || ''} ${log.fromClass || ''} 调至 ${log.toGrade || ''} ${log.toClass || ''}`;
                          const operator = log.operatorName || log.user?.name || log.user?.username || '系统操作员';
                          const timeStr = new Date(log.createdAt || log.timestamp).toLocaleString('zh-CN');
                          return (
                             <Timeline.Item key={log.id || i} color="cyan">
                                <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10 hover:border-[#00E5FF]/40 transition-all text-xs space-y-1">
                                   <div className="font-bold text-sm text-white">{title}</div>
                                   {log.reason && <div className="text-cyan-300">异动原因: {log.reason}</div>}
                                   <div className="text-slate-400">经办人: <span className="font-medium text-slate-200">{operator}</span></div>
                                   <div className="text-slate-500 font-mono text-[11px]">{timeStr}</div>
                                </div>
                             </Timeline.Item>
                          );
                       })}
                    </Timeline>
                 ) : (
                    <div className="text-center py-12 text-slate-500 text-xs">暂无调班履历，可在上方界面执行选课分班或单人调班</div>
                 )}
              </div>
           </div>
        )}

        {/* Tab 4: RBAC & Grade Management Rules */}
        {activeTab === 'rbac' && (
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
                 <div className="flex items-center gap-2 text-[#00E5FF] font-bold text-base pb-3 border-b border-white/10">
                    <Users size={18}/> 年级组管理员 (Grade Director) 权限范畴
                 </div>
                 <ul className="space-y-3 text-xs text-slate-300 leading-relaxed">
                    <li className="flex items-start gap-2">
                       <span className="w-1.5 h-1.5 rounded-full bg-[#00E5FF] mt-1.5 flex-shrink-0 shadow-[0_0_8px_#00E5FF]"></span>
                       <span><b>年级数据隔离:</b> 年级管理员账号（如 25级年级主任）登录后，仅可查看和管理所属 25级 的班级与学生。</span>
                    </li>
                    <li className="flex items-start gap-2">
                       <span className="w-1.5 h-1.5 rounded-full bg-[#00E5FF] mt-1.5 flex-shrink-0 shadow-[0_0_8px_#00E5FF]"></span>
                       <span><b>创建班级与分配班主任:</b> 拥有本年级【批量新建班级】、【一键生成班主任账号】及【指定班主任】的完整管控权限。</span>
                    </li>
                    <li className="flex items-start gap-2">
                       <span className="w-1.5 h-1.5 rounded-full bg-[#00E5FF] mt-1.5 flex-shrink-0 shadow-[0_0_8px_#00E5FF]"></span>
                       <span><b>选课分班与调班:</b> 拥有本年级【选课走班批量分班导入】与【单人走班微调】权限。</span>
                    </li>
                 </ul>
              </div>

              <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
                 <div className="flex items-center gap-2 text-[#FF3B30] font-bold text-base pb-3 border-b border-white/10">
                    <ShieldAlert size={18}/> 心理深度日志隐私保护隔离
                 </div>
                 <ul className="space-y-3 text-xs text-slate-300 leading-relaxed">
                    <li className="flex items-start gap-2">
                       <span className="w-1.5 h-1.5 rounded-full bg-[#FF3B30] mt-1.5 flex-shrink-0 shadow-[0_0_8px_#FF3B30]"></span>
                       <span><b>深度辅导日志隔离:</b> 心理教师填写的敏感深度咨询谈话记录、临床诊疗报告仍受系统加密隔离保护。</span>
                    </li>
                    <li className="flex items-start gap-2">
                       <span className="w-1.5 h-1.5 rounded-full bg-[#FF3B30] mt-1.5 flex-shrink-0 shadow-[0_0_8px_#FF3B30]"></span>
                       <span><b>年级组脱敏查阅:</b> 年级主任与班主任仅可查阅学生预警等级、处置流程状态及必要的协同预警提示，无法越权查看私人谈心细项。</span>
                    </li>
                    <li className="flex items-start gap-2">
                       <span className="w-1.5 h-1.5 rounded-full bg-[#FF3B30] mt-1.5 flex-shrink-0 shadow-[0_0_8px_#FF3B30]"></span>
                       <span><b>审计追踪:</b> 任何调班、越权访问与档案导出会实时录入不可篡改的系统审计日志中。</span>
                    </li>
                 </ul>
              </div>
           </div>
        )}
      </div>
    </div>
  );
}


function StudentProfile() {
  const { user } = getAuthData();
  const { id } = useParams();
  const [student, setStudent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [photoPreviewVisible, setPhotoPreviewVisible] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  // AI Analysis Modal State
  const [aiModalVisible, setAiModalVisible] = useState(false);

  // RBAC Permission for AI Comprehensive Portrait
  const canUseAI = isFullBusinessRoleUI(user?.role) || user?.role === 'psychology_teacher';

  // Privacy Isolation & Decryption Application State
  const [isDecrypted, setIsDecrypted] = useState(isFullBusinessRoleUI(user?.role) || user?.role === 'psychology_teacher');
  const [applyDecryptionModalVisible, setApplyDecryptionModalVisible] = useState(false);
  const [decryptionReason, setDecryptionReason] = useState('');
  const [decryptionSubmitting, setDecryptionSubmitting] = useState(false);

  const handleSubmitDecryptionRequest = async () => {
    if (!decryptionReason.trim()) {
      message.warning('请填写申请解密调阅档案的理由');
      return;
    }
    if (!student) return;
    setDecryptionSubmitting(true);
    try {
      await axiosInstance.post(`/students/${student.id}/archive-access-requests`, {
        reason: decryptionReason.trim()
      });
      message.success('已成功提交档案调阅申请！系统将按两级合规审批流送达专职心理老师初审及中心主任终审。');
      setApplyDecryptionModalVisible(false);
      setDecryptionReason('');
      fetchStudent();
    } catch (e: any) {
      const errMsg = e?.response?.data?.error || '提交申请失败，请稍后重试';
      message.error(errMsg);
    } finally {
      setDecryptionSubmitting(false);
    }
  };

  const fetchStudent = useCallback(() => {
    if (!id) return;
    axiosInstance.get(`/students/${id}`).then(res => {
      setStudent(res.data);
      if (res.data) {
        setIsDecrypted(res.data.hasArchiveAccess !== false);
      }
      setLoading(false);
    }).catch((err) => {
      const msg = err?.response?.data?.error || '加载档案失败';
      message.error(msg);
      setLoading(false);
    });
  }, [id]);

  useEffect(() => {
    fetchStudent();
  }, [fetchStudent]);

  const handleExportProfile = async () => {
    if (!student) return;
    try {
      await axiosInstance.post(`/students/${student.id}/export-log`);
    } catch (e: any) {
      if (e?.response?.status === 403) {
        message.error(e?.response?.data?.error || '权限越界：无权导出该学生档案');
        return;
      }
      console.warn('Export log recording failed:', e);
    }

    const htmlContent = `
      <html><head><meta charset="UTF-8"><title>${escapeHtml(student.name)} 心理档案</title>
      <style>
        body { font-family: sans-serif; padding: 40px; line-height: 1.6; color: #333; }
        h1 { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; }
        h2 { margin-top: 30px; border-bottom: 1px solid #ccc; padding-bottom: 5px; color: #444; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
        th { background: #f5f5f5; width: 20%; }
      </style>
      </head><body>
        <h1>${escapeHtml(student.name)} 学生档案</h1>
        
        <h2>基础信息</h2>
        <table>
          <tr><th>学号</th><td>${escapeHtml(student.studentNumber) || '-'}</td><th>年级班级</th><td>${escapeHtml(student.grade) || '-'} ${escapeHtml(student.class) || '-'}</td></tr>
          <tr><th>性别</th><td>${escapeHtml(student.gender) || '-'}</td><th>出生年月</th><td>${escapeHtml(student.birthDate) || '-'}</td></tr>
          <tr><th>家庭住址</th><td colspan="3">${escapeHtml(student.homeAddress) || '-'}</td></tr>
        </table>

        <h2>深度背景与风险评估</h2>
        <table>
          <tr><th>自杀风险程度</th><td>${escapeHtml(student.suicideRisk) || '-'}</td><th>心理风险评估 (级)</th><td>${escapeHtml(student.warningLevel) || 0}</td></tr>
          <tr><th>近期在校表现</th><td colspan="3">${escapeHtml(student.schoolPerformance || student.issueSummary) || '-'}</td></tr>
          <tr><th>问题概述</th><td colspan="3">${escapeHtml(student.issueSummary) || '-'}</td></tr>
          <tr><th>躯体疾病史</th><td colspan="3">${escapeHtml(student.medicalHistory) || '-'}</td></tr>
          <tr><th>支持人员</th><td colspan="3">${escapeHtml(student.supportMembers) || '-'}</td></tr>
          <tr><th>重大生活事件</th><td colspan="3">${escapeHtml(student.lifeEvents) || '-'}</td></tr>
        </table>
        
        <h2>心理测评记录 (${(student.tests || []).length})</h2>
        <ul>
          ${(student.tests || []).map((t: any) => `<li>${escapeHtml(new Date(t.date).toLocaleDateString())} - <b>${escapeHtml(t.testName)}</b>: ${escapeHtml(t.score)}分 - ${escapeHtml(t.suggestion || '')}</li>`).join('')}
        </ul>

         <h2>咨询辅导记录 (${(student.consultations || []).length})</h2>
        <ul>
          ${(student.consultations || []).map((t: any) => `<li>${escapeHtml(new Date(t.date).toLocaleDateString())} [${escapeHtml(t.type)}] : 主题：${escapeHtml(t.topic)}；干预：${escapeHtml(t.intervention || '无')}</li>`).join('')}
        </ul>
      </body></html>
    `;
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${student.name}_心理档案.html`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('档案导出成功，已录入审计追踪日志');
  };
  
    const handleDeleteProfile = () => {
    Modal.confirm({
        title: '危险操作: 彻底删除学生档案',
        content: '删除后无法恢复该学生的所有关联记录，确定执行吗？',
        okText: '确认删除',
        okType: 'danger',
        cancelText: '取消',
        onOk: async () => {
            try {
                await axiosInstance.delete(`/students/${student.id}`);
                message.success('档案已删除');
                window.history.back();
            } catch(e: any) {
                message.error(e.response?.data?.error || '删除失败');
            }
        }
    });
  };

  const [editForm] = Form.useForm();

  const handleEditSave = async (values: any) => {
    try {
      const formattedValues = { ...values };
      const arrayFields = ['supportMembers', 'lifeEvents'];
      arrayFields.forEach(field => {
          if (Array.isArray(formattedValues[field])) {
              formattedValues[field] = formattedValues[field].join('，');
          }
      });
      if (formattedValues.warningLevel !== undefined && formattedValues.warningLevel !== null) {
          formattedValues.warningLevel = parseInt(formattedValues.warningLevel);
      }
      const res = await axiosInstance.post('/students', { id: student.id, ...formattedValues });
      const updatedData = res.data;

      setStudent((prev: any) => prev ? ({ ...prev, ...updatedData }) : null);
      if (formattedValues.warningLevel > 0) {
        message.success(`档案保存成功，已联动更新至 ${formattedValues.warningLevel}级预警中心！`);
      } else {
        message.success('档案保存成功');
      }
      setEditModalVisible(false);
      if (typeof (window as any).loadWarnings === 'function') {
        (window as any).loadWarnings();
      }
    } catch(err: any) {
      message.error(err?.response?.data?.error || '保存失败');
    }
  };

  const handlePhotoUpload = async (options: any) => {
    const file = options.file?.originFileObj || options.file;
    if (file) {
        const formData = new FormData();
        formData.append('file', file);
        try {
            let avatarUrl = '';
            try {
              const res = await axiosInstance.post(`/students/${student.id}/avatar`, formData);
              avatarUrl = res.data.avatar || res.data.photoUrl || res.data.url;
              if (res.data.student) {
                setStudent((prev: any) => ({ ...prev, ...res.data.student, avatar: avatarUrl, photoUrl: avatarUrl }));
              }
            } catch(subErr) {
              const res = await axiosInstance.post('/upload', formData);
              avatarUrl = res.data.url;
              const updateRes = await axiosInstance.post('/students', { id: student.id, avatar: avatarUrl, photoUrl: avatarUrl });
              setStudent((prev: any) => ({ ...prev, ...updateRes.data, avatar: avatarUrl, photoUrl: avatarUrl }));
            }

            setStudent((prev: any) => prev ? ({ ...prev, avatar: avatarUrl, photoUrl: avatarUrl }) : null);
            message.success('学生个人照片上传更新成功！');
            if (options.onSuccess) options.onSuccess({ url: avatarUrl });
            fetchStudent();
        } catch(e: any) {
            console.error('Photo upload error:', e);
            message.error('照片上传失败，请重试');
            if (options.onError) options.onError(e);
        }
    }
  };

  if (loading) return <div className="p-10 flex justify-center py-32"><Spin size="large" /></div>;
  if (!student) return <div className="p-10 text-center text-gray-400 py-32">档案不存在或已被删除</div>;

  const basicItems = [
     { label: '性别', children: student.gender },
     { label: '年级', children: student.grade },
     { label: '班级', children: student.class },
     { label: '身份证号', children: student.idCard || '-' },
     { label: '出生年月', children: student.birthDate || '-' },
     { label: '民族', children: student.ethnicity || '-' },
     { label: '监护人', children: student.guardianName || '-' },
     { label: '联系电话', children: student.guardianPhone || '-' },
     { label: '与学生关系', children: student.guardianRelation || '-' },
     { label: '监护人年龄', children: student.guardianAge || '-' },
     { label: '监护人职业', children: student.guardianJob || '-' },
     { label: '家庭住址', children: student.homeAddress || '-' },
     { label: '上学方式', children: student.commuteType || '-' },
     { label: '请假记录', children: student.hasLeave ? (student.leaveReason ? `有请假 (${student.leaveReason})` : '有') : '无' }
  ];

  const advancedItems = [
     { label: '班主任', children: student.headTeacher || '-' },
     { label: '生活老师', children: student.lifeTeacher || '-' },
     { label: '问题概述', children: student.issueSummary || '-' },
     { label: '自杀风险', children: student.suicideRisk || '-' },
     { label: '支持人员', children: student.supportMembers || '-' },
     { label: '父母婚姻', children: student.parentsMarriage || '-' },
     { label: '是否独生', children: student.isOnlyChild !== null && student.isOnlyChild !== undefined ? (student.isOnlyChild ? '是' : '否') : '-' },
     { label: '走读/住宿条件', children: student.livingCondition || '-' },
     { label: '上学方式', children: student.commuteType || '-' },
     { label: '躯体疾病史', children: student.medicalHistory || '-' },
     { label: '健康概况', children: student.healthInfo || '-' },
     { label: '精神疾病简史', children: student.psychiatricHistory || '-' },
     { label: '家族精神病史', children: student.familyPsychiatricHistory || '-' },
     { label: '学籍/异动历史', children: student.transferHistory || '-' },
     { label: '家庭综合情况', children: student.familyInfo || '-' },
     { label: '综合评价', children: student.evaluations || '-' },
     { label: '第三方/测评', children: student.psychologicalTests || '-' },
     { label: '总体印象', children: student.overallImpression || '-' },
     { label: '在校表现', children: student.schoolPerformance || '-' },
     { label: '危机表现', children: student.crisisPerformance || '-' },
     { label: '转介医疗建议', children: student.medicalTreatment || '-' }
  ];

  const parsedObservationLogs = (() => {
     if (!student?.observationLogs) return [];
     if (typeof student.observationLogs === 'string') {
       if (student.observationLogs === 'undefined' || student.observationLogs === 'null') return [];
       try { return JSON.parse(student.observationLogs); } catch(e) { return []; }
     }
     return Array.isArray(student.observationLogs) ? student.observationLogs : [];
  })();

  const tabs = [
     { id: 'overview', label: '档案概览' },
     { id: 'risk_timeline', label: '风险总时间轴' },
     { id: 'risk_trend', label: '风险趋势' },
     { id: 'risk_evidence', label: '多源风险证据' },
     { id: 'risk_anomalies', label: '异常变化' },
     { id: 'ai_case_summary', label: 'AI个案摘要' },
     { id: 'risk_cases', label: '心理风险案件' },
     { id: 'risk_level_history', label: '风险等级历史' },
     { id: 'observations', label: `日常观察与随访时间轴 (${parsedObservationLogs.length})` },
     { id: 'transfers', label: '学籍异动/分班履历' },
     { id: 'tests', label: '心理测评' },
     { id: 'consultations', label: user?.role === 'psychology_teacher' || isFullBusinessRoleUI(user?.role) ? '咨询记录' : '谈心/咨询记录' },
     { id: 'warnings', label: '预警记录' },
     { id: 'growth', label: '成长轨迹' }
  ];

  const testScores = (student.tests || []).map((t: any) => ({
      date: new Date(t.date).toLocaleDateString(),
      score: t.score,
      name: t.testName
  })).sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return (
    <div className="p-4 md:p-8 bg-[#0A0D14] text-slate-100 min-h-screen font-sans printable-profile relative">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6 no-print">
           <Button onClick={() => window.history.back()} type="text" className="text-gray-500 hover:text-indigo-600 pl-0 active:scale-95 transition-all"><span className="text-xl leading-none mr-1 font-mono">←</span> 返回列表</Button>
           <Space>
              {canUseAI && (
                <Button 
                  type="primary"
                  icon={<RobotOutlined />}
                  onClick={() => setAiModalVisible(true)}
                  className="bg-gradient-to-r from-indigo-500 via-indigo-600 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-full font-bold shadow-sm hover:shadow-md active:scale-95 transition-all border-none flex items-center gap-1.5"
                >
                  AI 综合画像
                </Button>
              )}
              <Button type="primary" className="bg-indigo-600 hover:bg-indigo-700 rounded-full font-medium active:scale-95 transition-all" onClick={() => setEditModalVisible(true)}>编辑档案</Button>
              <Button onClick={handleExportProfile} className="rounded-full shadow-sm active:scale-95 transition-all font-medium">🖨️ 导出档案</Button>
              {isFullBusinessRoleUI(user?.role) && <Button danger onClick={handleDeleteProfile} className="rounded-full shadow-sm active:scale-95 transition-all font-medium">🗑️ 删除档案</Button>}
           </Space>
        </div>

        {/* Header Bento */}
        <motion.div 
            layoutId={`student-card-${student.id}`}
            className="bg-slate-900/60 rounded-[32px] p-8 shadow-sm border border-white/10 flex flex-col md:flex-row items-center md:items-start gap-8"
        >
            <motion.div layoutId={`student-avatar-${student.id}`} className="w-28 h-28 md:w-32 md:h-32 flex-shrink-0">
               <div 
                  className={`w-full h-full rounded-3xl bg-gradient-to-br from-indigo-50 via-purple-50 to-blue-50 border border-gray-100 flex items-center justify-center overflow-hidden transition-all group relative shadow-sm ${(student.photoUrl || student.avatar) ? 'cursor-pointer hover:shadow-md' : ''}`}
                  onClick={() => {
                     if (student.photoUrl || student.avatar) setPhotoPreviewVisible(true);
                  }}
               >
                  {(student.photoUrl || student.avatar) ? (
                      <img 
                         src={getFileUrl(student.avatar || student.photoUrl)} 
                         alt={student.name || "avatar"} 
                         className="w-full h-full object-cover rounded-3xl group-hover:scale-105 transition-transform duration-300" 
                         onError={handleAvatarError}
                      />
                  ) : (
                      <div className="text-[4rem] font-bold text-indigo-600 opacity-80 group-hover:scale-110 transition-transform select-none">{student.name?.[0] || '生'}</div>
                  )}
                  
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2 rounded-3xl backdrop-blur-[2px]">
                     {(student.photoUrl || student.avatar) && (
                        <button 
                          type="button" 
                          onClick={(e) => { e.stopPropagation(); setPhotoPreviewVisible(true); }}
                          className="px-3 py-1 bg-white/95 hover:bg-white text-gray-800 text-xs font-bold rounded-full shadow flex items-center gap-1 active:scale-95 transition-all"
                        >
                           🔍 放大查看
                        </button>
                     )}
                     <span onClick={(e) => e.stopPropagation()}>
                        <Upload showUploadList={false} customRequest={handlePhotoUpload}>
                           <button 
                             type="button" 
                             className="px-3 py-1 bg-indigo-600/90 hover:bg-indigo-600 text-white text-xs font-bold rounded-full shadow flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                           >
                              📷 更换照片
                           </button>
                        </Upload>
                     </span>
                  </div>
               </div>
            </motion.div>
            
            <div className="flex-1 text-center md:text-left">
                <div className="flex flex-col md:flex-row md:items-center gap-4 mb-3">
                   <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">{student.name}</h1>
                   <div className="flex flex-wrap justify-center md:justify-start gap-2">
                       <span className="px-3 py-1 bg-white/10 text-slate-300 rounded-lg text-sm font-semibold tracking-wide border border-white/10">
                          {student.grade} {student.class}
                       </span>
                       <span className="px-3 py-1 bg-white/5 text-slate-400 rounded-lg text-sm font-mono tracking-wider border border-white/10">
                          ID: {student.studentNumber}
                       </span>
                   </div>
                </div>
                
                <div className="flex flex-col sm:flex-row items-center gap-4 mt-5">
                   <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-400 font-medium">心理风险评估: </span>
                      {student.warningLevel > 0 ? (
                          <div 
                             onClick={() => setActiveTab('risk_level_history')}
                             className="px-3 py-1 bg-red-50 border border-red-100/80 text-red-600 rounded-full text-xs font-bold shadow-sm flex items-center gap-2 cursor-pointer hover:bg-red-100 transition-colors"
                             title="点击查阅/调整风险等级证据链"
                          >
                             <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                             存在预警 ({student.warningLevel}级)
                             <span className="text-[11px] underline ml-0.5 opacity-80">证据链</span>
                          </div>
                      ) : (
                          <div 
                             onClick={() => setActiveTab('risk_level_history')}
                             className="px-3 py-1 bg-emerald-50 border border-emerald-100/80 text-emerald-600 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-emerald-100 transition-colors"
                             title="点击查阅/调整风险等级证据链"
                          >
                             <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>安全状态
                             <span className="text-[11px] underline ml-0.5 opacity-80">定级历史</span>
                          </div>
                      )}
                   </div>
                   {(student.headTeacher || student.guardianPhone) && (
                     <div className="h-4 w-[1px] bg-gray-200 hidden sm:block"></div>
                   )}
                   <div className="flex items-center gap-4 text-sm text-gray-500">
                       {student.headTeacher && <div>班主任: <span className="font-semibold text-gray-700">{student.headTeacher}</span></div>}
                       {student.guardianPhone && <div>联系家长: <span className="font-mono font-medium text-gray-700">{student.guardianPhone}</span></div>}
                   </div>
                </div>
            </div>
            
            <div className="hidden lg:flex flex-col gap-3 min-w-[200px]">
                <div className="bg-[#FAFBFD] border border-indigo-50/50 p-4 rounded-2xl flex items-center justify-between shadow-sm">
                   <div className="text-gray-500 font-medium text-sm">测评记录</div>
                   <div className="text-xl font-bold text-indigo-600">{student.tests?.length || 0}</div>
                </div>
                <div className="bg-[#FAFBFD] border border-indigo-50/50 p-4 rounded-2xl flex items-center justify-between shadow-sm">
                   <div className="text-gray-500 font-medium text-sm">咨询次数</div>
                   <div className="text-xl font-bold text-blue-600">{student.consultations?.length || 0}</div>
                </div>
            </div>
        </motion.div>

        {/* Framer Motion Tabs */}
        <div className="mt-8 mb-6 flex flex-wrap gap-2 md:gap-4 no-print relative z-10">
            {tabs.map(tab => (
               <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-5 py-2.5 rounded-full text-sm font-semibold transition-colors ${activeTab === tab.id ? 'text-cyan-300 font-bold' : 'text-slate-400 hover:text-white border border-white/10 bg-white/5 hover:bg-white/10'}`}
               >
                  {activeTab === tab.id && (
                     <motion.div
                        layoutId="active-tab-profile"
                        className="absolute inset-0 bg-cyan-500/20 border border-cyan-500/30 rounded-full -z-10"
                        transition={{ type: "spring", stiffness: 400, damping: 30 }}
                     />
                  )}
                  {tab.label}
               </button>
            ))}
        </div>

        {/* Tab Content Area */}
        <AnimatePresence mode="wait">
            <motion.div
               key={activeTab}
               initial={{ opacity: 0, y: 10 }}
               animate={{ opacity: 1, y: 0 }}
               exit={{ opacity: 0, y: -10 }}
               transition={{ duration: 0.2 }}
               className="bg-slate-900/60 rounded-[32px] p-6 md:p-8 shadow-sm border border-white/10 min-h-[400px]"
            >
               {activeTab === 'overview' && (
                  <div className="space-y-10">
                     <div>
                         <h3 className="text-lg font-bold text-white mb-5 flex items-center gap-2">
                             <div className="w-1 h-5 bg-cyan-400 rounded-full"></div>基础与家庭信息
                         </h3>
                         <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
                             {basicItems.map((item, idx) => (
                                 <div key={idx} className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100/50">
                                     <div className="text-xs text-gray-400 font-medium mb-1.5">{item.label}</div>
                                     <div className="text-sm font-semibold text-gray-800 break-words">{item.children}</div>
                                 </div>
                             ))}
                         </div>
                     </div>
                     <div>
                         <h3 className="text-lg font-bold text-white mb-5 flex items-center gap-2">
                             <div className="w-1 h-5 bg-purple-400 rounded-full"></div>深度背景 (一生一策)
                         </h3>
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                             {advancedItems.map((item, idx) => (
                                 <div key={idx} className="bg-white border border-gray-100 p-4 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                                     <div className="text-xs text-purple-500 font-bold mb-2 uppercase tracking-wide">{item.label}</div>
                                     <div className="text-sm font-medium text-gray-700 whitespace-pre-wrap leading-relaxed">{item.children}</div>
                                 </div>
                             ))}
                             {student.lifeEvents && (
                                <div className="bg-white border border-gray-100 p-4 rounded-2xl shadow-sm hover:shadow-md transition-shadow md:col-span-2">
                                     <div className="text-xs text-purple-500 font-bold mb-2 uppercase tracking-wide">重大生活事件</div>
                                     <div className="flex flex-wrap gap-2">
                                        {String(student.lifeEvents || '').split(/[,，]/).map((e:string) => e.trim()).filter(Boolean).map((e:string, i:number) => (
                                            <span key={i} className="px-3 py-1 bg-red-50 text-red-600 rounded-lg text-sm font-semibold">{e}</span>
                                        ))}
                                     </div>
                                </div>
                             )}
                         </div>
                     </div>
                  </div>
               )}

               {activeTab === 'risk_cases' && (
                  <div>
                     <StudentRiskCaseHistory
                        studentId={student.id}
                        student={student}
                        currentUser={user}
                     />
                  </div>
               )}

               {activeTab === 'observations' && (
                  <div>
                     <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                        <div>
                           <h3 className="text-lg font-bold text-white flex items-center gap-2">
                              <span>⚡ 班主任3秒日常观察与随访时间轴</span>
                              <Tag color="cyan" className="rounded-full px-3 font-bold font-mono">
                                 共 {parsedObservationLogs.length} 条记录
                              </Tag>
                           </h3>
                           <p className="text-xs text-gray-400 mt-1">按时间倒序展示班主任3秒快捷上报的微观察记录及心理老师随访反馈</p>
                        </div>
                     </div>

                     {parsedObservationLogs.length === 0 ? (
                        <div className="py-20 text-center text-gray-400">
                           <div className="text-3xl mb-2">🌱</div>
                           <div>该生暂无班主任日常微观察或随访上报记录</div>
                        </div>
                     ) : (
                        <div className="relative pl-6 sm:pl-8 border-l-2 border-emerald-100 space-y-6 py-2">
                           {parsedObservationLogs
                              .slice()
                              .sort((a: any, b: any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
                              .map((obs: any, idx: number) => (
                                 <div key={obs.id || idx} className="relative group">
                                    <div className="absolute -left-[31px] sm:-left-[39px] top-2 w-4 h-4 rounded-full border-[3px] border-emerald-200 bg-emerald-500 z-10 transition-transform group-hover:scale-125 shadow-sm"></div>

                                    <div className="bg-white/[0.03] border border-white/10 p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-3">
                                       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-50 pb-3">
                                          <div className="flex items-center gap-2 flex-wrap">
                                             <span className="font-bold text-white text-sm">{obs.reporter || '班主任'}</span>
                                             <Tag color="green" className="font-bold text-xs border-none bg-emerald-50 text-emerald-700">
                                                {obs.status || '心理老师已关注'}
                                             </Tag>
                                          </div>
                                          <span className="text-xs font-mono text-slate-400 bg-white/5 px-2.5 py-1 rounded-lg border border-white/10">
                                             {obs.date}
                                          </span>
                                       </div>

                                       <div className="space-y-2">
                                          <div className="flex items-center gap-2 flex-wrap">
                                             <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">观察标签:</span>
                                             {Array.isArray(obs.tags) ? obs.tags.map((t: string, ti: number) => (
                                                <Tag key={ti} color="cyan" className="font-bold text-xs">{t}</Tag>
                                             )) : <Tag color="blue">{obs.tags}</Tag>}
                                          </div>

                                          {obs.notes && (
                                             <div className="text-xs text-slate-300 bg-white/5 p-3 rounded-xl border border-white/10 leading-relaxed">
                                                <span className="text-slate-400 font-bold mr-1">详情备注:</span> {obs.notes}
                                             </div>
                                          )}

                                          {Array.isArray(obs.followUpNotes) && obs.followUpNotes.length > 0 && (
                                             <div className="mt-3 space-y-2 pt-2 border-t border-slate-100">
                                                <div className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                                                   <span>💬 心理老师二次随访与跟踪反馈:</span>
                                                </div>
                                                {obs.followUpNotes.map((fn: any, fni: number) => (
                                                   <div key={fni} className="text-xs bg-emerald-50/60 p-2.5 rounded-xl border border-emerald-100/60 text-slate-800">
                                                      <div className="text-[10px] text-emerald-600 font-mono mb-1">{fn.date} ({fn.author})</div>
                                                      <div>{fn.text}</div>
                                                   </div>
                                                ))}
                                             </div>
                                          )}
                                       </div>
                                    </div>
                                 </div>
                              ))}
                        </div>
                     )}
                  </div>
               )}

               {activeTab === 'transfers' && (
                  <div>
                     <h3 className="text-lg font-bold text-white mb-6 border-b border-white/10 pb-4 flex items-center gap-2">
                        <SwapRightOutlined className="text-cyan-400" /> 学籍异动与班级履历 (档案随人走)
                     </h3>
                     
                     <div className="space-y-6">
                        <div className="bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100 text-xs text-indigo-900 flex justify-between items-center">
                           <div>
                              <span className="font-bold">当前归属班级:</span> {student.grade} {student.class} | 身份证/学号: <span className="font-mono font-bold">{student.studentNumber}</span>
                           </div>
                           <Tag color="indigo">绑定唯一ID</Tag>
                        </div>

                        {student.transferHistory ? (
                           <div className="bg-white/[0.03] border border-white/10 p-6 rounded-2xl shadow-sm space-y-3">
                              <div className="text-xs font-bold text-gray-500 uppercase tracking-wide">历史调班/选课异动文本记录</div>
                              <div className="text-sm font-medium text-gray-800 whitespace-pre-wrap font-mono leading-relaxed bg-gray-50 p-4 rounded-xl">
                                 {student.transferHistory}
                              </div>
                           </div>
                        ) : (
                           <div className="py-12 text-center text-gray-400 text-xs">该生自建档起保持原班级归属，暂无调班异动记录。</div>
                        )}
                     </div>
                  </div>
               )}

               {activeTab === 'tests' && (
                  <div>
                      <h3 className="text-lg font-bold text-white mb-6 border-b border-white/10 pb-4">历次心理测评报告</h3>
                      {!student.tests?.length ? (
                          <div className="py-20 text-center text-gray-400">暂无测评记录</div>
                      ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                             {[...(student.tests || [])].sort((a:any,b:any) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((t: any) => (
                                <div key={`${student.id}:${t.id}`} className="bg-white/[0.03] border border-white/10 hover:border-cyan-500/40 p-6 rounded-2xl shadow-sm transition-all group">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="text-xs font-mono text-gray-400 bg-gray-50 px-2 py-1 rounded-md">{new Date(t.date).toLocaleDateString()}</div>
                                        <div className="text-2xl font-black text-indigo-600">{t.score}<span className="text-sm font-medium text-indigo-400 ml-1">分</span></div>
                                    </div>
                                    <h4 className="font-bold text-white text-lg mb-2">{t.testName}</h4>
                                    <div className="text-sm text-gray-600 bg-indigo-50/50 p-3 rounded-xl border border-indigo-50/50 group-hover:bg-indigo-50 transition-colors">
                                        {t.suggestion || '无结果建议'}
                                    </div>
                                    <AIInterpretationCard
                                      key={`${student.id}:${t.id}`}
                                      studentId={student.id}
                                      testResultId={t.id}
                                      scaleData={{
                                        studentId: student.id,
                                        testId: t.id,
                                        studentName: student.name,
                                        grade: student.grade,
                                        class: student.class,
                                        testName: t.testName,
                                        score: t.score,
                                        suggestion: t.suggestion
                                      }}
                                    />
                                </div>
                             ))}
                          </div>
                      )}
                  </div>
               )}

               {activeTab === 'consultations' && (
                  <div>
                      {/* Privacy Isolation Banner */}
                      <div className="p-4 rounded-2xl bg-[#00E5FF]/10 border border-[#00E5FF]/30 text-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
                        <div className="flex items-center gap-3">
                          <div className="p-2.5 rounded-xl bg-[#00E5FF]/20 text-[#00E5FF] shrink-0">
                            <LockKeyhole size={20} />
                          </div>
                          <div>
                            <div className="font-extrabold text-slate-800 flex items-center gap-2 text-sm">
                              防标签化与脱敏隔离机制 (Privacy Protection Engine)
                              <Tag color={isDecrypted ? 'green' : 'cyan'} className="font-bold font-mono">
                                {isDecrypted ? '已获解密授权 (7天有效期)' : '防标签化脱敏封存中'}
                              </Tag>
                            </div>
                            <p className="text-slate-500 text-xs mt-0.5">
                              {isDecrypted
                                ? '当前已获【心理中心主任】审批解密，可完整调阅过往跨班/走班时期深层诊疗笔录。'
                                : '选课走班调班后，学生深层诊疗笔录自动解耦与加锁。班主任默认仅具备【基础关爱视图】，调阅需申请解密。'}
                            </p>
                          </div>
                        </div>
                        {!isDecrypted && (
                          <Button
                            type="primary"
                            size="small"
                            onClick={() => setApplyDecryptionModalVisible(true)}
                            className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold rounded-xl border-none shrink-0 px-4"
                          >
                            🔓 申请调阅解密档案
                          </Button>
                        )}
                      </div>

                      <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                         <h3 className="text-lg font-bold text-white">谈心/咨询辅导记录</h3>
                      </div>
                      {!student.consultations?.length ? (
                          <div className="py-20 text-center text-gray-400">暂无相关记录</div>
                      ) : (
                          <div className="relative pl-6 sm:pl-8 border-l-2 border-slate-100 space-y-10 py-4">
                              {[...(student.consultations || [])].sort((a:any,b:any) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((c: any, i: number) => {
                                  const isTalk = c.recordType === 'talk';
                                  
                                  // Determine colors based on category/type
                                  let indicatorColor = 'bg-blue-500 border-blue-200';
                                  let badgeColor = 'bg-blue-50 text-blue-600 border-blue-100';
                                  let icon = '💬';

                                  if (isTalk) {
                                      if (c.category === '违章违纪') {
                                          indicatorColor = 'bg-red-500 border-red-200';
                                          badgeColor = 'bg-red-50 text-red-600 border-red-100';
                                          icon = '🚨';
                                      } else if (c.category === '学习成绩') {
                                          indicatorColor = 'bg-orange-500 border-orange-200';
                                          badgeColor = 'bg-orange-50 text-orange-600 border-orange-100';
                                          icon = '📚';
                                      } else if (c.category === '日常常规') {
                                          indicatorColor = 'bg-green-500 border-green-200';
                                          badgeColor = 'bg-green-50 text-green-600 border-green-100';
                                          icon = '🌱';
                                      } else if (c.category === '心理关爱') {
                                          indicatorColor = 'bg-rose-500 border-rose-200';
                                          badgeColor = 'bg-rose-50 text-rose-600 border-rose-100';
                                          icon = '❤️';
                                      }
                                  } else {
                                      indicatorColor = 'bg-indigo-500 border-indigo-200';
                                      badgeColor = 'bg-indigo-50 text-indigo-600 border-indigo-100';
                                      icon = '🧠';
                                  }

                                  return (
                                  <div key={i} className="relative group">
                                      {/* Timeline Node */}
                                      <div className={`absolute -left-[45px] sm:-left-[53px] top-1.5 w-5 h-5 rounded-full border-[4px] bg-white z-10 transition-transform group-hover:scale-125 ${indicatorColor} shadow-sm`}></div>
                                      
                                      <div className="bg-white/[0.03] border border-white/10 p-5 sm:p-6 rounded-2xl shadow-sm hover:shadow-md transition-all">
                                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-slate-50 pb-4">
                                              <div className="flex items-center gap-3">
                                                  <div className="text-xl">{icon}</div>
                                                  <div>
                                                      <span className="font-bold text-white text-lg mr-3">
                                                          {isTalk ? c.category : '专业心理访谈'}
                                                      </span>
                                                      <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${badgeColor}`}>
                                                          {isTalk ? '日常记录' : '专职建档'}
                                                      </span>
                                                  </div>
                                              </div>
                                              <div className="text-sm font-mono text-slate-400 bg-white/5 px-3 py-1 rounded-lg self-start sm:self-auto border border-white/10">
                                                  {new Date(c.date).toLocaleDateString()}
                                              </div>
                                          </div>
                                          
                                          <div className="space-y-4">
                                              <div>
                                                  <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1.5">核心主题 / 议题</div>
                                                  <div className="text-slate-200 font-medium">{c.topic || '-'}</div>
                                              </div>
                                              
                                              {c.content && (
                                                  <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                                                      <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center justify-between">
                                                        <span>过程记录</span>
                                                        {!isDecrypted && !isTalk && (
                                                          <span className="text-[#00E5FF] font-mono text-[10px]">🔒 敏感笔录脱敏已隐藏部分私密文字</span>
                                                        )}
                                                      </div>
                                                      <div className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">
                                                        {!isDecrypted && !isTalk 
                                                          ? '【脱敏隔离】该学生包含敏感心理问题诊疗笔录。如因选课走班调班需要查阅原始干预记录，请点击上方“申请调阅解密档案”。'
                                                          : c.content}
                                                      </div>
                                                  </div>
                                              )}
                                              
                                              {c.intervention && (
                                                  <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-50">
                                                      <div className="text-xs font-bold text-indigo-400 uppercase tracking-widest mb-2">处理/干预措施</div>
                                                      <div className="text-indigo-900 text-sm leading-relaxed whitespace-pre-wrap">{c.intervention}</div>
                                                  </div>
                                              )}
                                          </div>
                                      </div>
                                  </div>
                              )})}
                          </div>
                      )}
                  </div>
               )}

               {activeTab === 'risk_timeline' && (
                  <div>
                     <h3 className="text-lg font-bold text-white mb-6 border-b border-white/10 pb-4 flex items-center gap-2">
                        <Activity className="text-cyan-400" size={20} /> 风险总时间轴
                     </h3>
                     <StudentRiskTimeline
                        studentId={student.id}
                        currentUser={user}
                     />
                  </div>
               )}

               {activeTab === 'risk_trend' && (
                  <div>
                     <h3 className="text-lg font-bold text-white mb-6 border-b border-white/10 pb-4 flex items-center gap-2">
                        <TrendingUp className="text-emerald-400" size={20} /> 风险演变趋势分析
                     </h3>
                     <StudentRiskTrend
                        studentId={student.id}
                        currentUser={user}
                     />
                  </div>
               )}

               {activeTab === 'risk_evidence' && (
                  <div>
                     <h3 className="text-lg font-bold text-white mb-6 border-b border-white/10 pb-4 flex items-center gap-2">
                        <Layers className="text-indigo-400" size={20} /> 多源风险证据视图
                     </h3>
                     <StudentRiskEvidence
                        studentId={student.id}
                        currentUser={user}
                     />
                  </div>
               )}

               {activeTab === 'risk_anomalies' && (
                  <div>
                     <h3 className="text-lg font-bold text-white mb-6 border-b border-white/10 pb-4 flex items-center gap-2">
                        <AlertTriangle className="text-amber-400" size={20} /> 异常变化识别
                     </h3>
                     <StudentRiskAnomalies
                        studentId={student.id}
                        currentUser={user}
                     />
                  </div>
               )}

               {activeTab === 'ai_case_summary' && (
                  <div>
                     <StudentAiCaseSummary
                        studentId={student.id}
                        studentName={student.name}
                        warningLevel={student.warningLevel}
                        currentUser={user}
                     />
                  </div>
               )}

               {activeTab === 'risk_level_history' && (
                  <div>
                     <h3 className="text-lg font-bold text-white mb-6 border-b border-white/10 pb-4 flex items-center gap-2">
                        <HistoryIcon className="text-indigo-400" size={20} /> 心理风险等级流转证据链
                     </h3>
                     <RiskLevelTimeline
                        studentId={student.id}
                        currentWarningLevel={student.warningLevel}
                        currentUser={user}
                        onLevelChanged={(newLevel) => {
                           setStudent((prev: any) => prev ? ({ ...prev, warningLevel: newLevel }) : null);
                           fetchStudent();
                           if (typeof (window as any).loadWarnings === "function") {
                              (window as any).loadWarnings();
                           }
                        }}
                     />
                  </div>
               )}

               {activeTab === 'warnings' && (
                  <div>
                      <h3 className="text-lg font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4 flex items-center gap-2">
                         <ShieldAlert className="text-red-500" size={20} /> 预警与危机事件
                      </h3>
                      {!student.trackings?.length && !student.incidents?.length ? (
                          <div className="py-20 text-center text-gray-400">该生暂无预警跟踪或危机突发事件记录。</div>
                      ) : (
                          
                          <Timeline mode="start" className="pt-4" items={[
                              ...(student.trackings || []).map((t: any) => ({ ...t, _category: 'tracking', _time: t.date })),
                              ...(student.incidents || []).map((i: any) => ({ ...i, _category: 'incident', _time: i.date }))
                          ].sort((a,b) => new Date(b._time).getTime() - new Date(a._time).getTime()).map((item, i) => ({
                              color: item._category === 'incident' ? 'red' : 'orange',
                              content: (
                                  <>
                                      <div className="mb-1 text-gray-400 text-xs font-mono">{new Date(item._time).toLocaleString()}</div>
                                      <div className="bg-white/[0.03] border border-white/10 p-5 rounded-2xl shadow-sm">
                                          {item._category === 'incident' ? (
                                              <>
                                                 <div className="text-red-500 font-bold mb-2">🔴突发事件 ({item.location})</div>
                                                 <div className="text-slate-300 text-sm">{item.description}</div>
                                              </>
                                          ) : (
                                              <>
                                                 <div className="text-orange-500 font-bold mb-2">⚠️预警跟踪 ({item.type})</div>
                                                 <div className="text-slate-300 text-sm whitespace-pre-wrap">{item.description}</div>
                                                 {item.attachments && (
                                                     <div className="mt-3 overflow-hidden rounded-lg border border-gray-200">
                                                         {item.attachments.includes('data:image') || item.attachments.match(/\.(jpeg|jpg|gif|png)$/) ? (
                                                            <img src={item.attachments} alt="attachment" className="w-full max-h-40 object-cover" />
                                                         ) : (
                                                            <a href={item.attachments} target="_blank" rel="noreferrer" className="block p-3 bg-gray-50 text-indigo-600 font-medium text-sm">💾 下载附件查看详细记录</a>
                                                         )}
                                                     </div>
                                                 )}
                                              </>
                                          )}
                                      </div>
                                  </>
                              )
                          }))} />
                      )}
                  </div>
               )}

               {activeTab === 'growth' && (
                  <div>
                     <h3 className="text-lg font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4 flex items-center gap-2">
                        <Activity className="text-indigo-500" size={20} /> 心理状态波动轨迹
                     </h3>
                     {testScores.length < 1 ? (
                        <div className="py-20 text-center text-gray-400">需要至少1次测评记录才能生成轨迹图表。</div>
                     ) : (
                        <div className="h-[400px] w-full mt-8 p-4 bg-white/[0.03] rounded-[24px] border border-white/10">
                           <ResponsiveContainer width="100%" height="100%">
                               <LineChart data={testScores} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                                   <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                                   <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#9CA3AF', fontSize: 12}} dy={10} />
                                   <YAxis axisLine={false} tickLine={false} tick={{fill: '#9CA3AF', fontSize: 12}} />
                                   <RechartsTooltip 
                                      contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', fontWeight: 'bold' }}
                                      cursor={{ stroke: '#C7D2FE', strokeWidth: 2, strokeDasharray: '4 4' }}
                                   />
                                   <Line type="monotone" dataKey="score" stroke="#4F46E5" strokeWidth={4} name="测评得分" dot={{r: 6, fill: '#4F46E5', strokeWidth: 2, stroke: '#fff'}} activeDot={{r: 8}} />
                               </LineChart>
                           </ResponsiveContainer>
                        </div>
                     )}
                  </div>
               )}
            </motion.div>
        </AnimatePresence>

        {/* 照片放大预览 Modal */}
        <Modal
          open={photoPreviewVisible}
          footer={null}
          onCancel={() => setPhotoPreviewVisible(false)}
          centered
          width={500}
        >
          <div className="text-center p-2">
             <h3 className="text-xl font-extrabold text-white mb-1">{student.name} 的个人照片</h3>
             <p className="text-xs text-gray-400 mb-4">{student.grade} {student.class} | 学号: {student.studentNumber}</p>
             <div className="rounded-2xl overflow-hidden bg-gray-100 max-h-[65vh] flex items-center justify-center border border-gray-200 shadow-inner">
                {(student.photoUrl || student.avatar) ? (
                   <img 
                      src={getFileUrl(student.avatar || student.photoUrl)} 
                      alt={student.name} 
                      className="w-full h-auto object-contain max-h-[60vh] rounded-xl shadow-md" 
                      onError={handleAvatarError}
                   />
                ) : (
                   <div className="py-20 text-gray-400 flex flex-col items-center gap-3">
                     <img src={DEFAULT_STUDENT_AVATAR} alt="默认头像" className="w-20 h-20 object-cover rounded-2xl shadow-sm opacity-60" />
                     <span>暂未上传照片</span>
                   </div>
                )}
             </div>
             <div className="mt-5 flex justify-center gap-3">
                <Upload showUploadList={false} customRequest={async (info) => {
                   await handlePhotoUpload(info);
                }}>
                   <Button type="primary" className="bg-indigo-600 hover:bg-indigo-700 rounded-full h-10 px-6 font-semibold shadow-md">
                      📷 更换照片
                   </Button>
                </Upload>
                <Button onClick={() => setPhotoPreviewVisible(false)} className="rounded-full h-10 px-6 font-medium">
                   关闭
                </Button>
             </div>
          </div>
        </Modal>

        <Modal title={<span className="text-xl font-extrabold tracking-tight">编辑学生个人档案</span>} open={editModalVisible} onCancel={() => setEditModalVisible(false)} footer={null} forceRender width={920}>
            <Form initialValues={{...student, supportMembers: student?.supportMembers ? student.supportMembers.split(/[,，]/).map((s: string) => s.trim()).filter(Boolean) : [], lifeEvents: student?.lifeEvents ? student.lifeEvents.split(/[,，]/).map((s: string) => s.trim()).filter(Boolean) : []}} key={student?.id || 'new'} onFinish={handleEditSave} layout="vertical" className="mt-4">
              <Tabs defaultActiveKey="basic" className="h-[62vh] overflow-y-auto pr-4 custom-scrollbar flex-1" items={[
        { key: "basic", label: "基础与家庭", children: <>{ /* child 1 */ }
                   <div className="grid grid-cols-3 gap-x-6 gap-y-2">
                     <Form.Item name="name" label="姓名" rules={[{required: true}]}><Input className="rounded-lg h-10 bg-gray-50" /></Form.Item>
                     <Form.Item name="studentNumber" label="学号"><Input disabled className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="gender" label="性别"><Select className="h-10"><Option value="男">男</Option><Option value="女">女</Option></Select></Form.Item>
                     <Form.Item name="grade" label="年级" rules={[{required: true}]}><Input className="rounded-lg h-10 bg-gray-50" /></Form.Item>
                     <Form.Item name="class" label="班级" rules={[{required: true}]}><Input className="rounded-lg h-10 bg-gray-50" /></Form.Item>
                     <Form.Item name="idCard" label="身份证号"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="ethnicity" label="民族"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="birthDate" label="出生年月"><Input className="rounded-lg h-10" type="date" /></Form.Item>
                     <Form.Item name="hasLeave" label="缺席/请假" valuePropName="checked"><Switch /></Form.Item>
                      <Form.Item name="leaveReason" label="请假/缺席原因" className="col-span-2"><Input className="rounded-lg h-10" placeholder="如：因病请假半月、事假等" /></Form.Item>
                   </div>
                   <div className="grid grid-cols-2 gap-x-6 gap-y-2 mt-2 border-t pt-4">
                     <Form.Item name="guardianName" label="主要监护人"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="guardianPhone" label="监护人电话"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="guardianRelation" label="与学生关系（如：父子）"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="guardianAge" label="监护人年龄"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="guardianJob" label="监护人职业"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="parentsMarriage" label="父母婚姻情况"><Select className="h-10 text-center"><Option value="良好">良好</Option><Option value="离异">离异</Option><Option value="丧偶">丧偶</Option><Option value="不合">不合</Option></Select></Form.Item>
                     <Form.Item name="homeAddress" label="家庭住址" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
                     <Form.Item name="isOnlyChild" label="是否独生子"><Select className="h-10 text-center"><Option value={true}>是</Option><Option value={false}>否</Option></Select></Form.Item>
                     <Form.Item name="familyMembers" label="家庭主要成员记录" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="简述其他重要成员或同吃住的人员" /></Form.Item>
                      <Form.Item name="familyInfo" label="家庭综合背景与经济居住状况" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="描述家庭教养方式、经济状况或家庭特殊背景" /></Form.Item>
                   </div>
                </> },
         { key: "school", label: "在校与生活管理", children: <>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 pt-2">
                       <Form.Item name="headTeacher" label="班主任姓名"><Input className="rounded-lg h-10" placeholder="如：张老师" /></Form.Item>
                       <Form.Item name="lifeTeacher" label="生活老师/宿管老师"><Input className="rounded-lg h-10" placeholder="如：王老师 (宿舍大楼负责人)" /></Form.Item>
                       <Form.Item name="commuteType" label="上学方式"><Select className="h-10"><Option value="走读">走读</Option><Option value="住宿">住宿</Option><Option value="家长接送">家长接送</Option><Option value="校车">校车</Option><Option value="自行上下学">自行上下学</Option></Select></Form.Item>
                       <Form.Item name="livingCondition" label="居住/住宿条件"><Select className="h-10"><Option value="宿舍寄宿">宿舍寄宿</Option><Option value="走读居家">走读居家</Option><Option value="校外合租/租房">校外合租/租房</Option><Option value="亲戚家寄宿">亲戚家寄宿</Option></Select></Form.Item>
                       <Form.Item name="transferHistory" label="学籍/转学/转班异动历史" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="如：从外校转入、原2601班转至2603班等" /></Form.Item>
                       <Form.Item name="schoolPerformance" label="近期在校表现概况" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="学习态度、人际交往、考勤等表现" /></Form.Item>
                    </div>
                 </> },
         { key: "history", label: "医学与历史背景", children: <>
                   <div className="grid grid-cols-1 gap-4 pt-2">
                      <Form.Item name="medicalHistory" label="躯体疾病史"><Input.TextArea rows={2} className="rounded-lg bg-gray-50 hover:bg-white" placeholder="如：哮喘、心脏病、癫痫、严重过敏史等" /></Form.Item>
                       <Form.Item name="healthInfo" label="健康基础概况"><Input.TextArea rows={2} className="rounded-lg bg-gray-50 hover:bg-white" placeholder="日常体质、视力、睡眠情况等" /></Form.Item>
                      <Form.Item name="psychiatricHistory" label="精神疾病简史"><Input.TextArea rows={2} className="rounded-lg bg-gray-50 hover:bg-white" /></Form.Item>
                      <Form.Item name="familyPsychiatricHistory" label="家族精神病史"><Input.TextArea rows={2} className="rounded-lg bg-gray-50 hover:bg-white" /></Form.Item>
                      <Form.Item name="lifeEvents" label="重大生活事件 (多标签)">
                         <Select mode="tags" className="rounded-lg min-h-10" placeholder="可自行输入并回车">
                             <Option value="亲人离世">亲人离世</Option>
                             <Option value="父母离异">父母离异</Option>
                             <Option value="校园欺凌">校园欺凌</Option>
                             <Option value="重大疾病">重大疾病</Option>
                             <Option value="严重意外">严重意外</Option>
                         </Select>
                      </Form.Item>
                   </div>
                </> },
        { key: "evaluation", label: "危机评估与心理档案", children: <>
                   <div className="grid grid-cols-2 gap-4 pt-2">
                       <div className="col-span-2 p-4 bg-red-50/80 border border-red-200/90 rounded-2xl mb-1 shadow-sm">
                          <div className="flex items-center gap-2 mb-3 font-extrabold text-red-900 text-sm">
                             <ShieldAlert size={18} className="text-red-600" />
                             心理预警等级与预警系统联动设置
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <Form.Item name="warningLevel" label={<span className="font-bold text-red-900">最新心理预警等级 (设置后直接挂钩预警中心)</span>} className="mb-0">
                                <Select className="h-10 font-bold">
                                   <Option value={0}>0级 (健康 / 无预警 / 解除预警)</Option>
                                   <Option value={1}>1级预警 (一级危险 - 24h密切监护与医疗干预)</Option>
                                   <Option value={2}>2级预警 (二级关注 - 周常心理面谈跟进)</Option>
                                   <Option value={3}>3级预警 (三级预警 - 双周常态关怀跟进)</Option>
                                   <Option value={4}>4级预警 (四级常态 - 特殊背景常态观察)</Option>
                                </Select>
                             </Form.Item>
                             <Form.Item name="riskFactors" label={<span className="font-semibold text-slate-700">预警原因概览 / 风险说明</span>} className="mb-0">
                                <Input placeholder="输入该生的核心预警因素，如：情绪抑郁自伤言论、重大家庭变故等" className="h-10 rounded-lg" />
                             </Form.Item>
                          </div>
                       </div>
                       <Form.Item name="issueSummary" label="问题概述 (核心心理/行为问题)" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="重点描述学生主要困扰或关注焦点" /></Form.Item>
                       <Form.Item name="suicideRisk" label="自杀风险程度"><Select className="h-10"><Option value="无风险">无风险</Option><Option value="低风险">低风险</Option><Option value="中风险">中风险</Option><Option value="高风险(须立即通报)">高风险(须立即通报)</Option></Select></Form.Item>
                       <Form.Item name="supportMembers" label="校内外重要支持系统">
                          <Select mode="tags" className="rounded-lg min-h-10" placeholder="班主任等支持人员列表">
                             <Option value="班主任">班主任</Option>
                             <Option value="心理老师">心理老师</Option>
                             <Option value="家长">家长</Option>
                             <Option value="社工">社工</Option>
                             <Option value="医生">专业医生</Option>
                          </Select>
                       </Form.Item>
                       <Form.Item name="overallImpression" label="班主任/心理老师总体印象" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
                       <Form.Item name="schoolPerformance" label="近期在校表现概况"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
                       <Form.Item name="crisisPerformance" label="危机具体表现形式"><Input.TextArea rows={2} className="rounded-lg" placeholder="重点描述自伤、过激等具体行为表现" /></Form.Item>
                                               <Form.Item name="evaluations" label="综合评价与心理建议"><Input.TextArea rows={2} className="rounded-lg" placeholder="专业心理结论或干预建议" /></Form.Item>
                        <Form.Item name="psychologicalTests" label="第三方/传统纸质心理测评综合记录" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="记录纸质量表或院线测评历史数据" /></Form.Item>
                        <Form.Item name="medicalTreatment" label="转介医疗及医院建议记录" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg bg-red-50/30 font-medium text-red-900" placeholder="包含医院诊疗诊断书、开药情况及医嘱" /></Form.Item>
                   </div>
                </> }
    ]} />
              <Form.Item className="mt-6 mb-0 text-right sticky bottom-0 bg-white/80 backdrop-blur-sm pt-4 pb-1 border-t border-gray-100 z-10 hidden-print">
                 <Button onClick={() => setEditModalVisible(false)} className="mr-3 rounded-full h-10 px-6 font-medium">取消并丢弃</Button>
                 <Button type="primary" htmlType="submit" className="rounded-full h-10 px-8 font-bold shadow-md bg-indigo-600 hover:bg-indigo-700 hover:shadow-lg transition-all">确认并归档信息</Button>
              </Form.Item>
            </Form>
        </Modal>

        {/* Modal: Apply Decryption Request */}
        <Modal
          title={
            <div className="flex items-center gap-2 text-slate-800 font-extrabold text-base">
              <LockKeyhole size={18} className="text-[#00E5FF]" />
              申请调阅防标签化解密档案 (Apply for Decryption)
            </div>
          }
          open={applyDecryptionModalVisible}
          onCancel={() => setApplyDecryptionModalVisible(false)}
          footer={null}
          centered
          width={520}
        >
          <div className="space-y-4 pt-2">
            <div className="p-3.5 rounded-xl bg-cyan-50 border border-cyan-100 text-xs text-slate-600 leading-relaxed">
              为保护学生隐私、防范选课走班/转班后被贴标签，学生的深度心理诊疗笔录已加密解耦。向【心理中心主任】提交调阅事由批准后，将开通 7 天限时解密视角。
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                申请调阅事由 (Decryption Reason) <span className="text-red-500">*</span>
              </label>
              <Input.TextArea
                rows={3}
                value={decryptionReason}
                onChange={(e) => setDecryptionReason(e.target.value)}
                placeholder="例如：选课走班调入本班后表现孤立失眠，需参考过往心理访谈与干预建议，以便制定人际适应关怀计划。"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <Button onClick={() => setApplyDecryptionModalVisible(false)} className="rounded-xl text-xs">
                取消
              </Button>
              <Button
                type="primary"
                loading={decryptionSubmitting}
                onClick={handleSubmitDecryptionRequest}
                className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold rounded-xl border-none text-xs"
              >
                提交申请给心理中心主任批复
              </Button>
            </div>
          </div>
        </Modal>

        {/* AI Comprehensive Psychological & Behavioral Profile Modal */}
        <StudentAIAnalysisModal
          key={student?.id ? `student-ai-modal-${student.id}` : 'student-ai-modal-none'}
          open={aiModalVisible}
          onCancel={() => setAiModalVisible(false)}
          studentPayload={student ? {
            basicInfo: {
              id: student.id,
              studentNumber: student.studentNumber,
              name: student.name,
              gender: student.gender,
              grade: student.grade,
              class: student.class,
              warningLevel: student.warningLevel,
              homeAddress: student.homeAddress,
              medicalHistory: student.medicalHistory,
              supportMembers: student.supportMembers,
              lifeEvents: student.lifeEvents,
              issueSummary: student.issueSummary || student.schoolPerformance,
              suicideRisk: student.suicideRisk,
              parentContact: student.parentContact || student.phone,
              notes: student.notes,
            },
            psyTests: Array.isArray(student.tests) ? student.tests : [],
            talkRecords: Array.isArray(student.talkRecords) ? student.talkRecords : [],
            consultations: Array.isArray(student.consultations) ? student.consultations : [],
            warnings: Array.isArray(student.warnings) ? student.warnings : (student.warningLevel > 0 ? [{ level: student.warningLevel, date: '近期', type: '风险预警' }] : []),
          } : null}
          onRefreshStudentData={fetchStudent}
        />
      </div>
    </div>
  );
}
function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { token } = getAuthData();
  return token ? <MainLayout>{children}</MainLayout> : <Navigate to="/login" />;
}

function AutoLogoutSetup() {
  const navigate = useNavigate();

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      clearTimeout(timeoutId);
      // 15 minutes = 15 * 60 * 1000 = 900000 ms
      timeoutId = setTimeout(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        message.warning('您已长时间未操作，为了安全已自动登出');
        navigate('/login');
      }, 900000);
    };

    resetTimer();

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach(e => window.addEventListener(e, resetTimer));

    return () => {
      clearTimeout(timeoutId);
      events.forEach(e => window.removeEventListener(e, resetTimer));
    };
  }, [navigate]);

  return null;
}

function RiskSignalCenterPage() {
  const navigate = useNavigate();
  const { user } = getAuthData();

  return (
    <div className="p-4 md:p-8 bg-[#0A0D14] text-slate-100 min-h-screen font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        <RiskSignalCenter
          currentUser={user}
          onOpenStudentProfile={(id) => navigate('/students/' + id)}
          onNavigateToCase={() => navigate('/warnings')}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ConfigProvider
      theme={{
        algorithm: antdTheme.darkAlgorithm,
        token: {
          colorPrimary: '#00E5FF',
          colorBgBase: '#0A0D14',
          colorBgContainer: 'rgba(15, 22, 36, 0.75)',
          colorBgElevated: '#0F172A',
          colorBorder: 'rgba(255, 255, 255, 0.1)',
          colorBorderSecondary: 'rgba(255, 255, 255, 0.06)',
          colorText: '#F8FAFC',
          colorTextSecondary: '#94A3B8',
          colorTextTertiary: '#64748B',
          colorTextQuaternary: '#475569',
          borderRadius: 12,
          fontFamily: '"PingFang SC", "HarmonyOS Sans SC", "Inter", ui-sans-serif, system-ui, sans-serif',
        },
        components: {
          Descriptions: {
            labelBg: 'rgba(255, 255, 255, 0.03)',
            titleColor: '#F8FAFC',
            colorText: '#F8FAFC',
            colorTextSecondary: '#94A3B8',
            colorSplit: 'rgba(255, 255, 255, 0.08)',
          },
          Table: {
            headerBg: 'rgba(255, 255, 255, 0.04)',
            headerColor: '#94A3B8',
            rowHoverBg: 'rgba(255, 255, 255, 0.05)',
            borderColor: 'rgba(255, 255, 255, 0.08)',
            colorText: '#CBD5E1',
          },
          Card: {
            headerBg: 'transparent',
            colorBorderSecondary: 'rgba(255, 255, 255, 0.08)',
            colorBgContainer: 'rgba(15, 22, 36, 0.6)',
          },
          Modal: {
            contentBg: 'rgba(13, 19, 32, 0.96)',
            headerBg: 'transparent',
            titleColor: '#FFFFFF',
          },
          Drawer: {
            colorBgElevated: 'rgba(13, 19, 32, 0.96)',
          },
          Form: {
            labelColor: '#94A3B8',
          },
          Input: {
            colorBgContainer: 'rgba(10, 15, 26, 0.8)',
            colorBorder: 'rgba(255, 255, 255, 0.12)',
            colorText: '#FFFFFF',
            colorTextPlaceholder: '#64748B',
          },
          Select: {
            colorBgContainer: 'rgba(10, 15, 26, 0.8)',
            colorBgElevated: '#0F172A',
            colorBorder: 'rgba(255, 255, 255, 0.12)',
            colorText: '#FFFFFF',
            colorTextPlaceholder: '#64748B',
          }
        }
      }}
    >
      <BrowserRouter>
        <AutoLogoutSetup />
        <Routes>
          <Route path="/login" element={<Login />} />
          
          {/* Pure & Isolated Student Immersive Assessment Routes (No teacher sidebars/headers) */}
          <Route path="/assessment/fill/:scaleId" element={<StudentAssessmentView />} />
          <Route path="/assessment/fill" element={<StudentAssessmentView />} />
          <Route path="/student-assessment" element={<StudentAssessmentView />} />
          <Route path="/student-assessment/:scaleId" element={<StudentAssessmentView />} />

          {/* Management & Teacher Routes */}
          <Route path="/" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
          <Route path="/students" element={<PrivateRoute><StudentList /></PrivateRoute>} />
          <Route path="/students/:id" element={<PrivateRoute><StudentProfile /></PrivateRoute>} />
          <Route path="/risk-signals" element={<PrivateRoute><RiskSignalCenterPage /></PrivateRoute>} />
          <Route path="/warnings" element={<PrivateRoute><WarningCenter /></PrivateRoute>} />
          <Route path="/consultations" element={<PrivateRoute><Consultations /></PrivateRoute>} />
          <Route path="/tests" element={<PrivateRoute><PsychologicalTests /></PrivateRoute>} />
          <Route path="/tracking" element={<PrivateRoute><HighRiskTracking /></PrivateRoute>} />
          <Route path="/incidents" element={<PrivateRoute><IncidentUpload /></PrivateRoute>} />
          <Route path="/transfers" element={<PrivateRoute><ClassTransferWorkbench /></PrivateRoute>} />
          <Route path="/structure" element={<PrivateRoute><SchoolStructure /></PrivateRoute>} />
          <Route path="/users" element={<PrivateRoute><UserManagement /></PrivateRoute>} />
          <Route path="/ai-config" element={<PrivateRoute><AiConfigManagement /></PrivateRoute>} />
          <Route path="/audit" element={<PrivateRoute><AuditLogs /></PrivateRoute>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
}

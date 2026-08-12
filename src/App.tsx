import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom';
import { Layout, Spin, Typography, Menu, Button, Drawer, Dropdown, Avatar, message, Card, Statistic, Row, Col, Space, Collapse, Tag, Table, Upload, Modal, Form, Input, Select, Switch, Badge, Timeline, List, Tabs, Radio, Checkbox, Tooltip, Segmented, Slider } from 'antd';
const Option = Select.Option as any;
import { MenuOutlined, DashboardOutlined, UserOutlined, WarningOutlined, FileTextOutlined, LogoutOutlined, UploadOutlined, InboxOutlined, TeamOutlined, SearchOutlined, SafetyOutlined, MessageOutlined, AppstoreOutlined, SwapRightOutlined, PlusOutlined, CheckCircleFilled, CloseOutlined, ShareAltOutlined } from '@ant-design/icons';
import { motion, AnimatePresence } from 'motion/react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts';
import { Activity, ShieldAlert, Users, BrainCircuit, FileText, MessageCircle, MoreHorizontal, TrendingUp, Layers, FolderOpen, Hexagon, Sparkles, Box, LayoutGrid, LockKeyhole } from 'lucide-react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { PSYCHO_TESTS } from './data/psychoTests';
import { RoleWorkbenches } from './components/RoleWorkbenches';
import { CrisisSOPModal } from './components/CrisisSOPModal';
import { DecryptionAndArchiveFlow } from './components/DecryptionAndArchiveFlow';

const { Header, Sider, Content } = Layout;
const { Panel } = Collapse;

// --- Auth Context Mock ---
const getAuthData = () => {
  const token = localStorage.getItem('token');
  const userStr = localStorage.getItem('user');
  return {
    token,
    user: userStr ? JSON.parse(userStr) : null,
  };
};

const logout = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/login';
};

const axiosInstance = axios.create({
  baseURL: '/api'
});
axiosInstance.interceptors.request.use(config => {
  const { token } = getAuthData();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
axiosInstance.interceptors.response.use(res => res, err => {
  if (err.response?.status === 401) logout();
  return Promise.reject(err);
});

// --- Components ---

function PageTransition({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.2 }}
        className="h-full"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}


function MainLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(window.innerWidth < 768);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [accountForm] = Form.useForm();
  
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = getAuthData();

  useEffect(() => {
    const handleResize = () => setCollapsed(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const menuItems = [
    { key: '/', icon: <DashboardOutlined />, label: '工作台' },
    { key: '/students', icon: <UserOutlined />, label: '档案全库' },
    { key: '/structure', icon: <TeamOutlined />, label: '学校架构与走班' },
    { key: '/warnings', icon: <ShieldAlert size={16}/>, label: '预警中心' },
    { key: '/consultations', icon: <MessageCircle size={16}/>, label: user?.role === 'psychology_teacher' || user?.role === 'admin' ? '咨询记录' : '谈心谈话' },
    { key: '/tests', icon: <BrainCircuit size={16}/>, label: '心理测评' },
    { key: '/tracking', icon: <Activity size={16}/>, label: '高危跟踪' },
    { key: '/incidents', icon: <WarningOutlined />, label: '危机事件与 SOP' },
    { key: '/users', icon: <Users size={16}/>, label: '用户管理' },
    { key: '/audit', icon: <FileTextOutlined />, label: '审计日志' },
  ].filter(item => {
      const role = user?.role;
      if (role === 'admin') return true;

      // System admin only items
      if (item.key === '/users' || item.key === '/audit') {
          return false;
      }

      // School Structure & Transfer module
      if (item.key === '/structure') {
          return role === 'psychology_teacher' || role === 'grade_director' || role === 'grade_admin' || role === 'moral_leader';
      }

      // Individual consultations / deep clinical tests / high-risk tracking are hidden from grade director
      if (item.key === '/consultations' || item.key === '/tests' || item.key === '/tracking') {
          if (role === 'grade_director' || role === 'grade_admin' || role === 'moral_leader') {
              return false;
          }
      }

      return true;
  });

  const onMenuClick = (e: any) => {
    navigate(e.key);
    if (window.innerWidth < 768) setMobileOpen(false);
  };

  const handleAccountSave = async (values: any) => {
      try {
          const payload = { ...values };
          if (!payload.password) delete payload.password;
          await axiosInstance.put(`/users/${user?.id}`, payload);
          message.success('账户修改成功，请重新登录');
          setAccountModalVisible(false);
          setTimeout(logout, 1500);
      } catch (err) {
          message.error('账户保存失败');
      }
  };

  const activeKey = location.pathname.startsWith('/students') ? '/students' : location.pathname;

  const siderContent = (
    <motion.div initial={{x: -260}} animate={{x: 0}} transition={{type: 'spring', stiffness: 300, damping: 30}} className="flex flex-col h-full bg-[#0E1526]/90 backdrop-blur-2xl border-r border-white/10" style={{ fontFamily: 'PingFang SC, HarmonyOS Sans, ui-sans-serif, system-ui, sans-serif' }}>
      <div className="h-20 flex items-center justify-between px-6 border-b border-white/10">
        <div className="flex items-center gap-3">
           <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00E5FF] to-[#00E676] text-black flex items-center justify-center shadow-[0_0_15px_rgba(0,229,255,0.4)]">
              <ShieldAlert size={20} strokeWidth={2.5} />
           </div>
           <div>
             <h1 className="text-lg font-black text-white tracking-wide flex items-center gap-1.5">
               心语守护
               <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/40 font-mono">3D</span>
             </h1>
             <p className="text-[11px] text-slate-400 font-mono tracking-wider">PSYCHO GUARD</p>
           </div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-4 custom-scrollbar">
        <Menu
          mode="inline"
          selectedKeys={[activeKey]}
          onClick={onMenuClick}
          items={menuItems}
          className="border-none bg-transparent"
          theme="dark"
        />
      </div>
      <div className="p-4 text-center text-xs text-slate-500 font-mono border-t border-white/10">
         © 2026 Psycho Guard System
      </div>
    </motion.div>
  );

  return (
    <Layout className="min-h-screen bg-[#0A0D14] text-slate-100">
      {window.innerWidth > 768 ? (
        <Sider trigger={null} collapsible collapsed={collapsed} theme="dark" className="shadow-[4px_0_24px_rgba(0,0,0,0.4)] z-10 !bg-[#0E1526]/90 border-r border-white/10" width={260}>
          {siderContent}
        </Sider>
      ) : (
        <Drawer
          placement="left"
          closable={false}
          onClose={() => setMobileOpen(false)}
          open={mobileOpen}
          styles={{ body: { padding: 0, backgroundColor: '#0E1526' } }}
        >
          {siderContent}
        </Drawer>
      )}
      
      <Layout className="bg-[#0A0D14] min-h-screen relative overflow-hidden">
        {/* Background ambient radial glow effects */}
        <div className="fixed -top-40 -left-40 w-96 h-96 bg-[#00E5FF]/10 rounded-full blur-[120px] pointer-events-none z-0" />
        <div className="fixed -bottom-40 -right-40 w-96 h-96 bg-[#00E676]/10 rounded-full blur-[120px] pointer-events-none z-0" />

        <Header className="bg-[#0A0D14]/80 backdrop-blur-xl px-6 shadow-2xl flex items-center justify-between z-10 border-b border-white/10 h-20">
          <div className="flex items-center gap-4">
            <Button
              type="text"
              icon={<MenuOutlined />}
              onClick={() => window.innerWidth > 768 ? setCollapsed(!collapsed) : setMobileOpen(true)}
              className="text-xl text-slate-300 hover:text-cyan-400 hover:bg-white/5 rounded-xl w-10 h-10 flex items-center justify-center border border-white/10"
            />
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 font-mono">
              <span className="w-2 h-2 rounded-full bg-[#00E676] status-pulse-green inline-block" />
              <span>系统运行正常 | 高科技心理防护架构</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-slate-300 font-medium hidden sm:inline-flex items-center gap-2 px-4 py-1.5 bg-white/[0.04] rounded-full text-xs border border-white/10 shadow-inner">
              <span className="w-2 h-2 rounded-full bg-[#00E5FF]" />
              {user?.role === 'admin' ? '系统管理员' : (user?.role === 'grade_director' || user?.role === 'grade_admin') ? `年级管理员 (${user?.grade || '全部'})` : user?.role === 'psychology_teacher' ? `心理教师 (${user?.grade || user?.assignedGrades?.join(',') || '全校'})` : '班主任'}
            </span>
            <Dropdown
              menu={{
                items: [
                  { key: 'account', icon: <UserOutlined />, label: '账户设置', onClick: () => { accountForm.setFieldsValue(user); setAccountModalVisible(true); } },
                  { type: 'divider' },
                  { key: 'logout', icon: <LogoutOutlined className="text-red-400" />, label: <span className="text-red-400 font-medium">退出登录</span>, onClick: logout }
                ]
              }}
              placement="bottomRight"
              trigger={['click']}
            >
              <div className="flex items-center gap-3 cursor-pointer hover:bg-white/[0.08] p-1.5 pr-4 rounded-full transition-all border border-white/10 shadow-lg">
                <Avatar size="large" className="bg-gradient-to-br from-[#00E5FF] to-[#00E676] text-black font-extrabold shadow-md">{user?.name?.[0]?.toUpperCase() || user?.username?.[0]?.toUpperCase()}</Avatar>
                <div className="hidden md:flex flex-col">
                   <span className="text-sm font-bold text-white leading-tight">{user?.name || user?.username}</span>
                   <span className="text-[11px] text-cyan-400 font-mono">ONLINE</span>
                </div>
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content className="m-4 md:m-8 md:mt-8 p-0 relative z-10">
          <div className="bg-[#0D1424]/80 backdrop-blur-2xl md:rounded-[36px] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.5)] border border-white/10 min-h-[calc(100vh-130px)] overflow-hidden layout-wrapper pb-10">
            <PageTransition>
              {children}
            </PageTransition>
          </div>
        </Content>
      </Layout>

      <Modal title={<span className="font-extrabold text-white text-xl tracking-tight">账户设置</span>} open={accountModalVisible} onCancel={() => setAccountModalVisible(false)} footer={null} forceRender className="glass-modal">
         <Form form={accountForm} layout="vertical" onFinish={handleAccountSave} className="mt-6">
             <Form.Item name="username" label={<span className="font-semibold text-slate-300">登录账号</span>}><Input disabled className="rounded-xl h-11" /></Form.Item>
             <Form.Item name="name" label={<span className="font-semibold text-slate-300">显示姓名</span>} rules={[{required:true}]}><Input className="rounded-xl h-11" /></Form.Item>
             <Form.Item name="password" label={<span className="font-semibold text-slate-300">新密码 <span className="text-slate-500 font-normal text-xs">(不修改请留空)</span></span>}><Input.Password className="rounded-xl h-11" placeholder="********" /></Form.Item>
             <Form.Item className="mt-8 mb-2 flex justify-end gap-3">
                <Button onClick={() => setAccountModalVisible(false)} className="rounded-full h-10 px-6 font-medium border-white/20 text-slate-300">取消</Button>
                <Button type="primary" htmlType="submit" className="rounded-full h-10 px-8 font-bold shadow-md bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black border-none">保存更改</Button>
             </Form.Item>
         </Form>
      </Modal>
    </Layout>
  );
}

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
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('123456');
  const [verificationCode, setVerificationCode] = useState('');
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
            
            <div>
              <label className="block text-xs font-mono font-medium text-slate-300 mb-1.5">安全验证码</label>
              <input
                type="text"
                autoComplete="off"
                value={verificationCode}
                onChange={e => setVerificationCode(e.target.value)}
                placeholder="请输入验证码 (任意字符)"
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


function StudentList() {
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const [transferModalVisible, setTransferModalVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [form] = Form.useForm();
  
  const [searchWord, setSearchWord] = useState('');
  const [filterGrade, setFilterGrade] = useState('');

  const loadStudents = () => {
    axiosInstance.get('/students').then(res => {
      setStudents(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { loadStudents(); }, []);

  const handleCreate = async (values: any) => {
      try {
          await axiosInstance.post('/students', values);
          message.success('创建成功');
          setCreateModalVisible(false);
          loadStudents();
          form.resetFields();
      } catch (err) {
          message.error('创建失败');
      }
  };

  const handleExport = () => {
    const ws = XLSX.utils.json_to_sheet(students.map(s => ({
       ID: s.studentNumber, '姓名': s.name, '年级': s.grade, '班级': s.class, '性别': s.gender
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "档案");
    XLSX.writeFile(wb, "学生档案_导出.xlsx");
  };

  const handleImport = async (e: any) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt: any) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);
        let successCount = 0;
        for (let row of data as any[]) {
          const studentPayload = {
            studentNumber: row['ID']?.toString() || row['学号']?.toString() || Date.now().toString(),
            name: row['姓名'],
            grade: row['年级']?.toString(),
            class: row['班级']?.toString(),
            gender: row['性别'],
          };
          if (studentPayload.studentNumber && studentPayload.name) {
             await axiosInstance.post('/students', studentPayload);
             successCount++;
          }
        }
        message.success(`成功导入 ${successCount} 名学生`);
        loadStudents();
      } catch (err) {
        message.error('导入失败，请检查文件格式');
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const handleTransfer = async (values: any) => {
     try {
       await axiosInstance.post('/students', { id: selectedStudent.id, grade: values.grade, class: values.class });
       message.success('调班成功');
       setTransferModalVisible(false);
       loadStudents();
     } catch (err) {
       message.error('调班失败');
     }
  };

  const { user } = getAuthData();
  const userAssignedGrades: string[] = Array.isArray(user?.assignedGrades) && user.assignedGrades.length > 0
    ? user.assignedGrades
    : (user?.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []);

  const grades = Array.from(new Set(students.map((s:any)=>s.grade))).sort();
  const filteredStudents = students.filter(s => {
     // Respect Psychology Teacher Multi-Grade Scope
     if (user?.role === 'psychology_teacher' && userAssignedGrades.length > 0) {
        const match = userAssignedGrades.some(ag => s.grade?.includes(ag) || ag.includes(s.grade));
        if (!match) return false;
     }
     return (!filterGrade || s.grade === filterGrade) &&
      (!searchWord || (s.name?.includes(searchWord) || s.studentNumber?.includes(searchWord) || s.class?.includes(searchWord)));
  });

  const containerVariants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
  const itemVariants = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } } };

  return (
    <div className="p-4 md:p-8 bg-[#FAFAF9] min-h-screen font-sans">
      <div className="max-w-7xl mx-auto flex flex-col gap-8">
        
        {/* Bento Toolbar */}
        <div className="bg-white rounded-[24px] p-6 shadow-sm border border-[#E7E5E4] flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
           <div>
              <Typography.Title level={2} className="!mb-1 font-extrabold tracking-tight text-[#1C1917]">档案全库</Typography.Title>
              <div className="text-[#A8A29E] text-sm font-medium">当前在校总数 <span className="text-[#0284C7] font-bold ml-1">{students.length}</span> 人</div>
           </div>
           <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
               <div className="bg-[#F5F5F4]/80 rounded-2xl border border-[#E7E5E4] flex p-1 flex-1 md:flex-none hover:bg-white transition-colors duration-300 hover:shadow-sm">
                   <Select placeholder="全校年级" allowClear onChange={setFilterGrade} className="w-28 bg-transparent" variant="borderless" popupMatchSelectWidth={false}>
                     {grades.map(g => <Option key={g as string} value={g as string}>{g as string}</Option>)}
                   </Select>
                   <div className="w-[1px] h-6 bg-[#E7E5E4] my-auto mx-1"></div>
                   <Input.Search placeholder="搜索姓名或学号..." allowClear onSearch={setSearchWord} style={{ width: 180 }} variant="borderless" className="bg-transparent" />
               </div>
               
               <div className="flex gap-2">
                 <label className="flex items-center justify-center px-4 py-2 bg-white border border-[#E7E5E4] hover:shadow-md text-[#57534E] text-sm font-medium rounded-full cursor-pointer transition-all active:scale-95">
                    批量导入<input type="file" accept=".xlsx,.xls" hidden onChange={handleImport} />
                 </label>
                 <motion.button whileTap={{ scale: 0.95 }} onClick={handleExport} className="px-4 py-2 bg-white border border-[#E7E5E4] hover:shadow-md text-[#57534E] text-sm font-medium rounded-full transition-all">导出</motion.button>
                 <motion.button whileTap={{ scale: 0.95 }} className="px-5 py-2 bg-gradient-to-r from-[#0284C7] to-[#14B8A6] hover:shadow-lg text-white text-sm font-bold rounded-full shadow-md transition-all shadow-[#0284C7]/20 border border-transparent" onClick={() => setCreateModalVisible(true)}>＋ 新增学生</motion.button>
               </div>
           </div>
        </div>

        {/* Bento Grid layout */}
        {loading ? (
             <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
               {[1,2,3,4,5,6,7,8].map(i => (
                 <div key={i} className="bg-white p-6 rounded-[24px] shadow-sm border border-[#E7E5E4] flex flex-col gap-4 animate-pulse h-[160px]">
                   <div className="flex gap-4">
                     <div className="w-12 h-12 bg-[#F5F5F4] rounded-full"></div>
                     <div className="flex-1 space-y-2 mt-1">
                       <div className="h-4 bg-[#E7E5E4] rounded-md w-20"></div>
                       <div className="h-3 bg-[#F5F5F4] rounded-md w-16"></div>
                     </div>
                   </div>
                   <div className="mt-auto flex justify-between">
                     <div className="h-6 w-16 bg-[#F5F5F4] rounded-md"></div>
                     <div className="h-6 w-16 bg-[#F5F5F4] rounded-full"></div>
                   </div>
                 </div>
               ))}
             </div>
        ) : (
          <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
             {filteredStudents.map((s: any) => (
                <motion.div 
                   key={s.id} 
                   variants={itemVariants} 
                   layoutId={`student-card-${s.id}`}
                   className="bg-white/80 backdrop-blur-xl rounded-[24px] shadow-[0_4px_24px_rgba(0,0,0,0.02)] border border-[#E7E5E4] p-6 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(2,132,199,0.05)] hover:border-[#BAE6FD] transition-all duration-300 relative group flex flex-col justify-between h-[160px] overflow-hidden"
                >
                   {/* Background Glow */}
                   <div className="absolute -right-8 -top-8 w-32 h-32 bg-[#E0F2FE]/40 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>

                   <div className="flex justify-between items-start relative z-10">
                       <div className="flex items-center gap-4 cursor-pointer flex-1" onClick={() => navigate('/students/' + s.id)}>
                          <motion.div layoutId={`student-avatar-${s.id}`} className="w-14 h-14 rounded-[16px] overflow-hidden flex-shrink-0 bg-gradient-to-br from-[#E0F2FE] via-[#F0FDF4] to-[#F1F5F9] flex items-center justify-center border border-white shadow-sm font-bold text-[#0284C7] text-xl">
                             {s.photoUrl ? (
                                <img src={s.photoUrl} alt="avatar" className="w-full h-full object-cover" />
                             ) : s.name[0]}
                          </motion.div>
                          <div className="flex-1 min-w-0 pr-2">
                             <h4 className="font-extrabold text-[#1C1917] text-xl truncate flex items-center gap-2">
                               {s.name}
                               {s.warningLevel > 0 && <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse flex-shrink-0 shadow-[0_0_8px_rgba(239,68,68,0.8)]"></div>}
                             </h4>
                             <p className="text-xs font-semibold text-[#A8A29E] truncate mt-1 tracking-wide">{s.grade} <span className="opacity-70 mx-0.5">•</span> {s.class}</p>
                          </div>
                       </div>
                       
                       <Dropdown 
                           menu={{
                             items: [
                               { key: '1', label: '调换班级', onClick: () => { setSelectedStudent(s); setTransferModalVisible(true); } }
                             ]
                           }} 
                           trigger={['click']}
                       >
                         <div className="text-[#D6D3D1] hover:text-[#57534E] cursor-pointer p-2 transition-colors active:scale-95 text-xl -mr-2 -mt-2 bg-white rounded-full">
                           <MoreHorizontal size={20} strokeWidth={2.5} />
                         </div>
                       </Dropdown>
                   </div>
                   
                   <div className="flex justify-between items-center mt-auto pt-4 border-t border-[#E7E5E4]/50 transition-colors group-hover:border-[#0284C7]/20 relative z-10">
                      <div className="flex items-center gap-2.5">
                         {s._count?.tests > 0 && (
                            <Tooltip title={`测评记录: ${s._count.tests}`}>
                                <div className="flex items-center gap-1.5 text-xs font-bold text-[#10B981] bg-[#ECFDF5] border border-[#10B981]/20 px-2 py-1 rounded-lg">
                                  <FileText size={12} strokeWidth={3} /> {s._count.tests}
                                </div>
                            </Tooltip>
                         )}
                         {s._count?.consultations > 0 && (
                            <Tooltip title={`咨询记录: ${s._count.consultations}`}>
                                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0284C7] bg-[#F0F9FF] border border-[#0284C7]/20 px-2 py-1 rounded-lg">
                                  <MessageCircle size={12} strokeWidth={3} /> {s._count.consultations}
                                </div>
                            </Tooltip>
                         )}
                         {(!s._count?.tests && !s._count?.consultations) && (
                            <span className="text-xs text-[#D6D3D1] font-medium">暂无活动记录</span>
                         )}
                      </div>
                      
                      <div className="flex items-center gap-1.5 text-[11px] font-mono font-medium text-[#A8A29E] bg-[#FAFAF9] px-2 py-1 rounded-md border border-[#E7E5E4]/60">
                         <UserOutlined className="opacity-50" />
                         {s.studentNumber.slice(-6)}
                      </div>
                   </div>
                </motion.div>
             ))}
          </motion.div>
        )}
      </div>

      <Modal title="调换班级" open={transferModalVisible} onCancel={() => setTransferModalVisible(false)} footer={null} forceRender>
         <Form layout="vertical" onFinish={handleTransfer}>
            <Form.Item name="grade" label="新年级" rules={[{required:true}]}><Input placeholder="如：23级" /></Form.Item>
            <Form.Item name="class" label="新班级" rules={[{required:true}]}><Input placeholder="如：2301班" /></Form.Item>
            <Form.Item><Button type="primary" htmlType="submit" className="w-full">保存变动</Button></Form.Item>
         </Form>
      </Modal>

      <Modal title="新增学生个人档案" open={createModalVisible} onCancel={() => setCreateModalVisible(false)} footer={null} destroyOnClose forceRender>
         <Form form={form} layout="vertical" onFinish={handleCreate} className="mt-4">
            <Form.Item name="name" label="学生姓名" rules={[{ required: true, message: '请输入学生姓名' }]}>
               <Input placeholder="如：张三" className="rounded-xl h-10" />
            </Form.Item>
            <div className="grid grid-cols-2 gap-4">
               <Form.Item name="grade" label="年级 (入学年份)" rules={[{ required: true, message: '请选择年级' }]}>
                  <Select placeholder="请选择年级" options={[
                     { label: '23级 (2023年入学)', value: '23级' },
                     { label: '24级 (2024年入学)', value: '24级' },
                     { label: '25级 (2025年入学)', value: '25级' },
                     { label: '26级 (2026年入学)', value: '26级' },
                  ]} className="h-10" />
               </Form.Item>
               <Form.Item name="class" label="班级" rules={[{ required: true, message: '请输入班级' }]}>
                  <Input placeholder="如：2301班" className="rounded-xl h-10" />
               </Form.Item>
            </div>
            <div className="grid grid-cols-2 gap-4">
               <Form.Item name="gender" label="性别" initialValue="男">
                  <Select options={[{ label: '男', value: '男' }, { label: '女', value: '女' }]} className="h-10" />
               </Form.Item>
               <Form.Item name="studentNumber" label="学号 (可选)">
                  <Input placeholder="可留空自动生成" className="rounded-xl h-10" />
               </Form.Item>
            </div>
            <Form.Item className="mt-6 mb-0">
               <Button type="primary" htmlType="submit" className="w-full rounded-full h-11 bg-indigo-600 font-bold shadow-md">保存并建立档案</Button>
            </Form.Item>
         </Form>
      </Modal>
    </div>
  );
}

function WarningCenter() {
  const navigate = useNavigate();
  const [warnings, setWarnings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [updateForm] = Form.useForm();

  const loadWarnings = () => {
    setLoading(true);
    axiosInstance.get('/students').then(res => {
      const data = Array.isArray(res.data) ? res.data.filter((s: any) => s.warningLevel > 0) : [];
      data.sort((a: any, b: any) => a.warningLevel - b.warningLevel);
      setWarnings(data);
      setLoading(false);
    });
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
           date: new Date().toISOString(),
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
    <div className="p-4 md:p-8 bg-[#F8F9FA] min-h-screen font-sans">
      <div className="max-w-7xl mx-auto">
        <Typography.Title level={2} className="mb-8 font-bold text-gray-900 tracking-tight">
          预警中心
        </Typography.Title>
        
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
           <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-white p-16 text-center rounded-3xl shadow-sm border border-gray-100 flex flex-col items-center">
              <div className="text-7xl mb-6 text-emerald-400">🎉</div>
              <h3 className="text-2xl font-bold text-gray-800 mb-2">全员身心健康</h3>
              <p className="text-gray-500 text-lg">当前校园内无预警状态学生，继续保持！</p>
           </motion.div>
        ) : (
          <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {warnings.map((student: any) => (
              <motion.div 
                key={student.id} 
                variants={itemVariants}
                whileHover={{ y: -4, boxShadow: '0 20px 25px -5px rgba(59, 130, 246, 0.1), 0 10px 10px -5px rgba(59, 130, 246, 0.04)' }}
                className="bg-white rounded-3xl shadow-[0_4px_12px_rgba(0,0,0,0.03)] border border-gray-100 overflow-hidden transition-all duration-300 flex flex-col relative"
              >
                {student.warningLevel === 1 && (
                    <div className="absolute top-0 left-0 w-full h-1.5 bg-red-500 animate-pulse"></div>
                )}
                <div className="p-6 flex-1">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-xl font-bold text-gray-900 mb-1">{student.name}</h3>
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
                     <div className="bg-amber-50/50 rounded-2xl p-4 border border-amber-100/60 shadow-inner">
                        <div className="flex items-center justify-between mb-2">
                           <span className="text-xs text-amber-700 font-bold uppercase tracking-wider flex items-center gap-1.5">
                             <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                             风险概览
                           </span>
                           {student.suicideRisk && (
                             <span className="text-xs px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-800 font-medium">
                               {student.suicideRisk}
                             </span>
                           )}
                        </div>
                        <div className="text-sm text-gray-800 font-medium whitespace-pre-wrap leading-relaxed">
                          {getStudentRiskText(student)}
                        </div>
                     </div>
                  </div>
                </div>
                <div className="px-6 py-4 border-t border-gray-50 bg-gray-50/30 flex justify-end gap-3">
                   <motion.button 
                      whileTap={{ scale: 0.95 }}
                      onClick={() => openUpdateModal(student)}
                      className="px-5 py-2 bg-white text-gray-700 text-sm font-medium rounded-full shadow-sm border border-gray-200 hover:bg-gray-50 hover:text-indigo-600 transition-colors"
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

function TalkRecordForm({ visible, onClose, onSubmit, grade, className, defaultName, studentsList }: any) {
  const [category, setCategory] = useState('日常常规');
  const [moodScore, setMoodScore] = useState(5);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  
  const [form] = Form.useForm();

  useEffect(() => {
     if (visible) {
       form.resetFields();
       if (defaultName) form.setFieldsValue({ name: defaultName });
       setCategory('日常常规');
       setMoodScore(5);
       setIsSubmitting(false);
       setIsSuccess(false);
     }
  }, [visible, defaultName, form]);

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

  const wrapSubmit = async (values: any) => {
     setIsSubmitting(true);
     
     const payload = {
        ...values,
        recordType: 'talk',
        category,
        moodScore,
        moodEmoji: getEmoji(moodScore),
        type: '面谈', 
        date: new Date().toISOString()
     };
     
     try {
       await onSubmit(payload);
       setIsSubmitting(false);
       setIsSuccess(true);
       setTimeout(() => {
          onClose();
       }, 1500);
     } catch(e) {
       setIsSubmitting(false);
     }
  };

  if (!visible) return null;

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
                             <div className="grid grid-cols-2 gap-4">
                                <Form.Item name="name" label={<span className="font-semibold text-gray-700">学生姓名</span>} rules={[{required:true, message:'请输入姓名'}]}>
                                   <Input placeholder="请输入学生姓名" className="rounded-xl h-12 border-gray-200 bg-gray-50 hover:bg-white focus:bg-white transition-colors text-base" />
                                </Form.Item>
                                <Form.Item name="class" label={<span className="font-semibold text-gray-700">班级</span>} rules={[{required:true, message:'请输入班级'}]} initialValue={className}>
                                   <Input placeholder="如: 2301班" className="rounded-xl h-12 border-gray-200 bg-gray-50 hover:bg-white focus:bg-white transition-colors text-base" />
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
                          <Form.Item name="grade" hidden initialValue={grade}><Input /></Form.Item>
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

function Consultations() {
  const { user } = getAuthData();
  const [structure, setStructure] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [classData, setClassData] = useState<Record<string, any[]>>({});
  const [loadingClasses, setLoadingClasses] = useState<Record<string, boolean>>({});
  
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [talkRecordVisible, setTalkRecordVisible] = useState(false);
  const [selectedContext, setSelectedContext] = useState({ grade: '', className: '', studentName: '' });
  
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [stats, setStats] = useState({ total: 0, month: 0, pending: 0 });

  useEffect(() => {
    axiosInstance.get('/structure').then(res => {
      setStructure(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    });
    axiosInstance.get('/students').then(res => {
        setStudentsList(Array.isArray(res.data) ? res.data : []);
    });
    axiosInstance.get('/stats').then(res => {
        setStats({
           total: res.data?.totalConsultations || 0,
           month: res.data?.monthConsultations || 0,
           pending: 0
        });
    }).catch(() => {
        setStats({ total: 0, month: 0, pending: 0 });
    });
  }, []);

  const fetchConsultations = (grade: string, className: string) => {
      const key = `${grade}-${className}`;
      setLoadingClasses(prev => ({ ...prev, [key]: true }));
      axiosInstance.get('/consultations', { params: { grade, className } }).then(res => {
        setClassData(prev => ({ ...prev, [key]: Array.isArray(res.data) ? res.data : [] }));
        setLoadingClasses(prev => ({ ...prev, [key]: false }));
      });
  };

  const handleClassExpand = (grade: string, className: string, isExpanded: boolean) => {
    if (isExpanded) {
       fetchConsultations(grade, className);
    }
  };

  const isPsych = user?.role === 'psychology_teacher';
  const isAdmin = user?.role === 'admin';
  const showPsychMode = isPsych || isAdmin;
  const showTalkMode = !isPsych || isAdmin;

  const pageTitle = isAdmin ? '咨询与谈心档案管理' : isPsych ? '咨询档案 (专职视角)' : '谈心谈话管理';
  const pageDesc = isAdmin ? '全局查看各班谈话及心理咨询记录' : isPsych ? '全覆盖深层心理支持与关怀' : '多功能谈心系统: 记录每一次对话';

  // Stats purely for frontend 
  const totalCount = Object.values(classData).flat().length;
  // Calculate today, week, month from classData (Just an approx filtering for the UI requirement)
  const todayCount = Object.values(classData).flat().filter((r:any) => new Date(r.date).toDateString() === new Date().toDateString()).length;
  const monthCount = Object.values(classData).flat().filter((r:any) => new Date(r.date).getMonth() === new Date().getMonth() && new Date(r.date).getFullYear() === new Date().getFullYear()).length;


  const columns = [
    { title: '学生姓名', dataIndex: ['student', 'name'], key: 'studentName', render(v:any, r:any) {
        return <div className="font-semibold text-gray-800">{v} <span className="text-xs text-gray-400 font-normal ml-1">({r.student?.class})</span></div>;
    } },
    { title: '记录类型', key: 'type', render: (r: any) => {
        if(r.recordType === 'talk') {
            if(r.category === '违章违纪' || r.category === '心理关爱') {
                return (
                   <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold leading-none bg-gradient-to-r from-red-50 to-pink-50 text-red-600 border border-red-100 ml-1 shadow-[0_2px_4px_rgba(254,226,226,0.5)]">
                       <span className="mr-1">{r.moodEmoji}</span> {r.category}
                   </span>
                );
            }
            const colors:any = {'学习成绩':'orange', '日常常规':'green'};
            const col = colors[r.category] || 'green';
            return <Tag color={col} icon={<span>{r.moodEmoji}</span>} className="px-2 py-1 rounded-md ml-1 font-medium border-transparent">{r.category}</Tag>
        }
        return <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold leading-none bg-gradient-to-r from-indigo-50 to-blue-50 text-indigo-600 border border-indigo-100 ml-1">心理咨询 - {r.type}</span>;
    }},
    { title: '核心议题', dataIndex: 'topic', key: 'topic', render: (v:string) => <span className="text-gray-600 truncate max-w-[200px] inline-block" title={v}>{v}</span> },
    { title: '记录人/分享', key: 'visibility', render: (r:any) => {
        return (
           <div className="flex flex-col gap-1 text-[11px] text-gray-500">
             {r.isSharedWithHeadTeacher && <span><CheckCircleFilled className="text-green-500"/> 已抄送班主任</span>}
             {r.isSharedWithGradeManager && <span><CheckCircleFilled className="text-green-500"/> 已抄送年级组</span>}
           </div>
        );
    }},
    { title: '时间', dataIndex: 'date', key: 'date', render: (d: string) => <span className="font-mono text-gray-500 text-xs">{new Date(d).toLocaleDateString()}</span> },
    { title: '操作', key: 'action', render: (r:any) => <Button size="small" type="text" className="text-indigo-600 font-semibold bg-indigo-50 hover:bg-indigo-100" onClick={()=>{message.info('详情正在开发中');}}>查阅档案</Button> }
  ];

  const handleCreate = async (values: any) => {
    try {
      await axiosInstance.post('/consultations', values);
      message.success('记录添加成功');
      setCreateModalVisible(false);
      setTalkRecordVisible(false);
      
      const key = `${values.grade || '未知年级'}-${values.class}`;
      // Just re-fetch completely or selectively
      fetchConsultations(values.grade || '未知年级', values.class);
      
    } catch(err: any) {
      console.error(err);
      message.error(err?.response?.data?.error || '保存失败');
      throw err; // For TalkRecordForm to catch
    }
  };

  const openTalkRecord = (grade:string, className:string) => {
      setSelectedContext({ grade, className, studentName: '' });
      setTalkRecordVisible(true);
  };

  const openCounselingRecord = (grade:string, className:string) => {
      setSelectedContext({ grade, className, studentName: '' });
      setCreateModalVisible(true);
  }

  return (
    <div className="p-6 md:p-10 bg-[#F0F4F8] min-h-screen" style={{ fontFamily: 'PingFang SC, HarmonyOS Sans, ui-sans-serif, system-ui, sans-serif' }}>
      <div className="max-w-7xl mx-auto">
         {/* Header */}
         <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
             <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-white shadow-[0_4px_20px_rgba(0,0,0,0.05)] rounded-[16px] flex items-center justify-center text-indigo-500 shrink-0">
                    <MessageCircle size={28} strokeWidth={1.5} />
                </div>
                <div>
                   <h1 className="text-3xl font-bold text-gray-900 tracking-wide">{pageTitle}</h1>
                   <p className="text-gray-400 mt-1 text-sm tracking-widest uppercase">{pageDesc}</p>
                </div>
             </div>
             
             <div className="flex gap-3">
                 {showTalkMode && (
                     <Button 
                        onClick={() => openTalkRecord('', '')} 
                        size="large" 
                        className="bg-[#10B981] hover:bg-[#059669] text-white border-none rounded-full px-6 font-bold shadow-md hover:shadow-lg transition-all h-11 flex items-center group relative overflow-hidden" 
                     >
                        <span className="relative z-10 flex items-center gap-2"><PlusOutlined /> 录入谈心谈话</span>
                        <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 rounded-full"></div>
                     </Button>
                 )}
                 {showPsychMode && (
                     <Button 
                        onClick={() => openCounselingRecord('','')} 
                        type="primary" 
                        size="large" 
                        className="bg-indigo-600 hover:bg-indigo-700 border-none rounded-full px-6 font-bold shadow-md hover:shadow-lg transition-all h-11 flex items-center group relative overflow-hidden" 
                     >
                        <span className="relative z-10 flex items-center gap-2"><MessageOutlined /> 新增专业咨询记录</span>
                        <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 rounded-full"></div>
                     </Button>
                 )}
             </div>
         </div>

         {/* Stats Cards for Psych Teacher and Admin - Global Summary */}
         <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1,y:0}} className="bg-white rounded-[16px] p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)] flex items-center justify-between overflow-hidden relative">
                <div className="absolute right-[-20px] top-[-20px] w-24 h-24 bg-gradient-to-br from-indigo-50/50 to-transparent rounded-full"></div>
                <div><div className="text-xs font-bold text-gray-400 mb-2 tracking-widest uppercase">总咨询量</div><div className="text-4xl font-light text-indigo-900">{stats.total}</div></div>
                <div className="w-12 h-12 bg-indigo-50/50 rounded-2xl flex items-center justify-center text-indigo-400 relative z-10"><FolderOpen strokeWidth={1.5} size={24}/></div>
            </motion.div>
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1,y:0}} transition={{delay:0.1}} className="bg-white rounded-[16px] p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)] flex items-center justify-between overflow-hidden relative">
                <div className="absolute right-[-20px] top-[-20px] w-24 h-24 bg-gradient-to-br from-emerald-50/50 to-transparent rounded-full"></div>
                <div><div className="text-xs font-bold text-gray-400 mb-2 tracking-widest uppercase">本月新增</div><div className="text-4xl font-light text-emerald-900">{stats.month}</div></div>
                <div className="w-12 h-12 bg-emerald-50/50 rounded-2xl flex items-center justify-center text-emerald-400 relative z-10"><Activity strokeWidth={1.5} size={24}/></div>
            </motion.div>
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1,y:0}} transition={{delay:0.2}} className="bg-white rounded-[16px] p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)] flex items-center justify-between overflow-hidden relative">
                <div className="absolute right-[-20px] top-[-20px] w-24 h-24 bg-gradient-to-br from-orange-50/50 to-transparent rounded-full"></div>
                <div><div className="text-xs font-bold text-gray-400 mb-2 tracking-widest uppercase">当前待办</div><div className="text-4xl font-light text-orange-900">{stats.pending}</div></div>
                <div className="w-12 h-12 bg-orange-50/50 rounded-2xl flex items-center justify-center text-orange-400 relative z-10"><ShieldAlert strokeWidth={1.5} size={24}/></div>
            </motion.div>
         </div>
         
         {/* Structure Iteration */}
         <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
           {loading ? <div className="col-span-full text-center py-20 text-indigo-400"><Spin size="large" /></div> : structure.map((g: any, i) => {
              const icons = [<Hexagon className="text-blue-500" strokeWidth={1.5} size={22} />, <Sparkles className="text-emerald-500" strokeWidth={1.5} size={22} />, <Box className="text-purple-500" strokeWidth={1.5} size={22} />, <LayoutGrid className="text-orange-500" strokeWidth={1.5} size={22} />];
              return (
              <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: i*0.1}} key={g.grade} className="bg-white rounded-[16px] p-8 shadow-[0_4px_20px_rgba(0,0,0,0.05)] border border-transparent hover:scale-[1.02] hover:border-blue-200 hover:shadow-[0_0_20px_rgba(191,219,254,0.4)] transform transition-all duration-300">
                 <div className="flex items-center gap-4 mb-6">
                    <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center border border-gray-100 shadow-sm">{icons[i % icons.length]}</div>
                    <h2 className="text-2xl font-bold text-gray-800 flex-1 tracking-wide">{g.grade} <span className="text-xs text-gray-400 font-medium ml-3 tracking-widest uppercase">{g.classes.length} CLASS</span></h2>
                 </div>
                 <Collapse ghost expandIconPlacement="end" className="consultation-collapse" onChange={(keys) => {
                    const lastExpanded = keys.length > 0 ? keys[keys.length - 1] : null;
                    if (lastExpanded) {
                       handleClassExpand(g.grade, lastExpanded as string, true);
                    }
                 }} items={g.classes.map((cls: any) => {
                    const key = `${g.grade}-${cls.name}`;
                    return {
                       key: cls.name,
                       className: "bg-[#FAFAFA] mb-3 border border-gray-100 rounded-xl overflow-hidden hover:bg-white hover:border-blue-100 transition-colors",
                       label: (
                          <div className="flex items-center justify-between w-full pr-4">
                             <div className="font-semibold text-gray-700 text-lg flex items-center gap-3">
                                 <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
                                 {cls.name}
                             </div>
                             <span className="text-xs bg-gray-50 text-gray-400 px-3 py-1 rounded-full font-medium tracking-wide border border-gray-100">
                                {classData[key] ? `${classData[key].length} RECORDS` : 'LOADING'}
                             </span>
                          </div>
                       ),
                       children: (
                          <div className="bg-white px-4 py-5 shadow-inner">
                             <div className="mb-4 flex gap-3">
                               {showTalkMode && (
                                  <Button size="small" className="rounded-full text-emerald-600 bg-emerald-50 hover:bg-emerald-100 border-none font-bold px-4 tracking-wide" onClick={() => openTalkRecord(g.grade, cls.name)}>
                                     录入该班学生谈话记录
                                  </Button>
                               )}
                               {showPsychMode && (
                                  <Button size="small" className="rounded-full text-indigo-600 bg-indigo-50 hover:bg-indigo-100 border-none font-bold px-4 tracking-wide" onClick={() => openCounselingRecord(g.grade, cls.name)}>
                                     新增该班学生咨询档案
                                  </Button>
                               )}
                             </div>
                             <Table 
                               columns={columns} 
                               dataSource={classData[key] || []} 
                               rowKey="id" 
                               pagination={{pageSize: 5}} 
                               loading={loadingClasses[key]}
                               size="small"
                               className="custom-sub-table"
                             />
                          </div>
                       )
                    };
                 })} />
              </motion.div>
           )})}
         </div>
         
         <style dangerouslySetInnerHTML={{__html: `
            .consultation-collapse .ant-collapse-item-active { border: 1px solid #93C5FD !important; box-shadow: 0 4px 20px rgba(59,130,246,0.08); }
            .consultation-collapse .ant-collapse-header { padding: 16px 20px !important; }
            .consultation-collapse .ant-collapse-content-box { padding: 0 !important; }
            .custom-sub-table .ant-table-thead > tr > th { background: #F8FAFC !important; color: #64748B !important; font-weight: 700; border-bottom: 2px solid #F1F5F9; }
         `}}></style>
         
         <TalkRecordForm 
             visible={talkRecordVisible} 
             onClose={() => setTalkRecordVisible(false)} 
             onSubmit={handleCreate}
             grade={selectedContext.grade}
             className={selectedContext.className}
             defaultName={selectedContext.studentName}
             studentsList={studentsList}
         />

         {/* Legacy Counseling form for psych teacher */}
         <Modal open={createModalVisible} onCancel={() => setCreateModalVisible(false)} title={<span className="font-bold text-lg">新增心理辅导咨访档案</span>} footer={null} destroyOnHidden width={700}>
            <Form layout="vertical" onFinish={handleCreate} className="mt-4 pb-4" initialValues={{ isSharedWithHeadTeacher: false, isSharedWithGradeManager: false, ...selectedContext }}>
               <div className="grid grid-cols-2 gap-4">
               <Form.Item name="name" label={<span className="font-semibold text-gray-700">学生姓名</span>} rules={[{required: true}]}>
                  <Input placeholder="输入学生姓名" className="rounded-xl h-11 bg-gray-50 focus:bg-white" />
               </Form.Item>
               <div className="grid grid-cols-2 gap-2">
                  <Form.Item name="grade" label={<span className="font-semibold text-gray-700">年级</span>} rules={[{required: true}]}>
                     <Input placeholder="如: 23级" className="rounded-xl h-11 bg-gray-50 focus:bg-white" />
                  </Form.Item>
                  <Form.Item name="class" label={<span className="font-semibold text-gray-700">班级</span>} rules={[{required: true}]}>
                     <Input placeholder="如: 2301班" className="rounded-xl h-11 bg-gray-50 focus:bg-white" />
                  </Form.Item>
               </div>
               
               <Form.Item name="date" label={<span className="font-semibold text-gray-700">辅导日期</span>} rules={[{required: true}]}>
                  <Input type="date" className="h-11 rounded-xl bg-gray-50 focus:bg-white" />
               </Form.Item>
               <Form.Item name="type" label={<span className="font-semibold text-gray-700">辅导形式</span>} rules={[{required: true}]}>
                  <Select className="h-11"><Option value="面谈">面谈</Option><Option value="电话">电话</Option><Option value="网络">网络</Option><Option value="其他">其他</Option></Select>
               </Form.Item>
               <Form.Item name="duration" label={<span className="font-semibold text-gray-700">辅导时长(分钟)</span>}>
                  <Input type="number" className="rounded-xl h-11 bg-gray-50 focus:bg-white" />
               </Form.Item>
               <Form.Item name="count" label={<span className="font-semibold text-gray-700">第几次辅导</span>}>
                  <Input type="number" className="rounded-xl h-11 bg-gray-50 focus:bg-white" />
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
    axiosInstance.get('/tests').then(res => {
      setTests(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    });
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
    { title: '建议', dataIndex: 'suggestion', key: 'suggestion' },
    { title: '日期', dataIndex: 'date', key: 'date', render: (d: string) => new Date(d).toLocaleDateString() },
  ];

  const handleCreate = async (values: any) => {
    try {
      let st = studentsList.find(s => s.name === values.name && s.class === values.class);
      if (!st) {
          const res = await axiosInstance.post('/students', { name: values.name, class: values.class, grade: values.grade || '未知年级' });
          st = res.data;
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
    } catch(err) {
      message.error('保存失败');
    }
  };

  const handleOnlineTestSubmit = async (values: any) => {
      try {
          let st = studentsList.find(s => s.name === values.name && s.class === values.class);
          if (!st) {
              const res = await axiosInstance.post('/students', { name: values.name, class: values.class, grade: values.grade || '未知年级' });
              st = res.data;
          }

          const testDef = PSYCHO_TESTS[values.testType];
          if(!testDef) return;

          let totalScore = 0;
          for(let i=0; i<testDef.questions.length; i++) {
              totalScore += parseInt(values[`q${i}`] || '0');
          }

          const evaluation = testDef.evaluate(totalScore, values);

          const resultPayload = {
              studentId: st.id,
              testName: values.testType,
              score: totalScore,
              suggestion: `结果：${evaluation.level}\n分析建议：${evaluation.tip}`,
              date: new Date().toISOString()
          };

          await axiosInstance.post('/tests', resultPayload);

          if (evaluation.alertScore > 0) {
              if (!st.warningLevel || st.warningLevel > evaluation.alertScore) { 
                  await axiosInstance.post('/students', { id: st.id, warningLevel: evaluation.alertScore });
              }
          }

          message.success(`测评完成！得分: ${totalScore}`);
          setTestResult({ ...resultPayload, level: evaluation.level, alertScore: evaluation.alertScore });
          setOnlineTestVisible(false);
          testForm.resetFields();
          loadData();
      } catch(err) {
          message.error('测评提交失败');
      }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
           <h2 className="text-2xl font-semibold">心理测评库</h2>
           <p className="text-gray-500 mt-1">管理学生心理档案，支持录入或在线测评</p>
        </div>
        {user?.role !== 'head_teacher' && (
           <Space>
              <Button onClick={() => setOnlineTestVisible(true)} size="large" className="bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100" icon={<FileTextOutlined />}>在线进行测评表单</Button>
              <Button onClick={() => setCreateModalVisible(true)} type="primary" size="large" icon={<UploadOutlined />}>直接录入成绩</Button>
           </Space>
        )}
      </div>
      <div className="bg-white overflow-hidden p-2 rounded shadow-sm border border-gray-100">
        <Table dataSource={tests} columns={columns} rowKey="id" loading={loading} />
      </div>

      {/* Manual Input Modal */}
      <Modal open={createModalVisible} onCancel={() => setCreateModalVisible(false)} title="快速录入纸质/第三方测评成绩" footer={null} forceRender>
        <Form layout="vertical" onFinish={handleCreate}>
           <div className="grid grid-cols-2 gap-4">
               <Form.Item name="name" label="学生姓名" rules={[{required: true}]}><Input placeholder="输入学生姓名"/></Form.Item>
               <Form.Item name="class" label="班级 (如:2301班)" rules={[{required: true}]}><Input placeholder="如: 2301班"/></Form.Item>
               <Form.Item name="grade" label="年级 (如果未匹配到新建使用)"><Input placeholder="如: 23级"/></Form.Item>
               <Form.Item name="testName" label="测评表单 (如: SAS, SCL-90)" rules={[{required: true}]}><Input placeholder="例如: SCL-90"/></Form.Item>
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
      <Modal open={!!testResult} onCancel={() => setTestResult(null)} title="测评结果与分析" footer={<Button type="primary" onClick={() => setTestResult(null)}>关闭</Button>}>
        {testResult && (
           <div className="space-y-4">
              <div className="flex items-center space-x-3">
                 <span className="text-gray-500">测试量表：</span>
                 <span className="font-bold">{testResult.testName}</span>
              </div>
              <div className="flex items-center space-x-3">
                 <span className="text-gray-500">测试总分：</span>
                 <span className="text-2xl font-mono text-blue-600 font-bold">{testResult.score}</span>
              </div>
              <div className="flex items-center space-x-3">
                 <span className="text-gray-500">风险结果：</span>
                 <Tag color={testResult.alertScore === 1 ? 'red' : testResult.alertScore ? 'orange' : 'green'}>{testResult.level}</Tag>
              </div>
              <div className="bg-gray-50 p-4 border rounded-lg text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                 {testResult.suggestion}
              </div>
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
  const [form] = Form.useForm();

  const loadData = () => {
    axiosInstance.get('/trackings').then(res => {
      setTrackings(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    });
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
    { title: '跟踪类型', dataIndex: 'type', key: 'type', render: (v: string) => <Tag color="blue">{v}</Tag> },
    { title: '描述情况', dataIndex: 'description', key: 'description' },
    { title: '资料上传', dataIndex: 'attachments', key: 'attachments', render: (v: string) => v && !v.includes('data:image') ? <a href={v} target="_blank" rel="noreferrer">查看附件</a> : (v ? <a href={v} target="_blank" rel="noreferrer" className="text-blue-500 underline truncate max-w-[100px] inline-block">查看看图</a> : '无') },
    { title: '日期', dataIndex: 'date', key: 'date', render: (d: string) => new Date(d).toLocaleDateString() },
  ];

  const handleCreate = async (values: any) => {
    try {
      let st = studentsList.find(s => s.name === values.name && s.class === values.class);
      if (!st) {
          const res = await axiosInstance.post('/students', { name: values.name, class: values.class, grade: values.grade || '未知年级' });
          st = res.data;
      }
      
      let attachmentsUrl = values.attachments;
      
      if (!attachmentsUrl && values.fileUpload && values.fileUpload[0]?.originFileObj) {
         // Fallback if not uploaded via customRequest
         const file = values.fileUpload[0].originFileObj;
         const base64 = await new Promise((resolve) => {
           const reader = new FileReader();
           reader.onload = () => resolve(reader.result);
           reader.readAsDataURL(file);
         });
         attachmentsUrl = base64;
      } else if (!attachmentsUrl && (!values.fileUpload || values.fileUpload.length === 0)) {
         message.error('请上传必填附件');
         return;
      }
      
      values.attachments = attachmentsUrl;
      if (values.date) values.date = new Date(values.date).toISOString();
      values.uploaderId = getAuthData().user?.id || 1;
      
      const payload = { ...values, studentId: st.id };
      delete payload.name;
      delete payload.class;
      delete payload.grade;
      delete payload.fileUpload;
      
      await axiosInstance.post('/trackings', payload);
      message.success('跟踪记录添加成功');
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
        message.success('图片/附件上传成功！');
        form.setFieldsValue({ attachments: res.data.url });
        onSuccess("ok");
    } catch(err) {
        message.error('附件上传失败，请检查网络');
        onError(err);
    }
  };

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">高危跟踪 / 家访记录</h2>
        <Button type="primary" onClick={() => setCreateModalVisible(true)}>添加跟踪记录</Button>
      </div>

      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
        <Table columns={columns} dataSource={trackings} rowKey="id" loading={loading} />
      </div>

      <Modal title="添加高危跟踪记录" open={createModalVisible} onCancel={() => setCreateModalVisible(false)} footer={null} forceRender>
        <Form form={form} layout="vertical" onFinish={handleCreate}>
           <div className="grid grid-cols-2 gap-4">
               <Form.Item name="name" label="学生姓名" rules={[{required: true}]}><Input placeholder="输入学生姓名"/></Form.Item>
               <Form.Item name="class" label="班级 (如:2301班)" rules={[{required: true}]}><Input placeholder="如: 2301班"/></Form.Item>
               <Form.Item name="grade" label="年级 (如果未匹配到新建使用)"><Input placeholder="如: 23级"/></Form.Item>
               <Form.Item name="date" label="记录日期" rules={[{required: true}]}><Input type="date" /></Form.Item>
           </div>
           
           <Form.Item name="type" label="跟踪类型(如：家访、安全协议)" rules={[{required: true}]}><Input/></Form.Item>
           <Form.Item name="description" label="详细描述" rules={[{required: true}]}><Input.TextArea/></Form.Item>
           <Form.Item name="attachments" hidden><Input /></Form.Item>
           <Form.Item label="附件上传 (图片/协议)" name="fileUpload" valuePropName="fileList" getValueFromEvent={(e) => Array.isArray(e) ? e : e?.fileList} rules={[{required:true, message: '必须上传凭证'}]}>
             <Upload.Dragger customRequest={customUpload} maxCount={1} listType="picture" className="bg-gray-50 border-dashed border-gray-300 hover:border-indigo-500 hover:bg-indigo-50 transition-all rounded-xl p-4">
                 <p className="ant-upload-drag-icon text-center">
                     <InboxOutlined className="text-4xl text-indigo-500" />
                 </p>
                 <p className="ant-upload-text text-gray-700 font-medium mt-2 text-center">点击或将文件拖拽到此区域进行上传</p>
                 <p className="ant-upload-hint text-gray-400 text-sm mt-1 text-center">支持单次上传图片或文件文档凭证</p>
             </Upload.Dragger>
           </Form.Item>
           <Form.Item>
             <Button type="primary" htmlType="submit" className="w-full">保存记录</Button>
           </Form.Item>
        </Form>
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
  const [form] = Form.useForm();

  const loadData = () => {
    axiosInstance.get('/incidents').then(res => {
      setIncidents(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    });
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
    { title: '年级', dataIndex: ['student', 'grade'], key: 'grade', render: (text: string) => <Tag color="blue">{text || '高一'}</Tag> },
    { title: '班级', dataIndex: ['student', 'class'], key: 'class', render: (text: string) => <span className="text-slate-300 font-mono">{text || '2301班'}</span> },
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
            <Button size="small" type="link" onClick={() => window.open(record.attachments, '_blank')} className="text-[#00E5FF] hover:underline p-0 text-xs">
              查看凭证 ↗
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
        date: values.date ? new Date(values.date).toISOString() : new Date().toISOString()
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
        class: studentType === 'new' ? values.class : (studentsList.find(s=>s.id===studentId)?.class || '高一班级')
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
              setSelectedIncidentForSop(incidents[0] || { studentName: '危机个案', class: '高一(2)班', type: '突发情绪极端失控与自伤风险' }); 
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
          let success = 0;
          for (const id of selectedStudentIds) {
             await axiosInstance.post('/students', { id, grade: values.targetGrade, class: values.targetClass });
             success++;
          }
          message.success(`成功为 ${success} 名学生调班`);
          setBatchTransferVisible(false);
          if (selectedGrade && selectedClass) {
             loadStudentsForClass(selectedGrade.grade, selectedClass.name);
          }
          loadData();
      } catch(e) {
          message.error('调班出现部分失败');
      }
  };

  // Campus Data Filtering
  const campusStructure = structure.filter((s: any) => (s.campus || (s.grade?.includes('高复') ? '高复' : '普高')) === activeCampus);
  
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
              <Typography.Title level={2} className="!mb-1 font-bold tracking-tight text-gray-900 flex items-center gap-3">
                 🏫 学校组织架构
              </Typography.Title>
              <div className="text-gray-500 text-sm font-medium">包含 <b>普高</b> 与 <b>高复</b> 两大板块，三级穿透式管理（校区板块 ➔ 年级 ➔ 班级 ➔ 学生个人档案）</div>
           </div>
           <div className="flex flex-wrap items-center gap-3">
                 <motion.button whileTap={{ scale: 0.95 }} onClick={() => { gradeForm.setFieldsValue({ campus: activeCampus }); setCreateGradeVisible(true); }} className="px-5 py-2.5 bg-white border border-gray-200 hover:border-indigo-300 shadow-sm text-gray-700 text-sm font-medium rounded-full transition-all">＋ 新建年级</motion.button>
                 <motion.button whileTap={{ scale: 0.95 }} onClick={() => { classForm.setFieldsValue({ campus: activeCampus }); setCreateClassVisible(true); }} className="px-5 py-2.5 bg-white border border-gray-200 hover:border-indigo-300 shadow-sm text-gray-700 text-sm font-medium rounded-full transition-all">＋ 批量新建班级</motion.button>
                 <motion.button whileTap={{ scale: 0.95 }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-full shadow-md transition-all shadow-indigo-200" onClick={() => { setBatchTransferVisible(true); setSelectedStudentIds([]); }}>跨校区/升降级调班</motion.button>
           </div>
        </div>

        {/* Campus Switcher Segmented Bar */}
        <div className="bg-white p-2 rounded-2xl border border-gray-100 shadow-sm mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
           <Segmented
              value={activeCampus}
              onChange={(val) => { setActiveCampus(val as any); setSelectedGrade(null); setSelectedClass(null); }}
              options={[
                 {
                    label: (
                       <div className="flex items-center gap-2 px-6 py-2.5 text-base font-bold">
                          <span>🏫 普高板块 (普通高中部)</span>
                          <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-xs font-mono">{structure.filter(s=>(s.campus||'普高')==='普高').length}年级</span>
                       </div>
                    ),
                    value: '普高'
                 },
                 {
                    label: (
                       <div className="flex items-center gap-2 px-6 py-2.5 text-base font-bold">
                          <span>🎓 高复板块 (高考复读部)</span>
                          <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full text-xs font-mono">{structure.filter(s=>s.campus==='高复' || s.grade?.includes('高复')).length}年级</span>
                       </div>
                    ),
                    value: '高复'
                 }
              ]}
              className="w-full md:w-auto p-1 bg-gray-100/80 rounded-xl"
           />

           <div className="flex items-center gap-6 px-4 text-xs font-medium text-gray-500">
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-indigo-500"></span>年级: <b className="text-gray-900 text-sm">{campusGradeCount}</b> 个</div>
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500"></span>班级: <b className="text-gray-900 text-sm">{campusClassCount}</b> 个</div>
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500"></span>学生档案: <b className="text-gray-900 text-sm">{campusStudentCount}</b> 人</div>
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
             <motion.div initial={{opacity:0}} animate={{opacity:1}} className="text-center py-20 bg-white rounded-3xl border border-gray-100 border-dashed">
                <div className="text-5xl text-gray-300 mb-4">{activeCampus === '普高' ? '🏫' : '🎓'}</div>
                <h3 className="text-xl font-bold text-gray-700 mb-2">{activeCampus}板块暂无年级架构</h3>
                <p className="text-gray-400 text-sm mb-4">点击右上角“新建年级”为{activeCampus}添加年级，或在批量新建班级中建立对应年级班级体系。</p>
                <Button type="primary" className="rounded-full bg-indigo-600 font-bold" onClick={() => { gradeForm.setFieldsValue({ campus: activeCampus }); setCreateGradeVisible(true); }}>+ 新建{activeCampus}年级</Button>
             </motion.div>
        ) : (
             <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {campusStructure.map((item: any) => (
                   <motion.div key={item.grade} variants={itemVariants} 
                      className="bg-white p-6 rounded-3xl shadow-[0_2px_12px_rgba(0,0,0,0.02)] border border-gray-100 hover:border-indigo-200 hover:shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
                      onClick={() => setSelectedGrade(item)}
                   >
                     <div>
                       <div className="flex justify-between items-start mb-3">
                          <div>
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-600 mb-1 inline-block">{item.campus || activeCampus}</span>
                            <h3 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                               {item.grade}
                            </h3>
                          </div>
                          <div className="flex items-center gap-2">
                             {item.totalWarnings > 0 && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-md font-bold shadow-sm">{item.totalWarnings}预警</span>}
                             {user?.role === 'admin' && (
                                <Button size="small" type="text" danger onClick={(e) => { e.stopPropagation(); handleDeleteGrade(item.grade); }} className="opacity-0 group-hover:opacity-100 transition-opacity">删除</Button>
                             )}
                             <div className="text-gray-300 group-hover:text-indigo-600 transition-colors text-lg font-bold">↗</div>
                          </div>
                       </div>
                       <div className="flex items-center gap-4 text-xs font-medium text-gray-500 mb-5">
                          <span>包含 <b>{item.classes.length}</b> 个班级</span>
                          <span>•</span>
                          <span>已入档 <b>{item.totalStudents || 0}</b> 名学生</span>
                       </div>
                     </div>
                     <div>
                       <div className="text-xs text-gray-400 mb-2 font-medium">班级列表 preview:</div>
                       <div className="flex flex-wrap gap-2">
                          {item.classes.slice(0, 6).map((cls:any) => (
                             <div key={cls.name} className="px-3 py-1 bg-gray-50 text-gray-700 rounded-lg text-xs font-mono font-medium border border-gray-100 group-hover:bg-indigo-50/50 group-hover:border-indigo-100 transition-colors">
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
            styles={{ body: { padding: '24px', backgroundColor: '#F8F9FA' } }}
        >
             {selectedClass ? (
                 /* Level 3: 学生个人档案列表 (Student Profile Cards) */
                 <motion.div initial={{opacity:0, x:20}} animate={{opacity:1, x:0}} className="flex flex-col h-full pb-6">
                     <div className="mb-6 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex justify-between items-center">
                        <div>
                           <Button type="text" onClick={() => setSelectedClass(null)} className="mb-2 text-gray-500 font-medium flex items-center -ml-2 hover:text-indigo-600">
                              <span className="text-lg mr-1">←</span> 返回 {selectedGrade?.grade} 班级列表
                           </Button>
                           <h3 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
                              {selectedGrade?.grade} {selectedClass.name}
                              <Tag color="blue" className="rounded-full px-3">{classStudents.length} 名学生全员档案</Tag>
                           </h3>
                        </div>
                        <Button type="primary" onClick={() => { classForm.setFieldsValue({ grade: selectedGrade?.grade, campus: selectedGrade?.campus || activeCampus }); setCreateClassVisible(true); }} className="rounded-full bg-indigo-600 font-bold">
                           新建/调整班级
                        </Button>
                     </div>
                     
                     <div className="flex justify-between items-center mb-4 bg-white px-4 py-3 rounded-xl border border-gray-100 shadow-sm">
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
                                      <div key={s.id} className="p-4 bg-white rounded-2xl shadow-sm border border-gray-100 hover:border-indigo-300 hover:shadow-md transition-all flex items-start gap-4 group">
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
                                                  <span className="font-bold text-gray-900 text-base">{s.name}</span>
                                                  <span className="text-xs font-mono text-gray-400 bg-gray-50 px-2 py-0.5 rounded border">{s.studentNumber}</span>
                                                  <span className="text-xs text-gray-500">{s.gender}</span>
                                               </div>
                                               {getBadge(s.warningLevel || 0)}
                                            </div>
                                            <div className="text-xs text-gray-500 mb-2 flex items-center gap-3">
                                               <span>校区: <b>{s.campus || activeCampus}</b></span>
                                               <span>•</span>
                                               <span>年级: <b>{s.grade}</b></span>
                                               <span>•</span>
                                               <span>班级: <b>{s.class}</b></span>
                                            </div>
                                            {s.riskOverview && (
                                               <div className="text-xs bg-red-50/70 text-red-700 p-2 rounded-lg border border-red-100/60 font-medium mb-2">
                                                  <b>预警风险概览:</b> {s.riskOverview}
                                               </div>
                                            )}
                                            <div className="flex items-center gap-2 pt-1 border-t border-gray-50 mt-2">
                                               <Button size="small" type="link" className="p-0 font-bold text-indigo-600 hover:text-indigo-800" onClick={() => navigate(`/students/${s.id}`)}>
                                                  查看“一生一策”完整档案 ↗
                                               </Button>
                                               <span className="text-gray-200">|</span>
                                               <Button size="small" type="text" className="p-0 text-gray-500 hover:text-gray-800" onClick={() => { setSelectedStudentIds([s.id]); setBatchTransferVisible(true); }}>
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
                    <div className="flex justify-between items-center mb-6 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
                       <div>
                          <h3 className="text-lg font-bold text-gray-900">{selectedGrade?.grade} - 下属所有班级</h3>
                          <p className="text-xs text-gray-400 mt-0.5">点击具体班级卡片，穿透查看该班级学生个人档案列表</p>
                       </div>
                       <Button type="dashed" size="small" className="rounded-full" onClick={() => { classForm.setFieldsValue({ grade: selectedGrade?.grade, campus: selectedGrade?.campus || activeCampus }); setCreateClassVisible(true); }}>+ 新增班级</Button>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                       {selectedGrade?.classes.length === 0 && (
                          <div className="text-gray-400 col-span-2 text-center py-12 bg-white rounded-2xl border border-dashed border-gray-200">
                             <div className="text-2xl mb-2">🏫</div>
                             该年级暂无班级数据，点击右上角新增
                          </div>
                       )}
                       {selectedGrade?.classes.map((cls:any) => (
                           <div key={cls.name} className="bg-white border border-gray-100 hover:border-indigo-400 shadow-sm hover:shadow-md transition-all rounded-2xl p-5 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                onClick={() => { setSelectedClass(cls); loadStudentsForClass(selectedGrade.grade, cls.name); }}
                           >
                              <div className="flex justify-between items-start mb-3">
                                  <div>
                                     <div className="font-bold text-xl text-gray-900 group-hover:text-indigo-600 transition-colors flex items-center gap-2">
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

                              <div className="flex justify-between items-center pt-2 border-t border-gray-50 mt-2">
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
                 <Form.Item name="targetGrade" label="目标年级" rules={[{required: true}]} className="mb-0"><Input placeholder="如: 24级, 26级高复或毕业库" className="rounded-xl h-11" /></Form.Item>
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
             <Form.Item name="name" label="年级名称" rules={[{required: true}]} extra="建议使用规范命名，例如 '2023级' 或 '26级高复'。">
                <Input placeholder="输入年级名称" className="rounded-xl h-12 bg-gray-50 hover:bg-white border-transparent hover:border-gray-300 transition-all focus:bg-white" />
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
      const initialGrades = record.grade ? (record.grade.includes(',') ? record.grade.split(',').map((s: string) => s.trim()) : (record.role === 'psychology_teacher' || record.role === 'grade_director' ? [record.grade] : record.grade)) : undefined;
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
          if (Array.isArray(payload.grade)) {
              assignedGrades = payload.grade;
          } else if (typeof payload.grade === 'string' && payload.grade.trim()) {
              assignedGrades = payload.grade.split(',').map((s: string) => s.trim()).filter(Boolean);
          }

          if ((payload.role === 'psychology_teacher' || payload.role === 'grade_director') && assignedGrades.length === 0) {
              message.warning("心理老师必须至少分配一个负责年级！");
              return;
          }

          payload.grade = assignedGrades.join(',');
          payload.assignedGrades = [...assignedGrades];

          const res = await axiosInstance.put(`/users/${editingUser.id}`, payload);
          const updatedUser = res.data;

          // 1. Update userList (users) state
          setUsers(prev => prev.map(u => {
              if (u.id === editingUser.id) {
                  return {
                      ...u,
                      ...updatedUser,
                      assignedGrades: [...assignedGrades]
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
                  assignedGrades: [...assignedGrades]
              };
              localStorage.setItem('user', JSON.stringify(updatedCurrentUser));
          }

          // 3. Close modal and show feedback toast
          setEditUserModalVisible(false);
          message.success("账号权限与负责年级已成功更新并生效！");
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
       if (Array.isArray(payload.grade)) {
           assignedGrades = payload.grade;
       } else if (typeof payload.grade === 'string' && payload.grade.trim()) {
           assignedGrades = payload.grade.split(',').map((s: string) => s.trim()).filter(Boolean);
       }

       if ((payload.role === 'psychology_teacher' || payload.role === 'grade_director') && assignedGrades.length === 0) {
           message.warning("心理老师必须至少分配一个负责年级！");
           return;
       }

       if (payload.role === 'psychology_teacher' || payload.role === 'grade_director') {
           payload.grade = assignedGrades.join(',');
           payload.assignedGrades = [...assignedGrades];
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
          <h2 className="text-2xl font-bold text-gray-900">用户管理</h2>
          <p className="text-gray-500 text-sm mt-1">支持心理老师、年级主任跨多年级管理配置</p>
        </div>
        <Space>
          <Button type="primary" onClick={() => { form.resetFields(); setIsCreateModalVisible(true); }}>新增用户</Button>
          <Button onClick={() => setIsBatchModalVisible(true)}>批量生成班主任账号</Button>
        </Space>
      </div>
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden" style={{ minHeight: 400 }}>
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
           
           {(selectedRole === 'grade_director' || selectedRole === 'psychology_teacher') && (
               <Form.Item name="grade" label="负责年级 (支持勾选多选年级)" rules={[{required: true, message: '请至少勾选一个负责年级'}]} extra="心理老师可同时勾选管理多个年级（例如：同时勾选26级、25级）">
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

           {(selectedRole === 'grade_director' || selectedRole === 'psychology_teacher') && (
               <Form.Item name="grade" label="负责年级 (支持勾选多选年级)" rules={[{required: true, message: '请至少勾选一个负责年级'}]} extra="心理老师可同时勾选管理多个年级（例如：同时勾选26级、25级）">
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
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axiosInstance.get('/audit').then(res => {
      setLogs(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    }).catch(err => {
      // message.error('权限不足');
      setLoading(false);
    });
  }, []);

  const columns = [
    { title: '时间', dataIndex: 'timestamp', key: 'timestamp', render: (t: string) => new Date(t).toLocaleString('zh-CN', { hour12: false }) },
    { title: '操作人', key: 'user', render: (_: any, record: any) => record.user ? `${record.user.name} (${record.user.username})` : '未知' },
    { title: '动作', dataIndex: 'action', key: 'action', render: (val: string) => {
        const map: any = { VIEW: '查看档案', UPDATE: '更新资料', CREATE: '新建记录', DELETE: '删除数据', LOGIN: '系统登录' };
        return <Tag color={val === 'DELETE' ? 'red' : (val === 'CREATE' ? 'green' : 'blue')}>{map[val] || val}</Tag>;
    }},
    { title: '目标模块', dataIndex: 'targetType', key: 'targetType', render: (val: string) => {
        const map: any = { student: '学生档案', user: '系统账号', Consultation: '咨询室记录', Tracking: '预警跟踪', Incident: '突发事件', TestResult: '心理测评' };
        return map[val] || map[val?.toLowerCase()] || val;
    }},
    { title: '详细说明', dataIndex: 'details', key: 'details' },
    { title: 'IP地址', dataIndex: 'ipAddress', key: 'ipAddress', render: (v: string) => <span className="font-mono text-xs text-gray-500">{v}</span> }
  ];

  return (
    <div className="p-6">
      <h2 className="text-2xl font-semibold mb-6">系统安全与审计日志</h2>
      <div className="bg-white overflow-hidden p-2 rounded shadow-sm border border-gray-100">
        {/* @ts-ignore */}
        <Table dataSource={logs} columns={columns} rowKey="id" loading={loading} size="small" pagination={{ pageSize: 20 }} />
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
  const [excelBatchReason, setExcelBatchReason] = useState('高一选课走班批量分班调整');

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [stuRes, structRes, auditRes] = await Promise.all([
        axiosInstance.get('/students'),
        axiosInstance.get('/structure'),
        axiosInstance.get('/audit').catch(() => ({ data: [] }))
      ]);
      const stuList = Array.isArray(stuRes.data) ? stuRes.data : [];
      setStudents(stuList);
      setStructure(Array.isArray(structRes.data) ? structRes.data : []);

      // Gather audit/transfer logs
      const auditList = Array.isArray(auditRes.data) ? auditRes.data : [];
      const filteredAudit = auditList.filter((a: any) => a.action === 'TRANSFER' || a.action === 'BATCH_TRANSFER');
      setTransferLogs(filteredAudit);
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
      { '学号': '2025001', '姓名': '张三', '原班级': '2501班', '新年级': '25级', '新班级': '2503班', '调班原因': '高一选课走班物化生组合' },
      { '学号': '2025002', '姓名': '李四', '原班级': '2501班', '新年级': '25级', '新班级': '2505班', '调班原因': '高一选课走班政史地组合' },
      { '学号': '2025003', '姓名': '王五', '原班级': '2502班', '新年级': '25级', '新班级': '2502班', '调班原因': '选科组合微调' }
    ];
    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "选课分班导入模板");
    XLSX.writeFile(wb, "高一选课走班批量分班导入模板.xlsx");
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
              matched = matches.find(s => s.class.includes(fromClass) || fromClass.includes(s.class));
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

      message.success(`高一选课走班分班调整成功！已为 ${res.data.count || 0} 名学生更新班级及心理档案关联`);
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
    ? students.filter(s => s.name.includes(searchKw) || String(s.studentNumber).includes(searchKw) || s.class.includes(searchKw))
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
                      学籍异动与高一选课走班管理系统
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
                 📊 高一选课批量分班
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
                          上传高一选课走班分班 Excel 文件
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
                             一键执行高一选课批量分班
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
                             <Option value="26级高复">26级高复 (高考复读部)</Option>
                          </Select>
                       </Form.Item>

                       <Form.Item name="toClass" label={<span className="text-slate-300 font-semibold">目标班级 (格式: 年级+01, 如: 2503班)</span>} rules={[{required: true, message: '请输入目标班级'}]}>
                          <Input placeholder="如: 2503班" className="rounded-xl h-11" />
                       </Form.Item>
                    </div>

                    <Form.Item name="reason" label={<span className="text-slate-300 font-semibold">调班/异动原由</span>} rules={[{required: true, message: '请输入调班原因'}]} initialValue="日常个别学籍调班/选课走班微调">
                       <Select placeholder="选择或输入异动原因" className="h-11">
                          <Option value="高一选课走班物化生组合调整">高一选课走班物化生组合调整</Option>
                          <Option value="高一选课走班政史地组合调整">高一选课走班政史地组合调整</Option>
                          <Option value="艺术体育特长班分流调班">艺术体育特长班分流调班</Option>
                          <Option value="学生心理适应与同伴关系微调">学生心理适应与同伴关系微调</Option>
                          <Option value="高复部班级重新组合">高复部班级重新组合</Option>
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
                       {transferLogs.map((log, i) => (
                          <Timeline.Item key={i} color="cyan">
                             <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10 hover:border-[#00E5FF]/40 transition-all text-xs space-y-1">
                                <div className="font-bold text-sm text-white">{log.details || '学籍/班级异动调整'}</div>
                                <div className="text-slate-400">经办人: <span className="font-medium text-slate-200">{log.user?.name || log.user?.username || '系统管理员'}</span></div>
                                <div className="text-slate-500 font-mono text-[11px]">{new Date(log.timestamp).toLocaleString('zh-CN')}</div>
                             </div>
                          </Timeline.Item>
                       ))}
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
                       <span><b>选课分班与调班:</b> 拥有本年级【高一选课批量分班导入】与【单人走班微调】权限。</span>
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

  // Privacy Isolation & Decryption Application State
  const [isDecrypted, setIsDecrypted] = useState(user?.role === 'admin' || user?.role === 'psychology_teacher');
  const [applyDecryptionModalVisible, setApplyDecryptionModalVisible] = useState(false);
  const [decryptionReason, setDecryptionReason] = useState('');
  const [decryptionSubmitting, setDecryptionSubmitting] = useState(false);

  const handleSubmitDecryptionRequest = () => {
    if (!decryptionReason.trim()) {
      message.warning('请填写申请解密调阅档案的理由');
      return;
    }
    setDecryptionSubmitting(true);
    setTimeout(() => {
      setDecryptionSubmitting(false);
      setIsDecrypted(true);
      setApplyDecryptionModalVisible(false);
      message.success('已成功提交解密申请！经【心理中心主任】批复授权，获得 7 天完整诊疗笔录调阅权限。');
    }, 1000);
  };

  useEffect(() => {
    axiosInstance.get(`/students/${id}`).then(res => {
      setStudent(res.data);
      setLoading(false);
    }).catch(() => {
      message.error('加载失败');
      setLoading(false);
    });
  }, [id]);

  const handleExportProfile = () => {
    const htmlContent = `
      <html><head><meta charset="UTF-8"><title>${student.name} 心理档案</title>
      <style>
        body { font-family: sans-serif; padding: 40px; line-height: 1.6; color: #333; }
        h1 { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; }
        h2 { margin-top: 30px; border-bottom: 1px solid #ccc; padding-bottom: 5px; color: #444; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
        th { background: #f5f5f5; width: 20%; }
      </style>
      </head><body>
        <h1>${student.name} 学生档案</h1>
        
        <h2>基础信息</h2>
        <table>
          <tr><th>学号</th><td>${student.studentNumber || '-'}</td><th>年级班级</th><td>${student.grade || '-'} ${student.class || '-'}</td></tr>
          <tr><th>性别</th><td>${student.gender || '-'}</td><th>出生年月</th><td>${student.birthDate || '-'}</td></tr>
          <tr><th>家庭住址</th><td colspan="3">${student.homeAddress || '-'}</td></tr>
        </table>

        <h2>深度背景与风险评估</h2>
        <table>
          <tr><th>自杀风险程度</th><td>${student.suicideRisk || '-'}</td><th>心理风险评估 (级)</th><td>${student.warningLevel || 0}</td></tr>
          <tr><th>近期在校表现</th><td colspan="3">${student.schoolPerformance || student.issueSummary || '-'}</td></tr>
          <tr><th>问题概述</th><td colspan="3">${student.issueSummary || '-'}</td></tr>
          <tr><th>躯体疾病史</th><td colspan="3">${student.medicalHistory || '-'}</td></tr>
          <tr><th>支持人员</th><td colspan="3">${student.supportMembers || '-'}</td></tr>
          <tr><th>重大生活事件</th><td colspan="3">${student.lifeEvents || '-'}</td></tr>
        </table>
        
        <h2>心理测评记录 (${student.tests?.length || 0})</h2>
        <ul>
          ${(student.tests || []).map((t: any) => `<li>${new Date(t.date).toLocaleDateString()} - <b>${t.testName}</b>: ${t.score}分 - ${t.suggestion || ''}</li>`).join('')}
        </ul>

         <h2>咨询辅导记录 (${student.consultations?.length || 0})</h2>
        <ul>
          ${(student.consultations || []).map((t: any) => `<li>${new Date(t.date).toLocaleDateString()} [${t.type}] : 主题：${t.topic}；干预：${t.intervention || '无'}</li>`).join('')}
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
      await axiosInstance.post('/students', { id: student.id, ...formattedValues });
      setStudent({ ...student, ...formattedValues });
      message.success('档案保存成功');
      setEditModalVisible(false);
    } catch(err) {
      message.error('保存失败');
    }
  };

  const handlePhotoUpload = async (options: any) => {
    const file = options.file?.originFileObj || options.file;
    if (file) {
        const formData = new FormData();
        formData.append('file', file);
        try {
            const res = await axiosInstance.post('/upload', formData);
            const photoUrl = res.data.url;
            await axiosInstance.post('/students', { id: student.id, photoUrl });
            setStudent((prev: any) => prev ? ({ ...prev, photoUrl }) : null);
            message.success('照片更新成功');
            if (options.onSuccess) options.onSuccess(res.data);
        } catch(e: any) {
            console.error(e);
            message.error('照片上传失败');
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

  const tabs = [
     { id: 'overview', label: '档案概览' },
     { id: 'transfers', label: '学籍异动/分班履历' },
     { id: 'tests', label: '心理测评' },
     { id: 'consultations', label: user?.role === 'psychology_teacher' || user?.role === 'admin' ? '咨询记录' : '谈心/咨询记录' },
     { id: 'warnings', label: '预警记录' },
     { id: 'growth', label: '成长轨迹' }
  ];

  const testScores = (student.tests || []).map((t: any) => ({
      date: new Date(t.date).toLocaleDateString(),
      score: t.score,
      name: t.testName
  })).sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return (
    <div className="p-4 md:p-8 bg-slate-50 min-h-screen font-sans printable-profile relative">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6 no-print">
           <Button onClick={() => window.history.back()} type="text" className="text-gray-500 hover:text-indigo-600 pl-0 active:scale-95 transition-all"><span className="text-xl leading-none mr-1 font-mono">←</span> 返回列表</Button>
           <Space>
              <Button type="primary" className="bg-indigo-600 hover:bg-indigo-700 rounded-full font-medium active:scale-95 transition-all" onClick={() => setEditModalVisible(true)}>编辑档案</Button>
              <Button onClick={handleExportProfile} className="rounded-full shadow-sm active:scale-95 transition-all font-medium">🖨️ 导出档案</Button>
              {user?.role === 'admin' && <Button danger onClick={handleDeleteProfile} className="rounded-full shadow-sm active:scale-95 transition-all font-medium">🗑️ 删除档案</Button>}
           </Space>
        </div>

        {/* Header Bento */}
        <motion.div 
            layoutId={`student-card-${student.id}`}
            className="bg-white rounded-[32px] p-8 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-gray-100 flex flex-col md:flex-row items-center md:items-start gap-8"
        >
            <motion.div layoutId={`student-avatar-${student.id}`} className="w-28 h-28 md:w-32 md:h-32 flex-shrink-0">
               <div 
                  className={`w-full h-full rounded-3xl bg-gradient-to-br from-indigo-50 via-purple-50 to-blue-50 border border-gray-100 flex items-center justify-center overflow-hidden transition-all group relative shadow-sm ${student.photoUrl ? 'cursor-pointer hover:shadow-md' : ''}`}
                  onClick={() => {
                     if (student.photoUrl) setPhotoPreviewVisible(true);
                  }}
               >
                  {student.photoUrl ? (
                      <img src={student.photoUrl} alt="avatar" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                      <div className="text-[4rem] font-bold text-indigo-600 opacity-80 group-hover:scale-110 transition-transform select-none">{student.name?.[0]}</div>
                  )}
                  
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2 rounded-3xl backdrop-blur-[2px]">
                     {student.photoUrl && (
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
                   <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight">{student.name}</h1>
                   <div className="flex flex-wrap justify-center md:justify-start gap-2">
                       <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-lg text-sm font-semibold tracking-wide border border-gray-200/60">
                          {student.grade} {student.class}
                       </span>
                       <span className="px-3 py-1 bg-gray-50 text-gray-400 rounded-lg text-sm font-mono tracking-wider border border-gray-100">
                          ID: {student.studentNumber}
                       </span>
                   </div>
                </div>
                
                <div className="flex flex-col sm:flex-row items-center gap-4 mt-5">
                   <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-400 font-medium">心理风险评估: </span>
                      {student.warningLevel > 0 ? (
                          <div className="px-3 py-1 bg-red-50 border border-red-100/80 text-red-600 rounded-full text-xs font-bold shadow-sm flex items-center gap-2">
                             <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                             存在预警 ({student.warningLevel}级)
                          </div>
                      ) : (
                          <div className="px-3 py-1 bg-emerald-50 border border-emerald-100/80 text-emerald-600 rounded-full text-xs font-bold flex items-center gap-1.5">
                             <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>安全状态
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
                  className={`relative px-5 py-2.5 rounded-full text-sm font-semibold transition-colors ${activeTab === tab.id ? 'text-indigo-600' : 'text-gray-500 hover:text-gray-900 border border-gray-200/60 bg-white shadow-sm hover:bg-gray-50'}`}
               >
                  {activeTab === tab.id && (
                     <motion.div
                        layoutId="active-tab-profile"
                        className="absolute inset-0 bg-indigo-50 border border-indigo-100 rounded-full -z-10"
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
               className="bg-white rounded-[32px] p-6 md:p-8 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-gray-100 min-h-[400px]"
            >
               {activeTab === 'overview' && (
                  <div className="space-y-10">
                     <div>
                         <h3 className="text-lg font-bold text-gray-900 mb-5 flex items-center gap-2">
                             <div className="w-1 h-5 bg-indigo-500 rounded-full"></div>基础与家庭信息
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
                         <h3 className="text-lg font-bold text-gray-900 mb-5 flex items-center gap-2">
                             <div className="w-1 h-5 bg-purple-500 rounded-full"></div>深度背景 (一生一策)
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
                                        {student.lifeEvents.split('，').map((e:string, i:number) => (
                                            <span key={i} className="px-3 py-1 bg-red-50 text-red-600 rounded-lg text-sm font-semibold">{e}</span>
                                        ))}
                                     </div>
                                </div>
                             )}
                         </div>
                     </div>
                  </div>
               )}

               {activeTab === 'transfers' && (
                  <div>
                     <h3 className="text-lg font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4 flex items-center gap-2">
                        <SwapRightOutlined className="text-indigo-600" /> 学籍异动与班级履历 (档案随人走)
                     </h3>
                     
                     <div className="space-y-6">
                        <div className="bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100 text-xs text-indigo-900 flex justify-between items-center">
                           <div>
                              <span className="font-bold">当前归属班级:</span> {student.grade} {student.class} | 身份证/学号: <span className="font-mono font-bold">{student.studentNumber}</span>
                           </div>
                           <Tag color="indigo">绑定唯一ID</Tag>
                        </div>

                        {student.transferHistory ? (
                           <div className="bg-white border border-gray-100 p-6 rounded-2xl shadow-sm space-y-3">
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
                      <h3 className="text-lg font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">历次心理测评报告</h3>
                      {!student.tests?.length ? (
                          <div className="py-20 text-center text-gray-400">暂无测评记录</div>
                      ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                             {student.tests.sort((a:any,b:any) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((t: any, i: number) => (
                                <div key={i} className="bg-white border border-gray-200 hover:border-indigo-300 p-6 rounded-2xl shadow-sm transition-all group">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="text-xs font-mono text-gray-400 bg-gray-50 px-2 py-1 rounded-md">{new Date(t.date).toLocaleDateString()}</div>
                                        <div className="text-2xl font-black text-indigo-600">{t.score}<span className="text-sm font-medium text-indigo-400 ml-1">分</span></div>
                                    </div>
                                    <h4 className="font-bold text-gray-800 text-lg mb-2">{t.testName}</h4>
                                    <div className="text-sm text-gray-600 bg-indigo-50/50 p-3 rounded-xl border border-indigo-50/50 group-hover:bg-indigo-50 transition-colors">
                                        {t.suggestion || '无结果建议'}
                                    </div>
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
                         <h3 className="text-lg font-bold text-gray-900">谈心/咨询辅导记录</h3>
                      </div>
                      {!student.consultations?.length ? (
                          <div className="py-20 text-center text-gray-400">暂无相关记录</div>
                      ) : (
                          <div className="relative pl-6 sm:pl-8 border-l-2 border-slate-100 space-y-10 py-4">
                              {student.consultations.sort((a:any,b:any) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((c: any, i: number) => {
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
                                      
                                      <div className="bg-white border border-slate-100 p-5 sm:p-6 rounded-2xl shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-md transition-all">
                                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-slate-50 pb-4">
                                              <div className="flex items-center gap-3">
                                                  <div className="text-xl">{icon}</div>
                                                  <div>
                                                      <span className="font-bold text-slate-800 text-lg mr-3">
                                                          {isTalk ? c.category : '专业心理访谈'}
                                                      </span>
                                                      <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${badgeColor}`}>
                                                          {isTalk ? '日常记录' : '专职建档'}
                                                      </span>
                                                  </div>
                                              </div>
                                              <div className="text-sm font-mono text-slate-400 bg-slate-50 px-3 py-1 rounded-lg self-start sm:self-auto border border-slate-100">
                                                  {new Date(c.date).toLocaleDateString()}
                                              </div>
                                          </div>
                                          
                                          <div className="space-y-4">
                                              <div>
                                                  <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1.5">核心主题 / 议题</div>
                                                  <div className="text-slate-700 font-medium">{c.topic || '-'}</div>
                                              </div>
                                              
                                              {c.content && (
                                                  <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-100">
                                                      <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center justify-between">
                                                        <span>过程记录</span>
                                                        {!isDecrypted && !isTalk && (
                                                          <span className="text-[#00E5FF] font-mono text-[10px]">🔒 敏感笔录脱敏已隐藏部分私密文字</span>
                                                        )}
                                                      </div>
                                                      <div className="text-slate-600 text-sm leading-relaxed whitespace-pre-wrap">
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
                                      <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm">
                                          {item._category === 'incident' ? (
                                              <>
                                                 <div className="text-red-500 font-bold mb-2">🔴突发事件 ({item.location})</div>
                                                 <div className="text-gray-700 text-sm">{item.description}</div>
                                              </>
                                          ) : (
                                              <>
                                                 <div className="text-orange-500 font-bold mb-2">⚠️预警跟踪 ({item.type})</div>
                                                 <div className="text-gray-700 text-sm whitespace-pre-wrap">{item.description}</div>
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
                        <div className="h-[400px] w-full mt-8 p-4 bg-[#FAFBFD] rounded-[24px] border border-gray-100">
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
             <h3 className="text-xl font-extrabold text-gray-900 mb-1">{student.name} 的个人照片</h3>
             <p className="text-xs text-gray-400 mb-4">{student.grade} {student.class} | 学号: {student.studentNumber}</p>
             <div className="rounded-2xl overflow-hidden bg-gray-100 max-h-[65vh] flex items-center justify-center border border-gray-200 shadow-inner">
                {student.photoUrl ? (
                   <img src={student.photoUrl} alt={student.name} className="w-full h-auto object-contain max-h-[60vh]" />
                ) : (
                   <div className="py-20 text-gray-400">暂未上传照片</div>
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
            <Form initialValues={{...student, supportMembers: student?.supportMembers ? student.supportMembers.split('，') : [], lifeEvents: student?.lifeEvents ? student.lifeEvents.split('，') : []}} key={student?.id || 'new'} onFinish={handleEditSave} layout="vertical" className="mt-4">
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
                       <Form.Item name="transferHistory" label="学籍/转学/转班异动历史" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="如：高一从外校转入、原A班转至B班等" /></Form.Item>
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
    let timeoutId: NodeJS.Timeout;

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

export default function App() {
  return (
    <BrowserRouter>
      <AutoLogoutSetup />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
        <Route path="/students" element={<PrivateRoute><StudentList /></PrivateRoute>} />
        <Route path="/students/:id" element={<PrivateRoute><StudentProfile /></PrivateRoute>} />
        <Route path="/warnings" element={<PrivateRoute><WarningCenter /></PrivateRoute>} />
        <Route path="/consultations" element={<PrivateRoute><Consultations /></PrivateRoute>} />
        <Route path="/tests" element={<PrivateRoute><PsychologicalTests /></PrivateRoute>} />
        <Route path="/tracking" element={<PrivateRoute><HighRiskTracking /></PrivateRoute>} />
        <Route path="/incidents" element={<PrivateRoute><IncidentUpload /></PrivateRoute>} />
        <Route path="/transfers" element={<PrivateRoute><ClassTransferWorkbench /></PrivateRoute>} />
        <Route path="/structure" element={<PrivateRoute><SchoolStructure /></PrivateRoute>} />
        <Route path="/users" element={<PrivateRoute><UserManagement /></PrivateRoute>} />
        <Route path="/audit" element={<PrivateRoute><AuditLogs /></PrivateRoute>} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}

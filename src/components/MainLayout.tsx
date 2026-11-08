import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Button, Dropdown, Avatar, Modal, Form, Input, Drawer, message, Badge, Tooltip, Tag } from 'antd';
import {
  DashboardOutlined,
  UserOutlined,
  TeamOutlined,
  FileTextOutlined,
  WarningOutlined,
  MenuOutlined,
  LogoutOutlined,
  BellOutlined,
  CheckOutlined
} from '@ant-design/icons';
import {
  ShieldAlert,
  MessageCircle,
  BrainCircuit,
  Activity,
  Users,
  Bot,
  Radio as LucideRadio
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getAuthData, logout, axiosInstance } from '../App';

const { Header, Sider, Content } = Layout;

export function PageTransition({ children }: { children: React.ReactNode }) {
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

export interface MainLayoutProps {
  children: React.ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  const [collapsed, setCollapsed] = useState(window.innerWidth < 768);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [accountForm] = Form.useForm();

  // Notification Center State (Polling + Drawer)
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsDrawerVisible, setNotificationsDrawerVisible] = useState(false);
  const [notificationsList, setNotificationsList] = useState<any[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { user } = getAuthData();

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await axiosInstance.get('/notifications/unread-count');
      if (typeof res.data?.unreadCount === 'number') {
        setUnreadCount(res.data.unreadCount);
      }
    } catch {}
  }, []);

  const fetchNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const res = await axiosInstance.get('/notifications?pageSize=50');
      setNotificationsList(res.data?.list || []);
      if (typeof res.data?.unreadCount === 'number') {
        setUnreadCount(res.data.unreadCount);
      }
    } catch {}
    finally {
      setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const timer = setInterval(fetchUnreadCount, 3000);
    return () => clearInterval(timer);
  }, [fetchUnreadCount]);

  const handleMarkAsRead = async (id: number, actionPath?: string) => {
    try {
      await axiosInstance.post(`/notifications/${id}/read`);
      setNotificationsList(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
      if (actionPath) {
        setNotificationsDrawerVisible(false);
        navigate(actionPath);
      }
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await axiosInstance.post('/notifications/read-all');
      setNotificationsList(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
      message.success('已全部标记为已读');
    } catch {}
  };

  useEffect(() => {
    const handleResize = () => setCollapsed(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const menuItems = [
    { key: '/', icon: <DashboardOutlined />, label: '工作台' },
    { key: '/students', icon: <UserOutlined />, label: '档案全库' },
    { key: '/structure', icon: <TeamOutlined />, label: '学校架构与走班' },
    { key: '/risk-signals', icon: <LucideRadio size={16} />, label: '风险线索中心' },
    { key: '/warnings', icon: <ShieldAlert size={16} />, label: '预警中心' },
    {
      key: '/consultations',
      icon: <MessageCircle size={16} />,
      label: user?.role === 'psychology_teacher' || user?.role === 'admin' || user?.role === 'moral_leader' ? '咨询记录' : '谈心谈话'
    },
    { key: '/tests', icon: <BrainCircuit size={16} />, label: '心理测评' },
    { key: '/tracking', icon: <Activity size={16} />, label: '高危跟踪' },
    { key: '/incidents', icon: <WarningOutlined />, label: '危机事件与 SOP' },
    { key: '/users', icon: <Users size={16} />, label: '用户管理' },
    { key: '/ai-config', icon: <Bot size={16} />, label: 'AI 参数配置' },
    { key: '/audit', icon: <FileTextOutlined />, label: '审计日志' },
  ].filter(item => {
    const role = user?.role;
    if (role === 'admin' || role === 'moral_leader') return true;

    // System admin only items
    if (item.key === '/users' || item.key === '/audit' || item.key === '/ai-config') {
      return false;
    }

    // School Structure & Transfer module
    if (item.key === '/structure') {
      return role === 'psychology_teacher' || role === 'grade_director' || role === 'grade_admin';
    }

    // Individual consultations / deep clinical tests / high-risk tracking are hidden from grade director
    if (item.key === '/consultations' || item.key === '/tests' || item.key === '/tracking') {
      if (role === 'grade_director' || role === 'grade_admin') {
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
    <motion.div
      initial={{ x: -260 }}
      animate={{ x: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="flex flex-col h-full bg-[#0E1526]/90 backdrop-blur-2xl border-r border-white/10"
      style={{ fontFamily: 'PingFang SC, HarmonyOS Sans, ui-sans-serif, system-ui, sans-serif' }}
    >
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
        <Sider
          trigger={null}
          collapsible
          collapsed={collapsed}
          theme="dark"
          className="shadow-[4px_0_24px_rgba(0,0,0,0.4)] z-10 !bg-[#0E1526]/90 border-r border-white/10"
          width={260}
        >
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
              onClick={() => (window.innerWidth > 768 ? setCollapsed(!collapsed) : setMobileOpen(true))}
              className="text-xl text-slate-300 hover:text-cyan-400 hover:bg-white/5 rounded-xl w-10 h-10 flex items-center justify-center border border-white/10"
            />
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 font-mono">
              <span className="w-2 h-2 rounded-full bg-[#00E676] status-pulse-green inline-block" />
              <span>系统运行正常 | 高科技心理防护架构</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* User Role Badge */}
            <div className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 bg-white/[0.06] rounded-full text-xs border border-white/10 shadow-inner backdrop-blur-md">
              <span
                className={`w-2 h-2 rounded-full ${
                  user?.role === 'admin'
                    ? 'bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]'
                    : user?.role === 'moral_leader'
                    ? 'bg-[#A855F7] shadow-[0_0_8px_#A855F7]'
                    : user?.role === 'psychology_teacher'
                    ? 'bg-[#00E676] shadow-[0_0_8px_#00E676]'
                    : user?.role === 'grade_director' || user?.role === 'grade_admin'
                    ? 'bg-[#FF9500] shadow-[0_0_8px_#FF9500]'
                    : 'bg-[#38BDF8]'
                }`}
              />
              <span className="text-slate-200 font-bold tracking-wide">
                {user?.role === 'admin'
                  ? '🛡️ 系统超级管理员'
                  : user?.role === 'moral_leader'
                  ? '🏛️ 德育处主任'
                  : user?.role === 'grade_director' || user?.role === 'grade_admin'
                  ? `📊 年级主管 (${user?.grade || '全部'})`
                  : user?.role === 'psychology_teacher'
                  ? `🧠 专职心理老师 (${user?.grade || user?.assignedGrades?.join(',') || '全校'})`
                  : `🏫 班主任 (${user?.className || user?.class || '本班'})`}
              </span>
            </div>

            {/* Notification Bell */}
            <Tooltip title="消息中心">
              <div
                onClick={() => {
                  setNotificationsDrawerVisible(true);
                  fetchNotifications();
                }}
                className="cursor-pointer relative p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-cyan-400 transition-all flex items-center justify-center"
              >
                <Badge count={unreadCount} overflowCount={99} size="small" offset={[2, -2]}>
                  <BellOutlined className="text-lg text-slate-300 hover:text-cyan-400" />
                </Badge>
              </div>
            </Tooltip>

            {/* User Profile Dropdown */}
            <Dropdown
              menu={{
                items: [
                  {
                    key: 'user-info',
                    disabled: true,
                    label: (
                      <div className="py-1 px-1">
                        <div className="font-bold text-white text-sm">{user?.name || user?.username}</div>
                        <div className="text-[11px] text-slate-400 font-mono">账号: {user?.username}</div>
                      </div>
                    )
                  },
                  { type: 'divider' },
                  {
                    key: 'account',
                    icon: <UserOutlined />,
                    label: '账户与安全设置',
                    onClick: () => {
                      accountForm.setFieldsValue(user);
                      setAccountModalVisible(true);
                    }
                  },
                  { type: 'divider' },
                  {
                    key: 'logout',
                    icon: <LogoutOutlined className="text-red-500" />,
                    label: <span className="text-red-500 font-bold">安全退出登录</span>,
                    onClick: logout
                  }
                ]
              }}
              placement="bottomRight"
              trigger={['click']}
            >
              <div className="flex items-center gap-3 cursor-pointer hover:bg-white/[0.12] p-1.5 pr-4 rounded-full transition-all border border-white/15 bg-white/[0.04] shadow-lg group">
                <Avatar
                  size="large"
                  className="bg-gradient-to-br from-[#00E5FF] to-[#00E676] text-black font-black text-sm shadow-md group-hover:scale-105 transition-transform"
                >
                  {user?.name?.[0]?.toUpperCase() || user?.username?.[0]?.toUpperCase() || 'U'}
                </Avatar>
                <div className="flex flex-col text-left">
                  <span className="text-sm font-bold text-white leading-tight group-hover:text-cyan-300 transition-colors">
                    {user?.name || user?.username}
                  </span>
                  <span className="text-[10px] text-cyan-400 font-mono font-semibold tracking-wider">
                    {user?.role === 'admin'
                      ? 'ADMIN'
                      : user?.role === 'moral_leader'
                      ? 'MORAL_LEADER'
                      : user?.role === 'psychology_teacher'
                      ? 'PSYCHOLOGIST'
                      : user?.role === 'grade_director' || user?.role === 'grade_admin'
                      ? 'DIRECTOR'
                      : 'TEACHER'}
                  </span>
                </div>
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content className="m-4 md:m-8 md:mt-8 p-0 relative z-10">
          <div className="bg-[#0D1424]/80 backdrop-blur-2xl md:rounded-[36px] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.5)] border border-white/10 min-h-[calc(100vh-130px)] overflow-hidden layout-wrapper pb-10">
            <PageTransition>{children}</PageTransition>
          </div>
        </Content>
      </Layout>

      <Modal
        title={<span className="font-extrabold text-white text-xl tracking-tight">账户设置</span>}
        open={accountModalVisible}
        onCancel={() => setAccountModalVisible(false)}
        footer={null}
        forceRender
        className="glass-modal"
      >
        <Form form={accountForm} layout="vertical" onFinish={handleAccountSave} className="mt-6">
          <Form.Item name="username" label={<span className="font-semibold text-slate-300">登录账号</span>}>
            <Input disabled className="rounded-xl h-11" />
          </Form.Item>
          <Form.Item
            name="name"
            label={<span className="font-semibold text-slate-300">显示姓名</span>}
            rules={[{ required: true }]}
          >
            <Input className="rounded-xl h-11" />
          </Form.Item>
          <Form.Item
            name="password"
            label={
              <span className="font-semibold text-slate-300">
                新密码 <span className="text-slate-500 font-normal text-xs">(不修改请留空)</span>
              </span>
            }
          >
            <Input.Password className="rounded-xl h-11" placeholder="********" />
          </Form.Item>
          <Form.Item className="mt-8 mb-2 flex justify-end gap-3">
            <Button
              onClick={() => setAccountModalVisible(false)}
              className="rounded-full h-10 px-6 font-medium border-white/20 text-slate-300"
            >
              取消
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              className="rounded-full h-10 px-8 font-bold shadow-md bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black border-none"
            >
              保存更改
            </Button>
          </Form.Item>
        </Form>
      </Modal>

      {/* Notifications Drawer */}
      <Drawer
        title={
          <div className="flex items-center justify-between">
            <span className="text-white font-extrabold text-base flex items-center gap-2">
              <BellOutlined className="text-[#00E5FF]" /> 消息中心
              {unreadCount > 0 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                  {unreadCount} 条未读
                </span>
              )}
            </span>
            {unreadCount > 0 && (
              <Button
                size="small"
                onClick={handleMarkAllRead}
                className="text-xs text-slate-300 border-white/20 bg-white/5 hover:bg-white/10 rounded-lg"
              >
                全部标为已读
              </Button>
            )}
          </div>
        }
        placement="right"
        width={420}
        onClose={() => setNotificationsDrawerVisible(false)}
        open={notificationsDrawerVisible}
        className="glass-drawer"
      >
        <div className="space-y-3">
          {notificationsLoading ? (
            <div className="text-center py-10 text-slate-400 text-xs">加载消息中...</div>
          ) : notificationsList.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-xs">暂无任何通知消息</div>
          ) : (
            notificationsList.map(item => (
              <div
                key={item.id}
                onClick={() => handleMarkAsRead(item.id, item.actionPath)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                  item.isRead
                    ? 'bg-white/[0.02] border-white/5 hover:border-white/20 opacity-70'
                    : 'bg-cyan-500/[0.08] border-cyan-500/30 hover:border-cyan-400/60 shadow-[0_0_15px_rgba(0,229,255,0.1)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {!item.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[#00E5FF] shadow-[0_0_6px_#00E5FF] inline-block" />
                    )}
                    <span className="font-bold text-white text-xs">{item.title}</span>
                  </div>
                  <Tag
                    color={
                      item.type === 'MICRO_REPORT'
                        ? 'orange'
                        : item.type === 'ARCHIVE_REQUEST_STAGE1'
                        ? 'blue'
                        : item.type === 'ARCHIVE_REQUEST_STAGE2'
                        ? 'purple'
                        : item.type === 'ARCHIVE_ACCESS_APPROVED'
                        ? 'green'
                        : 'red'
                    }
                    className="text-[10px] font-bold"
                  >
                    {item.type === 'MICRO_REPORT'
                      ? '3秒微上报'
                      : item.type === 'ARCHIVE_REQUEST_STAGE1'
                      ? '档案初审待办'
                      : item.type === 'ARCHIVE_REQUEST_STAGE2'
                      ? '档案终审待办'
                      : item.type === 'ARCHIVE_ACCESS_APPROVED'
                      ? '调阅已批准'
                      : '系统通知'}
                  </Tag>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{item.body}</p>
                <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono pt-1">
                  <span>{new Date(item.createdAt).toLocaleString('zh-CN', { hour12: false })}</span>
                  {item.actionPath && (
                    <span className="text-[#00E5FF] hover:underline font-sans">点击立即处理 ➔</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Drawer>
    </Layout>
  );
}

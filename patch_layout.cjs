const fs = require('fs');

const appFile = fs.readFileSync('src/App.tsx', 'utf-8');

const newMainLayoutAndDashboard = `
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
    { key: '/warnings', icon: <ShieldAlert size={16}/>, label: '预警中心' },
    { key: '/consultations', icon: <MessageCircle size={16}/>, label: '咨询记录' },
    { key: '/tests', icon: <BrainCircuit size={16}/>, label: '心理测评' },
    { key: '/tracking', icon: <Activity size={16}/>, label: '高危跟踪' },
    { key: '/incidents', icon: <WarningOutlined />, label: '事件上传' },
    { key: '/structure', icon: <TeamOutlined />, label: '学校架构' },
    { key: '/users', icon: <Users size={16}/>, label: '用户管理' },
    { key: '/audit', icon: <FileTextOutlined />, label: '审计日志' },
  ].filter(item => {
      if (item.key === '/users' || item.key === '/audit' || item.key === '/structure') {
          return user?.role === 'admin';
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
          await axiosInstance.put(\`/users/\${user?.id}\`, payload);
          message.success('账户修改成功，请重新登录');
          setAccountModalVisible(false);
          setTimeout(logout, 1500);
      } catch (err) {
          message.error('账户保存失败');
      }
  };

  const activeKey = location.pathname.startsWith('/students') ? '/students' : location.pathname;

  const siderContent = (
    <div className="flex flex-col h-full bg-[#FAFAF9]">
      <div className="h-20 flex items-center justify-center border-b border-[#E7E5E4]/60">
        <div className="flex items-center gap-2">
           <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0284C7] to-[#10B981] text-white flex items-center justify-center shadow-md">
              <ShieldAlert size={18} strokeWidth={2.5} />
           </div>
           <h1 className="text-xl font-extrabold text-[#1C1917] tracking-tight">
             心语守护
           </h1>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-6 custom-scrollbar">
        <Menu
          mode="inline"
          selectedKeys={[activeKey]}
          onClick={onMenuClick}
          items={menuItems}
          className="border-none bg-transparent custom-menu-theme"
          theme="light"
        />
      </div>
      <div className="p-4 text-center text-xs text-[#A8A29E] font-medium border-t border-[#E7E5E4]/60">
         © 2026 Psycho System
      </div>
    </div>
  );

  return (
    <Layout className="min-h-screen bg-[#F5F5F4]">
      {window.innerWidth > 768 ? (
        <Sider trigger={null} collapsible collapsed={collapsed} theme="light" className="shadow-[4px_0_24px_rgba(0,0,0,0.02)] z-10 !bg-[#FAFAF9] border-r border-[#E7E5E4]/50" width={260}>
          {siderContent}
        </Sider>
      ) : (
        <Drawer
          placement="left"
          closable={false}
          onClose={() => setMobileOpen(false)}
          open={mobileOpen}
          bodyStyle={{ padding: 0 }}
          width={260}
        >
          {siderContent}
        </Drawer>
      )}
      
      <Layout className="bg-[#F5F5F4]">
        <Header className="bg-[#FFFAFA]/90 backdrop-blur-md px-6 shadow-[0_2px_10px_rgba(0,0,0,0.02)] flex items-center justify-between z-0 border-b border-[#E7E5E4]/50 h-20">
          <div className="flex items-center gap-4">
            <Button
              type="text"
              icon={<MenuOutlined />}
              onClick={() => window.innerWidth > 768 ? setCollapsed(!collapsed) : setMobileOpen(true)}
              className="text-xl text-[#78716C] hover:text-[#1C1917] hover:bg-[#F5F5F4] rounded-full w-10 h-10 flex items-center justify-center"
            />
          </div>
          <div className="flex items-center gap-5">
            <span className="text-[#57534E] font-semibold hidden sm:inline-block px-4 py-1.5 bg-[#F5F5F4] rounded-full text-sm border border-[#E7E5E4]/80">
              {user?.role === 'admin' ? '系统管理员' : user?.role === 'psychology_teacher' ? '心理教师' : '班主任'}
            </span>
            <Dropdown
              menu={{
                items: [
                  { key: 'account', icon: <UserOutlined />, label: '账户设置', onClick: () => { accountForm.setFieldsValue(user); setAccountModalVisible(true); } },
                  { type: 'divider' },
                  { key: 'logout', icon: <LogoutOutlined className="text-red-500" />, label: <span className="text-red-500 font-medium">退出登录</span>, onClick: logout }
                ]
              }}
              placement="bottomRight"
              trigger={['click']}
            >
              <div className="flex items-center gap-3 cursor-pointer hover:bg-[#F5F5F4] p-1.5 pr-4 rounded-full transition-colors border border-transparent hover:border-[#E7E5E4]">
                <Avatar size="large" className="bg-gradient-to-br from-[#0284C7] to-[#14B8A6] font-bold shadow-sm">{user?.name?.[0]?.toUpperCase() || user?.username?.[0]?.toUpperCase()}</Avatar>
                <div className="hidden md:flex flex-col">
                   <span className="text-sm font-bold text-[#1C1917] leading-tight">{user?.name || user?.username}</span>
                </div>
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content className="m-4 md:m-8 md:mt-8 p-0 relative">
          <div className="bg-[#FFFFFF] md:rounded-[36px] rounded-2xl shadow-[0_4px_40px_rgba(0,0,0,0.04)] border border-[#E7E5E4] min-h-[calc(100vh-130px)] overflow-hidden layout-wrapper pb-10">
            <PageTransition>
              {children}
            </PageTransition>
          </div>
        </Content>
      </Layout>

      <Modal title={<span className="font-extrabold text-[#1C1917] text-xl tracking-tight">账户设置</span>} open={accountModalVisible} onCancel={() => setAccountModalVisible(false)} footer={null} destroyOnHidden>
         <Form form={accountForm} layout="vertical" onFinish={handleAccountSave} className="mt-6">
             <Form.Item name="username" label={<span className="font-semibold text-gray-700">登录账号</span>}><Input disabled className="bg-gray-50/80 rounded-xl h-11" /></Form.Item>
             <Form.Item name="name" label={<span className="font-semibold text-gray-700">显示姓名</span>} rules={[{required:true}]}><Input className="rounded-xl h-11" /></Form.Item>
             <Form.Item name="password" label={<span className="font-semibold text-gray-700">新密码 <span className="text-gray-400 font-normal text-xs">(不修改请留空)</span></span>}><Input.Password className="rounded-xl h-11" placeholder="********" /></Form.Item>
             <Form.Item className="mt-8 mb-2 flex justify-end gap-3">
                <Button onClick={() => setAccountModalVisible(false)} className="rounded-full h-10 px-6 font-medium shadow-sm hover:shadow">取消</Button>
                <Button type="primary" htmlType="submit" className="rounded-full h-10 px-8 font-bold shadow-md bg-[#0284C7] hover:bg-[#0369A1] border-none">保存更改</Button>
             </Form.Item>
         </Form>
      </Modal>
    </Layout>
  );
}

function Dashboard() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axiosInstance.get('/stats').then(res => {
      setStats(res.data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex h-full items-center justify-center py-40"><Spin size="large" /></div>;

  return (
    <div className="p-6 md:p-10 font-sans">
      <div className="mb-10">
        <h1 className="text-3xl md:text-4xl font-extrabold text-[#1C1917] tracking-tight mb-2">综合工作台</h1>
        <p className="text-[#78716C] font-medium text-lg">基于全校数据的心理状态纵览，守护每一个学生健康成长。</p>
      </div>
      
      {/* Bento Box Grid Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 auto-rows-min">
         
         {/* Top Stats Cards */}
         <div className="md:col-span-3 bg-gradient-to-br from-[#0284C7] to-[#0369A1] rounded-[28px] p-6 text-white shadow-[0_8px_30px_rgba(2,132,199,0.2)] flex flex-col justify-between relative overflow-hidden group">
             <div className="absolute top-0 right-0 p-4 opacity-20 transform translate-x-4 -translate-y-4 group-hover:scale-110 transition-transform duration-500">
               <Users size={120} />
             </div>
             <div>
                <div className="text-blue-100 font-semibold mb-1 text-sm tracking-widest uppercase">全校档案总数</div>
                <div className="text-5xl font-black">{stats?.totalStudents || 0}</div>
             </div>
             <div className="mt-8 flex items-center gap-2 text-sm font-medium bg-white/10 w-fit px-3 py-1.5 rounded-full backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-green-400"></span> 系统运行正常
             </div>
         </div>

         <div className="md:col-span-3 bg-[#FAFAF9] border border-[#E7E5E4] rounded-[28px] p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between group">
             <div className="flex justify-between items-start">
                 <div>
                    <div className="text-[#78716C] font-semibold mb-1 text-sm tracking-wider uppercase">高危预警</div>
                    <div className="text-4xl font-black text-[#DC2626]">{stats?.highRiskCount || 0}</div>
                 </div>
                 <div className="w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center text-red-500 group-hover:bg-red-500 group-hover:text-white transition-colors">
                    <ShieldAlert size={24} strokeWidth={2.5} />
                 </div>
             </div>
             <div className="mt-6 text-xs font-semibold text-[#A8A29E]">需要立即关注并跟踪处置</div>
         </div>

         <div className="md:col-span-3 bg-[#FAFAF9] border border-[#E7E5E4] rounded-[28px] p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between group">
             <div className="flex justify-between items-start">
                 <div>
                    <div className="text-[#78716C] font-semibold mb-1 text-sm tracking-wider uppercase">本月突发事件</div>
                    <div className="text-4xl font-black text-[#EA580C]">{stats?.incidentsThisMonth || 0}</div>
                 </div>
                 <div className="w-12 h-12 rounded-2xl bg-orange-50 flex items-center justify-center text-orange-500 group-hover:bg-orange-500 group-hover:text-white transition-colors">
                    <WarningOutlined className="text-2xl" />
                 </div>
             </div>
             <div className="mt-6 text-xs font-semibold text-[#A8A29E]">记录在案的异常事件统加</div>
         </div>

         <div className="md:col-span-3 bg-[#FAFAF9] border border-[#E7E5E4] rounded-[28px] p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between group">
             <div className="flex justify-between items-start">
                 <div>
                    <div className="text-[#78716C] font-semibold mb-1 text-sm tracking-wider uppercase">总咨询人次</div>
                    <div className="text-4xl font-black text-[#10B981]">{stats?.totalConsultations || 0}</div>
                 </div>
                 <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-500 group-hover:bg-emerald-500 group-hover:text-white transition-colors">
                    <MessageCircle size={24} strokeWidth={2.5} />
                 </div>
             </div>
             <div className="mt-6 text-xs font-semibold text-[#A8A29E]">包含个案与团体辅导记录</div>
         </div>

         {/* Chart & Lists */}
         <div className="md:col-span-8 bg-[#FAFAF9] border border-[#E7E5E4] rounded-[32px] p-8 shadow-sm">
            <h3 className="text-xl font-bold text-[#1C1917] mb-6 flex items-center gap-2">
               <div className="w-1.5 h-6 bg-[#0284C7] rounded-full"></div>
               近期预警与突发分布
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats?.monthlyData || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E5E4" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#A8A29E', fontWeight: 600}} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#A8A29E', fontWeight: 600}} />
                  <RechartsTooltip cursor={{fill: '#F5F5F4'}} contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.08)'}} />
                  <Bar dataKey="预警" fill="#0284C7" radius={[6,6,0,0]} barSize={24} />
                  <Bar dataKey="事件" fill="#F59E0B" radius={[6,6,0,0]} barSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
         </div>

         <div className="md:col-span-4 bg-[#FAFAF9] border border-[#E7E5E4] rounded-[32px] p-8 shadow-sm flex flex-col">
            <h3 className="text-xl font-bold text-[#1C1917] mb-6 flex items-center gap-2">
               <div className="w-1.5 h-6 bg-[#10B981] rounded-full"></div>
               最新异常动态
            </h3>
            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-4 max-h-[300px]">
               {stats?.recentAlerts?.length > 0 ? stats.recentAlerts.map((alert: any, i: number) => (
                  <div key={i} className="flex gap-4 p-4 bg-white rounded-2xl border border-[#E7E5E4] shadow-sm items-start hover:border-[#0284C7]/40 transition-colors">
                     <div className={\`w-10 h-10 rounded-full flex items-center justify-center shrink-0 \${alert.type === '预警' ? 'bg-red-50 text-red-500' : 'bg-orange-50 text-orange-500'}\`}>
                        {alert.type === '预警' ? <ShieldAlert size={18} /> : <WarningOutlined />}
                     </div>
                     <div>
                        <div className="font-bold text-[#1C1917] text-sm">{alert.studentName} <span className="font-normal text-[#A8A29E] text-xs ml-1">({alert.class})</span></div>
                        <div className="text-xs font-semibold text-[#78716C] mt-1 bg-[#F5F5F4] px-2 py-0.5 rounded inline-block">{alert.desc}</div>
                        <div className="text-[10px] text-[#A8A29E] mt-2 font-mono">{new Date(alert.date).toLocaleDateString()}</div>
                     </div>
                  </div>
               )) : (
                  <div className="flex flex-col items-center justify-center h-full text-[#A8A29E]">
                      <div className="w-16 h-16 bg-[#F5F5F4] rounded-full mb-3 flex items-center justify-center">
                         <Activity className="text-[#D6D3D1]" size={24} />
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
`;

const startIndexLayout = appFile.indexOf('function MainLayout({ children }');
let endIndexLayout = appFile.indexOf('function Login()');
if (startIndexLayout !== -1 && endIndexLayout !== -1) {
    let replaced = appFile.substring(0, startIndexLayout) + newMainLayoutAndDashboard + "\n" + appFile.substring(appFile.indexOf('function Login()'));
    
    // We must also remove old Dashboard if it exists earlier.
    const dashboardStart = replaced.indexOf('function Dashboard()', replaced.indexOf('function Login()'));
    if (dashboardStart !== -1) {
       const nextFunc = replaced.indexOf('function StudentList()', dashboardStart);
       if (nextFunc !== -1) {
           replaced = replaced.substring(0, dashboardStart) + replaced.substring(nextFunc);
       }
    }
    
    fs.writeFileSync('src/App.tsx', replaced);
    console.log("Success");
} else {
    console.log("Could not find boundaries.");
}

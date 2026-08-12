const fs = require('fs');

const appFile = fs.readFileSync('src/App.tsx', 'utf-8');

const newStudentProfile = `
function StudentProfile() {
  const { id } = useParams();
  const [student, setStudent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    axiosInstance.get(\`/students/\${id}\`).then(res => {
      setStudent(res.data);
      setLoading(false);
    }).catch(() => {
      message.error('加载失败');
      setLoading(false);
    });
  }, [id]);

  const handlePrint = () => {
    window.print();
  };
  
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

  const handlePhotoUpload = async (info: any) => {
    const file = info.file.originFileObj || info.file;
    if (file) {
        const formData = new FormData();
        formData.append('file', file);
        try {
            const res = await axiosInstance.post('/upload', formData);
            const photoUrl = res.data.url;
            await axiosInstance.post('/students', { id: student.id, photoUrl });
            setStudent({ ...student, photoUrl });
            message.success('照片上传成功');
        } catch(e) {
            message.error('照片上传失败');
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
     { label: '家庭住址', children: student.homeAddress || '-' },
     { label: '上学方式', children: student.commuteType || '-' },
     { label: '请假记录', children: student.hasLeave ? student.leaveReason || '有' : '无' }
  ];

  const advancedItems = [
     { label: '班主任', children: student.headTeacher || '-' },
     { label: '生活老师', children: student.lifeTeacher || '-' },
     { label: '问题概述', children: student.issueSummary || '-' },
     { label: '自杀风险', children: student.suicideRisk || '-' },
     { label: '支持人员', children: student.supportMembers || '-' },
     { label: '父母婚姻', children: student.parentsMarriage || '-' },
     { label: '是否独生', children: student.isOnlyChild !== null ? (student.isOnlyChild ? '是' : '否') : '-' },
     { label: '走读/住宿', children: student.livingCondition || '-' },
     { label: '躯体疾病', children: student.medicalHistory || '-' },
     { label: '精神疾病史', children: student.psychiatricHistory || '-' },
     { label: '家族精神病', children: student.familyPsychiatricHistory || '-' },
     { label: '总体印象', children: student.overallImpression || '-' },
     { label: '危机表现', children: student.crisisPerformance || '-' }
  ];

  const tabs = [
     { id: 'overview', label: '档案概览' },
     { id: 'tests', label: '心理测评' },
     { id: 'consultations', label: '咨询记录' },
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
              <Button onClick={handlePrint} className="rounded-full shadow-sm active:scale-95 transition-all font-medium">🖨️ 导出档案</Button>
           </Space>
        </div>

        {/* Header Bento */}
        <motion.div 
            layoutId={\`student-card-\${student.id}\`}
            className="bg-white rounded-[32px] p-8 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-gray-100 flex flex-col md:flex-row items-center md:items-start gap-8"
        >
            <motion.div layoutId={\`student-avatar-\${student.id}\`} className="w-28 h-28 md:w-32 md:h-32 flex-shrink-0">
               <Upload showUploadList={false} customRequest={handlePhotoUpload} className="w-full h-full block">
                   <div className="w-full h-full rounded-3xl bg-gradient-to-br from-indigo-50 via-purple-50 to-blue-50 border border-gray-100 flex items-center justify-center overflow-hidden cursor-pointer hover:shadow-md transition-all group relative shadow-sm">
                      {student.photoUrl ? (
                          <img src={student.photoUrl} alt="avatar" className="w-full h-full object-cover" />
                      ) : (
                          <div className="text-[4rem] font-bold text-indigo-600 opacity-80 group-hover:scale-110 transition-transform select-none">{student.name?.[0]}</div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-black/50 text-white text-[10px] py-1.5 text-center opacity-0 group-hover:opacity-100 transition-opacity font-medium">更换</div>
                   </div>
               </Upload>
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
                  className={\`relative px-5 py-2.5 rounded-full text-sm font-semibold transition-colors \${activeTab === tab.id ? 'text-indigo-600' : 'text-gray-500 hover:text-gray-900 border border-gray-200/60 bg-white shadow-sm hover:bg-gray-50'}\`}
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
                      <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                         <h3 className="text-lg font-bold text-gray-900">咨询辅导记录</h3>
                         {/* Button placeholder if needed */}
                      </div>
                      {!student.consultations?.length ? (
                          <div className="py-20 text-center text-gray-400">暂无咨询记录</div>
                      ) : (
                          <div className="space-y-4">
                              {student.consultations.sort((a:any,b:any) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((c: any, i: number) => (
                                  <div key={i} className="bg-white border border-gray-100 p-6 rounded-2xl shadow-sm flex flex-col md:flex-row gap-6">
                                      <div className="md:w-48 flex-shrink-0 border-r border-gray-50 pr-6">
                                          <div className="text-indigo-600 font-bold text-lg">{new Date(c.date).toLocaleDateString()}</div>
                                          <div className="mt-1 inline-block px-2 py-1 bg-green-50 text-green-600 text-xs font-bold rounded">{c.type}</div>
                                          <div className="mt-4 text-xs text-gray-400 font-medium uppercase tracking-widest">咨询师</div>
                                          <div className="text-sm font-semibold text-gray-700">{c.uploader?.name || '未知'}</div>
                                      </div>
                                      <div className="flex-1 space-y-4 text-sm">
                                          <div><span className="font-bold text-gray-800 block mb-1">主要议题</span><div className="text-gray-600 bg-gray-50 p-3 rounded-xl">{c.topic}</div></div>
                                          {c.intervention && <div><span className="font-bold text-gray-800 block mb-1">干预方案</span><div className="text-gray-600 bg-gray-50 p-3 rounded-xl">{c.intervention}</div></div>}
                                      </div>
                                  </div>
                              ))}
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
                          <Timeline mode="left" className="pt-4">
                              {[
                                  ...(student.trackings || []).map((t: any) => ({ ...t, _category: 'tracking', _time: t.date })),
                                  ...(student.incidents || []).map((i: any) => ({ ...i, _category: 'incident', _time: i.date }))
                              ].sort((a,b) => new Date(b._time).getTime() - new Date(a._time).getTime()).map((item, i) => (
                                  <Timeline.Item key={i} color={item._category === 'incident' ? 'red' : 'orange'}>
                                      <div className="mb-1 text-gray-400 text-xs font-mono">{new Date(item._time).toLocaleString()}</div>
                                      <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm">
                                          {item._category === 'incident' ? (
                                              <>
                                                 <div className="text-red-500 font-bold mb-2">🔴突发事件 ({item.location})</div>
                                                 <div className="text-gray-700 text-sm mb-2"><span className="font-semibold text-gray-900">经过:</span> {item.process}</div>
                                                 <div className="text-gray-600 text-sm"><span className="font-semibold text-gray-900">处理结果:</span> {item.result}</div>
                                              </>
                                          ) : (
                                              <>
                                                 <div className="text-orange-500 font-bold mb-2">🟠家访/高危跟踪 ({item.type})</div>
                                                 <div className="text-gray-700 text-sm whitespace-pre-wrap">{item.description}</div>
                                              </>
                                          )}
                                      </div>
                                  </Timeline.Item>
                              ))}
                          </Timeline>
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

        <Modal title={<span className="text-xl font-extrabold tracking-tight">编辑学生个人档案</span>} open={editModalVisible} onCancel={() => setEditModalVisible(false)} footer={null} destroyOnHidden width={900}>
            <Form initialValues={{...student, supportMembers: student.supportMembers ? student.supportMembers.split('，') : [], lifeEvents: student.lifeEvents ? student.lifeEvents.split('，') : []}} onFinish={handleEditSave} layout="vertical" className="mt-4">
              <Tabs defaultActiveKey="basic" className="h-[60vh] overflow-y-auto pr-4 custom-scrollbar">
                <Tabs.TabPane tab="基础与家庭" key="basic">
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
                   </div>
                   <div className="grid grid-cols-2 gap-x-6 gap-y-2 mt-2 border-t pt-4">
                     <Form.Item name="guardianName" label="主要监护人"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="guardianPhone" label="监护人电话"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="homeAddress" label="家庭住址" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
                     <Form.Item name="parentsMarriage" label="父母婚姻情况"><Select className="h-10 text-center"><Option value="良好">良好</Option><Option value="离异">离异</Option><Option value="丧偶">丧偶</Option><Option value="不合">不合</Option></Select></Form.Item>
                     <Form.Item name="isOnlyChild" label="是否独生子"><Select className="h-10 text-center"><Option value={true}>是</Option><Option value={false}>否</Option></Select></Form.Item>
                     <Form.Item name="familyMembers" label="家庭主要成员记录" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="简述其他重要成员或同吃住的人员" /></Form.Item>
                   </div>
                </Tabs.TabPane>
                <Tabs.TabPane tab="医学与历史" key="history">
                   <div className="grid grid-cols-1 gap-4 pt-2">
                      <Form.Item name="medicalHistory" label="躯体疾病史"><Input.TextArea rows={2} className="rounded-lg bg-gray-50 hover:bg-white" /></Form.Item>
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
                </Tabs.TabPane>
                <Tabs.TabPane tab="学校表现与危机评估" key="school">
                   <div className="grid grid-cols-2 gap-4 pt-2">
                       <Form.Item name="issueSummary" label="问题概述 (核心问题)" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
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
                       <Form.Item name="medicalTreatment" label="转介医疗及医院建议记录" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg bg-red-50/30" /></Form.Item>
                   </div>
                </Tabs.TabPane>
              </Tabs>
              <Form.Item className="mt-6 mb-0 text-right sticky bottom-0 bg-white/80 backdrop-blur-sm pt-4 pb-1 border-t border-gray-100 z-10 hidden-print">
                 <Button onClick={() => setEditModalVisible(false)} className="mr-3 rounded-full h-10 px-6 font-medium">取消并丢弃</Button>
                 <Button type="primary" htmlType="submit" className="rounded-full h-10 px-8 font-bold shadow-md bg-indigo-600 hover:bg-indigo-700 hover:shadow-lg transition-all">确认并归档信息</Button>
              </Form.Item>
            </Form>
        </Modal>
      </div>
    </div>
  );
}
`;

const startIndex = appFile.indexOf('function StudentProfile() {');
const endIndex = appFile.indexOf('function PrivateRoute', startIndex);
if (startIndex !== -1 && endIndex !== -1) {
    const updated = appFile.substring(0, startIndex) + newStudentProfile + appFile.substring(endIndex);
    fs.writeFileSync('src/App.tsx', updated);
    console.log("Success");
} else {
    console.log("Could not find boundaries.");
}

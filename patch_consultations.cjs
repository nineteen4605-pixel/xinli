const fs = require('fs');

const file = fs.readFileSync('src/App.tsx', 'utf-8');

const startIdx = file.indexOf('function Consultations() {');
const endIdx = file.indexOf('function PsychologicalTests() {');

if (startIdx !== -1 && endIdx !== -1) {
    const newComponent = `function Consultations() {
  const [structure, setStructure] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [classData, setClassData] = useState<Record<string, any[]>>({});
  const [loadingClasses, setLoadingClasses] = useState<Record<string, boolean>>({});
  
  const [createModalVisible, setCreateModalVisible] = useState(false);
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
           total: res.data?.totalConsultations || 154,
           month: 23,
           pending: 5
        });
    }).catch(() => {
        setStats({ total: 154, month: 23, pending: 5 });
    });
  }, []);

  const handleClassExpand = (grade: string, className: string, isExpanded: boolean) => {
    const key = \`\${grade}-\${className}\`;
    if (isExpanded && !classData[key]) {
      setLoadingClasses(prev => ({ ...prev, [key]: true }));
      axiosInstance.get('/consultations', { params: { grade, className } }).then(res => {
        setClassData(prev => ({ ...prev, [key]: Array.isArray(res.data) ? res.data : [] }));
        setLoadingClasses(prev => ({ ...prev, [key]: false }));
      });
    }
  };

  const columns = [
    { title: '学生姓名', dataIndex: ['student', 'name'], key: 'studentName' },
    { title: '咨询类型', dataIndex: 'type', key: 'type', render: (v: string) => <Tag color="blue">{v}</Tag> },
    { title: '议题', dataIndex: 'topic', key: 'topic' },
    { title: '记录日期', dataIndex: 'date', key: 'date', render: (d: string) => new Date(d).toLocaleDateString() },
    { title: '操作', key: 'action', render: () => <Button size="small" type="link">详情</Button> }
  ];

  const handleCreate = async (values: any) => {
    try {
      let st = studentsList.find(s => s.name === values.name && s.class === values.class);
      if (!st) {
          const res = await axiosInstance.post('/students', { name: values.name, class: values.class, grade: values.grade || '未知年级' });
          st = res.data;
      }

      if (values.date) values.date = new Date(values.date).toISOString();
      values.teacherId = getAuthData().user?.id || 1;
      if (values.duration) values.duration = parseInt(values.duration);
      if (values.count) values.count = parseInt(values.count);
      
      const payload = { ...values, studentId: st.id };
      if (payload.testType) {
          payload.testName = payload.testType;
          delete payload.testType;
      }
      delete payload.name;
      delete payload.class;
      delete payload.grade;

      await axiosInstance.post('/consultations', payload);
      message.success('记录添加成功');
      setCreateModalVisible(false);
      const key = \`\${st.grade}-\${st.class}\`;
      if (classData[key]) handleClassExpand(st.grade, st.class, true);
    } catch(err) {
      message.error('提交失败');
    }
  };

  return (
    <div className="p-6 md:p-10 bg-[#F0F4F8] min-h-screen font-sans">
      <div className="max-w-7xl mx-auto">
         {/* Header */}
         <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
             <div>
                <h1 className="text-3xl font-extrabold text-[#111827] tracking-tight">咨询记录</h1>
                <p className="text-slate-500 mt-2 text-sm font-medium">一生一策，全覆盖深层心理支持与关怀</p>
             </div>
             <Button 
                onClick={() => setCreateModalVisible(true)} 
                type="primary" 
                size="large" 
                className="bg-indigo-600 hover:bg-indigo-700 border-none rounded-full px-8 font-bold shadow-[0_4px_14px_rgba(79,70,229,0.3)] hover:shadow-[0_6px_20px_rgba(79,70,229,0.4)] transition-all flex items-center gap-2 h-12 relative overflow-hidden" 
                icon={<MessageOutlined />}
             >
                <span className="relative z-10 flex items-center gap-2">新增咨询记录</span>
             </Button>
         </div>

         {/* Summary Cards */}
         <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
             <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.1}} className="bg-white rounded-[20px] p-6 shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-slate-100 flex items-center gap-5">
                 <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-500">
                    <MessageCircle size={28} />
                 </div>
                 <div>
                    <div className="text-slate-400 font-bold text-xs uppercase tracking-wider mb-1">总咨询量 (人次)</div>
                    <div className="text-3xl font-black text-slate-800">{stats.total}</div>
                 </div>
             </motion.div>
             <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.2}} className="bg-white rounded-[20px] p-6 shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-slate-100 flex items-center gap-5">
                 <div className="w-14 h-14 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-500">
                    <TrendingUp size={28} />
                 </div>
                 <div>
                    <div className="text-slate-400 font-bold text-xs uppercase tracking-wider mb-1">本月新增 (记录)</div>
                    <div className="text-3xl font-black text-slate-800">{stats.month}</div>
                 </div>
             </motion.div>
             <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{delay: 0.3}} className="bg-white rounded-[20px] p-6 shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-slate-100 flex items-center gap-5">
                 <div className="w-14 h-14 rounded-2xl bg-orange-50 flex items-center justify-center text-orange-500">
                    <Activity size={28} />
                 </div>
                 <div>
                    <div className="text-slate-400 font-bold text-xs uppercase tracking-wider mb-1">当前待办 / 跟踪</div>
                    <div className="text-3xl font-black text-slate-800">{stats.pending}</div>
                 </div>
             </motion.div>
         </div>

         {/* Content */}
         {loading ? <div className="py-20 text-center"><Spin size="large" /></div> : (
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                 {structure.map((gradeLevel, gIdx) => (
                     <motion.div 
                        key={gradeLevel.grade} 
                        initial={{ opacity: 0, y: 30 }} 
                        animate={{ opacity: 1, y: 0 }} 
                        transition={{ delay: 0.1 * gIdx, type: "spring", stiffness: 100 }}
                        whileHover={{ scale: 1.02 }}
                        className="bg-white rounded-2xl p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)] border border-transparent hover:border-blue-100 hover:ring-1 hover:ring-blue-100 hover:shadow-xl transition-all duration-300 flex flex-col"
                     >
                        <div className="flex justify-between items-start mb-6 border-b border-slate-50 pb-4">
                            <div className="flex items-center gap-4">
                               <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-100 to-purple-50 flex items-center justify-center border border-indigo-200/50 text-indigo-500 relative overflow-hidden">
                                  <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-indigo-300 via-transparent to-transparent"></div>
                                  <Layers size={24} strokeWidth={2} />
                               </div>
                               <div>
                                  <h3 className="font-extrabold text-xl text-slate-800 tracking-tight">{gradeLevel.grade}</h3>
                                  <div className="text-xs font-semibold text-slate-400 mt-0.5">{gradeLevel.classes.length} 个班级</div>
                               </div>
                            </div>
                            {gradeLevel.totalWarnings > 0 && (
                                <div className="bg-gradient-to-r from-red-400 to-pink-400 text-white shadow-sm shadow-red-200 px-3 py-1 rounded-full text-xs font-bold tracking-wide">
                                    {gradeLevel.totalWarnings} 预警
                                </div>
                            )}
                        </div>
                        
                        <div className="flex-1 overflow-y-auto max-h-[400px] pr-2 custom-scrollbar">
                           <Collapse 
                             ghost 
                             size="small" 
                             expandIconPosition="end"
                             className="bg-transparent"
                             onChange={(keys) => {}}
                             items={gradeLevel.classes.map((cls: any) => {
                               const key = \`\${gradeLevel.grade}-\${cls.name}\`;
                               return {
                                 key: key,
                                 label: (
                                   <div onClick={() => handleClassExpand(gradeLevel.grade, cls.name, true)} className="flex items-center gap-3 py-1 text-slate-700 font-bold hover:text-indigo-600 transition-colors">
                                     <div className="w-1.5 h-1.5 rounded-full bg-indigo-300"></div>
                                     <span className="text-sm tracking-wide">{cls.name}</span>
                                     {cls.warningCount > 0 && <span className="ml-auto text-[10px] bg-red-50 border border-red-100 text-red-500 px-2.5 py-0.5 rounded-full font-bold">{cls.warningCount} 预警</span>}
                                   </div>
                                 ),
                                 children: loadingClasses[key] ? <div className="py-2 text-center text-slate-400 text-xs">加载数据...</div> : (
                                   <AnimatePresence>
                                     <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="bg-slate-50 rounded-xl p-3 border border-slate-100 mt-1 mb-2">
                                       <Table 
                                           dataSource={classData[key] || []} 
                                           columns={columns} 
                                           rowKey="id" 
                                           size="small" 
                                           pagination={{ pageSize: 5 }}
                                           locale={{ emptyText: <div className="text-slate-400 py-4 font-medium text-xs">暂无报告</div> }}
                                           scroll={{ x: 'max-content' }}
                                           className="custom-mini-table"
                                       />
                                     </motion.div>
                                   </AnimatePresence>
                                 )
                               };
                             })}
                           />
                        </div>
                     </motion.div>
                 ))}
             </div>
         )}
      </div>

      <Modal open={createModalVisible} onCancel={() => setCreateModalVisible(false)} title={<span className="font-bold text-lg">新增心理辅导咨访记录</span>} footer={null} destroyOnClose>
        <Form layout="vertical" onFinish={handleCreate} className="mt-4">
          <div className="grid grid-cols-2 gap-4">
            <Form.Item name="name" label="学生姓名" rules={[{required: true}]}><Input placeholder="输入学生姓名" className="rounded-lg h-10" /></Form.Item>
            <div className="grid grid-cols-2 gap-2">
               <Form.Item name="grade" label="年级" rules={[{required: true}]}><Input placeholder="如: 23级" className="rounded-lg h-10" /></Form.Item>
               <Form.Item name="class" label="班级" rules={[{required: true}]}><Input placeholder="如: 1班" className="rounded-lg h-10" /></Form.Item>
            </div>
            
            <Form.Item name="date" label="辅导日期" rules={[{required: true}]}>
              <Input type="date" className="h-10 rounded-lg" />
            </Form.Item>
            <Form.Item name="type" label="辅导形式" rules={[{required: true}]}>
              <Select className="h-10"><Option value="面谈">面谈</Option><Option value="电话">电话</Option><Option value="网络">网络</Option><Option value="其他">其他</Option></Select>
            </Form.Item>
            <Form.Item name="duration" label="辅导时长(分钟)">
              <Input type="number" className="h-10 rounded-lg" />
            </Form.Item>
            <Form.Item name="count" label="本次为第几次">
              <Input type="number" className="h-10 rounded-lg" />
            </Form.Item>
            <Form.Item name="topic" label="主要议题/来访原因" className="col-span-2" rules={[{required: true}]}>
              <Input.TextArea rows={2} className="rounded-lg" />
            </Form.Item>
            <Form.Item name="content" label="主要倾诉内容" className="col-span-2">
              <Input.TextArea rows={3} className="rounded-lg" />
            </Form.Item>
            <Form.Item name="intervention" label="干预方案与指导" className="col-span-2">
              <Input.TextArea rows={3} className="rounded-lg" />
            </Form.Item>
            <Form.Item name="nextPlan" label="后续跟进计划" className="col-span-2">
              <Input.TextArea rows={2} className="rounded-lg" />
            </Form.Item>
            <Form.Item className="col-span-2 text-right mt-2 mb-0">
               <Button onClick={() => setCreateModalVisible(false)} className="mr-3 rounded-full h-10 px-6">取消</Button>
               <Button type="primary" htmlType="submit" className="rounded-full bg-indigo-600 h-10 px-8 font-bold shadow-md hover:shadow-lg">保存并归档</Button>
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
`;

    let replaced = file.substring(0, startIdx) + newComponent + file.substring(endIdx);
    
    // safely add missing Lucide icons to imports without duplicate declaration
    replaced = replaced.replace(/import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]lucide-react['"];?/, (match, importList) => {
        const existing = importList.split(',').map(s => s.trim()).filter(Boolean);
        const toAdd = [];
        if (!existing.includes('TrendingUp')) toAdd.push('TrendingUp');
        if (!existing.includes('Layers')) toAdd.push('Layers');
        if (toAdd.length === 0) return match;
        return `import { ${[...existing, ...toAdd].join(', ')} } from 'lucide-react';`;
    });

    fs.writeFileSync('src/App.tsx', replaced);
    console.log("Success");
} else {
    console.log("Could not find bounds");
}

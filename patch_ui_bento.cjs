import fs from 'fs';

function replaceFunc(content, funcName, newCode) {
    const pattern = new RegExp(`function ${funcName}\\s*\\(\\)\\s*\\{`);
    const match = content.match(pattern);
    if (!match) return content;
    
    const startIdx = match.index;
    let braceCount = 0;
    let endIdx = -1;
    let started = false;
    
    for (let i = startIdx; i < content.length; i++) {
        if (content[i] === '{') {
            braceCount++;
            started = true;
        } else if (content[i] === '}') {
            braceCount--;
            if (started && braceCount === 0) {
                endIdx = i + 1;
                break;
            }
        }
    }
    
    if (endIdx !== -1) {
        return content.substring(0, startIdx) + newCode + content.substring(endIdx);
    }
    return content;
}

const content = fs.readFileSync('src/App.tsx', 'utf8');

const warningCenterCode = `function WarningCenter() {
  const [warnings, setWarnings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);

  const loadWarnings = () => {
    setLoading(true);
    axiosInstance.get('/students').then(res => {
      const data = Array.isArray(res.data) ? res.data.filter((s: any) => s.warningLevel > 0) : [];
      data.sort((a: any, b: any) => b.warningLevel - a.warningLevel);
      setWarnings(data);
      setLoading(false);
    });
  };

  useEffect(() => {
    loadWarnings();
  }, []);

  const handleUpdate = async (values: any) => {
    try {
      await axiosInstance.post('/students', { id: selectedStudent.id, warningLevel: parseInt(values.warningLevel) });
      if (values.trackingNote) {
        await axiosInstance.post('/trackings', {
           studentId: selectedStudent.id,
           date: new Date().toISOString(),
           type: '预警状态更新',
           description: values.trackingNote,
           uploaderId: getAuthData().user?.id || 1
        });
      }
      message.success('学生状态与记录更新成功');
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
                     <div className="bg-gray-50/80 rounded-2xl p-4 border border-gray-100/50">
                        <div className="text-xs text-gray-400 mb-2 font-medium uppercase tracking-wider">风险概览</div>
                        <div className="text-sm text-gray-700 font-medium whitespace-pre-wrap leading-relaxed">{student.riskFactors || '暂无详细记录'}</div>
                     </div>
                  </div>
                </div>
                <div className="px-6 py-4 border-t border-gray-50 bg-gray-50/30 flex justify-end gap-3">
                   <motion.button 
                      whileTap={{ scale: 0.95 }}
                      onClick={() => { setSelectedStudent(student); setUpdateModalVisible(true); }}
                      className="px-5 py-2 bg-white text-gray-700 text-sm font-medium rounded-full shadow-sm border border-gray-200 hover:bg-gray-50 hover:text-indigo-600 transition-colors"
                   >
                     管理状态
                   </motion.button>
                   <motion.button 
                      whileTap={{ scale: 0.95 }}
                      onClick={() => window.location.href = '#/students/' + student.id}
                      className="px-5 py-2 bg-indigo-600 text-white text-sm font-medium rounded-full shadow-sm hover:bg-indigo-700 shadow-indigo-200 transition-colors"
                   >
                     跟踪详情
                   </motion.button>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}

        <Modal title="更新学生预警状态" open={updateModalVisible} onCancel={() => setUpdateModalVisible(false)} footer={null} destroyOnHidden>
            <Form onFinish={handleUpdate} layout="vertical" initialValues={{ warningLevel: selectedStudent?.warningLevel }}>
              <Form.Item name="warningLevel" label="最新预警等级" rules={[{required:true}]}>
                 <Select className="h-10">
                    <Option value={0}>0级 (解除预警)</Option>
                    <Option value={4}>四级 (常态关注)</Option>
                    <Option value={3}>三级 (一般预警)</Option>
                    <Option value={2}>二级 (高频关注)</Option>
                    <Option value={1}>一级 (立即关注)</Option>
                 </Select>
              </Form.Item>
              <Form.Item name="trackingNote" label="处理备注 / 跟踪记录" extra="将自动同步到学生的跟踪记录中">
                 <Input.TextArea rows={4} className="rounded-xl" placeholder="输入本次跟进的详细内容..."/>
              </Form.Item>
              <Form.Item className="mb-0 text-right mt-8">
                 <Button onClick={() => setUpdateModalVisible(false)} className="mr-3 rounded-full h-10 px-6">取消</Button>
                 <Button type="primary" htmlType="submit" className="rounded-full h-10 px-8">提交更新</Button>
              </Form.Item>
            </Form>
        </Modal>
      </div>
    </div>
  );
}
`;

const studentListCode = `function StudentList() {
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const [transferModalVisible, setTransferModalVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  
  const [filterGrade, setFilterGrade] = useState<string | null>(null);
  const [searchWord, setSearchWord] = useState('');

  const loadStudents = () => {
    setLoading(true);
    axiosInstance.get('/students').then(({ data }) => {
      const activeStudents = Array.isArray(data) ? data.filter((s: any) => s.grade !== '毕业库') : [];
      setStudents(activeStudents);
      setLoading(false);
    });
  }

  useEffect(() => {
    loadStudents();
  }, []);

  const handleExport = () => {
    const ws = XLSX.utils.json_to_sheet(students.map((s: any) => ({
      '学号': s.studentNumber,
      '姓名': s.name,
      '年级': s.grade,
      '班级': s.class,
      '性别': s.gender,
      '预警等级': s.warningLevel
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "学生名单");
    XLSX.writeFile(wb, "学生列表导出.xlsx");
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws);
        let successCount = 0;
        for (let row of data as any[]) {
          const studentPayload = {
            studentNumber: row['学号']?.toString(),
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
        message.success(\`成功导入 \${successCount} 名学生\`);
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

  const grades = Array.from(new Set(students.map((s:any)=>s.grade))).sort();
  const filteredStudents = students.filter(s => 
     (!filterGrade || s.grade === filterGrade) &&
     (!searchWord || (s.name?.includes(searchWord) || s.studentNumber?.includes(searchWord) || s.class?.includes(searchWord)))
  );

  const containerVariants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
  const itemVariants = { hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } } };

  return (
    <div className="p-4 md:p-8 bg-[#F8F9FA] min-h-screen font-sans">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-6">
           <div>
              <Typography.Title level={2} className="!mb-1 font-bold tracking-tight text-gray-900">档案全库</Typography.Title>
              <div className="text-gray-400 text-sm font-medium">当前在校总数 <span className="text-indigo-600 font-bold ml-1">{students.length}</span> 人</div>
           </div>
           <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
               <div className="bg-gray-50/80 rounded-2xl border border-gray-100 flex p-1 flex-1 md:flex-none">
                   <Select placeholder="全校年级" allowClear onChange={setFilterGrade} className="w-28 bg-transparent" bordered={false} popupMatchSelectWidth={false}>
                     {grades.map(g => <Option key={g as string} value={g as string}>{g as string}</Option>)}
                   </Select>
                   <div className="w-[1px] h-6 bg-gray-200 my-auto"></div>
                   <Input.Search placeholder="搜索姓名或学号..." allowClear onSearch={setSearchWord} style={{ width: 180 }} bordered={false} className="bg-transparent" />
               </div>
               
               <div className="flex gap-2">
                 <label className="flex items-center justify-center px-4 py-2 bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 shadow-sm text-gray-600 text-sm font-medium rounded-full cursor-pointer transition-all active:scale-95">
                    批量导入<input type="file" accept=".xlsx,.xls" hidden onChange={handleImport} />
                 </label>
                 <motion.button whileTap={{ scale: 0.95 }} onClick={handleExport} className="px-4 py-2 bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 shadow-sm text-gray-600 text-sm font-medium rounded-full transition-all">导出</motion.button>
                 <motion.button whileTap={{ scale: 0.95 }} className="px-5 py-2 bg-gray-900 hover:bg-black text-white text-sm font-bold rounded-full shadow-md transition-all shadow-gray-200" onClick={() => setCreateModalVisible(true)}>＋ 新增学生</motion.button>
               </div>
           </div>
        </div>

        {loading ? (
             <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
               {[1,2,3,4,5,6,7,8].map(i => (
                 <div key={i} className="bg-white p-5 rounded-3xl shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-gray-100/50 flex items-center gap-4 animate-pulse">
                   <div className="w-14 h-14 bg-gray-100 rounded-full"></div>
                   <div className="flex-1">
                     <div className="h-4 bg-gray-200 rounded w-1/2 mb-3"></div>
                     <div className="h-3 bg-gray-100 rounded w-2/3"></div>
                   </div>
                 </div>
               ))}
             </div>
        ) : (
          <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
             {filteredStudents.map((s: any) => (
                <motion.div 
                   key={s.id} 
                   variants={itemVariants} 
                   className="bg-white rounded-3xl shadow-sm border border-gray-100 p-5 hover:-translate-y-1 hover:shadow-[0_12px_24px_rgba(0,0,0,0.04)] transition-all duration-300 relative group flex flex-col justify-between h-36"
                >
                   <div className="flex justify-between items-start">
                       <div className="flex items-center gap-4 cursor-pointer flex-1" onClick={() => navigate('/students/' + s.id)}>
                          <Avatar size={48} src={s.photoUrl} className="bg-gradient-to-br from-indigo-50 to-blue-50/50 text-indigo-600 font-bold shadow-[inset_0_1px_3px_rgba(0,0,0,0.05)] border border-gray-100 flex-shrink-0">
                             {s.name[0]}
                          </Avatar>
                          <div className="flex-1 min-w-0 pr-2">
                             <h4 className="font-bold text-gray-900 text-base truncate flex items-center gap-2">
                               {s.name}
                               {s.warningLevel > 0 && <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0 shadow-[0_0_8px_rgba(239,68,68,0.6)]"></div>}
                             </h4>
                             <p className="text-xs font-mono tracking-tight text-gray-400 mt-0.5 truncate">{s.grade} {s.class}</p>
                             <p className="text-xs font-mono tracking-tight text-gray-400 truncate">{s.studentNumber}</p>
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
                         <div className="text-gray-300 hover:text-gray-600 cursor-pointer px-2 py-1 -mt-1 -mr-2 transition-colors">
                           •••
                         </div>
                       </Dropdown>
                   </div>
                   
                   <div className="flex justify-between items-end mt-4">
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                         {s.warningLevel > 0 ? (
                            <span className="text-[10px] font-bold text-red-500 bg-red-50 px-2 py-1 rounded-md">存在预警</span>
                         ) : null}
                      </div>
                      <motion.button 
                         whileTap={{ scale: 0.95 }}
                         onClick={() => navigate('/students/' + s.id)}
                         className="px-4 py-1.5 bg-indigo-50/50 text-indigo-600 hover:text-white hover:bg-indigo-600 text-xs font-bold rounded-full transition-all"
                      >
                         查看档案
                      </motion.button>
                   </div>
                </motion.div>
             ))}
             {filteredStudents.length === 0 && (
                <motion.div initial={{opacity:0}} animate={{opacity:1}} className="col-span-full flex flex-col items-center justify-center py-24 text-gray-400 bg-white rounded-3xl border border-gray-100 border-dashed">
                   <div className="text-4xl mb-4 opacity-50">📂</div>
                   <div>没有找到符合条件的学生</div>
                </motion.div>
             )}
          </motion.div>
        )}

        {/* Modals for transfer & create */}
        <Modal title={<span className="font-bold">为 {selectedStudent?.name} 学生调班</span>} open={transferModalVisible} onCancel={() => setTransferModalVisible(false)} footer={null} destroyOnHidden>
           <Form onFinish={handleTransfer} layout="vertical" initialValues={selectedStudent}>
              <div className="grid grid-cols-2 gap-4">
                <Form.Item label="目标年级" name="grade" rules={[{ required: true }]}><Input className="rounded-xl h-12 bg-gray-50 border-transparent hover:border-gray-200 focus:bg-white transition-colors" placeholder="如: 23级" /></Form.Item>
                <Form.Item label="目标班级" name="class" rules={[{ required: true }]}><Input className="rounded-xl h-12 bg-gray-50 border-transparent hover:border-gray-200 focus:bg-white transition-colors" placeholder="如: 1班" /></Form.Item>
              </div>
              <p className="text-xs text-gray-400 bg-gray-50 p-3 rounded-lg mb-6">💡 提示：输入"毕业库"作为目标年级即可将学生移至毕业状态。</p>
              <Button type="primary" htmlType="submit" className="w-full rounded-full h-12 shadow-sm font-bold text-base">确认调班</Button>
           </Form>
        </Modal>

        <Modal title={<span className="font-bold">新增学生档案</span>} open={createModalVisible} onCancel={() => setCreateModalVisible(false)} footer={null} destroyOnHidden>
           <Form onFinish={async (values) => {
             try {
               await axiosInstance.post('/students', values);
               message.success('添加成功');
               setCreateModalVisible(false);
               loadStudents();
             } catch(e) {
               message.error('保存失败');
             }
           }} layout="vertical">
             <div className="grid grid-cols-2 gap-4">
               <Form.Item label="姓名 (必要)" name="name" rules={[{required:true}]}><Input className="rounded-xl h-12 bg-gray-50 border-transparent transition-colors"/></Form.Item>
               <Form.Item label="性别 (必要)" name="gender" rules={[{required:true}]}>
                  <Select className="h-12 w-full"><Option value="男">男</Option><Option value="女">女</Option></Select>
               </Form.Item>
             </div>
             <div className="grid grid-cols-2 gap-4">
               <Form.Item label="年级 (如:23级)" name="grade" rules={[{required:true}]}><Input className="rounded-xl h-12 bg-gray-50 border-transparent transition-colors" placeholder="23级"/></Form.Item>
               <Form.Item label="班级 (如:1班)" name="class" rules={[{required:true}]}><Input className="rounded-xl h-12 bg-gray-50 border-transparent transition-colors" placeholder="1班"/></Form.Item>
             </div>
             <Button type="primary" htmlType="submit" className="w-full rounded-full h-12 mt-4 font-bold text-base">为该生建档</Button>
           </Form>
        </Modal>

      </div>
    </div>
  );
}
`;


let newContent = content;
newContent = replaceFunc(newContent, 'WarningCenter', warningCenterCode);
newContent = replaceFunc(newContent, 'StudentList', studentListCode);

fs.writeFileSync('src/App.tsx', newContent);
console.log("Updated App.tsx successfully");

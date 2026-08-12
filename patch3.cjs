const fs = require('fs');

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

const schoolStructureCode = `function SchoolStructure() {
  const [structure, setStructure] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchTransferVisible, setBatchTransferVisible] = useState(false);
  
  // Create Modals
  const [createGradeVisible, setCreateGradeVisible] = useState(false);
  const [createClassVisible, setCreateClassVisible] = useState(false);
  const [gradeForm] = Form.useForm();
  const [classForm] = Form.useForm();

  // Navigation Drill-down State
  const [selectedGrade, setSelectedGrade] = useState<any>(null);
  const [selectedClass, setSelectedClass] = useState<any>(null);
  
  // Students in selected class
  const [classStudents, setClassStudents] = useState<any[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);

  const loadData = () => {
    setLoading(true);
    axiosInstance.get('/structure').then(res => {
      setStructure(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleBatchTransfer = async (values: any) => {
     try {
         const res = await axiosInstance.post('/students/batch-transfer', values);
         message.success(\`成功转移 \${res.data.count} 名学生的档案\`);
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
      // The backend will skip duplicates, returning created count.
      if (res.data.count === 0 && res.data.skipped > 0) {
          message.success(\`自动合并，共跳过 \${res.data.skipped} 个已存在的班级\`);
      } else if (res.data.count > 0 && res.data.skipped > 0) {
          message.success(\`创建了 \${res.data.count} 个班级，合并了 \${res.data.skipped} 个已存在班级\`);
      } else {
          message.success(\`成功创建了 \${res.data.count} 个班级\`);
      }
      setCreateClassVisible(false);
      classForm.resetFields();
      loadData();
      
      // Update selected grade view if open
      if (selectedGrade) {
          const updatedGrade = structure.find(g => g.grade === selectedGrade.grade);
          if (updatedGrade) setSelectedGrade(updatedGrade);
      }
    } catch (e: any) {
      message.error(e.response?.data?.error || '班级创建失败');
    }
  };

  const handleDeleteClass = async (grade: string, name: string) => {
    Modal.confirm({
      title: '删除班级',
      content: \`确定要删除 \${name} 吗？此操作仅删除系统架构节点中的选项，不会删除学生档案信息。\`,
      onOk: async () => {
        try {
          await axiosInstance.delete(\`/structure/class?grade=\${encodeURIComponent(grade)}&name=\${encodeURIComponent(name)}\`);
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
          // Batch process selected students
          let success = 0;
          for (const id of selectedStudentIds) {
             await axiosInstance.post('/students', { id, grade: values.targetGrade, class: values.targetClass });
             success++;
          }
          message.success(\`成功为 \${success} 名学生调班\`);
          setBatchTransferVisible(false);
          loadStudentsForClass(selectedGrade.grade, selectedClass.name);
          loadData();
      } catch(e) {
          message.error('调班出现部分失败');
      }
  };

  const containerVariants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } };
  const itemVariants = { hidden: { opacity: 0, scale: 0.95 }, show: { opacity: 1, scale: 1, transition: { type: 'spring' } } };

  return (
    <div className="p-4 md:p-8 bg-[#F8F9FA] min-h-screen font-sans">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-6">
           <div>
              <Typography.Title level={2} className="!mb-1 font-bold tracking-tight text-gray-900">学校架构</Typography.Title>
              <div className="text-gray-400 text-sm font-medium">统一管理所有年级、班级与学生调班</div>
           </div>
           <div className="flex flex-wrap items-center gap-3">
                 <motion.button whileTap={{ scale: 0.95 }} onClick={() => setCreateGradeVisible(true)} className="px-5 py-2.5 bg-white border border-gray-200 hover:border-gray-300 shadow-sm text-gray-700 text-sm font-medium rounded-full transition-all">＋ 新建年级</motion.button>
                 <motion.button whileTap={{ scale: 0.95 }} onClick={() => setCreateClassVisible(true)} className="px-5 py-2.5 bg-white border border-gray-200 hover:border-gray-300 shadow-sm text-gray-700 text-sm font-medium rounded-full transition-all">＋ 新建班级</motion.button>
                 <motion.button whileTap={{ scale: 0.95 }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-full shadow-md transition-all shadow-indigo-200" onClick={() => { setBatchTransferVisible(true); setSelectedStudentIds([]); }}>升降级 / 批量调班</motion.button>
           </div>
        </div>

        {loading ? (
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
               {[1,2,3,4].map(i => (
                 <div key={i} className="bg-white p-6 rounded-3xl border border-gray-100 animate-pulse">
                   <div className="h-6 bg-gray-200 rounded w-1/3 mb-4"></div>
                   <div className="h-4 bg-gray-100 rounded w-1/2 mb-6"></div>
                   <div className="flex gap-2"><div className="h-8 w-20 bg-gray-100 rounded-lg"></div><div className="h-8 w-20 bg-gray-100 rounded-lg"></div></div>
                 </div>
               ))}
             </div>
        ) : structure.length === 0 ? (
             <motion.div initial={{opacity:0}} animate={{opacity:1}} className="text-center py-24 bg-white rounded-3xl border border-gray-100 border-dashed">
                <div className="text-4xl text-gray-300 mb-4">🏫</div>
                <h3 className="text-xl font-bold text-gray-600 mb-2">暂无学校架构数据</h3>
                <p className="text-gray-400">请点击右上角新建年级，或导入学生数据自动生成。</p>
             </motion.div>
        ) : (
             <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {structure.map((item: any) => (
                   <motion.div key={item.grade} variants={itemVariants} 
                      className="bg-white p-6 rounded-3xl shadow-[0_2px_12px_rgba(0,0,0,0.02)] border border-gray-100 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                      onClick={() => setSelectedGrade(item)}
                   >
                     <div>
                       <div className="flex justify-between items-start mb-2">
                          <h3 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                             {item.grade}
                             {item.totalWarnings > 0 && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-md font-bold shadow-sm">{item.totalWarnings}预警</span>}
                          </h3>
                          <div className="text-gray-300 group-hover:text-indigo-400 transition-colors">↗</div>
                       </div>
                       <p className="text-gray-400 font-medium text-sm mb-6">包含 {item.classes.length} 个班级</p>
                     </div>
                     <div className="flex flex-wrap gap-2">
                        {item.classes.slice(0, 5).map((cls:any) => (
                           <div key={cls.name} className="px-3 py-1 bg-gray-50 text-gray-600 rounded-lg text-xs font-mono font-medium border border-gray-100">{cls.name}</div>
                        ))}
                        {item.classes.length > 5 && <div className="px-3 py-1 bg-gray-50 text-gray-400 rounded-lg text-xs font-mono font-medium border border-gray-100">+{item.classes.length - 5}</div>}
                     </div>
                   </motion.div>
                ))}
             </motion.div>
        )}

        {/* Grade Drawer / Modal */}
        <Drawer
            title={<span className="text-xl font-bold">{selectedGrade?.grade} - 班级列表</span>}
            placement="right"
            width={window.innerWidth > 768 ? 600 : '100%'}
            onClose={() => { setSelectedGrade(null); setSelectedClass(null); }}
            open={!!selectedGrade}
            styles={{ body: { padding: '24px bg-[#F8F9FA]' } }}
        >
             {selectedClass ? (
                 <motion.div initial={{opacity:0, x:20}} animate={{opacity:1, x:0}} className="flex flex-col h-full pb-10">
                     <div className="mb-6">
                        <Button type="text" onClick={() => setSelectedClass(null)} className="mb-4 text-gray-500 font-medium flex items-center -ml-3 hover:text-indigo-600"><span className="text-lg mr-1 font-mono">←</span> 返回班级列表</Button>
                        <h3 className="text-2xl font-bold text-gray-900">{selectedGrade?.grade} {selectedClass.name}</h3>
                        <p className="text-gray-500 mt-1">共 {classStudents.length} 名学生</p>
                     </div>
                     
                     <div className="flex gap-2 mb-4">
                         <Checkbox 
                            onChange={(e) => setSelectedStudentIds(e.target.checked ? classStudents.map(s=>s.id) : [])}
                            checked={selectedStudentIds.length > 0 && selectedStudentIds.length === classStudents.length}
                            indeterminate={selectedStudentIds.length > 0 && selectedStudentIds.length < classStudents.length}
                            className="bg-white px-3 py-2 border rounded-lg shadow-sm"
                         >全选</Checkbox>
                         <Button type="primary" disabled={selectedStudentIds.length===0} onClick={()=>setBatchTransferVisible(true)} className="rounded-lg shadow-sm bg-indigo-600">批量调班 / 升降级</Button>
                     </div>

                     <div className="flex-1 overflow-y-auto">
                        {loadingStudents ? <div className="p-10 text-center"><Spin/></div> : (
                            <List
                               className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
                               dataSource={classStudents}
                               renderItem={(s: any) => (
                                  <List.Item className="px-4 hover:bg-gray-50 cursor-pointer border-b last:border-b-0 group transition-colors" onClick={() => {
                                      if(selectedStudentIds.includes(s.id)) setSelectedStudentIds(selectedStudentIds.filter(id=>id!==s.id));
                                      else setSelectedStudentIds([...selectedStudentIds, s.id]);
                                  }}>
                                      <div className="flex items-center gap-4 w-full">
                                         <Checkbox checked={selectedStudentIds.includes(s.id)} />
                                         <Avatar className="bg-indigo-50 text-indigo-600 border border-indigo-100">{s.name[0]}</Avatar>
                                         <div className="flex-1">
                                            <div className="font-bold text-gray-800 flex items-center gap-2">{s.name} {s.warningLevel>0 && <span className="w-2 h-2 rounded-full bg-red-500"></span>}</div>
                                            <div className="text-xs text-gray-500 font-mono">{s.studentNumber}</div>
                                         </div>
                                      </div>
                                  </List.Item>
                               )}
                            />
                        )}
                     </div>
                 </motion.div>
             ) : (
                 <motion.div initial={{opacity:0, x: -20}} animate={{opacity:1, x:0}}>
                    <div className="flex justify-between items-center mb-6">
                       <h3 className="text-lg font-medium text-gray-600">请选择班级查看学生</h3>
                       <Button type="dashed" size="small" className="rounded-full" onClick={() => { classForm.setFieldsValue({ grade: selectedGrade?.grade }); setCreateClassVisible(true); }}>+ 新增班级</Button>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                       {selectedGrade?.classes.length === 0 && <p className="text-gray-400 col-span-2 text-center py-10">该年级暂无班级</p>}
                       {selectedGrade?.classes.map((cls:any) => (
                           <div key={cls.name} className="bg-white border hover:border-indigo-300 shadow-sm hover:shadow-md transition-all rounded-2xl p-4 cursor-pointer group relative overflow-hidden"
                                onClick={() => { setSelectedClass(cls); loadStudentsForClass(selectedGrade.grade, cls.name); }}
                           >
                              <div className="flex justify-between items-start mb-2">
                                  <div className="font-bold text-xl text-gray-800 group-hover:text-indigo-600 transition-colors">{cls.name}</div>
                                  <Button type="text" danger size="small" className="opacity-0 group-hover:opacity-100 h-6 w-6 p-0 rounded-full bg-red-50 hover:bg-red-500 hover:text-white transition-all transform hover:scale-110 flex items-center justify-center z-10"
                                      onClick={(e) => { e.stopPropagation(); handleDeleteClass(selectedGrade.grade, cls.name); }}
                                  >×</Button>
                              </div>
                              {cls.warningCount > 0 && <span className="text-xs font-bold text-red-500 bg-red-50 px-2 py-1 rounded inline-block">预警人数: {cls.warningCount}</span>}
                           </div>
                       ))}
                    </div>
                 </motion.div>
             )}
        </Drawer>

        {/* Batch Transfer Modal */}
        <Modal 
           open={batchTransferVisible} 
           onCancel={() => setBatchTransferVisible(false)} 
           title={<span className="font-bold text-lg">{selectedStudentIds.length > 0 ? \`为选中的 \${selectedStudentIds.length} 名学生调班\` : '整体升降级与调班'}</span>} 
           footer={null} 
           destroyOnHidden
        >
           {selectedStudentIds.length === 0 && (
              <div className="bg-gradient-to-r from-amber-50 to-orange-50/30 text-amber-800 p-4 rounded-2xl mb-6 text-sm border border-amber-100 shadow-inner">
                 <h4 className="font-bold mb-1 flex items-center"><SwapRightOutlined className="mr-2"/> 操作说明</h4>
                 该操作将批量转移指定年级/班级下所有学生的档案。例如升年级操作（如原：22级 {'->'} 目标：23级），目标班级留空即可保持数字后缀不变。如需学生转出/毕业，目标年级填写“毕业库”即可。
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
                 <Form.Item name="targetGrade" label="目标年级" rules={[{required: true}]} className="mb-0"><Input placeholder="如: 24级或毕业库" className="rounded-xl h-11" /></Form.Item>
                 <Form.Item name="targetClass" label="目标班级 (选填)" className="mb-0"><Input placeholder={selectedStudentIds.length > 0 ? "输入目标班级" : "不填则保持原班数字"} className="rounded-xl h-11" /></Form.Item>
              </div>
              
              <Form.Item className="mb-0">
                 <Button type="primary" htmlType="submit" className="w-full rounded-full h-12 shadow-sm font-bold text-base hover:shadow-md transition-all">执行调班操作</Button>
              </Form.Item>
           </Form>
        </Modal>

        {/* Create Grade Modal */}
        <Modal open={createGradeVisible} onCancel={() => setCreateGradeVisible(false)} title={<span className="font-bold text-lg">新建年级</span>} footer={null} destroyOnHidden width={460}>
           <Form form={gradeForm} layout="vertical" onFinish={handleCreateGrade} className="mt-4">
             <Form.Item name="name" label="年级名称" rules={[{required: true}]} extra="建议使用规范命名，例如 '2023级'。">
                <Input placeholder="输入年级名称" className="rounded-xl h-12 bg-gray-50 hover:bg-white border-transparent hover:border-gray-300 transition-all focus:bg-white" />
             </Form.Item>
             <Form.Item className="mb-0 mt-8">
                <Button type="primary" htmlType="submit" className="w-full rounded-full h-12 font-bold text-base shadow-sm">保存年级记录</Button>
             </Form.Item>
           </Form>
        </Modal>

        {/* Create Class Modal */}
        <Modal open={createClassVisible} onCancel={() => setCreateClassVisible(false)} title={<span className="font-bold text-lg">批量新建班级</span>} footer={null} destroyOnHidden width={460}>
           <Form form={classForm} layout="vertical" onFinish={handleCreateClass} className="mt-4">
             <Form.Item name="grade" label="所属年级" rules={[{required: true}]} extra="说明：系统将自动提取年级名称中的数字前缀以命名班级。">
                <Select placeholder="选择或输入年级" className="h-12 w-full" 
                        showSearch
                        dropdownStyle={{ borderRadius: '1rem', padding: '0.5rem' }}>
                   {structure.map(g => <Option key={g.grade} value={g.grade}>{g.grade}</Option>)}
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
               如需新建由1班到20班的架构，起始填 <b>1</b>，结束填 <b>20</b>。<br/>
               系统将自动排查重复项并进行合并，不会覆盖原有数据。若需创建单个班级，起止序号填写相同的数字即可。
             </p>
             <Form.Item className="mb-0">
                <Button type="primary" htmlType="submit" className="w-full rounded-full h-12 font-bold text-base shadow-sm hover:shadow-md transition-all bg-indigo-600 hover:bg-indigo-700 border-none">建立班级体系</Button>
             </Form.Item>
           </Form>
        </Modal>

      </div>
    </div>
  );
}`;

let newContent = content;
newContent = replaceFunc(newContent, 'SchoolStructure', schoolStructureCode);

fs.writeFileSync('src/App.tsx', newContent);
console.log("Updated App.tsx successfully");

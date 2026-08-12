const fs = require('fs');

const appFile = fs.readFileSync('src/App.tsx', 'utf-8');

const newStudentList = `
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
                   <Select placeholder="全校年级" allowClear onChange={setFilterGrade} className="w-28 bg-transparent" bordered={false} popupMatchSelectWidth={false}>
                     {grades.map(g => <Option key={g as string} value={g as string}>{g as string}</Option>)}
                   </Select>
                   <div className="w-[1px] h-6 bg-[#E7E5E4] my-auto mx-1"></div>
                   <Input.Search placeholder="搜索姓名或学号..." allowClear onSearch={setSearchWord} style={{ width: 180 }} bordered={false} className="bg-transparent" />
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
                   layoutId={\`student-card-\${s.id}\`}
                   className="bg-white/80 backdrop-blur-xl rounded-[24px] shadow-[0_4px_24px_rgba(0,0,0,0.02)] border border-[#E7E5E4] p-6 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(2,132,199,0.05)] hover:border-[#BAE6FD] transition-all duration-300 relative group flex flex-col justify-between h-[160px] overflow-hidden"
                >
                   {/* Background Glow */}
                   <div className="absolute -right-8 -top-8 w-32 h-32 bg-[#E0F2FE]/40 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>

                   <div className="flex justify-between items-start relative z-10">
                       <div className="flex items-center gap-4 cursor-pointer flex-1" onClick={() => navigate('/students/' + s.id)}>
                          <motion.div layoutId={\`student-avatar-\${s.id}\`} className="w-14 h-14 rounded-[16px] overflow-hidden flex-shrink-0 bg-gradient-to-br from-[#E0F2FE] via-[#F0FDF4] to-[#F1F5F9] flex items-center justify-center border border-white shadow-sm font-bold text-[#0284C7] text-xl">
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
                            <Tooltip title={\`测评记录: \${s._count.tests}\`}>
                                <div className="flex items-center gap-1.5 text-xs font-bold text-[#10B981] bg-[#ECFDF5] border border-[#10B981]/20 px-2 py-1 rounded-lg">
                                  <FileText size={12} strokeWidth={3} /> {s._count.tests}
                                </div>
                            </Tooltip>
                         )}
                         {s._count?.consultations > 0 && (
                            <Tooltip title={\`咨询记录: \${s._count.consultations}\`}>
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

      <Modal title="调换班级" open={transferModalVisible} onCancel={() => setTransferModalVisible(false)} footer={null} destroyOnHidden>
         <Form layout="vertical" onFinish={handleTransfer}>
            <Form.Item name="grade" label="新年级" rules={[{required:true}]}><Input /></Form.Item>
            <Form.Item name="class" label="新班级" rules={[{required:true}]}><Input /></Form.Item>
            <Form.Item><Button type="primary" htmlType="submit" className="w-full">保存变动</Button></Form.Item>
         </Form>
      </Modal>

      <Modal title="快速新增" open={createModalVisible} onCancel={() => setCreateModalVisible(false)} footer={null} destroyOnHidden>
         <Form form={form} layout="vertical" onFinish={handleCreate}>
            <Form.Item name="name" label="姓名" rules={[{required:true}]}><Input /></Form.Item>
            <Form.Item name="studentNumber" label="学号"><Input /></Form.Item>
            <Form.Item name="grade" label="年级" rules={[{required:true}]}><Input /></Form.Item>
            <Form.Item name="class" label="班级" rules={[{required:true}]}><Input /></Form.Item>
            <Form.Item name="gender" label="性别"><Select><Option value="男">男</Option><Option value="女">女</Option></Select></Form.Item>
            <Form.Item><Button type="primary" htmlType="submit" className="w-full">完成创建</Button></Form.Item>
         </Form>
      </Modal>
    </div>
  );
}
`;

const startIndexList = appFile.indexOf('function StudentList() {');
let endIndexList = appFile.indexOf('function WarningCenter() {');
if (startIndexList !== -1 && endIndexList !== -1) {
    let replaced = appFile.substring(0, startIndexList) + newStudentList + "\n" + appFile.substring(endIndexList);
    fs.writeFileSync('src/App.tsx', replaced);
    console.log("Success Student List Update");
} else {
    console.log("Could not find boundaries for StudentList.");
}

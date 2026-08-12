const fs = require('fs');

let fileStr = fs.readFileSync('src/App.tsx', 'utf-8');

const oldSchoolStructure = /function SchoolStructure\(\) \{[\s\S]*?(?=function UserManagement\(\) \{)/;

const newSchoolStructure = `function SchoolStructure() {
  const [structure, setStructure] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchTransferVisible, setBatchTransferVisible] = useState(false);
  
  // Modals for structural creation
  const [createGradeVisible, setCreateGradeVisible] = useState(false);
  const [createClassVisible, setCreateClassVisible] = useState(false);
  const [gradeForm] = Form.useForm();
  const [classForm] = Form.useForm();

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
      await axiosInstance.post('/structure/class', values);
      message.success('班级创建成功');
      setCreateClassVisible(false);
      classForm.resetFields();
      loadData();
    } catch (e: any) {
      message.error(e.response?.data?.error || '班级创建失败');
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-semibold flex items-center gap-2">学校架构与调班管理</h2>
          <span className="text-gray-500 text-sm">统一管理全校班级，支持手动创建、升降级及整体调班</span>
        </div>
        <Space wrap>
          <Button icon={<AppstoreOutlined />} onClick={() => setCreateGradeVisible(true)}>新建年级</Button>
          <Button icon={<TeamOutlined />} onClick={() => setCreateClassVisible(true)}>新建班级</Button>
          <Button type="primary" icon={<SwapRightOutlined />} onClick={() => setBatchTransferVisible(true)}>升降级 / 批量调班</Button>
        </Space>
      </div>

      <Card className="shadow-sm border-0 mb-6">
        <Typography.Paragraph className="text-gray-500 mb-0">
          如需单个学生调班，请前往「学生个人档案」编辑其资料。此处适用于学期末的整体升级（如23级批量变为24级等）。
        </Typography.Paragraph>
      </Card>

      {loading ? <div className="p-10 text-center"><Spin className="mx-auto" /></div> : (
        <AnimatePresence>
          <motion.div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" layout>
            {structure.map((item: any, index: number) => (
              <motion.div
                key={item.grade}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, delay: index * 0.05 }}
              >
                <AntdCard 
                  title={<span className="font-bold text-lg">{item.grade} <Badge count={item.totalWarnings} style={{ backgroundColor: '#ff4d4f' }} offset={[10, 0]} title="预警学生数" /></span>} 
                  className="shadow-sm border-t-4 border-t-indigo-500 hover:shadow-md transition-shadow h-full"
                >
                  <Space wrap className="mt-2">
                    {item.classes.length === 0 ? (
                       <span className="text-gray-400 text-sm">暂无班级</span>
                    ) : item.classes.map((cls: any) => (
                      <Tag key={cls.name} color={cls.warningCount > 0 ? "red" : "blue"} className="px-3 py-1.5 text-sm rounded-md border border-gray-100 shadow-sm mb-2 hover:opacity-80 cursor-default transition-opacity">
                        {cls.name} {cls.warningCount > 0 && \` (预警:\${cls.warningCount})\`}
                      </Tag>
                    ))}
                  </Space>
                  <div className="mt-6 border-t pt-3 flex justify-end">
                    <Button type="link" size="small" onClick={() => {
                        classForm.setFieldsValue({ grade: item.grade });
                        setCreateClassVisible(true);
                    }}>+ 添加班级</Button>
                  </div>
                </AntdCard>
              </motion.div>
            ))}
            {structure.length === 0 && <p className="text-gray-500 col-span-3 text-center py-10">暂无学校架构，请新建年级或导入学生数据。</p>}
          </motion.div>
        </AnimatePresence>
      )}

      {/* Batch Transfer Modal */}
      <Modal open={batchTransferVisible} onCancel={() => setBatchTransferVisible(false)} title="升降级与批量调班" footer={null} destroyOnHidden>
         <div className="bg-gradient-to-r from-amber-50 to-orange-50 text-amber-800 p-4 rounded-xl mb-6 text-sm border border-amber-100">
            <h4 className="font-bold mb-1">💡 操作说明</h4>
            该操作将批量转移指定年级/班级下所有学生的档案。例如升年级操作（如原：22级 -> 目标：23级），目标班级留空即可保持数字后缀不变。如需学生转出/毕业，目标年级填写“毕业库”即可。
         </div>
         <Form layout="vertical" onFinish={handleBatchTransfer}>
            <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl mb-4 border border-gray-100">
               <div className="col-span-2 text-gray-500 font-semibold mb-1 border-b pb-2"><SwapRightOutlined className="mr-1"/> 数据起始源 (当前)</div>
               <Form.Item name="sourceGrade" label="原年级" rules={[{required: true}]} className="mb-0"><Input placeholder="如: 23级" className="rounded-md" /></Form.Item>
               <Form.Item name="sourceClass" label="原班级 (选填)" className="mb-0"><Input placeholder="不填则影响整个年级" className="rounded-md" /></Form.Item>
            </div>
            
            <div className="grid grid-cols-2 gap-4 bg-indigo-50 p-4 border border-indigo-100 rounded-xl mb-6">
               <div className="col-span-2 text-indigo-700 font-semibold mb-1 border-b border-indigo-100 pb-2"><SwapRightOutlined className="mr-1"/> 转移目标 (将变为)</div>
               <Form.Item name="targetGrade" label="目标年级" rules={[{required: true}]} className="mb-0"><Input placeholder="如: 24级或毕业库" className="rounded-md" /></Form.Item>
               <Form.Item name="targetClass" label="目标班级 (选填)" className="mb-0"><Input placeholder="不填则保持原班数字" className="rounded-md" /></Form.Item>
            </div>
            
            <Form.Item className="mb-0 text-right">
               <Space>
                 <Button onClick={() => setBatchTransferVisible(false)}>取消</Button>
                 <Button type="primary" htmlType="submit" size="large" className="rounded-lg px-8 shadow-sm tracking-wide">执行调班</Button>
               </Space>
            </Form.Item>
         </Form>
      </Modal>

      {/* Create Grade Modal */}
      <Modal open={createGradeVisible} onCancel={() => setCreateGradeVisible(false)} title="新建年级" footer={null} destroyOnHidden width={400}>
         <Form form={gradeForm} layout="vertical" onFinish={handleCreateGrade}>
           <Form.Item name="name" label="年级名称" rules={[{required: true}]} extra="建议使用规范命名，例如 '2023级' 或 '高甲'">
              <Input placeholder="输入年级名称" />
           </Form.Item>
           <Form.Item className="mb-0 text-right mt-6">
              <Button onClick={() => setCreateGradeVisible(false)} className="mr-2">取消</Button>
              <Button type="primary" htmlType="submit">保存年级</Button>
           </Form.Item>
         </Form>
      </Modal>

      {/* Create Class Modal */}
      <Modal open={createClassVisible} onCancel={() => setCreateClassVisible(false)} title="新建班级" footer={null} destroyOnHidden width={400}>
         <Form form={classForm} layout="vertical" onFinish={handleCreateClass}>
           <Form.Item name="grade" label="所属年级" rules={[{required: true}]}>
              <Select placeholder="选择年级">
                 {structure.map((item: any) => (
                    <Select.Option key={item.grade} value={item.grade}>{item.grade}</Select.Option>
                 ))}
              </Select>
           </Form.Item>
           <Form.Item name="name" label="班级名称" rules={[{required: true}]} extra="例如 '2301班'、'2302班'、'高一1班'">
              <Input placeholder="如: 2301" />
           </Form.Item>
           <Form.Item className="mb-0 text-right mt-6">
              <Button onClick={() => setCreateClassVisible(false)} className="mr-2">取消</Button>
              <Button type="primary" htmlType="submit">保存班级</Button>
           </Form.Item>
         </Form>
      </Modal>
    </motion.div>
  );
}

`;

fileStr = fileStr.replace(oldSchoolStructure, newSchoolStructure);

// Need to import icons 
if (!fileStr.includes('SwapRightOutlined')) {
  fileStr = fileStr.replace("from '@ant-design/icons';", "from '@ant-design/icons';\nimport { SwapRightOutlined } from '@ant-design/icons';");
}
if (!fileStr.includes('Spin,')) {
    fileStr = fileStr.replace("import { Layout,", "import { Layout, Spin, Typography,");
}

fs.writeFileSync('src/App.tsx', fileStr);

const fs = require('fs');
const content = fs.readFileSync('src/App.tsx', 'utf8');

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

const newCode = `function HighRiskTracking() {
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
      
      delete values.fileUpload;
      
      await axiosInstance.post('/trackings', { ...values, studentId: st.id });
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
        const res = await axiosInstance.post('/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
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

      <Modal title="添加高危跟踪记录" open={createModalVisible} onCancel={() => setCreateModalVisible(false)} footer={null} destroyOnHidden>
        <Form form={form} layout="vertical" onFinish={handleCreate}>
           <div className="grid grid-cols-2 gap-4">
               <Form.Item name="name" label="学生姓名" rules={[{required: true}]}><Input/></Form.Item>
               <Form.Item name="class" label="班级 (如:1班)" rules={[{required: true}]}><Input/></Form.Item>
               <Form.Item name="grade" label="年级 (如果未匹配到新建使用)"><Input placeholder="如: 23级"/></Form.Item>
               <Form.Item name="date" label="记录日期" rules={[{required: true}]}><input type="date" className="ant-input w-full"/></Form.Item>
           </div>
           
           <Form.Item name="type" label="跟踪类型(如：家访、安全协议)" rules={[{required: true}]}><Input/></Form.Item>
           <Form.Item name="description" label="详细描述" rules={[{required: true}]}><Input.TextArea/></Form.Item>
           <Form.Item name="attachments" hidden><Input /></Form.Item>
           <Form.Item label="附件上传 (图片/协议)" name="fileUpload" valuePropName="fileList" getValueFromEvent={(e) => Array.isArray(e) ? e : e?.fileList} rules={[{required:true, message: '必须上传凭证'}]}>
             <Upload customRequest={customUpload} maxCount={1} listType="picture">
               <Button icon={<UploadOutlined />}>上传文件</Button>
             </Upload>
           </Form.Item>
           <Form.Item>
             <Button type="primary" htmlType="submit" className="w-full">保存记录</Button>
           </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}`;

let newStr = replaceFunc(content, 'HighRiskTracking', newCode);
fs.writeFileSync('src/App.tsx', newStr);

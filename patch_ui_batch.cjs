const fs = require('fs');

let fileStr = fs.readFileSync('src/App.tsx', 'utf-8');

const oldHandleCreateClass = `  const handleCreateClass = async (values: any) => {
    try {
      await axiosInstance.post('/structure/class', values);
      message.success('班级创建成功');
      setCreateClassVisible(false);
      classForm.resetFields();
      loadData();
    } catch (e: any) {
      message.error(e.response?.data?.error || '班级创建失败');
    }
  };`;

const newHandleCreateClass = `  const handleCreateClass = async (values: any) => {
    try {
      const res = await axiosInstance.post('/structure/class/batch', values);
      message.success(\`成功创建了 \${res.data.count} 个班级\`);
      setCreateClassVisible(false);
      classForm.resetFields();
      loadData();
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
        } catch (e: any) {
             message.error('删除失败');
        }
      }
    });
  };`;

fileStr = fileStr.replace(oldHandleCreateClass, newHandleCreateClass);

const oldClassTags = `{item.classes.map((cls: any) => (
                      <Tag key={cls.name} color={cls.warningCount > 0 ? "red" : "blue"} className="px-3 py-1.5 text-sm rounded-md border border-gray-100 shadow-sm mb-2 hover:opacity-80 cursor-default transition-opacity">
                        {cls.name} {cls.warningCount > 0 && \` (预警:\${cls.warningCount})\`}
                      </Tag>
                    ))}`;

const newClassTags = `{item.classes.map((cls: any) => (
                      <Tag 
                        key={cls.name} 
                        color={cls.warningCount > 0 ? "red" : "blue"} 
                        className="px-3 py-1.5 text-sm rounded-md border border-gray-100 shadow-sm mb-2 hover:opacity-80 transition-opacity"
                        closable
                        onClose={(e) => { e.preventDefault(); handleDeleteClass(item.grade, cls.name); }}
                      >
                        {cls.name} {cls.warningCount > 0 && \` (预警:\${cls.warningCount})\`}
                      </Tag>
                    ))}`;

fileStr = fileStr.replace(oldClassTags, newClassTags);

const oldClassModal = `{/* Create Class Modal */}
      <Modal open={createClassVisible} onCancel={() => setCreateClassVisible(false)} title="新建班级" footer={null} destroyOnHidden width={400}>
         <Form form={classForm} layout="vertical" onFinish={handleCreateClass}>
           <Form.Item name="grade" label="所属年级" rules={[{required: true}]}>
              <Select placeholder="选择年级">
                 {structure.map((item: any) => (
                    <Option key={item.grade} value={item.grade}>{item.grade}</Option>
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
      </Modal>`;

const newClassModal = `{/* Create Class Modal */}
      <Modal open={createClassVisible} onCancel={() => setCreateClassVisible(false)} title="批量新建班级" footer={null} destroyOnHidden width={400}>
         <Form form={classForm} layout="vertical" onFinish={handleCreateClass}>
           <Form.Item name="grade" label="所属年级" rules={[{required: true}]} extra="说明：年级名称需包含数字，如“23级”或“2023届”。系统将自动提取数字前缀。">
              <Select placeholder="选择年级">
                 {structure.map((item: any) => (
                    <Option key={item.grade} value={item.grade}>{item.grade}</Option>
                 ))}
              </Select>
           </Form.Item>
           <Form.Item name="count" label="新建班级数量" rules={[{required: true}]} extra="例如选择23级，输入16，则自动创建G2301至G2316共16个班。">
              <Input type="number" min={1} max={50} placeholder="如: 16" />
           </Form.Item>
           <Form.Item className="mb-0 text-right mt-6">
              <Button onClick={() => setCreateClassVisible(false)} className="mr-2">取消</Button>
              <Button type="primary" htmlType="submit">批量创建</Button>
           </Form.Item>
         </Form>
      </Modal>`;

fileStr = fileStr.replace(oldClassModal, newClassModal);

// And update the buttons on Top
fileStr = fileStr.replace('<Button icon={<TeamOutlined />} onClick={() => setCreateClassVisible(true)}>新建班级</Button>', 
'<Button icon={<TeamOutlined />} onClick={() => setCreateClassVisible(true)}>批量新建班级</Button>');

fileStr = fileStr.replace('+ 添加班级', '+ 批量新建班级');

fs.writeFileSync('src/App.tsx', fileStr);

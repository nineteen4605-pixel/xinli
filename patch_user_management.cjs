const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// 1. Add handleUserDelete
const handleUserDeleteStr = `  const handleUserDelete = async (id: number) => {
    Modal.confirm({
      title: '确认删除用户?',
      content: '删除后无法恢复，确定操作吗？',
      okText: '确认',
      cancelText: '取消',
      onOk: async () => {
        try {
          await axiosInstance.delete(\`/users/\${id}\`);
          message.success('用户已删除');
          loadUsers();
        } catch (e) {
          message.error('删除失败');
        }
      }
    });
  };`;

if (!code.includes('handleUserDelete')) {
    code = code.replace(/const handleToggleLock = [\s\S]*?loadUsers\(\);\n    \} catch\(\w+\) \{\n      message\.error\('操作失败'\);\n    \}\n  \};/, match => match + "\n\n" + handleUserDeleteStr);
}

// 2. Add handleEditModalOpen and handlers
const handleEditUserStr = `  const [editUserModalVisible, setEditUserModalVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [editForm] = Form.useForm();
  
  const handleEditUserStart = (record: any) => {
      setEditingUser(record);
      setSelectedRole(record.role);
      setSelectedGradeForClass(record.grade);
      editForm.setFieldsValue({
          role: record.role,
          name: record.name,
          username: record.username,
          grade: record.grade,
          class: record.class
      });
      setEditUserModalVisible(true);
  };
  
  const handleEditUserSubmit = async (values: any) => {
      try {
          await axiosInstance.put(\`/users/\${editingUser.id}\`, values);
          message.success('编辑成功');
          setEditUserModalVisible(false);
          loadUsers();
      } catch(e) {
          message.error('编辑失败');
      }
  };`;

if (!code.includes('editUserModalVisible')) {
    code = code.replace(/const \[isCreateModalVisible, setIsCreateModalVisible\] = useState\(false\);/, 
        "const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);\n" + handleEditUserStr);
}

// 3. Update the columns definition
const newColumnsRender = `    { title: '操作', key: 'action', render: (_: any, record: any) => (
      <Space>
        {record.role !== 'admin' && <Button size="small" onClick={() => handleEditUserStart(record)}>编辑权限</Button>}
        <Button size="small" type="dashed" onClick={() => handleResetPassword(record)}>重置密码</Button>
        <Button size="small" danger={!record.isLocked} onClick={() => handleToggleLock(record)}>{record.isLocked ? '解锁' : '锁定'}</Button>
        {record.role !== 'admin' && <Button size="small" danger onClick={() => handleUserDelete(record.id)}>删除</Button>}
      </Space>
    )}`;

code = code.replace(/\{ title: '操作', key: 'action', render: \(_: any, record: any\) => \([\s\S]*?<\/Space>\n    \)\}/, newColumnsRender);

// 4. Require real name for user creation always!
code = code.replace(/<Form\.Item name="name" label=\{selectedRole === 'head_teacher' \? "姓名 \(选填，默认为xx班主任\)" : "姓名"\} rules=\{\[\{required: selectedRole !== 'head_teacher'\}\]\}>/g, 
  '<Form.Item name="name" label="姓名 (真实姓名)" rules={[{required: true}]}>');
  
// Modify handleCreateSubmit to not override real name
code = code.replace(/if \(!values\.name\) values\.name = `\$\{values\.class\}班主任`;/g, '');


// 5. Add Editing Modal UI
const newModalStr = `      <Modal title="编辑用户权限" open={editUserModalVisible} onCancel={() => setEditUserModalVisible(false)} footer={null} forceRender>
        <Form layout="vertical" form={editForm} onFinish={handleEditUserSubmit} onValuesChange={(c, v) => { if (c.role) setSelectedRole(c.role); if (c.grade) setSelectedGradeForClass(c.grade); }}>
             <Form.Item name="name" label="姓名 (真实姓名)" rules={[{required: true}]}><Input/></Form.Item>
             <Form.Item name="role" label="角色权限" rules={[{required: true}]}>
              <Select>
                 <Option value="psychology_teacher">专职心理教师</Option>
                 <Option value="grade_director">年级主任</Option>
                 <Option value="head_teacher">班主任</Option>
              </Select>
           </Form.Item>
           
           {(selectedRole === 'grade_director' || selectedRole === 'head_teacher') && (
               <Form.Item name="grade" label="负责年级" rules={[{required: true}]}>
                 <Select showSearch>
                    {structure.map(g => <Option key={g.grade} value={g.grade}>{g.grade}</Option>)}
                 </Select>
               </Form.Item>
           )}
           
           {selectedRole === 'head_teacher' && (
               <Form.Item name="class" label="负责班级" rules={[{required: true}]}>
                 <Select showSearch>
                    {structure.find(g => g.grade === selectedGradeForClass)?.classes.map((c: any) => <Option key={c.name} value={c.name}>{c.name}</Option>)}
                 </Select>
               </Form.Item>
           )}
           <Form.Item>
              <Button type="primary" htmlType="submit" className="w-full">保存更改</Button>
           </Form.Item>
        </Form>
      </Modal>
  `;

code = code.replace(/<\/div>\n\n      <Modal title="新增系统用户"/, `</div>\n\n${newModalStr}\n\n      <Modal title="新增系统用户"`);

fs.writeFileSync('src/App.tsx', code);

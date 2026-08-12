const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

const deleteGradeStr = `  const handleDeleteGrade = async (grade: string) => {
    Modal.confirm({
      title: '危险操作：删除整个年级',
      content: \`确定要删除 "\${grade}" 及其所有关联的班级结构吗？这不会删除学生档案信息，仅删除系统结构中的预设选项。\`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await axiosInstance.delete(\`/structure/grade?name=\${encodeURIComponent(grade)}\`);
          message.success('年级已删除');
          loadData();
        } catch(e) {
          message.error('删除年级失败');
        }
      }
    });
  };`;

// insert below loadData
code = code.replace(/const handleDeleteClass = async/, deleteGradeStr + "\n  const handleDeleteClass = async");

// add button to the grade card header:
const headerMatch = `<h3 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                             {item.grade}
                          </h3>`;

const replacedHeader = `<h3 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                             {item.grade}
                             {user?.role === 'admin' && (
                                <Button size="small" type="text" danger onClick={(e) => { e.stopPropagation(); handleDeleteGrade(item.grade); }} className="opacity-0 group-hover:opacity-100 transition-opacity">删除</Button>
                             )}
                          </h3>`;

code = code.replace(headerMatch, replacedHeader);


// ---- NEXT: Add Delete Student function inside StudentProfile Component ----

const deleteProfileStr = `  const handleDeleteProfile = () => {
    Modal.confirm({
        title: '危险操作: 彻底删除学生档案',
        content: '删除后无法恢复该学生的所有关联记录，确定执行吗？',
        okText: '确认删除',
        okType: 'danger',
        cancelText: '取消',
        onOk: async () => {
            try {
                await axiosInstance.delete(\`/students/\${student.id}\`);
                message.success('档案已删除');
                window.history.back();
            } catch(e: any) {
                message.error(e.response?.data?.error || '删除失败');
            }
        }
    });
  };`;

code = code.replace(/const handleEditSave = async/, deleteProfileStr + "\n\n  const handleEditSave = async");

const profileButtonsMatch = `<Button onClick={handleExportProfile} className="rounded-full shadow-sm active:scale-95 transition-all font-medium">🖨️ 导出档案</Button>
           </Space>`;

const profileButtonsReplace = `<Button onClick={handleExportProfile} className="rounded-full shadow-sm active:scale-95 transition-all font-medium">🖨️ 导出档案</Button>
              {user?.role === 'admin' && <Button danger onClick={handleDeleteProfile} className="rounded-full shadow-sm active:scale-95 transition-all font-medium">🗑️ 删除档案</Button>}
           </Space>`;

code = code.replace(profileButtonsMatch, profileButtonsReplace);


fs.writeFileSync('src/App.tsx', code);

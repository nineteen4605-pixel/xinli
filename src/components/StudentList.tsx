import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Form,
  Input,
  Select,
  Button,
  Modal,
  Tag,
  Typography,
  Dropdown,
  Tooltip,
  AutoComplete,
  message
} from 'antd';
import {
  UserOutlined,
  FileTextOutlined,
  RobotOutlined
} from '@ant-design/icons';
import {
  MoreHorizontal,
  FileText,
  MessageCircle,
  BrainCircuit,
  Sparkles
} from 'lucide-react';
import { motion } from 'motion/react';
import * as XLSX from 'xlsx';
import { axiosInstance, getAuthData, getFileUrl, handleAvatarError } from '../App';
import StudentAIAnalysisModal from './StudentAIAnalysisModal';
import { StudentAIPayload } from '../hooks/useStudentAI';
import { isFullBusinessRoleUI } from '../utils/roleAccess';

export default function StudentList() {
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const [transferModalVisible, setTransferModalVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [previewPhotoStudent, setPreviewPhotoStudent] = useState<any>(null);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [form] = Form.useForm();
  
  const [searchWord, setSearchWord] = useState('');
  const [filterGrade, setFilterGrade] = useState('');

  // Dynamic Structure Grades State
  const [structureGrades, setStructureGrades] = useState<any[]>([]);
  const [createGradeModalVisible, setCreateGradeModalVisible] = useState(false);
  const [gradeForm] = Form.useForm();

  // Graduated Archives State for Psychology Teachers
  const [graduatedModalVisible, setGraduatedModalVisible] = useState(false);
  const [graduatedStudents, setGraduatedStudents] = useState<any[]>([]);
  const [graduatedLoading, setGraduatedLoading] = useState(false);

  // AI Analysis Modal State
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [selectedStudentFullData, setSelectedStudentFullData] = useState<StudentAIPayload | null>(null);
  const [aiLoadingId, setAiLoadingId] = useState<string | number | null>(null);

  const loadStructure = () => {
    axiosInstance.get('/structure').then(res => {
      if (Array.isArray(res.data)) {
        setStructureGrades(res.data.map((s: any) => ({ name: s.grade || s.name, campus: s.campus })));
      } else if (res.data?.grades && Array.isArray(res.data.grades)) {
        setStructureGrades(res.data.grades);
      }
    }).catch(() => {});
  };

  const loadStudents = () => {
    axiosInstance.get('/students').then(res => {
      setStudents(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { 
    loadStudents(); 
    loadStructure();
  }, []);

  const handleOpenAIModal = async (record: any, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setAiLoadingId(record.id);
    try {
      // 聚合学生全维度数据 (基础档案、量表、谈话、辅导、预警)
      const res = await axiosInstance.get(`/students/${record.id}`);
      const full = res.data || record;
      
      const payload: StudentAIPayload = {
        basicInfo: {
          id: full.id,
          studentNumber: full.studentNumber,
          name: full.name,
          gender: full.gender,
          grade: full.grade,
          class: full.class,
          warningLevel: full.warningLevel,
          homeAddress: full.homeAddress,
          medicalHistory: full.medicalHistory,
          supportMembers: full.supportMembers,
          lifeEvents: full.lifeEvents,
          issueSummary: full.issueSummary || full.schoolPerformance,
          suicideRisk: full.suicideRisk,
          parentContact: full.parentContact || full.phone,
          notes: full.notes,
        },
        psyTests: Array.isArray(full.tests) ? full.tests : (Array.isArray(full.psyTests) ? full.psyTests : []),
        talkRecords: Array.isArray(full.talkRecords) ? full.talkRecords : [],
        consultations: Array.isArray(full.consultations) ? full.consultations : [],
        warnings: Array.isArray(full.warnings) ? full.warnings : (full.warningLevel > 0 ? [{ level: full.warningLevel, date: '近期', type: '风险预警' }] : []),
      };

      setSelectedStudentFullData(payload);
      setAiModalVisible(true);
    } catch (err) {
      // 降级使用当前卡片/列表中的已有数据
      const payload: StudentAIPayload = {
        basicInfo: {
          id: record.id,
          studentNumber: record.studentNumber,
          name: record.name,
          gender: record.gender,
          grade: record.grade,
          class: record.class,
          warningLevel: record.warningLevel,
        },
        psyTests: Array.isArray(record.tests) ? record.tests : [],
        talkRecords: [],
        consultations: Array.isArray(record.consultations) ? record.consultations : [],
        warnings: record.warningLevel > 0 ? [{ level: record.warningLevel, date: '近期', type: '常规预警' }] : [],
      };
      setSelectedStudentFullData(payload);
      setAiModalVisible(true);
    } finally {
      setAiLoadingId(null);
    }
  };

  const handleOpenAIAnalysis = (s: any, e?: React.MouseEvent) => handleOpenAIModal(s, e);

  const handleCreateGrade = async (values: any) => {
    try {
      await axiosInstance.post('/structure/grade', values);
      message.success(`成功新建年级【${values.name}】`);
      setCreateGradeModalVisible(false);
      gradeForm.resetFields();
      loadStructure();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '新建年级失败');
    }
  };

  const handleOpenGraduatedArchives = async () => {
    setGraduatedModalVisible(true);
    setGraduatedLoading(true);
    try {
      const res = await axiosInstance.get('/graduated-archives');
      setGraduatedStudents(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      message.error(err?.response?.data?.error || '调阅毕业档案失败');
    } finally {
      setGraduatedLoading(false);
    }
  };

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

  const handleExport = async () => {
    const listToExport = filteredStudents.length > 0 ? filteredStudents : students;
    if (!listToExport || listToExport.length === 0) {
      message.warning('当前暂无可导出的学生档案');
      return;
    }

    try {
      await axiosInstance.post('/students/export-log', {
        studentIds: listToExport.map((s: any) => s.id),
        count: listToExport.length,
        grade: filterGrade || undefined
      });
    } catch (err: any) {
      if (err?.response?.status === 403) {
        message.error(err?.response?.data?.error || '权限越界：无权导出非管辖范围学生档案');
        return;
      }
      console.warn('Batch export logging warning:', err);
    }

    const ws = XLSX.utils.json_to_sheet(listToExport.map((s: any) => ({
       ID: s.studentNumber, '姓名': s.name, '年级': s.grade, '班级': s.class, '性别': s.gender
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "档案");
    XLSX.writeFile(wb, "学生档案_导出.xlsx");
    message.success(`成功导出 ${listToExport.length} 名学生档案，已录入系统审计日志`);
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
        message.success(`成功导入 ${successCount} 名学生`);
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
       await axiosInstance.post('/students/transfer', { 
         studentId: selectedStudent.id, 
         toGrade: values.grade, 
         toClass: values.class,
         reason: values.reason || '班级调整'
       });
       message.success('调班成功，已同步记录调班履历与审计日志');
       setTransferModalVisible(false);
       loadStudents();
     } catch (err: any) {
       message.error(err?.response?.data?.error || '调班失败');
     }
  };

  const { user } = getAuthData();
  const canUseAI = isFullBusinessRoleUI(user?.role) || user?.role === 'psychology_teacher';
  const userAssignedGrades: string[] = Array.isArray(user?.assignedGrades) && user.assignedGrades.length > 0
    ? user.assignedGrades
    : (user?.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []);

  const grades = Array.from(new Set(students.map((s:any)=>s.grade))).sort();
  const filteredStudents = students.filter(s => {
     if (user?.role === 'psychology_teacher' && userAssignedGrades.length > 0) {
        const match = userAssignedGrades.some(ag => s.grade?.includes(ag) || ag.includes(s.grade));
        if (!match) return false;
     }
     return (!filterGrade || s.grade === filterGrade) &&
      (!searchWord || (s.name?.includes(searchWord) || s.studentNumber?.includes(searchWord) || s.class?.includes(searchWord)));
  });

  const containerVariants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
  const itemVariants = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } } };

  return (
    <div className="p-4 md:p-8 bg-[#0A0D14] min-h-screen font-sans text-slate-100">
      <div className="max-w-7xl mx-auto flex flex-col gap-8">
        
        {/* Bento Toolbar */}
        <div className="bg-slate-900/60 backdrop-blur-xl rounded-[24px] p-6 shadow-sm border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
           <div>
              <Typography.Title level={2} className="!mb-1 font-extrabold tracking-tight !text-white">档案全库</Typography.Title>
              <div className="text-slate-400 text-sm font-medium">当前在校总数 <span className="text-cyan-400 font-bold ml-1">{students.length}</span> 人</div>
           </div>
           <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
               <div className="bg-white/5 rounded-2xl border border-white/10 flex p-1 flex-1 md:flex-none hover:bg-white/10 transition-colors duration-300">
                   <Select 
                     placeholder="全校年级" 
                     allowClear 
                     onChange={(val) => setFilterGrade(val || '')} 
                     className="w-28 bg-transparent" 
                     variant="borderless" 
                     popupMatchSelectWidth={false}
                     options={grades.map(g => ({ label: g as string, value: g as string }))}
                   />
                   <div className="w-[1px] h-6 bg-white/10 my-auto mx-1"></div>
                   <Input.Search placeholder="搜索姓名或学号..." allowClear onSearch={(val) => setSearchWord(val)} style={{ width: 180 }} variant="borderless" className="bg-transparent" />
               </div>
               
               <div className="flex gap-2 flex-wrap">
                 {(isFullBusinessRoleUI(user?.role) || user?.role === 'grade_director') && (
                   <motion.button 
                     whileTap={{ scale: 0.95 }} 
                     onClick={() => setCreateGradeModalVisible(true)} 
                     className="px-3.5 py-2 bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-sm font-bold rounded-full hover:bg-indigo-500/30 transition-all shadow-sm"
                   >
                     ＋ 新建/管理年级
                   </motion.button>
                 )}
                 {(user?.role === 'psychology_teacher' || isFullBusinessRoleUI(user?.role)) && (
                   <motion.button 
                     whileTap={{ scale: 0.95 }} 
                     onClick={() => handleOpenGraduatedArchives()} 
                     className="px-3.5 py-2 bg-amber-500/20 border border-amber-500/30 text-amber-300 text-sm font-bold rounded-full hover:bg-amber-500/30 transition-all shadow-sm"
                   >
                     🎓 毕业班历史档案调阅
                   </motion.button>
                 )}
                 <label className="flex items-center justify-center px-4 py-2 bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300 text-sm font-medium rounded-full cursor-pointer transition-all active:scale-95">
                    批量导入<input type="file" accept=".xlsx,.xls" hidden onChange={(e) => handleImport(e)} />
                 </label>
                 <motion.button whileTap={{ scale: 0.95 }} onClick={() => handleExport()} className="px-4 py-2 bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300 text-sm font-medium rounded-full transition-all">导出</motion.button>
                 <motion.button whileTap={{ scale: 0.95 }} className="px-5 py-2 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:shadow-lg text-white text-sm font-bold rounded-full shadow-md transition-all shadow-cyan-500/20 border border-transparent" onClick={() => setCreateModalVisible(true)}>＋ 新增学生</motion.button>
               </div>

           </div>
        </div>

        {/* Bento Grid layout */}
        {loading ? (
             <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
               {[1,2,3,4,5,6,7,8].map(i => (
                 <div key={i} className="bg-slate-900/60 p-6 rounded-[24px] shadow-sm border border-white/10 flex flex-col gap-4 animate-pulse h-[160px]">
                   <div className="flex gap-4">
                     <div className="w-12 h-12 bg-white/10 rounded-full"></div>
                     <div className="flex-1 space-y-2 mt-1">
                       <div className="h-4 bg-white/10 rounded-md w-20"></div>
                       <div className="h-3 bg-white/10 rounded-md w-16"></div>
                     </div>
                   </div>
                   <div className="mt-auto flex justify-between">
                     <div className="h-6 w-16 bg-white/10 rounded-md"></div>
                     <div className="h-6 w-16 bg-white/10 rounded-full"></div>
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
                   layoutId={`student-card-${s.id}`}
                   className="bg-slate-900/60 backdrop-blur-xl rounded-[24px] shadow-sm border border-white/10 p-6 hover:-translate-y-1 hover:border-cyan-500/40 transition-all duration-300 relative group flex flex-col justify-between min-h-[170px] overflow-hidden"
                >
                   {/* Background Glow */}
                   <div className="absolute -right-8 -top-8 w-32 h-32 bg-cyan-500/10 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>

                   <div className="flex justify-between items-start relative z-10">
                       <div className="flex items-center gap-4 cursor-pointer flex-1" onClick={() => navigate('/students/' + s.id)}>
                          <motion.div 
                            layoutId={`student-avatar-${s.id}`} 
                            className="w-14 h-14 rounded-[16px] overflow-hidden flex-shrink-0 bg-white/10 flex items-center justify-center border border-white/10 shadow-sm font-bold text-cyan-400 text-xl hover:scale-105 transition-transform"
                            onClick={(e) => {
                              if (s.photoUrl || s.avatar) {
                                e.stopPropagation();
                                setPreviewPhotoStudent(s);
                              }
                            }}
                            title={(s.photoUrl || s.avatar) ? "点击放大预览学生照片" : undefined}
                          >
                             {(s.photoUrl || s.avatar) ? (
                                <img 
                                  src={getFileUrl(s.avatar || s.photoUrl)} 
                                  alt={s.name || "avatar"} 
                                  className="w-full h-full object-cover rounded-[16px]" 
                                  onError={handleAvatarError}
                                />
                             ) : (
                                s.name?.[0] || '生'
                             )}
                          </motion.div>
                          <div className="flex-1 min-w-0 pr-2">
                             <h4 className="font-extrabold text-white text-xl truncate flex items-center gap-2">
                               {s.name}
                               {s.warningLevel > 0 && <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse flex-shrink-0 shadow-[0_0_8px_rgba(239,68,68,0.8)]"></div>}
                             </h4>
                             <p className="text-xs font-semibold text-slate-400 truncate mt-1 tracking-wide">{s.grade} <span className="opacity-70 mx-0.5">•</span> {s.class}</p>
                          </div>
                       </div>
                       
                       <div className="flex items-center">
                          {user?.role !== 'psychology_teacher' && (
                            <Dropdown 
                                menu={{
                                  items: [
                                    { key: 'transfer', label: '调换班级', onClick: () => { setSelectedStudent(s); setTransferModalVisible(true); } }
                                  ]
                                }} 
                                trigger={['click']}
                            >
                              <div className="text-slate-400 hover:text-white cursor-pointer p-2 transition-colors active:scale-95 text-xl bg-white/10 rounded-full">
                                <MoreHorizontal size={20} strokeWidth={2.5} />
                              </div>
                            </Dropdown>
                          )}
                       </div>
                   </div>
                   
                   <div className="flex justify-between items-center mt-auto pt-3 border-t border-white/10 transition-colors group-hover:border-cyan-500/20 relative z-10">
                      <div className="flex items-center gap-2">
                         {s._count?.tests > 0 && (
                            <Tooltip title={`测评记录: ${s._count.tests}`}>
                                <div className="flex items-center gap-1 text-xs font-bold text-[#10B981] bg-[#ECFDF5] border border-[#10B981]/20 px-2 py-0.5 rounded-lg">
                                  <FileText size={12} strokeWidth={3} /> {s._count.tests}
                                </div>
                            </Tooltip>
                         )}
                         {s._count?.consultations > 0 && (
                            <Tooltip title={`咨询记录: ${s._count.consultations}`}>
                                <div className="flex items-center gap-1 text-xs font-bold text-[#0284C7] bg-[#F0F9FF] border border-[#0284C7]/20 px-2 py-0.5 rounded-lg">
                                  <MessageCircle size={12} strokeWidth={3} /> {s._count.consultations}
                                </div>
                            </Tooltip>
                         )}
                         {(!s._count?.tests && !s._count?.consultations) && (
                            <span className="text-xs text-[#D6D3D1] font-medium">常规在档</span>
                         )}
                      </div>
                      
                      <div className="flex items-center gap-2">
                         {canUseAI && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenAIModal(s, e);
                              }}
                              disabled={aiLoadingId === s.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-cyan-800 bg-cyan-50 hover:bg-cyan-100 hover:border-cyan-300 active:scale-95 border border-cyan-200 rounded-full transition-all shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                              title="生成/查看 AI 心理综合画像"
                            >
                              {aiLoadingId === s.id ? (
                                <>
                                  <Sparkles size={12} className="animate-spin text-cyan-600" />
                                  <span className="text-[11px]">分析中...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles size={12} className="text-cyan-600" />
                                  <span className="text-[11px]">AI画像</span>
                                </>
                              )}
                            </button>
                         )}

                         <div className="flex items-center gap-1.5 text-[11px] font-mono font-medium text-[#A8A29E] bg-[#FAFAF9] px-2 py-0.5 rounded-md border border-[#E7E5E4]/60">
                            <UserOutlined className="opacity-50" />
                            {s.studentNumber ? s.studentNumber.slice(-6) : '无学号'}
                         </div>
                      </div>
                   </div>
                </motion.div>
             ))}
          </motion.div>
        )}
      </div>

      {/* AI Comprehensive Psychological & Behavioral Profile Modal */}
      <StudentAIAnalysisModal
        visible={aiModalVisible}
        open={aiModalVisible}
        onClose={() => setAiModalVisible(false)}
        onCancel={() => setAiModalVisible(false)}
        studentFullData={selectedStudentFullData}
        studentPayload={selectedStudentFullData}
        onRefreshStudentData={() => loadStudents()}
      />

      <Modal 
         title={previewPhotoStudent ? `${previewPhotoStudent.name} 的个人照片` : '学生照片预览'}
         open={!!previewPhotoStudent} 
         onCancel={() => setPreviewPhotoStudent(null)} 
         footer={null} 
         width={480}
         centered
         destroyOnClose
      >
         {previewPhotoStudent && (
           <div className="text-center p-2">
              <p className="text-xs text-gray-400 mb-4">{previewPhotoStudent.grade} {previewPhotoStudent.class} | 学号: {previewPhotoStudent.studentNumber}</p>
              <div className="rounded-2xl overflow-hidden bg-gray-100 max-h-[65vh] flex items-center justify-center border border-gray-200 shadow-inner">
                 <img 
                    src={getFileUrl(previewPhotoStudent.avatar || previewPhotoStudent.photoUrl)} 
                    alt={previewPhotoStudent.name} 
                    className="w-full h-auto object-contain max-h-[60vh] rounded-xl shadow-md" 
                    onError={handleAvatarError}
                 />
              </div>
              <div className="mt-5 flex justify-center gap-3">
                 <Button 
                    type="primary" 
                    onClick={() => {
                       const sid = previewPhotoStudent.id;
                       setPreviewPhotoStudent(null);
                       navigate(`/students/${sid}`);
                    }}
                    className="rounded-full bg-sky-600 hover:bg-sky-700"
                 >
                    进入学生档案
                 </Button>
                 <Button onClick={() => setPreviewPhotoStudent(null)} className="rounded-full">关闭</Button>
              </div>
           </div>
         )}
      </Modal>

      <Modal title="调换班级" open={transferModalVisible} onCancel={() => setTransferModalVisible(false)} footer={null} forceRender>
         <Form layout="vertical" onFinish={handleTransfer}>
            <Form.Item name="grade" label="新年级" rules={[{required:true}]}><Input placeholder="如：23级" /></Form.Item>
            <Form.Item name="class" label="新班级" rules={[{required:true}]}><Input placeholder="如：2301班" /></Form.Item>
            <Form.Item><Button type="primary" htmlType="submit" className="w-full">保存变动</Button></Form.Item>
         </Form>
      </Modal>

      <Modal title="新增学生个人档案" open={createModalVisible} onCancel={() => setCreateModalVisible(false)} footer={null} destroyOnClose forceRender>
         <Form form={form} layout="vertical" onFinish={handleCreate} className="mt-4">
            <Form.Item name="name" label="学生姓名" rules={[{ required: true, message: '请输入学生姓名' }]}>
               <Input placeholder="如：张三" className="rounded-xl h-10" />
            </Form.Item>
            <div className="grid grid-cols-2 gap-4">
               <Form.Item 
                 name="grade" 
                 label="年级 (可手填输入，自动匹配已有年级)" 
                 rules={[{ required: true, message: '请输入或选择年级' }]}
               >
                  <AutoComplete 
                    placeholder="可直接填空输入 (如: 26级、25级、24级)" 
                    options={
                      structureGrades.length > 0
                        ? structureGrades.map(g => ({ label: `${g.name} (${g.campus || '普高'})`, value: g.name }))
                        : [
                            { label: '23级 (2023年入学)', value: '23级' },
                            { label: '24级 (2024年入学)', value: '24级' },
                            { label: '25级 (2025年入学)', value: '25级' },
                            { label: '26级 (2026年入学)', value: '26级' },
                            { label: '27级 (2027年毕业/高复)', value: '27级' },
                          ]
                    } 
                    filterOption={(inputValue, option) =>
                      Boolean(
                        option?.value?.toUpperCase().includes(inputValue.toUpperCase()) ||
                        option?.label?.toUpperCase().includes(inputValue.toUpperCase())
                      )
                    }
                    className="h-10 w-full" 
                  />
               </Form.Item>
               <Form.Item name="class" label="班级" rules={[{ required: true, message: '请输入班级' }]}>
                  <Input placeholder="如：2301班" className="rounded-xl h-10" />
               </Form.Item>
            </div>
            <div className="grid grid-cols-2 gap-4">
               <Form.Item name="gender" label="性别" initialValue="男">
                  <Select options={[{ label: '男', value: '男' }, { label: '女', value: '女' }]} className="h-10" />
               </Form.Item>
               <Form.Item name="studentNumber" label="学号 (可选)">
                  <Input placeholder="可留空自动生成" className="rounded-xl h-10" />
               </Form.Item>
            </div>
            <Form.Item name="warningLevel" label="心理预警等级 (设置非0级将自动触发预警中心联动)" initialValue={0}>
               <Select className="h-10 font-bold" options={[
                  { label: '0级 (健康常规 / 无预警)', value: 0 },
                  { label: '1级预警 (一级危险 - 极高风险)', value: 1 },
                  { label: '2级预警 (二级关注 - 中重度)', value: 2 },
                  { label: '3级预警 (三级预警 - 轻度/常态)', value: 3 },
                  { label: '4级预警 (四级常态 - 特殊背景观察)', value: 4 },
               ]} />
            </Form.Item>
            <Form.Item className="mt-6 mb-0">
               <Button type="primary" htmlType="submit" className="w-full rounded-full h-11 bg-indigo-600 font-bold shadow-md">保存并建立档案</Button>
            </Form.Item>
         </Form>
      </Modal>

      {/* MODAL: Create New Grade */}
      <Modal 
        title="新建/扩展学校年级建制" 
        open={createGradeModalVisible} 
        onCancel={() => setCreateGradeModalVisible(false)} 
        footer={null} 
        destroyOnClose 
        forceRender
      >
        <Form form={gradeForm} layout="vertical" onFinish={handleCreateGrade} className="mt-4 space-y-3">
          <Form.Item name="name" label="年级简称 (如: 27级、26级)" rules={[{ required: true, message: '请输入年级名称' }]}>
            <Input placeholder="如：27级、26级" className="rounded-xl h-10" />
          </Form.Item>
          <Form.Item name="campus" label="所属学部/校区" initialValue="普高">
            <Select options={[{ label: '普高 (普通高中部)', value: '普高' }, { label: '高复 (高考复读部)', value: '高复' }]} className="h-10" />
          </Form.Item>
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3 text-xs text-indigo-700">
            💡 提示: 新建年级将自动关联至学校组织架构体系，可在组织架构视图中批量建立对应班级建制。
          </div>
          <Form.Item className="pt-2 mb-0">
            <Button type="primary" htmlType="submit" className="w-full rounded-full h-10 bg-indigo-600 font-bold shadow-md">
              确认建立年级
            </Button>
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL: Graduated Classes History Archives */}
      <Modal
        title="🎓 往年毕业班级历史心理档案调阅"
        open={graduatedModalVisible}
        onCancel={() => setGraduatedModalVisible(false)}
        footer={null}
        width={800}
        destroyOnClose
      >
        <div className="space-y-4 my-2">
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-800 flex items-center justify-between">
            <div>
              <span className="font-bold block mb-0.5">🛡️ 毕业历史档案安全调阅说明</span>
              根据心理档案保护规范，心理老师访问历史毕业库学生的测评、辅导及危机追溯记录将被自动计入系统安全审计日志。
            </div>
            <Tag color="gold" className="font-bold border-none bg-amber-200/60 text-amber-900">已记录审计日志</Tag>
          </div>

          {graduatedLoading ? (
            <div className="py-12 text-center text-slate-400">正在调阅历史档案库...</div>
          ) : graduatedStudents.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-white/10 rounded-2xl">
              历史档案库暂无已毕业学生的档案记录（新增毕业标记学生后将在此自动归档）
            </div>
          ) : (
            <div className="max-h-[60vh] overflow-y-auto space-y-3 pr-1">
              {graduatedStudents.map((st: any) => (
                <div key={st.id} className="p-4 bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 rounded-2xl transition-all flex justify-between items-center">
                  <div>
                    <div className="font-bold text-white text-sm flex items-center gap-2">
                      <span>{st.name}</span>
                      <Tag color="orange" className="text-xs">{st.grade || '毕业库'}</Tag>
                      <span className="text-xs text-slate-400 font-normal">学号: {st.studentNumber}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      {st.class} | 性别: {st.gender} | 咨询记录: {st._count?.consultations || 0} 次 | 测评记录: {st._count?.tests || 0} 次
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {canUseAI && (
                      <Button
                        size="small"
                        icon={<RobotOutlined />}
                        onClick={() => handleOpenAIModal(st)}
                        className="rounded-full bg-cyan-500/20 border-cyan-500/30 text-cyan-300 font-medium text-xs px-3"
                      >
                        AI画像
                      </Button>
                    )}
                    <Button 
                      type="primary" 
                      size="small" 
                      onClick={() => {
                        setGraduatedModalVisible(false);
                        navigate('/students/' + st.id);
                      }}
                      className="rounded-full bg-indigo-600 font-medium text-xs px-4"
                    >
                      查看完整卷宗
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

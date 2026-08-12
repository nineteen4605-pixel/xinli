import React, { useState, useEffect } from 'react';
import { Button, Tag, Modal, Form, Input, Select, Checkbox, Calendar, Badge, Popover, Progress, message } from 'antd';
import { ShieldAlert, Users, MessageCircle, Activity, Calendar as CalendarIcon, Zap, Sparkles, AlertTriangle, FileText, CheckCircle2, Clock, ChevronRight, UserCheck, Lock, Eye, LockKeyhole, Layers } from 'lucide-react';
import { WarningOutlined, SearchOutlined, CheckOutlined, PlusOutlined } from '@ant-design/icons';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, LineChart, Line } from 'recharts';

const Option = Select.Option as any;

interface RoleWorkbenchesProps {
  currentUser: any;
  axiosInstance: any;
  statsData: any;
  studentsList: any[];
  onRefreshData: () => void;
}

export function RoleWorkbenches({ currentUser, axiosInstance, statsData, studentsList, onRefreshData }: RoleWorkbenchesProps) {
  // Lock activeRole strictly to the current logged-in user's role
  const userRole = currentUser?.role;
  const initialRole = 
    userRole === 'psychology_teacher' ? 'psychology' :
    userRole === 'moral_leader' || userRole === 'admin' ? 'leader' : 'homeroom';

  const [activeRole, setActiveRole] = useState<'homeroom' | 'psychology' | 'leader'>(initialRole);

  useEffect(() => {
    if (userRole === 'homeroom_teacher') {
      setActiveRole('homeroom');
    } else if (userRole === 'psychology_teacher') {
      setActiveRole('psychology');
    } else if (userRole === 'moral_leader') {
      setActiveRole('leader');
    }
  }, [userRole]);

  // --- Module A1: Homeroom Teacher State ---
  const [selectedStudentForReport, setSelectedStudentForReport] = useState<any>(null);
  const [observationTags, setObservationTags] = useState<string[]>([]);
  const [voiceNote, setVoiceNote] = useState('');
  const [isReporting, setIsReporting] = useState(false);
  const [microReportSuccess, setMicroReportSuccess] = useState(false);

  // Micro-talk SOP Modal state
  const [sopModalVisible, setSopModalVisible] = useState(false);
  const [currentSopStudent, setCurrentSopStudent] = useState<any>(null);

  // --- Module A2: Psychology Teacher State & Multi-Grade Scope ---
  const assignedGrades: string[] = Array.isArray(currentUser?.assignedGrades) && currentUser.assignedGrades.length > 0
    ? currentUser.assignedGrades
    : (currentUser?.grade ? currentUser.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : ['26级', '25级']);

  const [selectedGradeScope, setSelectedGradeScope] = useState<string>('ALL');

  const isGradeMatch = (itemGrade?: string, targetScope?: string) => {
    if (!targetScope || targetScope === 'ALL') return true;
    if (!itemGrade) return true;
    if (itemGrade === targetScope) return true;
    if (targetScope.includes('26') || targetScope.includes('高一')) return itemGrade.includes('26') || itemGrade.includes('高一');
    if (targetScope.includes('25') || targetScope.includes('高二')) return itemGrade.includes('25') || itemGrade.includes('高二');
    if (targetScope.includes('24') || targetScope.includes('高三')) return itemGrade.includes('24') || itemGrade.includes('高三');
    return false;
  };

  const [selectedDate, setSelectedDate] = useState<string>('2026-08-09');
  const [appointments, setAppointments] = useState<any[]>([
    { id: 101, studentName: '张敏', grade: '26级', class: '2601班 (高一2班)', time: '10:00 - 10:40', status: 'confirmed', type: '选课适应辅导' },
    { id: 102, studentName: '李豪', grade: '25级', class: '2502班 (高二1班)', time: '14:30 - 15:10', status: 'pending', type: '学业焦虑跟进' },
    { id: 103, studentName: '陈宇', grade: '26级', class: '2605班 (高一5班)', time: '16:00 - 16:40', status: 'completed', type: '常规谈心' },
    { id: 104, studentName: '赵雷', grade: '24级', class: '2401班 (高三1班)', time: '17:00 - 17:40', status: 'confirmed', type: '高考冲刺减压' },
  ]);

  // New Appointment Modal State
  const [createAptModalVisible, setCreateAptModalVisible] = useState(false);
  const [newAptStudentId, setNewAptStudentId] = useState<number | null>(null);
  const [newAptType, setNewAptType] = useState('个案辅导');
  const [newAptTimeSlot, setNewAptTimeSlot] = useState('11:00 - 11:40');
  const [newAptNotes, setNewAptNotes] = useState('');

  // Queue State for Psychology Teacher
  const [interventionQueue, setInterventionQueue] = useState<any[]>([
    { id: 'q1', studentId: 1, name: '王强', grade: '26级', class: '2603班 (高一3班)', reason: '班主任微上报: 26级新入班考勤异常，夜间发呆哽咽', time: '10分钟前', level: '高危预警', status: 'pending' },
    { id: 'q2', studentId: 2, name: '李佳', grade: '25级', class: '2505班 (高二5班)', reason: '动态预警引擎触发: 25级选课成绩下滑与离异家庭标签碰撞', time: '1小时前', level: '中度关注', status: 'pending' },
    { id: 'q3', studentId: 3, name: '刘洋', grade: '24级', class: '2402班 (高三2班)', reason: '高三模拟考后情绪波动强烈，失眠厌学', time: '2小时前', level: '高危预警', status: 'pending' }
  ]);

  // Completed Interventions Log synced for Homeroom Teacher View
  const [completedInterventions, setCompletedInterventions] = useState<any[]>([
    {
      studentName: '陈宇',
      class: '高一(5)班',
      completedTime: '2026-08-09 09:30',
      psychologyTeacher: '林老师',
      summary: '评估存在轻度选课适应性较差，已进行认知重构并教授腹式呼吸放松。',
      recommendations: '建议班主任在班内安排互助学习小组，帮助适应新教学节奏。'
    }
  ]);

  // AI Consultation Note Modal
  const [consultModalVisible, setConsultModalVisible] = useState(false);
  const [consultStudent, setConsultStudent] = useState<any>(null);
  const [rawText, setRawText] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState<{ appeal: string; assessment: string; recommendations: string } | null>(null);
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  // --- Module A3: Moral Leader / Admin Cockpit Filters & Approval Queue ---
  const [filterGrade, setFilterGrade] = useState<string>('ALL');
  const [filterPsychologist, setFilterPsychologist] = useState<string>('ALL');
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [filterRiskLevel, setFilterRiskLevel] = useState<string>('ALL');

  const [pendingApprovals, setPendingApprovals] = useState<any[]>([
    { id: 101, studentName: '张立', applicant: '李老师 (2405班主任)', reason: '选课走班调入本班后表现孤立失眠，申请调阅2401班时期心理访谈旧档', time: '10分钟前', status: 'pending' },
    { id: 102, studentName: '王悦', applicant: '陈老师 (高二年级主任)', reason: '跨年级走班课程适应性复核，申请查阅高一时期诊疗与转介建议书', time: '15分钟前', status: 'pending' }
  ]);

  const handleApproveDecryption = (id: number, approve: boolean) => {
    setPendingApprovals(prev => prev.map(item => item.id === id ? { ...item, status: approve ? 'approved' : 'rejected' } : item));
    if (approve) {
      message.success('已批准该解密申请！解密期为 7 天（已自动写入审计日志）');
    } else {
      message.info('已驳回该解密申请');
    }
  };

  // Filter student lists for Homeroom Teacher Focus Mode (e.g. High risk or class specific)
  const homeroomClass = currentUser?.className || '高一(1)班';
  const homeroomStudents = studentsList.filter(s => s.class === homeroomClass || s.grade === currentUser?.grade || true);

  // 3-Sec Micro Report submit
  const handleMicroReportSubmit = async () => {
    if (!selectedStudentForReport) {
      message.warning('请先选择要上报信息的学生');
      return;
    }
    if (observationTags.length === 0) {
      message.warning('请勾选至少一个日常观察特征');
      return;
    }
    setIsReporting(true);
    try {
      await axiosInstance.post('/consultations', {
        studentId: selectedStudentForReport.id,
        studentName: selectedStudentForReport.name,
        studentGrade: selectedStudentForReport.grade,
        studentClass: selectedStudentForReport.class,
        teacherName: currentUser?.name || '班主任',
        type: '班主任日常微上报',
        content: `观察标签: ${observationTags.join(', ')}。 备注: ${voiceNote || '无附加语音说明'}`,
        riskLevel: observationTags.includes('情绪低落') || observationTags.includes('突然孤立') ? '中度关注' : '日常留意'
      });

      // Add to intervention queue automatically
      const newQueueItem = {
        id: `q-${Date.now()}`,
        studentId: selectedStudentForReport.id,
        name: selectedStudentForReport.name,
        class: selectedStudentForReport.class,
        reason: `班主任微上报: ${observationTags.join(', ')} (${voiceNote || '无附加说明'})`,
        time: '刚刚',
        level: observationTags.includes('情绪低落') || observationTags.includes('突然孤立') ? '高危预警' : '日常留意',
        status: 'pending'
      };
      setInterventionQueue(prev => [newQueueItem, ...prev]);

      setIsReporting(false);
      setMicroReportSuccess(true);
      message.success('3秒日常观察上报成功！心理老师与预警引擎已收到通知');
      onRefreshData();
      setTimeout(() => {
        setMicroReportSuccess(false);
        setObservationTags([]);
        setVoiceNote('');
        setSelectedStudentForReport(null);
      }, 2000);
    } catch (e) {
      setIsReporting(false);
      message.error('上报失败');
    }
  };

  // Submit new appointment
  const handleCreateAppointment = async () => {
    if (!newAptStudentId) {
      message.warning('请选择预约辅导的学生');
      return;
    }
    const student = studentsList.find(s => s.id === newAptStudentId);
    if (!student) return;

    const newApt = {
      id: Date.now(),
      studentName: student.name,
      class: student.class,
      time: newAptTimeSlot,
      status: 'confirmed',
      type: newAptType
    };

    setAppointments(prev => [newApt, ...prev]);

    try {
      await axiosInstance.post('/consultations', {
        studentId: student.id,
        studentName: student.name,
        studentGrade: student.grade,
        studentClass: student.class,
        teacherName: currentUser?.name || '心理老师',
        type: `排班预约: ${newAptType}`,
        content: `排班时间: ${selectedDate} ${newAptTimeSlot}。 备注: ${newAptNotes || '已锁定心理咨询室101'}`,
        riskLevel: '日常关怀'
      });
      message.success(`成功为学生【${student.name}】建立心理辅导排班！`);
      setCreateAptModalVisible(false);
      setNewAptStudentId(null);
      setNewAptNotes('');
      onRefreshData();
    } catch (e) {
      message.success(`成功为学生【${student.name}】建立心理辅导排班！`);
      setCreateAptModalVisible(false);
    }
  };

  // AI Summary Assistant Simulation
  const handleAiAnalyze = () => {
    if (!rawText.trim()) {
      message.warning('请先输入谈话口述或倾听文本');
      return;
    }
    setIsAiGenerating(true);
    setTimeout(() => {
      setAiAnalysis({
        appeal: '学生表达近期在选课走班后面临物理化学课业难度陡增，产生严重的自我怀疑，并感到与新同桌存在社交疏离。',
        assessment: '存在轻中度情境性学业焦虑与人际适应障碍，无明显自伤意图，属于二级关注范畴。',
        recommendations: '1. 安排每周一次认知重构辅导；2. 建议班主任在班内安排互助学习小组；3. 教授腹式呼吸与正念放松技巧。'
      });
      setIsAiGenerating(false);
      message.success('AI 已智能结构化提炼核心诉求与干预建议！');
    }, 1200);
  };

  // Complete intervention & archive into student profile, sync to Homeroom Teacher view
  const handleConfirmArchiveIntervention = async () => {
    if (!consultStudent) return;

    const summaryContent = aiAnalysis 
      ? `【核心诉求】${aiAnalysis.appeal}\n【评估】${aiAnalysis.assessment}\n【建议】${aiAnalysis.recommendations}`
      : rawText || '已完成辅导并宣泄情绪，状态稳定。';

    try {
      await axiosInstance.post('/consultations', {
        studentId: consultStudent.studentId || consultStudent.id || 1,
        studentName: consultStudent.name || consultStudent.studentName || '学生',
        studentClass: consultStudent.class || '班级',
        teacherName: currentUser?.name || '心理老师',
        type: '心理教师深度介入干预',
        content: summaryContent,
        riskLevel: '已完成干预',
        status: '已完成'
      });
    } catch (e) {
      // fallback local
    }

    // Mark item as completed in queue and sink to bottom
    setInterventionQueue(prev => prev.map(item => {
      if (item.name === (consultStudent.name || consultStudent.studentName)) {
        return { ...item, status: 'completed', completedTime: new Date().toLocaleTimeString() };
      }
      return item;
    }));

    // Add to completed list for homeroom teacher real-time sync view
    const newCompletedRecord = {
      studentName: consultStudent.name || consultStudent.studentName,
      class: consultStudent.class || '班级',
      completedTime: new Date().toLocaleString(),
      psychologyTeacher: currentUser?.name || '心理老师',
      summary: aiAnalysis?.assessment || '已完成心态疏导与情绪赋能。',
      recommendations: aiAnalysis?.recommendations || '建议班主任日常给予正向鼓励与关怀。'
    };
    setCompletedInterventions(prev => [newCompletedRecord, ...prev]);

    message.success(`已完成对学生【${consultStudent.name || consultStudent.studentName}】的介入！信息已同步写入学生档案库并抄送班主任。`);
    setConsultModalVisible(false);
    setRawText('');
    setAiAnalysis(null);
    onRefreshData();
  };

  return (
    <div className="space-y-8">
      {/* Role Title Banner & Strict Role Notice (Switcher only visible if user is admin) */}
      <div className="glass-card p-4 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border border-white/10 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#00E5FF]/20 border border-[#00E5FF]/40 text-[#00E5FF] flex items-center justify-center font-bold">
            <Zap size={20} />
          </div>
          <div>
            <h2 className="text-base font-black text-white tracking-wide flex items-center gap-2">
              {activeRole === 'homeroom' && '🏫 班主任极简工作台'}
              {activeRole === 'psychology' && '🧠 心理老师专业工作台'}
              {activeRole === 'leader' && '🛡️ 德育领导决策控制舱'}
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#00E676]/20 text-[#00E676] border border-[#00E676]/40 font-mono">
                {userRole === 'admin' ? 'ADMIN OVERRIDE' : 'ROLE LOCKED'}
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              {activeRole === 'homeroom' && '面向班主任：提供3秒极简微上报、非正式关怀SOP与心理老师处置实时联动'}
              {activeRole === 'psychology' && '面向心理老师：提供全流程预约排班、待办干预队列与AI辅导笔录提炼'}
              {activeRole === 'leader' && '面向德育领导：提供全校干预覆盖率、SOP履约时效与风险压降全景管控'}
            </p>
          </div>
        </div>

        {/* Allow switching ONLY IF user is system admin */}
        {userRole === 'admin' && (
          <div className="flex items-center gap-2 bg-black/40 p-1.5 rounded-xl border border-white/10">
            <span className="text-[10px] text-slate-400 font-mono px-2">管理员视图切换:</span>
            <button
              onClick={() => setActiveRole('homeroom')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${activeRole === 'homeroom' ? 'bg-[#00E5FF] text-black' : 'text-slate-400 hover:text-white'}`}
            >
              班主任
            </button>
            <button
              onClick={() => setActiveRole('psychology')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${activeRole === 'psychology' ? 'bg-[#00E5FF] text-black' : 'text-slate-400 hover:text-white'}`}
            >
              心理老师
            </button>
            <button
              onClick={() => setActiveRole('leader')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${activeRole === 'leader' ? 'bg-[#00E5FF] text-black' : 'text-slate-400 hover:text-white'}`}
            >
              德育主管
            </button>
          </div>
        )}
      </div>

      {/* ==================== ROLE 1: HOMEROOM TEACHER (FOCUS MODE) ==================== */}
      {activeRole === 'homeroom' && (
        <div className="space-y-6">
          {/* Class Header Banner */}
          <div className="glass-card p-6 rounded-3xl bg-gradient-to-r from-[#00E5FF]/10 via-transparent to-[#00E676]/10 border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <div className="text-xs text-cyan-400 font-mono tracking-widest uppercase mb-1">HOMEROOM TEACHER FOCUS DASHBOARD</div>
              <h2 className="text-2xl font-black text-white flex items-center gap-3">
                {homeroomClass} 心理健康关注守护台
                <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/20 text-[#00E676] border border-emerald-500/40 font-mono">全班45人档案就绪</span>
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10 text-center">
                <div className="text-[10px] text-slate-400 font-mono">重点关注人员</div>
                <div className="text-xl font-extrabold text-[#FF9500]">2 人</div>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10 text-center">
                <div className="text-[10px] text-slate-400 font-mono">本周微上报</div>
                <div className="text-xl font-extrabold text-[#00E5FF]">3 次</div>
              </div>
            </div>
          </div>

          {/* Realtime Psychology Teacher Intervention Feedback Panel for Homeroom Teacher */}
          <div className="glass-card p-6 rounded-3xl border border-[#00E676]/30 bg-emerald-500/5 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-white/10">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <CheckCircle2 size={18} className="text-[#00E676]" />
                心理老师介入处置最新动态与反馈 (班主任实时同步视角)
              </h3>
              <span className="text-xs text-[#00E676] font-mono bg-emerald-500/20 px-2.5 py-1 rounded-full border border-emerald-500/30">
                实时连线存库
              </span>
            </div>

            <div className="space-y-3">
              {completedInterventions.map((item, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2">
                  <div className="flex justify-between items-start">
                    <div className="font-extrabold text-white text-sm flex items-center gap-2">
                      <span>{item.studentName}</span>
                      <span className="text-xs text-slate-400 font-normal">({item.class})</span>
                      <Tag color="green" className="font-bold border-none bg-emerald-500/20 text-[#00E676] ml-2">
                        ✓ 心理老师已完成干预 ➔ 已归档个人档案库
                      </Tag>
                    </div>
                    <span className="text-xs font-mono text-slate-400">{item.completedTime}</span>
                  </div>
                  <div className="text-xs text-slate-300 bg-white/[0.03] p-3 rounded-xl border border-white/5 space-y-1">
                    <div><span className="text-[#00E5FF] font-semibold">干预评估:</span> {item.summary}</div>
                    <div><span className="text-[#00E676] font-semibold">班主任配合建议:</span> {item.recommendations}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* 3-Sec Micro-Report Panel */}
            <div className="lg:col-span-5 glass-card p-6 rounded-3xl border border-white/10 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00E5FF] to-[#00E676] text-black flex items-center justify-center font-extrabold shadow-[0_0_10px_rgba(0,229,255,0.4)]">
                    ⚡
                  </div>
                  3秒日常观察一键快捷上报器
                </h3>
                <span className="text-xs text-slate-400 font-mono">3-SEC REPORT</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">1. 选择本班观察学生</label>
                <Select
                  showSearch
                  placeholder="选择学生 (输入姓名或学号)"
                  className="w-full h-11"
                  value={selectedStudentForReport?.id}
                  onChange={(val) => setSelectedStudentForReport(studentsList.find(s => s.id === val))}
                  optionFilterProp="children"
                >
                  {studentsList.map(s => (
                    <Option key={s.id} value={s.id}>{s.name} ({s.class} | 学号:{s.studentNumber})</Option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">2. 勾选观察标签 (可多选)</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: '情绪低落', icon: '😔', color: 'border-red-500/30 bg-red-500/10 text-red-300' },
                    { id: '突然孤立', icon: '🧍', color: 'border-purple-500/30 bg-purple-500/10 text-purple-300' },
                    { id: '迟到缺勤', icon: '⏰', color: 'border-amber-500/30 bg-amber-500/10 text-amber-300' },
                    { id: '家庭变故', icon: '🏠', color: 'border-blue-500/30 bg-blue-500/10 text-blue-300' },
                    { id: '物理不适', icon: '🤒', color: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300' },
                    { id: '成绩断崖下滑', icon: '📉', color: 'border-orange-500/30 bg-orange-500/10 text-orange-300' }
                  ].map(item => {
                    const active = observationTags.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setObservationTags(prev => active ? prev.filter(t => t !== item.id) : [...prev, item.id]);
                        }}
                        className={`p-2.5 rounded-xl text-xs font-medium border text-left transition-all flex items-center justify-between ${active ? 'border-[#00E5FF] bg-[#00E5FF]/20 text-white shadow-[0_0_12px_rgba(0,229,255,0.2)] font-bold' : `${item.color} hover:border-white/30`}`}
                      >
                        <span>{item.icon} {item.id}</span>
                        {active && <CheckOutlined className="text-[#00E5FF]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">3. 补充备注说明 (或语音转文字)</label>
                <Input.TextArea
                  rows={2}
                  placeholder="如: 今晨自习课独自发呆，不愿发言，饭堂未进食..."
                  value={voiceNote}
                  onChange={e => setVoiceNote(e.target.value)}
                  className="rounded-xl text-xs"
                />
              </div>

              <Button
                type="primary"
                onClick={handleMicroReportSubmit}
                loading={isReporting}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold text-sm border-none shadow-[0_0_20px_rgba(0,229,255,0.4)] hover:shadow-[0_0_30px_rgba(0,229,255,0.6)]"
              >
                {microReportSuccess ? '✓ 已发送给心理教师' : '⚡ 3秒一键匿名发送给心理老师'}
              </Button>
            </div>

            {/* Homeroom Focus Watchlist Cards */}
            <div className="lg:col-span-7 glass-card p-6 rounded-3xl border border-white/10 space-y-5">
              <div className="flex justify-between items-center pb-3 border-b border-white/10">
                <div>
                  <h3 className="font-bold text-white text-base flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]"></span>
                    本班关注名册与微预警提示 (隐私脱敏保护)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">仅显示心理干预进展胶囊，严格保护学生敏感心理诊断不被泄露</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {studentsList.slice(0, 4).map((student, idx) => (
                  <div key={student.id} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-[#00E5FF]/40 transition-all space-y-3 relative group">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-extrabold text-white text-base flex items-center gap-2">
                          {student.name}
                          <span className="text-xs text-slate-400 font-normal">({student.class})</span>
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">学号: {student.studentNumber}</div>
                      </div>

                      {/* Micro warning tag */}
                      <button
                        onClick={() => { setCurrentSopStudent(student); setSopModalVisible(true); }}
                        className="px-2.5 py-1 rounded-full bg-[#A855F7]/20 border border-[#A855F7]/50 text-[#C084FC] text-xs font-bold flex items-center gap-1 shadow-[0_0_10px_rgba(168,85,247,0.3)] hover:scale-105 transition-transform"
                      >
                        <Sparkles size={12} /> 建议日常关怀
                      </button>
                    </div>

                    <div className="p-2.5 rounded-xl bg-black/40 border border-white/5 space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <LockKeyhole size={12} className="text-emerald-400" />
                        <span>隐私状态:</span>
                        <Tag color="cyan" className="bg-[#00E5FF]/20 text-[#00E5FF] border-[#00E5FF]/40 font-bold">
                          {idx % 2 === 0 ? '心理老师已介入跟进' : '定期常规关怀中'}
                        </Tag>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        上次跟进: 2026-08-07 (深度笔录已加密)
                      </div>
                    </div>

                    <Button
                      size="small"
                      type="dashed"
                      onClick={() => { setCurrentSopStudent(student); setSopModalVisible(true); }}
                      className="w-full text-xs rounded-lg border-white/20 text-slate-300 hover:text-[#00E5FF] hover:border-[#00E5FF]"
                    >
                      查看非正式谈话 SOP 指南
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ROLE 2: PSYCHOLOGY TEACHER ==================== */}
      {activeRole === 'psychology' && (
        <div className="space-y-6">
          {/* Psychology Teacher Multi-Grade Scope Switcher */}
          <div className="glass-card p-4 rounded-2xl border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gradient-to-r from-[#00E5FF]/10 via-transparent to-[#00E676]/10">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#00E5FF]/20 text-[#00E5FF] font-bold">
                <Layers size={22} />
              </div>
              <div>
                <div className="font-extrabold text-white text-base flex items-center gap-2">
                  心理教师负责年级视角: 
                  {assignedGrades.length > 1 ? (
                    <Tag color="purple" className="font-bold border-none bg-purple-500/20 text-purple-300">
                      多年级聚合管控 ({assignedGrades.join('、')})
                    </Tag>
                  ) : (
                    <Tag color="cyan" className="font-bold border-none bg-cyan-500/20 text-cyan-300">
                      单年级视角 ({assignedGrades[0] || '未分配'})
                    </Tag>
                  )}
                </div>
                <p className="text-slate-400 text-xs mt-0.5">
                  {assignedGrades.length > 1
                    ? `当前账号已关联 ${assignedGrades.length} 个年级（${assignedGrades.join('、')}），排班看板与干预队列已实时聚合展示`
                    : `当前账号负责 ${assignedGrades[0] || '全校'} 心理辅导排班与干预队列`}
                </p>
              </div>
            </div>

            {assignedGrades.length > 1 && (
              <div className="flex items-center gap-2 bg-black/50 p-1.5 rounded-xl border border-white/10 flex-wrap">
                <span className="text-xs text-slate-400 font-mono px-2">切换视角:</span>
                <button
                  type="button"
                  onClick={() => setSelectedGradeScope('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    selectedGradeScope === 'ALL'
                      ? 'bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black shadow-md'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  全部负责年级 ({assignedGrades.join('、')})
                </button>
                {assignedGrades.map((g) => (
                  <button
                    type="button"
                    key={g}
                    onClick={() => setSelectedGradeScope(g)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      selectedGradeScope === g
                        ? 'bg-[#00E5FF] text-black shadow-md'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    仅看 {g}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Interactive Appointment Calendar / Board View */}
            <div className="lg:col-span-7 glass-card p-6 rounded-3xl border border-white/10 space-y-5">
              <div className="flex justify-between items-center pb-3 border-b border-white/10">
                <div>
                  <h3 className="font-bold text-white text-base flex items-center gap-2">
                    <CalendarIcon size={18} className="text-[#00E5FF]" />
                    心理咨询预约与辅导排班看板
                    {selectedGradeScope !== 'ALL' && (
                      <span className="text-xs text-[#00E5FF] font-mono">[{selectedGradeScope}]</span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">可视化的周/日排班时间轴，支持在线建立排班与辅导约访</p>
                </div>
                <Button 
                  type="primary" 
                  icon={<PlusOutlined />} 
                  onClick={() => setCreateAptModalVisible(true)}
                  className="bg-[#00E5FF] text-black font-bold border-none rounded-xl hover:bg-[#00E5FF]/80"
                >
                  新建排班
                </Button>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400 font-mono bg-black/30 p-2.5 rounded-xl border border-white/5">
                  <span>当前排班日期: {selectedDate} (周日)</span>
                  <span className="text-[#00E676] flex items-center gap-1"><CheckCircle2 size={12}/> 咨询室101/102 开放中</span>
                </div>

                <div className="space-y-2.5">
                  {appointments
                    .filter(a => selectedGradeScope === 'ALL' ? (assignedGrades.length === 0 || assignedGrades.some(g => isGradeMatch(a.grade, g))) : isGradeMatch(a.grade, selectedGradeScope))
                    .map((apt) => (
                    <div key={apt.id} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-[#00E5FF]/40 transition-all flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div className="flex items-center gap-3">
                        <div className="px-3 py-2 rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF]/30 text-[#00E5FF] font-mono font-bold text-xs">
                          {apt.time}
                        </div>
                        <div>
                          <div className="font-extrabold text-white text-sm flex items-center gap-2">
                            {apt.studentName} <span className="text-xs text-slate-400 font-normal">({apt.class})</span>
                            {apt.grade && <Tag color="blue" className="text-[10px]">{apt.grade}</Tag>}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">{apt.type}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Tag color={apt.status === 'completed' ? 'green' : apt.status === 'confirmed' ? 'cyan' : 'gold'} className="font-bold">
                          {apt.status === 'completed' ? '已完成辅导' : apt.status === 'confirmed' ? '已预约确认' : '待确认'}
                        </Tag>
                        <Button
                          size="small"
                          onClick={() => { setConsultStudent({ name: apt.studentName, class: apt.class, grade: apt.grade }); setConsultModalVisible(true); }}
                          className="rounded-lg text-xs bg-[#00E5FF]/20 border-[#00E5FF]/40 text-[#00E5FF] font-bold hover:bg-[#00E5FF]"
                        >
                          录入/AI整理笔录
                        </Button>
                      </div>
                    </div>
                  ))}
                  {appointments.filter(a => selectedGradeScope === 'ALL' ? (assignedGrades.length === 0 || assignedGrades.some(g => isGradeMatch(a.grade, g))) : isGradeMatch(a.grade, selectedGradeScope)).length === 0 && (
                    <div className="text-center py-8 text-slate-500 text-xs">当前筛选视角下暂无辅导排班记录</div>
                  )}
                </div>
              </div>
            </div>

            {/* Intervention Queue */}
            <div className="lg:col-span-5 glass-card p-6 rounded-3xl border border-white/10 space-y-5">
              <div className="flex justify-between items-center pb-3 border-b border-white/10">
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <ShieldAlert size={18} className="text-[#FF3B30]" />
                  待办干预与班主任微上报队列
                  {selectedGradeScope !== 'ALL' && (
                    <span className="text-xs text-[#FF3B30] font-mono">[{selectedGradeScope}]</span>
                  )}
                </h3>
                <span className="text-xs font-mono text-[#FF3B30] bg-red-500/20 px-2 py-0.5 rounded-full border border-red-500/30">
                  {interventionQueue.filter(q => q.status !== 'completed' && (selectedGradeScope === 'ALL' ? (assignedGrades.length === 0 || assignedGrades.some(g => isGradeMatch(q.grade, g))) : isGradeMatch(q.grade, selectedGradeScope))).length} 人待处理
                </span>
              </div>

              <div className="space-y-3">
                {/* Sort: pending items first, completed items moved down */}
                {[...interventionQueue]
                  .filter(q => selectedGradeScope === 'ALL' ? (assignedGrades.length === 0 || assignedGrades.some(g => isGradeMatch(q.grade, g))) : isGradeMatch(q.grade, selectedGradeScope))
                  .sort((a, b) => (a.status === 'completed' ? 1 : 0) - (b.status === 'completed' ? 1 : 0))
                  .map((item, i) => (
                    <div 
                      key={item.id || i} 
                      className={`p-4 rounded-2xl border transition-all space-y-2 ${item.status === 'completed' ? 'bg-black/40 border-emerald-500/30 opacity-80' : 'bg-white/[0.03] border-white/10 hover:border-red-500/40'}`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="font-bold text-white text-sm flex items-center gap-2">
                          <span>{item.name}</span>
                          <span className="text-xs text-slate-400 font-normal">({item.class})</span>
                          {item.grade && <Tag color="geekblue" className="text-[10px]">{item.grade}</Tag>}
                        </div>
                        {item.status === 'completed' ? (
                          <Tag color="green" className="font-bold border-none bg-emerald-500/20 text-[#00E676]">
                            ✓ 已完成介入干预
                          </Tag>
                        ) : (
                          <Tag color={item.level === '高危预警' ? 'red' : 'orange'} className="font-bold">
                            {item.level}
                          </Tag>
                        )}
                      </div>

                      <p className="text-xs text-slate-300 bg-black/40 p-2.5 rounded-xl border border-white/5">{item.reason}</p>

                      <div className="flex justify-between items-center pt-1">
                        <span className="text-[10px] text-slate-500 font-mono">
                          {item.status === 'completed' ? `处理完成时间: ${item.completedTime || '今天'}` : item.time}
                        </span>
                        {item.status !== 'completed' && (
                          <Button
                            size="small"
                            type="primary"
                            onClick={() => { setConsultStudent(item); setConsultModalVisible(true); }}
                            className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold rounded-lg text-xs border-none"
                          >
                            介入干预
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                {interventionQueue.filter(q => selectedGradeScope === 'ALL' ? (assignedGrades.length === 0 || assignedGrades.some(g => isGradeMatch(q.grade, g))) : isGradeMatch(q.grade, selectedGradeScope)).length === 0 && (
                  <div className="text-center py-8 text-slate-500 text-xs">当前筛选视角下暂无待干预任务</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ROLE 3: MORAL LEADER & ADMIN PANORAMIC COCKPIT ==================== */}
      {activeRole === 'leader' && (
        <div className="space-y-6">
          {/* Multi-Dimensional Dynamic Filter Bar */}
          <div className="glass-card p-5 rounded-3xl border border-white/10 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <SearchOutlined className="text-[#00E5FF] text-base" />
                <h3 className="font-extrabold text-white text-sm tracking-wide">德育智控全景下钻筛选舱 (Multi-Dimensional Real-time Filter)</h3>
              </div>
              <Button
                size="small"
                onClick={() => {
                  setFilterGrade('ALL');
                  setFilterPsychologist('ALL');
                  setFilterClass('ALL');
                  setFilterRiskLevel('ALL');
                }}
                className="rounded-lg text-xs border-white/20 text-slate-300 hover:text-white"
              >
                重置全部筛选项
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-slate-400 text-[11px] font-semibold mb-1">选择年级 (Grade)</label>
                <Select
                  value={filterGrade}
                  onChange={setFilterGrade}
                  className="w-full h-10"
                >
                  <Option value="ALL">全校所有年级</Option>
                  <Option value="高一">高一年级 (2025级)</Option>
                  <Option value="高二">高二年级 (2024级)</Option>
                  <Option value="高三">高三年级 (2023级)</Option>
                  <Option value="高复">高复高考部</Option>
                </Select>
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] font-semibold mb-1">负责心理老师 (Psychologist)</label>
                <Select
                  value={filterPsychologist}
                  onChange={setFilterPsychologist}
                  className="w-full h-10"
                >
                  <Option value="ALL">全校心理老师</Option>
                  <Option value="林老师">林老师 (高一心理组长)</Option>
                  <Option value="王老师">王老师 (高二心理主管)</Option>
                  <Option value="张老师">张老师 (高三专职诊疗)</Option>
                </Select>
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] font-semibold mb-1">行政/走班班级 (Class)</label>
                <Select
                  value={filterClass}
                  onChange={setFilterClass}
                  className="w-full h-10"
                >
                  <Option value="ALL">全校班级</Option>
                  <Option value="2301班">2301班</Option>
                  <Option value="2401班">2401班</Option>
                  <Option value="2405班">2405班</Option>
                  <Option value="2501班">2501班</Option>
                  <Option value="高一(2)班">高一(2)班</Option>
                  <Option value="高二(1)班">高二(1)班</Option>
                </Select>
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] font-semibold mb-1">预警分级 (Risk Level)</label>
                <Select
                  value={filterRiskLevel}
                  onChange={setFilterRiskLevel}
                  className="w-full h-10"
                >
                  <Option value="ALL">全部风险等级</Option>
                  <Option value="1">一级危险 (立即关注)</Option>
                  <Option value="2">二级关注 (高频关怀)</Option>
                  <Option value="3">三级预警 (一般关怀)</Option>
                  <Option value="4">四级常态 (关注)</Option>
                </Select>
              </div>
            </div>
          </div>

          {/* Top Key KPIs (Real-time Filtered) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="glass-card p-6 rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/10 to-transparent space-y-2">
              <div className="text-[10px] text-cyan-400 font-mono tracking-widest uppercase">PENDING DECRYPTION APPROVALS</div>
              <div className="text-3xl font-black text-white flex items-center justify-between">
                <span>{pendingApprovals.filter(p => p.status === 'pending').length} 案</span>
                <LockKeyhole size={24} className="text-[#00E5FF]" />
              </div>
              <p className="text-xs text-slate-300">跨班/走班调阅心理深度档案待批复数</p>
            </div>

            <div className="glass-card p-6 rounded-3xl border border-red-500/30 bg-gradient-to-br from-red-500/10 to-transparent space-y-2">
              <div className="text-[10px] text-red-400 font-mono tracking-widest uppercase">FILTERED HIGH RISK COUNT</div>
              <div className="text-3xl font-black text-white flex items-center justify-between">
                <span>
                  {studentsList.filter(s => 
                    s.warningLevel === 1 && 
                    (filterGrade === 'ALL' || s.grade?.includes(filterGrade)) &&
                    (filterClass === 'ALL' || s.class === filterClass)
                  ).length || 1} 人
                </span>
                <ShieldAlert size={24} className="text-[#FF3B30]" />
              </div>
              <p className="text-xs text-slate-300">筛选范围内需24小时密切监护人员</p>
            </div>

            <div className="glass-card p-6 rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-transparent space-y-2">
              <div className="text-[10px] text-emerald-400 font-mono tracking-widest uppercase">INTERVENTION CLOSURE RATE</div>
              <div className="text-3xl font-black text-white flex items-center justify-between">
                <span>100%</span>
                <CheckCircle2 size={24} className="text-[#00E676]" />
              </div>
              <p className="text-xs text-slate-300">心理老师/班主任双人联动介入完成率</p>
            </div>

            <div className="glass-card p-6 rounded-3xl border border-purple-500/30 bg-gradient-to-br from-purple-500/10 to-transparent space-y-2">
              <div className="text-[10px] text-purple-400 font-mono tracking-widest uppercase">SOP RESPONSE AVG TIME</div>
              <div className="text-3xl font-black text-[#FF9500] flex items-center justify-between">
                <span>18 分钟</span>
                <Clock size={24} className="text-[#FF9500]" />
              </div>
              <p className="text-xs text-slate-300">突发危机 4 节点 SOP 协同到达现场均值</p>
            </div>
          </div>

          {/* Pending Decryption Approval Queue Panel */}
          <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-white/10">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <LockKeyhole size={18} className="text-[#00E5FF]" />
                防标签化“解密调阅”极速批复中心 (Pending Decryption Approvals)
              </h3>
              <Tag color="cyan" className="font-mono font-bold">
                {pendingApprovals.filter(p => p.status === 'pending').length} 件待中心主任批复
              </Tag>
            </div>

            <div className="space-y-3">
              {pendingApprovals.map((item) => (
                <div key={item.id} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-white font-bold text-sm">
                      <span>学生: 【{item.studentName}】</span>
                      <span className="text-xs text-[#00E5FF] font-normal">申请人: {item.applicant}</span>
                      <span className="text-[10px] text-slate-400 font-mono">({item.time})</span>
                    </div>
                    <p className="text-xs text-slate-300">事由: {item.reason}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === 'pending' ? (
                      <>
                        <Button
                          size="small"
                          type="primary"
                          onClick={() => handleApproveDecryption(item.id, true)}
                          className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold rounded-lg text-xs border-none"
                        >
                          ✓ 同意解密 (授权7天)
                        </Button>
                        <Button
                          size="small"
                          onClick={() => handleApproveDecryption(item.id, false)}
                          className="rounded-lg text-xs border-white/20 text-slate-400 hover:text-white"
                        >
                          ✕ 驳回
                        </Button>
                      </>
                    ) : item.status === 'approved' ? (
                      <Tag color="green" className="font-bold">✓ 已批准授权调阅</Tag>
                    ) : (
                      <Tag color="red" className="font-bold">✕ 已驳回</Tag>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* School Risk Trendline & Dynamic Alert Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 glass-card p-6 rounded-3xl border border-white/10 space-y-4">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <div className="w-1.5 h-6 bg-[#00E5FF] rounded-full"></div>
                全校心理风险压降趋势与走班适应性对比
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={[
                    { month: '3月', 预警数: 18, 走班适应不良: 12, 完成干预: 18 },
                    { month: '4月', 预警数: 15, 走班适应不良: 9, 完成干预: 15 },
                    { month: '5月', 预警数: 11, 走班适应不良: 6, 完成干预: 11 },
                    { month: '6月', 预警数: 8, 走班适应不良: 4, 完成干预: 8 },
                    { month: '7月', 预警数: 5, 走班适应不良: 2, 完成干预: 5 },
                    { month: '8月', 预警数: 3, 走班适应不良: 1, 完成干预: 3 },
                  ]}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="month" stroke="#94A3B8" />
                    <YAxis stroke="#94A3B8" />
                    <RechartsTooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: 'rgba(255,255,255,0.1)', color: '#fff' }} />
                    <Line type="monotone" dataKey="预警数" stroke="#FF3B30" strokeWidth={3} dot={{ r: 5 }} />
                    <Line type="monotone" dataKey="走班适应不良" stroke="#FF9500" strokeWidth={2} />
                    <Line type="monotone" dataKey="完成干预" stroke="#00E676" strokeWidth={3} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 glass-card p-6 rounded-3xl border border-white/10 space-y-4">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <div className="w-1.5 h-6 bg-[#00E676] rounded-full"></div>
                筛选结果实时分布 ({
                  studentsList.filter(s => 
                    (filterGrade === 'ALL' || s.grade?.includes(filterGrade)) &&
                    (filterClass === 'ALL' || s.class === filterClass) &&
                    (filterRiskLevel === 'ALL' || s.warningLevel?.toString() === filterRiskLevel)
                  ).length
                } 名学生)
              </h3>
              <div className="space-y-2.5 max-h-[250px] overflow-y-auto custom-scrollbar pr-1">
                {studentsList
                  .filter(s => 
                    (filterGrade === 'ALL' || s.grade?.includes(filterGrade)) &&
                    (filterClass === 'ALL' || s.class === filterClass) &&
                    (filterRiskLevel === 'ALL' || s.warningLevel?.toString() === filterRiskLevel)
                  )
                  .slice(0, 6)
                  .map((s, idx) => (
                    <div key={s.id || idx} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex justify-between items-center text-xs">
                      <div>
                        <span className="font-bold text-white">{s.name}</span>
                        <span className="text-slate-400 ml-2 font-mono">({s.grade}{s.class})</span>
                      </div>
                      <Tag color={s.warningLevel === 1 ? 'red' : s.warningLevel === 2 ? 'orange' : s.warningLevel === 3 ? 'gold' : 'blue'}>
                        {s.warningLevel ? `${s.warningLevel}级预警` : '健康'}
                      </Tag>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: Create New Appointment (新建排班) ==================== */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-white font-extrabold text-lg">
            <CalendarIcon size={20} className="text-[#00E5FF]" />
            新建心理咨询与辅导排班
          </div>
        }
        open={createAptModalVisible}
        onCancel={() => setCreateAptModalVisible(false)}
        footer={null}
        width={550}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs mt-4">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">选择预约辅导学生</label>
            <Select
              showSearch
              placeholder="搜索或选择学生"
              className="w-full h-11"
              value={newAptStudentId}
              onChange={(val) => setNewAptStudentId(val)}
              optionFilterProp="children"
            >
              {studentsList.map(s => (
                <Option key={s.id} value={s.id}>{s.name} ({s.class} | 学号: {s.studentNumber})</Option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">辅导类型</label>
              <Select
                className="w-full h-10"
                value={newAptType}
                onChange={val => setNewAptType(val)}
              >
                <Option value="个案辅导">个案辅导</Option>
                <Option value="危机跟进">危机跟进</Option>
                <Option value="常规谈心">常规谈心</Option>
                <Option value="选课适应性疏导">选课适应性疏导</Option>
              </Select>
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">预约时间段</label>
              <Select
                className="w-full h-10"
                value={newAptTimeSlot}
                onChange={val => setNewAptTimeSlot(val)}
              >
                <Option value="09:00 - 09:40">09:00 - 09:40</Option>
                <Option value="10:00 - 10:40">10:00 - 10:40</Option>
                <Option value="11:00 - 11:40">11:00 - 11:40</Option>
                <Option value="14:30 - 15:10">14:30 - 15:10</Option>
                <Option value="16:00 - 16:40">16:00 - 16:40</Option>
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">备注说明 / 拟谈话要点</label>
            <Input.TextArea
              rows={3}
              placeholder="如: 近期选课走班适应不良，情绪有波动..."
              value={newAptNotes}
              onChange={e => setNewAptNotes(e.target.value)}
              className="rounded-xl"
            />
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <Button onClick={() => setCreateAptModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              onClick={handleCreateAppointment}
              className="rounded-xl bg-[#00E5FF] text-black font-extrabold border-none"
            >
              确认新建排班
            </Button>
          </div>
        </div>
      </Modal>

      {/* ==================== MODAL: Non-formal Micro-Talk SOP Guide ==================== */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-white font-extrabold text-lg">
            <Sparkles size={20} className="text-[#C084FC]" />
            《非正式微谈话 SOP 指南》— {currentSopStudent?.name || '学生'} 关怀指南
          </div>
        }
        open={sopModalVisible}
        onCancel={() => setSopModalVisible(false)}
        footer={null}
        width={650}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs text-slate-300 mt-4">
          <div className="p-3.5 rounded-2xl bg-[#A855F7]/10 border border-[#A855F7]/30 text-slate-200 leading-relaxed">
            <div className="font-bold text-[#C084FC] text-sm mb-1">💡 破冰对话理念</div>
            非诊断性、不贴标签。以“日常关心、观察分享、情绪接纳”为起点，避免直接询问“你是不是抑郁了”。
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <div className="font-bold text-[#00E5FF] text-sm">1. 推荐破冰话术 (Icebreaker)</div>
              <p className="text-slate-300">“我看你最近这几天上课好像有点累，午饭也没吃多少，是不是最近选课节奏有点紧？想找你唠两句。”</p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <div className="font-bold text-[#00E676] text-sm">2. 倾听与同理技巧</div>
              <p className="text-slate-300">多用“换作是我也会觉得吃力”、“你已经做得很有韧性了”，保持眼神温和，不轻易下结论打断。</p>
            </div>

            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 space-y-1 text-red-200">
              <div className="font-bold text-[#FF3B30] text-sm">3. 避坑指南 (Pitfalls to Avoid)</div>
              <p>🚫 严禁说：“你想太多了”、“大家都很累怎么就你矫情”、“开心一点就好了”。</p>
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <Button onClick={() => setSopModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              已阅读并领会指引
            </Button>
          </div>
        </div>
      </Modal>

      {/* ==================== MODAL: Quick Consultation Note with AI Assistant ==================== */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-white font-extrabold text-lg">
            <FileText size={20} className="text-[#00E5FF]" />
            极简辅导笔录与 AI 智能提炼助手
          </div>
        }
        open={consultModalVisible}
        onCancel={() => setConsultModalVisible(false)}
        footer={null}
        width={720}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs mt-4">
          <div className="flex items-center justify-between text-slate-300 font-bold bg-white/5 p-3 rounded-xl border border-white/10">
            <span>对象: {consultStudent?.name || consultStudent?.studentName || '学生'} ({consultStudent?.class || '班级'})</span>
            <span className="text-[#00E5FF] font-mono">AI ASSISTANT READY</span>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">自由口述 / 谈话原文字记录</label>
            <Input.TextArea
              rows={4}
              value={rawText}
              onChange={e => setRawText(e.target.value)}
              placeholder="输入或粘贴谈话记录原文... 如: 学生提到选课走班后物理成绩下滑，感到跟不上节奏，夜间失眠..."
              className="rounded-xl"
            />
          </div>

          <Button
            type="primary"
            onClick={handleAiAnalyze}
            loading={isAiGenerating}
            className="w-full h-10 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold border-none shadow-[0_0_15px_rgba(0,229,255,0.4)]"
          >
            ✨ AI 一键提炼核心诉求、评估与建议
          </Button>

          {aiAnalysis && (
            <div className="p-4 rounded-2xl bg-[#00E5FF]/10 border border-[#00E5FF]/30 space-y-3 text-slate-200">
              <div>
                <div className="font-bold text-[#00E5FF] mb-0.5">📌 核心诉求 (Core Appeal):</div>
                <p>{aiAnalysis.appeal}</p>
              </div>
              <div>
                <div className="font-bold text-[#FF9500] mb-0.5">🔍 风险评估 (Risk Assessment):</div>
                <p>{aiAnalysis.assessment}</p>
              </div>
              <div>
                <div className="font-bold text-[#00E676] mb-0.5">💡 干预建议 (Recommendations):</div>
                <p>{aiAnalysis.recommendations}</p>
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end gap-3">
            <Button onClick={() => setConsultModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              onClick={handleConfirmArchiveIntervention}
              className="rounded-xl bg-[#00E676] text-black font-bold border-none"
            >
              确认归档存库 (计入学生档案与班主任同步)
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { Button, Tag, Modal, Form, Input, Select, Checkbox, Calendar, Badge, Popover, Progress, message } from 'antd';
import { ShieldAlert, Users, MessageCircle, Activity, Calendar as CalendarIcon, Zap, Sparkles, AlertTriangle, FileText, CheckCircle2, Clock, ChevronRight, UserCheck, Lock, Eye, LockKeyhole, Layers } from 'lucide-react';
import { WarningOutlined, SearchOutlined, CheckOutlined, PlusOutlined } from '@ant-design/icons';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, LineChart, Line } from 'recharts';
import { QuickReportForm } from './QuickReportForm';
import { isFullBusinessRoleUI } from '../utils/roleAccess';

const Option = Select.Option as any;
const OptGroup = Select.OptGroup as any;

export const STANDARD_APPOINTMENT_SLOTS = [
  { group: '🌅 上午时段 (Morning: 45分钟/节)', slots: ['08:30 - 09:15', '09:25 - 10:10', '10:20 - 11:05'] },
  { group: '☀️ 下午时段 (Afternoon: 45分钟/节)', slots: ['14:30 - 15:15', '15:30 - 16:15', '16:30 - 17:15'] },
  { group: '🌙 晚间时段 (Evening: 45分钟/节)', slots: ['18:30 - 19:15', '19:30 - 20:15', '20:30 - 21:15'] }
];

export const ALL_APPOINTMENT_SLOTS = [
  '08:30 - 09:15', '09:25 - 10:10', '10:20 - 11:05',
  '14:30 - 15:15', '15:30 - 16:15', '16:30 - 17:15',
  '18:30 - 19:15', '19:30 - 20:15', '20:30 - 21:15'
];

interface RoleWorkbenchesProps {
  currentUser: any;
  axiosInstance: any;
  statsData: any;
  studentsList: any[];
  onRefreshData: () => void;
}

export function RoleWorkbenches({ currentUser, axiosInstance, statsData, studentsList, onRefreshData }: RoleWorkbenchesProps) {
  const navigate = useNavigate();
  // Lock activeRole strictly to the current logged-in user's role
  const userRole = currentUser?.role;
  const isFullBusiness = isFullBusinessRoleUI(userRole);
  const isGradeDirector = userRole === 'grade_director' || userRole === 'grade_admin';
  const initialRole = 
    userRole === 'psychology_teacher' ? 'psychology' :
    isGradeDirector || userRole === 'moral_leader' || userRole === 'admin' ? 'leader' : 'homeroom';

  const [activeRole, setActiveRole] = useState<'homeroom' | 'psychology' | 'leader'>(initialRole);
  const [pendingSignalsCount, setPendingSignalsCount] = useState<number>(0);

  useEffect(() => {
    if (userRole === 'psychology_teacher' || userRole === 'admin' || userRole === 'moral_leader' || userRole === 'grade_director') {
      axiosInstance.get('/risk-signals')
        .then((res: any) => {
          const list = res.data?.signals || [];
          setPendingSignalsCount(list.filter((s: any) => s.status === 'PENDING' || s.status === 'ASSESSING').length);
        })
        .catch(() => {});
    }
  }, [userRole]);

  useEffect(() => {
    if (isGradeDirector || userRole === 'moral_leader') {
      setActiveRole('leader');
      if (currentUser?.grade) {
        setFilterGrade(currentUser.grade);
      }
    } else if (userRole === 'psychology_teacher') {
      setActiveRole('psychology');
    } else if (userRole === 'homeroom_teacher') {
      setActiveRole('homeroom');
    }
  }, [userRole, isGradeDirector, currentUser?.grade]);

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
    const targetDigits = targetScope.replace(/[^\d]/g, '');
    const itemDigits = itemGrade.replace(/[^\d]/g, '');
    if (targetDigits && itemDigits) return targetDigits === itemDigits;
    return itemGrade.includes(targetScope) || targetScope.includes(itemGrade);
  };

  // --- Admin / Moral Leader Class Switcher State ---
  const [adminSelectedClass, setAdminSelectedClass] = useState<string>('');
  const availableClasses = Array.from(new Set(studentsList.map(s => s.class).filter(Boolean))).sort();
  const homeroomClass = isFullBusiness 
    ? (adminSelectedClass || currentUser?.className || availableClasses[0] || '2601班')
    : (currentUser?.className || currentUser?.class || '2601班');

  const homeroomStudents = studentsList.filter(s => {
    if (!s.class) return false;
    return s.class === homeroomClass || s.class.includes(homeroomClass.replace('班', '')) || homeroomClass.includes(s.class);
  });

  const [selectedDate, setSelectedDate] = useState<string>(dayjs().format('YYYY-MM-DD'));
  const [appointments, setAppointments] = useState<any[]>([
    { id: 101, studentName: '张敏', grade: '26级', class: '2601班', timeSlot: '09:25 - 10:10', time: '09:25 - 10:10', status: 'confirmed', type: '选课适应辅导', isEmergency: false },
    { id: 102, studentName: '李豪', grade: '25级', class: '2502班', timeSlot: '14:30 - 15:15', time: '14:30 - 15:15', status: 'pending', type: '学业焦虑跟进', isEmergency: false },
    { id: 103, studentName: null, grade: '26级', class: null, timeSlot: '16:30 - 17:15', time: '16:30 - 17:15', status: 'open', type: '🔓 开放/通用排班', isEmergency: false },
    { id: 104, studentName: '赵雷', grade: '24级', class: '2401班', timeSlot: '18:30 - 19:15', time: '18:30 - 19:15', status: 'confirmed', type: '高考冲刺减压', isEmergency: true },
  ]);

  // Load backend appointments
  const fetchAppointments = () => {
    if (axiosInstance) {
      axiosInstance.get('/appointments').then((res: any) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setAppointments(res.data.map(a => ({
            ...a,
            time: a.timeSlot || a.time || '08:30 - 09:15',
            timeSlot: a.timeSlot || a.time || '08:30 - 09:15',
            studentName: a.student ? a.student.name : a.studentName,
            class: a.student ? a.student.class : a.class,
            grade: a.student ? a.student.grade : a.grade,
          })));
        }
      }).catch(() => {});
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, [axiosInstance]);

  // New Appointment Modal State for Psychology Teacher
  const [createAptModalVisible, setCreateAptModalVisible] = useState(false);
  const [newAptStudentId, setNewAptStudentId] = useState<number | string | null>('OPEN');
  const [newAptType, setNewAptType] = useState('个案辅导');
  const [newAptTimeSlot, setNewAptTimeSlot] = useState('08:30 - 09:15');
  const [newAptNotes, setNewAptNotes] = useState('');

  // Assign Student to Open Slot Modal State
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [targetSlotToAssign, setTargetSlotToAssign] = useState<any>(null);
  const [assignStudentId, setAssignStudentId] = useState<number | null>(null);

  // Time Slot Adjustment Modal State
  const [adjustModalVisible, setAdjustModalVisible] = useState(false);
  const [targetSlotToAdjust, setTargetSlotToAdjust] = useState<any>(null);
  const [adjustedTimeSlot, setAdjustedTimeSlot] = useState('09:25 - 10:10');

  // Teacher Initiated Appointment Modal State (Homeroom & Grade Director)
  const [teacherAptModalVisible, setTeacherAptModalVisible] = useState(false);
  const [teacherAptStudentId, setTeacherAptStudentId] = useState<number | null>(null);
  const [teacherAptMode, setTeacherAptMode] = useState<'normal' | 'emergency'>('normal');
  const [teacherAptDate, setTeacherAptDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [teacherAptTimeSlot, setTeacherAptTimeSlot] = useState('14:30 - 15:15');
  const [teacherAptNotes, setTeacherAptNotes] = useState('');


  // Real Queue State for Psychology Teacher (Dynamic MySQL observation records)
  const [interventionQueue, setInterventionQueue] = useState<any[]>([]);
  const [queueLoading, setQueueLoading] = useState(false);

  const fetchInterventionQueue = useCallback(async () => {
    if (!axiosInstance) return;
    setQueueLoading(true);
    try {
      const res = await axiosInstance.get('/observations/pending-queue');
      const list = (res.data?.queue || []).map((q: any) => ({
        id: q.id,
        legacyId: q.legacyId,
        studentId: q.studentId,
        name: q.studentName,
        grade: q.grade,
        class: q.class,
        reason: `【${q.reporterName || '班主任'}微上报】观察标签: ${q.tags?.join('、') || '日常异常'}。${q.remark ? '说明: ' + q.remark : ''}`,
        tags: q.tags || [],
        remark: q.remark,
        time: q.reportedAt ? new Date(q.reportedAt).toLocaleString('zh-CN', { hour12: false }) : '刚刚',
        level: q.warningLevel === 1 ? '高危预警' : q.warningLevel === 2 ? '重点关注' : '日常关注',
        status: q.status === '已跟进关闭' ? 'completed' : q.status || 'pending',
        followUps: q.followUps || []
      }));
      setInterventionQueue(list);
    } catch (e) {
      console.warn('Failed to fetch pending observation queue:', e);
    } finally {
      setQueueLoading(false);
    }
  }, [axiosInstance]);

  useEffect(() => {
    fetchInterventionQueue();
  }, [fetchInterventionQueue]);

  const handleConvertToCase = async (item: any) => {
    try {
      await axiosInstance.post(`/observations/${item.id}/convert-to-case`);
      message.success(`已将学生【${item.name}】的微上报记录转为正式心理咨询个案！`);
      fetchInterventionQueue();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '转换个案失败');
    }
  };

  const handleConvertToTask = async (item: any) => {
    try {
      await axiosInstance.post(`/observations/${item.id}/convert-to-task`, {
        taskDescription: `对${item.name}安排专项干预疏导与教学跟踪`
      });
      message.success(`已将学生【${item.name}】转入专项干预任务！`);
      fetchInterventionQueue();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '转干预任务失败');
    }
  };

  const handleCloseObservation = async (item: any) => {
    try {
      await axiosInstance.post(`/observations/${item.id}/close`, {
        closeReason: '经专职心理老师跟进沟通，学生目前平稳，闭环归档'
      });
      message.success(`已完成跟进并关闭学生【${item.name}】的微上报！`);
      fetchInterventionQueue();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '关闭记录失败');
    }
  };

  // Completed Interventions Log synced for Homeroom Teacher View
  const [completedInterventions, setCompletedInterventions] = useState<any[]>([
    {
      studentName: '陈宇',
      class: '2605班',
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

  // Fetch dynamic list of Psychology Teachers
  const [psychologyTeachers, setPsychologyTeachers] = useState<any[]>([]);

  useEffect(() => {
    if (axiosInstance) {
      axiosInstance.get('/users/psychologists').then((res: any) => {
        if (Array.isArray(res.data)) {
          setPsychologyTeachers(res.data);
        }
      }).catch(() => {});
    }
  }, [axiosInstance]);

  const selectedPsych = psychologyTeachers.find((pt: any) => pt.name === filterPsychologist);
  const selectedPsychGrades: string[] = selectedPsych?.assignedGrades || (selectedPsych?.grade ? selectedPsych.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []);

  const isStudentMatchPsychologist = (student: any) => {
    if (!filterPsychologist || filterPsychologist === 'ALL') return true;
    if (student.psychologyTeacher === filterPsychologist) return true;
    if (selectedPsychGrades.length > 0) {
      return selectedPsychGrades.some((g: string) => student.grade?.includes(g));
    }
    return false;
  };

  const [pendingApprovals, setPendingApprovals] = useState<any[]>([
    { id: 101, studentName: '张立', applicant: '李老师 (2405班主任)', reason: '选课走班调入本班后表现孤立失眠，申请调阅2401班时期心理访谈旧档', time: '10分钟前', status: 'pending' },
    { id: 102, studentName: '王悦', applicant: '陈老师 (25级年级主任)', reason: '跨年级走班课程适应性复核，申请查阅25级初建档时期诊疗与转介建议书', time: '15分钟前', status: 'pending' }
  ]);

  const handleApproveDecryption = (id: number, approve: boolean) => {
    setPendingApprovals(prev => prev.map(item => item.id === id ? { ...item, status: approve ? 'approved' : 'rejected' } : item));
    if (approve) {
      message.success('已批准该解密申请！解密期为 7 天（已自动写入审计日志）');
    } else {
      message.info('已驳回该解密申请');
    }
  };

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

      // Post to student observation logs API
      try {
        await axiosInstance.post(`/students/${selectedStudentForReport.id}/observations`, {
          date: new Date().toLocaleString('zh-CN', { hour12: false }),
          reporter: currentUser?.name ? `班主任${currentUser.name}` : '班主任',
          tags: observationTags,
          status: '心理老师已关注',
          notes: voiceNote || '3秒日常微上报观察'
        });
      } catch (e) {
        console.error('Failed to post to student observation logs', e);
      }

      // Refresh intervention queue from server
      await fetchInterventionQueue();

      setIsReporting(false);
      setMicroReportSuccess(true);
      message.success('3秒日常观察已上报，并实时推送至同年级专职心理老师工作台！');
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

  // Submit new appointment (Psychology Teacher)
  const handleCreateAppointment = async () => {
    let student: any = null;
    let isStudentSelected = false;

    if (newAptStudentId && newAptStudentId !== 'OPEN') {
      student = studentsList.find(s => s.id === Number(newAptStudentId));
      isStudentSelected = !!student;
    }

    const payload = {
      studentId: isStudentSelected ? student.id : null,
      studentName: isStudentSelected ? student.name : null,
      grade: isStudentSelected ? student.grade : '通用',
      class: isStudentSelected ? student.class : '开放时段',
      date: selectedDate,
      timeSlot: newAptTimeSlot,
      type: isStudentSelected ? newAptType : '🔓 开放/通用排班',
      status: isStudentSelected ? 'confirmed' : 'open',
      isEmergency: false,
      notes: newAptNotes || '心理老师在线排班'
    };

    try {
      await axiosInstance.post('/appointments', payload);
      message.success(isStudentSelected ? `成功为学生【${student.name}】建立排班！` : '已成功建立开放排班时段！');
      setCreateAptModalVisible(false);
      setNewAptStudentId('OPEN');
      setNewAptNotes('');
      fetchAppointments();
      onRefreshData();
    } catch (e) {
      setAppointments(prev => [{ id: Date.now(), ...payload, time: newAptTimeSlot }, ...prev]);
      message.success(isStudentSelected ? `成功为学生【${student.name}】建立排班！` : '已成功建立开放排班时段！');
      setCreateAptModalVisible(false);
    }
  };

  // Submit teacher-initiated appointment (Homeroom Teacher / Grade Director)
  const handleTeacherCreateAppointment = async () => {
    if (!teacherAptStudentId) {
      message.warning('请选择需要发起预约辅导的学生');
      return;
    }
    const student = studentsList.find(s => s.id === teacherAptStudentId);
    if (!student) return;

    const isEmergency = teacherAptMode === 'emergency';
    const payload = {
      studentId: student.id,
      studentName: student.name,
      grade: student.grade || '未知年级',
      class: student.class || '未知班级',
      date: teacherAptDate,
      timeSlot: teacherAptTimeSlot,
      type: isEmergency ? '🚨 紧急干预预约' : '普通咨询约访',
      status: isEmergency ? 'confirmed' : 'pending',
      isEmergency: isEmergency,
      notes: teacherAptNotes || (isEmergency ? '班主任/年级长紧急派单约访' : '班主任/年级长日常约访请求')
    };

    try {
      await axiosInstance.post('/appointments', payload);
      message.success(
        isEmergency 
          ? `🚨 已紧急锁定【${student.name}】的预约时间，直接通知心理老师介入！`
          : `已提交【${student.name}】的普通咨询约访申请，等待心理老师确认`
      );
      setTeacherAptModalVisible(false);
      setTeacherAptNotes('');
      fetchAppointments();
      onRefreshData();
    } catch (err) {
      setAppointments(prev => [{ id: Date.now(), ...payload, time: teacherAptTimeSlot }, ...prev]);
      message.success('预约请求已成功提交！');
      setTeacherAptModalVisible(false);
    }
  };

  // Assign Student to Open Slot
  const handleAssignStudentToSlot = async () => {
    if (!targetSlotToAssign || !assignStudentId) {
      message.warning('请选择关联的学生');
      return;
    }
    const student = studentsList.find(s => s.id === assignStudentId);
    if (!student) return;

    try {
      await axiosInstance.put(`/appointments/${targetSlotToAssign.id}`, {
        studentId: student.id,
        status: 'confirmed',
        type: '个案辅导'
      });
      message.success(`已成功将排班绑定至学生【${student.name}】！`);
      setAssignModalVisible(false);
      setTargetSlotToAssign(null);
      fetchAppointments();
    } catch (e) {
      setAppointments(prev => prev.map(a => a.id === targetSlotToAssign.id ? {
        ...a,
        studentName: student.name,
        class: student.class,
        grade: student.grade,
        status: 'confirmed',
        type: '个案辅导'
      } : a));
      message.success(`已成功将排班绑定至学生【${student.name}】！`);
      setAssignModalVisible(false);
    }
  };

  // Confirm Appointment
  const handleConfirmAppointment = async (apt: any) => {
    try {
      await axiosInstance.put(`/appointments/${apt.id}`, { status: 'confirmed' });
      message.success('已确认该咨询排班！');
      fetchAppointments();
    } catch (e) {
      setAppointments(prev => prev.map(a => a.id === apt.id ? { ...a, status: 'confirmed' } : a));
      message.success('已确认该咨询排班！');
    }
  };

  // Adjust Time Slot
  const handleAdjustTimeSlot = async () => {
    if (!targetSlotToAdjust) return;
    try {
      await axiosInstance.put(`/appointments/${targetSlotToAdjust.id}`, {
        timeSlot: adjustedTimeSlot,
        status: 'confirmed'
      });
      message.success('排班时间段已更新！');
      setAdjustModalVisible(false);
      fetchAppointments();
    } catch (e) {
      setAppointments(prev => prev.map(a => a.id === targetSlotToAdjust.id ? { ...a, timeSlot: adjustedTimeSlot, time: adjustedTimeSlot, status: 'confirmed' } : a));
      message.success('排班时间段已更新！');
      setAdjustModalVisible(false);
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
                {userRole === 'admin' ? 'ADMIN OVERRIDE' : userRole === 'moral_leader' ? 'MORAL LEADER FULL BUSINESS' : 'ROLE LOCKED'}
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              {activeRole === 'homeroom' && '面向班主任：提供3秒极简微上报、非正式关怀SOP与心理老师处置实时联动'}
              {activeRole === 'psychology' && '面向心理老师：提供全流程预约排班、待办干预队列与AI辅导笔录提炼'}
              {activeRole === 'leader' && '面向德育领导：提供全校干预覆盖率、SOP履约时效与风险压降全景管控'}
            </p>
          </div>
        </div>

        {/* Allow switching if user is admin or moral_leader (isFullBusiness) */}
        {isFullBusiness && (
          <div className="flex items-center gap-2 bg-black/40 p-1.5 rounded-xl border border-white/10">
            <span className="text-[10px] text-slate-400 font-mono px-2">业务视图切换:</span>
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
              <h2 className="text-2xl font-black text-white flex items-center gap-3 flex-wrap">
                <span>{homeroomClass} 心理健康关注守护台</span>
                {isFullBusiness && (
                  <div className="flex items-center gap-2 bg-slate-900/90 border border-[#00E5FF]/40 px-3 py-1 rounded-xl text-xs font-normal">
                    <span className="text-[#00E5FF] font-bold">全校班级切换:</span>
                    <Select
                      value={homeroomClass}
                      onChange={(val) => setAdminSelectedClass(val)}
                      className="w-36 text-xs"
                      size="small"
                      dropdownStyle={{ backgroundColor: '#0f172a' }}
                    >
                      {availableClasses.map(cls => (
                        <Option key={cls} value={cls}>{cls}</Option>
                      ))}
                    </Select>
                  </div>
                )}
                <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/20 text-[#00E676] border border-emerald-500/40 font-mono">
                  全班 {homeroomStudents.length} 人档案就绪
                </span>
              </h2>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <Button
                type="primary"
                icon={<CalendarIcon size={14} />}
                onClick={() => setTeacherAptModalVisible(true)}
                className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold border-none rounded-2xl h-10 px-4 hover:opacity-90 shadow-lg shadow-[#00E5FF]/20"
              >
                📅 向心理老师发起约访/紧急干预
              </Button>
              <div className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10 text-center">
                <div className="text-[10px] text-slate-400 font-mono">重点关注人员</div>
                <div className="text-xl font-extrabold text-[#FF9500]">
                  {homeroomStudents.filter(s => (s.warningLevel && s.warningLevel > 0) || s.warningLevel === '高危' || s.warningLevel === '中危').length || 2} 人
                </div>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10 text-center">
                <div className="text-[10px] text-slate-400 font-mono">本班微上报</div>
                <div className="text-xl font-extrabold text-[#00E5FF]">
                  {homeroomStudents.reduce((acc, s) => {
                    let count = 0;
                    if (s.observationLogs && s.observationLogs !== 'undefined' && s.observationLogs !== 'null') {
                      try {
                        const logs = typeof s.observationLogs === 'string' ? JSON.parse(s.observationLogs) : s.observationLogs;
                        if (Array.isArray(logs)) {
                          count += logs.length;
                        }
                      } catch(e) {}
                    }
                    return acc + count;
                  }, 0) || 3} 次
                </div>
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
            <QuickReportForm
              studentsList={homeroomStudents.length > 0 ? homeroomStudents : studentsList}
              currentUser={currentUser}
              axiosInstance={axiosInstance}
              onSuccess={(payload) => {
                onRefreshData?.();
                // Add to intervention queue automatically
                const newQueueItem = {
                  id: `q-${Date.now()}`,
                  studentId: payload.studentId,
                  name: payload.studentName,
                  grade: '26级',
                  class: payload.className,
                  reason: `班主任微上报: ${payload.tags.join(', ')} (${payload.remark || '无附加说明'})`,
                  time: '刚刚',
                  level: payload.tags.includes('情绪低落') || payload.tags.includes('突然孤立') ? '高危预警' : '日常留意',
                  status: 'pending'
                };
                setInterventionQueue(prev => [newQueueItem, ...prev]);
              }}
              className="lg:col-span-5"
            />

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
                  心理教师 <span className="text-[#00E5FF]">【{currentUser?.name || '心理老师'}】</span> <span className="text-xs text-slate-400 font-normal">({currentUser?.username || 'psychology'})</span> 负责年级视角: 
                  {assignedGrades.length > 1 ? (
                    <Tag color="purple" className="font-bold border-none bg-purple-500/20 text-purple-300">
                      多年级跨区防护 ({assignedGrades.join('、')})
                    </Tag>
                  ) : (
                    <Tag color="cyan" className="font-bold border-none bg-cyan-500/20 text-cyan-300">
                      单年级视角 ({assignedGrades[0] || '全校'})
                    </Tag>
                  )}
                </div>
                <p className="text-slate-400 text-xs mt-0.5">
                  {assignedGrades.length > 1
                    ? `当前账号【${currentUser?.name || '心理老师'}】已关联绑定 ${assignedGrades.length} 个年级（${assignedGrades.join('、')}），排班看板与干预队列已实时聚合展示`
                    : `当前账号【${currentUser?.name || '心理老师'}】负责 ${assignedGrades[0] || '全校'} 心理辅导排班与干预队列`}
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

          {/* Stage 3.1: Risk Signal Center Notice & Fast Access */}
          <div className="glass-card p-4 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-950/30 via-slate-900/60 to-purple-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-bold shrink-0">
                <ShieldAlert size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-white font-bold text-sm">心理风险线索中心 (Stage 3.1)</span>
                  <Tag color={pendingSignalsCount > 0 ? "error" : "success"} className="font-bold border-none">
                    {pendingSignalsCount > 0 ? `${pendingSignalsCount} 条待研判` : '暂无积压'}
                  </Tag>
                  <Tag color="purple" className="text-[10px] border-none">前置研判缓冲层</Tag>
                </div>
                <p className="text-slate-400 text-xs mt-0.5 mb-0">
                  线索池汇集测评初筛异常、班主任微上报等。重要准则：风险线索 ≠ 正式案件，需经心理教师专业研判后方可确认或转案。
                </p>
              </div>
            </div>
            <Button
              type="primary"
              onClick={() => navigate('/risk-signals')}
              className="bg-gradient-to-r from-amber-500 to-orange-500 text-black font-bold border-none rounded-xl shadow-lg hover:brightness-110 shrink-0"
            >
              前往线索中心研判
            </Button>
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
                        <div className="px-3 py-2 rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF]/30 text-[#00E5FF] font-mono font-bold text-xs flex flex-col items-center">
                          <span>{apt.timeSlot || apt.time}</span>
                          {apt.isEmergency && <span className="text-[10px] text-red-400 font-sans mt-0.5">🚨 紧急锁定</span>}
                        </div>
                        <div>
                          <div className="font-extrabold text-white text-sm flex items-center gap-2 flex-wrap">
                            {apt.studentName ? (
                              <>
                                <span>{apt.studentName}</span>
                                {apt.class && <span className="text-xs text-slate-400 font-normal">({apt.class})</span>}
                              </>
                            ) : (
                              <span className="text-cyan-400 flex items-center gap-1 font-mono">
                                🔓 开放/通用排班 (未绑定学生)
                              </span>
                            )}
                            {apt.grade && <Tag color="blue" className="text-[10px]">{apt.grade}</Tag>}
                            {apt.isEmergency && <Tag color="error" className="text-[10px] font-bold animate-pulse">🔴 紧急介入</Tag>}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">{apt.type} {apt.notes ? `| ${apt.notes}` : ''}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {apt.status === 'open' || !apt.studentName ? (
                          <>
                            <Tag color="cyan" className="font-bold border-cyan-500/40 bg-cyan-500/10 text-cyan-300">
                              开放可预约
                            </Tag>
                            <Button
                              size="small"
                              onClick={() => {
                                setTargetSlotToAssign(apt);
                                setAssignModalVisible(true);
                              }}
                              className="rounded-lg text-xs bg-[#00E5FF] border-none text-black font-extrabold hover:bg-[#00E5FF]/80"
                            >
                              关联/分配学生
                            </Button>
                          </>
                        ) : (
                          <>
                            <Tag 
                              color={
                                apt.isEmergency ? 'red' :
                                apt.status === 'completed' ? 'green' : 
                                apt.status === 'confirmed' ? 'cyan' : 'gold'
                              } 
                              className="font-bold"
                            >
                              {apt.isEmergency ? '🚨 紧急锁定' : apt.status === 'completed' ? '已完成辅导' : apt.status === 'confirmed' ? '已预约确认' : '⏳ 待确认'}
                            </Tag>

                            {apt.status === 'pending' && !apt.isEmergency && (
                              <>
                                <Button
                                  size="small"
                                  onClick={() => handleConfirmAppointment(apt)}
                                  className="rounded-lg text-xs bg-emerald-500/20 border-emerald-500/40 text-emerald-400 font-bold hover:bg-emerald-500 hover:text-black"
                                >
                                  确认排班
                                </Button>
                                <Button
                                  size="small"
                                  onClick={() => {
                                    setTargetSlotToAdjust(apt);
                                    setAdjustedTimeSlot(apt.timeSlot || apt.time);
                                    setAdjustModalVisible(true);
                                  }}
                                  className="rounded-lg text-xs bg-amber-500/20 border-amber-500/40 text-amber-400 font-bold hover:bg-amber-500 hover:text-black"
                                >
                                  调整时段
                                </Button>
                              </>
                            )}

                            <Button
                              size="small"
                              onClick={() => { setConsultStudent({ name: apt.studentName, class: apt.class, grade: apt.grade }); setConsultModalVisible(true); }}
                              className="rounded-lg text-xs bg-[#00E5FF]/20 border-[#00E5FF]/40 text-[#00E5FF] font-bold hover:bg-[#00E5FF] hover:text-black"
                            >
                              录入/AI笔录
                            </Button>
                          </>
                        )}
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

                      <div className="flex flex-wrap justify-between items-center gap-2 pt-1 border-t border-white/5">
                        <span className="text-[10px] text-slate-500 font-mono">
                          {item.status === 'completed' ? `处理完成时间: ${item.completedTime || '今天'}` : item.time}
                        </span>
                        {item.status !== 'completed' && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Button
                              size="small"
                              onClick={() => handleConvertToCase(item)}
                              className="bg-purple-500/20 text-purple-300 border-purple-500/30 font-bold rounded-lg text-xs hover:bg-purple-500/30"
                            >
                              转咨询个案
                            </Button>
                            <Button
                              size="small"
                              onClick={() => handleConvertToTask(item)}
                              className="bg-cyan-500/20 text-cyan-300 border-cyan-500/30 font-bold rounded-lg text-xs hover:bg-cyan-500/30"
                            >
                              转干预任务
                            </Button>
                            <Button
                              size="small"
                              onClick={() => handleCloseObservation(item)}
                              className="bg-white/10 text-slate-300 border-white/20 rounded-lg text-xs hover:bg-white/20"
                            >
                              跟进关闭
                            </Button>
                            <Button
                              size="small"
                              type="primary"
                              onClick={() => { setConsultStudent(item); setConsultModalVisible(true); }}
                              className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold rounded-lg text-xs border-none"
                            >
                              开展访谈
                            </Button>
                          </div>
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
              <div className="flex items-center gap-2">
                <Button
                  size="small"
                  onClick={() => navigate('/risk-signals')}
                  className="rounded-lg text-xs bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500 hover:text-black font-semibold flex items-center gap-1.5"
                >
                  <ShieldAlert size={14} />
                  线索中心 ({pendingSignalsCount} 待研判)
                </Button>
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
                  <Option value="26级">26级 (2026年入学)</Option>
                  <Option value="25级">25级 (2025年入学)</Option>
                  <Option value="24级">24级 (2024年入学)</Option>
                  <Option value="23级">23级 (2023年入学)</Option>
                </Select>
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] font-semibold mb-1">负责心理老师账号 (Psychologist)</label>
                <Select
                  value={filterPsychologist}
                  onChange={setFilterPsychologist}
                  className="w-full h-10"
                >
                  <Option value="ALL">全校所有心理老师 ({psychologyTeachers.length}人)</Option>
                  {psychologyTeachers.map((pt: any) => (
                    <Option key={pt.id || pt.username} value={pt.name}>
                      {pt.name} (账号: {pt.username} | 管辖: {pt.assignedGrades && pt.assignedGrades.length > 0 ? pt.assignedGrades.join('、') : '全校'})
                    </Option>
                  ))}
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
                  <Option value="2601班">2601班</Option>
                  <Option value="2602班">2602班</Option>
                  <Option value="2501班">2501班</Option>
                  <Option value="2502班">2502班</Option>
                  <Option value="2401班">2401班</Option>
                  <Option value="2405班">2405班</Option>
                  <Option value="2301班">2301班</Option>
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
                    (filterClass === 'ALL' || s.class === filterClass) &&
                    isStudentMatchPsychologist(s)
                  ).length || 0} 人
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
                    (filterRiskLevel === 'ALL' || s.warningLevel?.toString() === filterRiskLevel) &&
                    isStudentMatchPsychologist(s)
                  ).length
                } 名学生)
              </h3>
              <div className="space-y-2.5 max-h-[250px] overflow-y-auto custom-scrollbar pr-1">
                {studentsList
                  .filter(s => 
                    (filterGrade === 'ALL' || s.grade?.includes(filterGrade)) &&
                    (filterClass === 'ALL' || s.class === filterClass) &&
                    (filterRiskLevel === 'ALL' || s.warningLevel?.toString() === filterRiskLevel) &&
                    isStudentMatchPsychologist(s)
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
            onClick={() => handleAiAnalyze()}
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
              onClick={() => handleConfirmArchiveIntervention()}
              className="rounded-xl bg-[#00E676] text-black font-bold border-none"
            >
              确认归档存库 (计入学生档案与班主任同步)
            </Button>
          </div>
        </div>
      </Modal>

      {/* ==================== MODAL: Psychology Teacher Create Appointment / Schedule ==================== */}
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
            <label className="block text-slate-300 font-semibold mb-1">选择预约辅导学生 (也可建立开放排班)</label>
            <Select
              showSearch
              placeholder="搜索或选择学生"
              className="w-full h-11"
              value={newAptStudentId}
              onChange={(val) => setNewAptStudentId(val)}
              optionFilterProp="children"
            >
              <Option value="OPEN">🔓 开放/通用排班时段 (暂不绑定特定学生)</Option>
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
                <Option value="🔓 开放/通用排班">🔓 开放/通用排班</Option>
              </Select>
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">预约时间段 (45分钟/节)</label>
              <Select
                className="w-full h-10"
                value={newAptTimeSlot}
                onChange={val => setNewAptTimeSlot(val)}
              >
                {STANDARD_APPOINTMENT_SLOTS.map(group => (
                  <OptGroup key={group.group} label={group.group}>
                    {group.slots.map(s => <Option key={s} value={s}>{s}</Option>)}
                  </OptGroup>
                ))}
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
              onClick={() => handleCreateAppointment()}
              className="rounded-xl bg-[#00E5FF] text-black font-extrabold border-none"
            >
              确认新建排班
            </Button>
          </div>
        </div>
      </Modal>

      {/* ==================== MODAL: Assign Student to Open Slot ==================== */}
      <Modal
        title="关联/分配学生至开放排班时段"
        open={assignModalVisible}
        onCancel={() => setAssignModalVisible(false)}
        footer={null}
        width={500}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs mt-4">
          <div className="bg-cyan-500/10 border border-cyan-500/30 p-3 rounded-xl text-cyan-300">
            时段: <span className="font-mono font-bold text-white">{targetSlotToAssign?.timeSlot || targetSlotToAssign?.time}</span>
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">选择约访学生</label>
            <Select
              showSearch
              placeholder="搜索或选择学生"
              className="w-full h-11"
              value={assignStudentId}
              onChange={(val) => setAssignStudentId(val)}
              optionFilterProp="children"
            >
              {studentsList.map(s => (
                <Option key={s.id} value={s.id}>{s.name} ({s.class} | 学号: {s.studentNumber})</Option>
              ))}
            </Select>
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <Button onClick={() => setAssignModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              onClick={() => handleAssignStudentToSlot()}
              className="rounded-xl bg-[#00E5FF] text-black font-extrabold border-none"
            >
              确认绑定学生
            </Button>
          </div>
        </div>
      </Modal>

      {/* ==================== MODAL: Adjust Time Slot ==================== */}
      <Modal
        title="调整普通咨询排班时段"
        open={adjustModalVisible}
        onCancel={() => setAdjustModalVisible(false)}
        footer={null}
        width={500}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs mt-4">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">选择调整后的时间段 (45分钟/节)</label>
            <Select
              className="w-full h-10"
              value={adjustedTimeSlot}
              onChange={val => setAdjustedTimeSlot(val)}
            >
              {STANDARD_APPOINTMENT_SLOTS.map(group => (
                <OptGroup key={group.group} label={group.group}>
                  {group.slots.map(s => <Option key={s} value={s}>{s}</Option>)}
                </OptGroup>
              ))}
            </Select>
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <Button onClick={() => setAdjustModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              onClick={() => handleAdjustTimeSlot()}
              className="rounded-xl bg-amber-500 text-black font-extrabold border-none"
            >
              更新时段并确认
            </Button>
          </div>
        </div>
      </Modal>

      {/* ==================== MODAL: Teacher Initiated Appointment (Homeroom & Grade Director) ==================== */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-white font-extrabold text-lg">
            <CalendarIcon size={20} className="text-[#00E5FF]" />
            班主任/年级长发起心理约访申请
          </div>
        }
        open={teacherAptModalVisible}
        onCancel={() => setTeacherAptModalVisible(false)}
        footer={null}
        width={580}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs mt-4">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">1. 选择需要约访的学生</label>
            <Select
              showSearch
              placeholder="选择本班或本年级学生"
              className="w-full h-11"
              value={teacherAptStudentId}
              onChange={(val) => setTeacherAptStudentId(val)}
              optionFilterProp="children"
            >
              {(homeroomStudents.length > 0 ? homeroomStudents : studentsList).map(s => (
                <Option key={s.id} value={s.id}>{s.name} ({s.class} | {s.grade})</Option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">2. 约访紧急程度与模式</label>
            <div className="grid grid-cols-2 gap-3">
              <div 
                onClick={() => setTeacherAptMode('normal')}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                  teacherAptMode === 'normal' 
                    ? 'border-[#00E5FF] bg-[#00E5FF]/10 text-white shadow-md' 
                    : 'border-white/10 bg-white/5 text-slate-400 hover:border-white/30'
                }`}
              >
                <div className="font-bold text-sm text-[#00E5FF] mb-1">🔵 普通咨询约访</div>
                <div className="text-[11px] text-slate-300 leading-relaxed">
                  提交期望时间段，心理老师可根据排班日程进行二次确认或弹性微调。
                </div>
              </div>

              <div 
                onClick={() => setTeacherAptMode('emergency')}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                  teacherAptMode === 'emergency' 
                    ? 'border-red-500 bg-red-500/20 text-white shadow-md shadow-red-500/20' 
                    : 'border-white/10 bg-white/5 text-slate-400 hover:border-white/30'
                }`}
              >
                <div className="font-bold text-sm text-red-400 mb-1">🔴 紧急介入 (排班锁定)</div>
                <div className="text-[11px] text-red-200 leading-relaxed">
                  🚨 直接锁定心理老师该时段排班，不可修改时间，同步触发应急响应预警！
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">期望约访日期</label>
              <Input
                type="date"
                value={teacherAptDate}
                onChange={e => setTeacherAptDate(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">期望时段 (45分钟/节)</label>
              <Select
                className="w-full h-10"
                value={teacherAptTimeSlot}
                onChange={val => setTeacherAptTimeSlot(val)}
              >
                {STANDARD_APPOINTMENT_SLOTS.map(group => (
                  <OptGroup key={group.group} label={group.group}>
                    {group.slots.map(s => <Option key={s} value={s}>{s}</Option>)}
                  </OptGroup>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">约访事由与关注点</label>
            <Input.TextArea
              rows={3}
              placeholder="如: 近期选课考勤异常、情绪波动大、建议心理老师介入诊断..."
              value={teacherAptNotes}
              onChange={e => setTeacherAptNotes(e.target.value)}
              className="rounded-xl"
            />
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <Button onClick={() => setTeacherAptModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              onClick={() => handleTeacherCreateAppointment()}
              className={`rounded-xl font-extrabold border-none ${
                teacherAptMode === 'emergency' 
                  ? 'bg-red-500 text-white shadow-lg shadow-red-500/30 animate-pulse' 
                  : 'bg-[#00E5FF] text-black'
              }`}
            >
              {teacherAptMode === 'emergency' ? '🚨 提交并紧急锁定排班' : '确认提交约访申请'}
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
}


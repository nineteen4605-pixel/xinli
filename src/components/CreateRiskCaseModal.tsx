import React, { useState, useEffect } from 'react';
import {
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  Checkbox,
  Button,
  message,
  Card,
  Alert,
  Divider,
  Space,
  Tag
} from 'antd';
import {
  SafetyOutlined,
  AlertOutlined,
  CalendarOutlined,
  UserOutlined,
  FileTextOutlined,
  CheckSquareOutlined,
  PlusOutlined
} from '@ant-design/icons';
import { isFullBusinessRoleUI } from '../utils/roleAccess';
import dayjs from 'dayjs';
import axios from 'axios';

const { TextArea } = Input;
const Option = Select.Option as any;

const API_BASE_URL = '/api';
const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

interface CreateRiskCaseModalProps {
  visible: boolean;
  onCancel: () => void;
  onSuccess: (newCase: any) => void;
  initialStudent?: any;
  initialSourceType?: string;
  initialSourceId?: string | number;
  initialSourceSummary?: string;
  initialWarningLevel?: number;
}

export const CreateRiskCaseModal: React.FC<CreateRiskCaseModalProps> = ({
  visible,
  onCancel,
  onSuccess,
  initialStudent,
  initialSourceType = 'MANUAL',
  initialSourceId,
  initialSourceSummary = '',
  initialWarningLevel = 2
}) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<any>(initialStudent || null);
  const [currentLevel, setCurrentLevel] = useState<number>(initialWarningLevel || 2);
  const [autoTasks, setAutoTasks] = useState<Array<{ title: string; category: string; targetRole: string; daysOffset: number; checked: boolean }>>([]);

  // Fetch student list & teachers
  useEffect(() => {
    if (visible) {
      axiosInstance.get('/students?limit=200').then((res) => {
        if (Array.isArray(res.data)) {
          setStudents(res.data);
        } else if (res.data?.students) {
          setStudents(res.data.students);
        }
      }).catch(console.error);

      axiosInstance.get('/users').then((res) => {
        if (Array.isArray(res.data)) {
          setTeachers(res.data.filter((u: any) => u.role === 'psychology_teacher' || isFullBusinessRoleUI(u.role)));
        }
      }).catch(console.error);
    }
  }, [visible]);

  // Update templates when level changes
  const updateDefaultTasks = (level: number) => {
    let tasks: Array<{ title: string; category: string; targetRole: string; daysOffset: number; checked: boolean }> = [];
    if (level === 1) {
      tasks = [
        { title: '即刻家校医疗危机联动与24小时安全监护告知', category: 'PARENT_COMMUNICATION', targetRole: 'psychology_teacher', daysOffset: 1, checked: true },
        { title: '心理中心一对一深度危机评估与稳定化面谈', category: 'PSYCHOLOGY_SESSION', targetRole: 'psychology_teacher', daysOffset: 1, checked: true },
        { title: '指导班主任制定在校安全监护与课间专人陪伴方案', category: 'CLASSROOM_CARE', targetRole: 'head_teacher', daysOffset: 2, checked: true },
        { title: '三日危机干预成效追踪与医疗复诊跟进', category: 'MEDICAL_TRANSFER', targetRole: 'psychology_teacher', daysOffset: 3, checked: true }
      ];
    } else if (level === 2) {
      tasks = [
        { title: '心理中心建立专项咨询预约与首轮评估面谈', category: 'PSYCHOLOGY_SESSION', targetRole: 'psychology_teacher', daysOffset: 2, checked: true },
        { title: '班主任开展同理心谈心与学业/同伴支持观察', category: 'CLASSROOM_CARE', targetRole: 'head_teacher', daysOffset: 3, checked: true },
        { title: '与监护人家校协同沟通了解近期家庭重大事件', category: 'PARENT_COMMUNICATION', targetRole: 'head_teacher', daysOffset: 5, checked: true },
        { title: '首周干预效果复评与状态记录', category: 'OTHER', targetRole: 'psychology_teacher', daysOffset: 7, checked: true }
      ];
    } else if (level === 3) {
      tasks = [
        { title: '班主任日常情绪关怀与课堂学习状态微观察', category: 'CLASSROOM_CARE', targetRole: 'head_teacher', daysOffset: 5, checked: true },
        { title: '心理老师成长性谈话或情绪宣泄疏导', category: 'PSYCHOLOGY_SESSION', targetRole: 'psychology_teacher', daysOffset: 7, checked: true },
        { title: '双周状态随访与风险评估', category: 'OTHER', targetRole: 'psychology_teacher', daysOffset: 14, checked: true }
      ];
    } else {
      tasks = [
        { title: '班主任每月一次常规谈心与成长关怀记录', category: 'CLASSROOM_CARE', targetRole: 'head_teacher', daysOffset: 15, checked: true },
        { title: '月度常态观察与归档跟进', category: 'OTHER', targetRole: 'psychology_teacher', daysOffset: 30, checked: true }
      ];
    }
    setAutoTasks(tasks);
  };

  useEffect(() => {
    if (visible) {
      const level = initialWarningLevel || 2;
      setCurrentLevel(level);
      updateDefaultTasks(level);
      setSelectedStudent(initialStudent || null);

      let reviewDays = 7;
      if (level === 1) reviewDays = 3;
      else if (level === 2) reviewDays = 7;
      else if (level === 3) reviewDays = 14;
      else if (level === 4) reviewDays = 30;

      form.setFieldsValue({
        studentId: initialStudent?.id,
        warningLevel: level,
        title: initialStudent ? `关于 ${initialStudent.name} 的心理风险干预案件` : '',
        triggerEvents: initialSourceSummary || '',
        sourceType: initialSourceType || 'MANUAL',
        sourceId: initialSourceId ? String(initialSourceId) : '',
        sourceSummary: initialSourceSummary || '',
        nextReviewDate: dayjs().add(reviewDays, 'day'),
        syncStudentWarningLevel: false,
        headTeacherGuidance: '请班主任保持日常正面鼓励，密切观察学生课堂出勤、同伴交往及情绪状态变化；如遇突发剧烈情绪波动或异常行为，请立即联系心理老师。'
      });
    }
  }, [visible, initialStudent, initialWarningLevel, initialSourceType, initialSourceId, initialSourceSummary]);

  const handleLevelChange = (lvl: number) => {
    setCurrentLevel(lvl);
    updateDefaultTasks(lvl);
    let reviewDays = 7;
    if (lvl === 1) reviewDays = 3;
    else if (lvl === 2) reviewDays = 7;
    else if (lvl === 3) reviewDays = 14;
    else if (lvl === 4) reviewDays = 30;
    form.setFieldsValue({
      nextReviewDate: dayjs().add(reviewDays, 'day')
    });
  };

  const handleStudentSelect = (studentId: number) => {
    const s = students.find((item) => item.id === studentId);
    setSelectedStudent(s);
    if (s) {
      form.setFieldsValue({
        title: `关于 ${s.name} (${s.grade || ''}${s.class || ''}) 的心理风险干预案件`
      });
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const tasksToCreate = autoTasks
        .filter((t) => t.checked)
        .map((t) => ({
          title: t.title,
          category: t.category,
          targetRole: t.targetRole,
          dueDate: dayjs().add(t.daysOffset, 'day').format('YYYY-MM-DD')
        }));

      const payload = {
        studentId: values.studentId,
        title: values.title,
        warningLevel: values.warningLevel,
        triggerEvents: values.triggerEvents,
        sourceType: values.sourceType || 'MANUAL',
        sourceId: values.sourceId || null,
        sourceSummary: values.sourceSummary || values.triggerEvents || null,
        responsibleUserId: values.responsibleUserId || null,
        nextReviewDate: values.nextReviewDate ? values.nextReviewDate.format('YYYY-MM-DD') : null,
        headTeacherGuidance: values.headTeacherGuidance || null,
        confidentialNotes: values.confidentialNotes || null,
        syncStudentWarningLevel: !!values.syncStudentWarningLevel,
        initialTasks: tasksToCreate
      };

      const res = await axiosInstance.post('/risk-cases', payload);
      message.success('心理风险案件创建成功，并已自动下发干预任务闭环！');
      onSuccess(res.data);
      form.resetFields();
    } catch (err: any) {
      console.error('Create risk case error:', err);
      const errMsg = err?.response?.data?.error || err?.message || '创建案件失败，请检查输入';
      message.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const getLevelDefinition = (lvl: number) => {
    switch (lvl) {
      case 1:
        return { label: '一级 (危机级/最高危)', color: 'red', desc: '极高度危机风险，伴随严重情绪危象或自伤言行，需24小时密切监护与紧急医疗家校联动' };
      case 2:
        return { label: '二级 (重点预警)', color: 'orange', desc: '中重度情绪抑郁焦虑与社交回避，伴明显睡眠困扰及学业受阻，需每周固定心理面谈及跟进' };
      case 3:
        return { label: '三级 (关注预警)', color: 'gold', desc: '轻度适应不良、考试焦虑或人际冲突，双周常态关怀与心理老师跟进' };
      case 4:
        return { label: '四级 (重点关怀)', color: 'blue', desc: '特殊家庭背景或过往心理困扰史，当前情绪整体平稳，保持月度常态关怀观察' };
      default:
        return { label: '未知等级', color: 'default', desc: '' };
    }
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-2 text-white font-bold text-lg">
          <SafetyOutlined className="text-cyan-400 text-xl" />
          <span>创建心理风险事件案件 (Risk Case)</span>
        </div>
      }
      open={visible}
      onCancel={onCancel}
      width={780}
      footer={[
        <Button key="cancel" onClick={onCancel}>
          取消
        </Button>,
        <Button
          key="submit"
          type="primary"
          loading={submitting}
          onClick={handleSubmit}
          className="bg-indigo-600 hover:bg-indigo-700"
        >
          确认立案并下发干预任务
        </Button>
      ]}
      destroyOnClose
    >
      <Alert
        type="info"
        showIcon
        className="mb-4 text-xs"
        message="案件管理与闭环规范"
        description="立案将自动生成案件编号、责任人及标准化干预任务流；案件等级为案件专有评级，与学生档案正式预警等级解耦管理，可选择性联动同步。"
      />

      <Form form={form} layout="vertical">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Form.Item
            name="studentId"
            label="目标学生"
            rules={[{ required: true, message: '请选择学生' }]}
          >
            <Select
              showSearch
              placeholder="搜索或选择学生"
              optionFilterProp="children"
              onChange={handleStudentSelect}
              disabled={!!initialStudent}
            >
              {students.map((s) => (
                <Option key={s.id} value={s.id}>
                  {s.name} - {s.grade} {s.class} ({s.studentNumber || '无学号'})
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            name="warningLevel"
            label="案件风险等级 (Case Level)"
            rules={[{ required: true, message: '请选择案件风险等级' }]}
          >
            <Select onChange={handleLevelChange}>
              <Option value={1}>
                <span className="text-red-600 font-bold">● 一级 (危机级/最高危)</span>
              </Option>
              <Option value={2}>
                <span className="text-orange-500 font-bold">● 二级 (重点预警)</span>
              </Option>
              <Option value={3}>
                <span className="text-amber-500 font-bold">● 三级 (关注预警)</span>
              </Option>
              <Option value={4}>
                <span className="text-blue-500 font-bold">● 四级 (重点关怀)</span>
              </Option>
            </Select>
          </Form.Item>
        </div>

        {/* Level Description Card */}
        <div className="bg-white/5 p-3 rounded-xl border border-white/10 mb-4 text-xs">
          <div className="flex items-center gap-2 mb-1">
            <Tag color={getLevelDefinition(currentLevel).color}>
              {getLevelDefinition(currentLevel).label}
            </Tag>
            <span className="text-slate-400 font-medium">处置标准:</span>
          </div>
          <p className="text-slate-300 mb-0">{getLevelDefinition(currentLevel).desc}</p>
        </div>

        <Form.Item
          name="title"
          label="案件名称 / 主题"
          rules={[{ required: true, message: '请输入案件名称' }]}
        >
          <Input placeholder="例：关于 张三 的考前中度焦虑与失眠干预案件" />
        </Form.Item>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Form.Item name="sourceType" label="风险线索来源">
            <Select>
              <Option value="MANUAL">教师主动上报 / 发现</Option>
              <Option value="TRACKING">班主任日常观察 / 随访</Option>
              <Option value="INCIDENT">校园突发危机事件</Option>
              <Option value="ASSESSMENT">量表心理测评预警</Option>
              <Option value="CONSULTATION">心理咨询面谈发现</Option>
            </Select>
          </Form.Item>

          <Form.Item name="responsibleUserId" label="指定负责心理老师">
            <Select placeholder="请选择负责老师（可选）" allowClear>
              {teachers.map((t) => (
                <Option key={t.id} value={t.id}>
                  {t.name} ({t.role === 'admin' ? '管理员' : t.role === 'moral_leader' ? '德育管理' : '心理老师'})
                </Option>
              ))}
            </Select>
          </Form.Item>
        </div>

        <Form.Item
          name="triggerEvents"
          label="风险诱因 / 核心问题描述"
          rules={[{ required: true, message: '请输入风险诱因或核心表现' }]}
        >
          <TextArea
            rows={3}
            placeholder="详细记录学生当前心理状态、触发事件、言行表现、躯体症状、人际或家庭冲突等关键信息..."
          />
        </Form.Item>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Form.Item
            name="nextReviewDate"
            label="首次复评期限"
            rules={[{ required: true, message: '请设置复评日期' }]}
          >
            <DatePicker className="w-full" format="YYYY-MM-DD" />
          </Form.Item>

          <Form.Item name="syncStudentWarningLevel" valuePropName="checked" className="pt-7">
            <Checkbox>
              <span className="text-xs text-slate-700">
                同时将该等级同步为学生档案【正式预警等级】
              </span>
            </Checkbox>
          </Form.Item>
        </div>

        <Form.Item
          name="headTeacherGuidance"
          label="共享给班主任的关怀指导建议 (班主任可见)"
        >
          <TextArea
            rows={2}
            placeholder="给班主任的班级日常照料、观察焦点与沟通建议..."
          />
        </Form.Item>

        <Form.Item
          name="confidentialNotes"
          label="心理老师临床保密笔录 (仅心理老师与管理员可见)"
        >
          <TextArea
            rows={2}
            placeholder="临床评估细节、督导要点、家庭隐私敏感信息等..."
          />
        </Form.Item>

        <Divider orientation="left" className="text-xs font-bold text-slate-500">
          <CheckSquareOutlined className="mr-1 text-indigo-500" />
          自动下发的干预任务列表 (可根据实际情况勾选)
        </Divider>

        <div className="space-y-2 mb-4">
          {autoTasks.map((task, idx) => (
            <div
              key={idx}
              className={`p-2.5 rounded-xl border transition-all flex items-center justify-between ${
                task.checked
                  ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={task.checked}
                  onChange={(e) => {
                    const newTasks = [...autoTasks];
                    newTasks[idx].checked = e.target.checked;
                    setAutoTasks(newTasks);
                  }}
                />
                <span className="text-xs font-medium">{task.title}</span>
              </div>
              <div className="flex items-center gap-2">
                <Tag color={task.targetRole === 'head_teacher' ? 'cyan' : 'purple'} className="text-[10px]">
                  {task.targetRole === 'head_teacher' ? '班主任执行' : '心理老师执行'}
                </Tag>
                <span className="text-[10px] font-mono text-slate-500">
                  {task.daysOffset}天内完成
                </span>
              </div>
            </div>
          ))}
        </div>
      </Form>
    </Modal>
  );
};

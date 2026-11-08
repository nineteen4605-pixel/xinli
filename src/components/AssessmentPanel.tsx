import React, { useState, useEffect, useCallback } from 'react';
import {
  Button,
  Tag,
  Space,
  Modal,
  Form,
  Input,
  Select,
  Radio,
  message,
  Card as AntdCard,
  Descriptions,
  Alert,
  Popconfirm,
  Spin,
  Divider,
  Empty
} from 'antd';
import {
  FileTextOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  ClockCircleOutlined,
  UserOutlined,
  EditOutlined,
  SafetyCertificateOutlined,
  AuditOutlined
} from '@ant-design/icons';
import { ShieldCheck, ShieldAlert, Sparkles, Stethoscope, HeartHandshake } from 'lucide-react';
import dayjs from 'dayjs';
import axios from 'axios';
import { isFullBusinessRoleUI } from '../utils/roleAccess';

const Card = AntdCard as any;
const { TextArea } = Input;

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

export interface AssessmentPanelProps {
  signalId: string;
  signalNo?: string;
  studentId?: number;
  studentName?: string;
  currentUser?: any;
  signalStatus?: string;
  onSignalStatusChange?: (newStatus: string) => void;
}

export const AssessmentPanel: React.FC<AssessmentPanelProps> = ({
  signalId,
  signalNo,
  studentId,
  studentName,
  currentUser,
  signalStatus,
  onSignalStatusChange
}) => {
  const userRole = currentUser?.role;
  const isHeadTeacher = userRole === 'head_teacher' || userRole === 'homeroom_teacher';
  const isPsychologyTeacher = userRole === 'psychology_teacher';
  const isFullBusiness = isFullBusinessRoleUI(userRole);
  const isGradeDirector = userRole === 'grade_director';
  const canOperate = isPsychologyTeacher || isFullBusiness;

  const [assessments, setAssessments] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Create modal state
  const [createModalVisible, setCreateModalVisible] = useState<boolean>(false);
  const [createSubmitting, setCreateSubmitting] = useState<boolean>(false);
  const [createForm] = Form.useForm();

  // Edit modal state
  const [editModalVisible, setEditModalVisible] = useState<boolean>(false);
  const [editSubmitting, setEditSubmitting] = useState<boolean>(false);
  const [editingAssessment, setEditingAssessment] = useState<any>(null);
  const [editForm] = Form.useForm();

  // Quick decision modal state
  const [decisionModalVisible, setDecisionModalVisible] = useState<boolean>(false);
  const [decisionSubmitting, setDecisionSubmitting] = useState<boolean>(false);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const [decisionForm] = Form.useForm();

  // Fetch assessments for this signal
  const fetchAssessments = useCallback(async () => {
    if (!signalId) return;
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/risk-signals/${signalId}/assessments`);
      setAssessments(res.data.assessments || []);
    } catch (err: any) {
      console.error('Fetch assessments error:', err);
      message.error(err.response?.data?.error || '加载心理评估记录失败');
    } finally {
      setLoading(false);
    }
  }, [signalId]);

  useEffect(() => {
    fetchAssessments();
  }, [fetchAssessments]);

  // Handle create assessment
  const handleCreateSubmit = async (values: any) => {
    setCreateSubmitting(true);
    try {
      const res = await axiosInstance.post(`/risk-signals/${signalId}/assessments`, {
        assessmentType: values.assessmentType,
        riskLevel: values.riskLevel,
        riskFactors: values.riskFactors,
        protectiveFactors: values.protectiveFactors,
        interviewSummary: values.interviewSummary,
        professionalJudgment: values.professionalJudgment,
        recommendations: values.recommendations,
        decision: values.decision,
        assessmentDate: values.assessmentDate ? values.assessmentDate.format('YYYY-MM-DD HH:mm:ss') : undefined
      });

      message.success('专业心理评估记录创建成功');
      setCreateModalVisible(false);
      createForm.resetFields();
      fetchAssessments();

      if (res.data.signalStatus && onSignalStatusChange) {
        onSignalStatusChange(res.data.signalStatus);
      }
    } catch (err: any) {
      message.error(err.response?.data?.error || '创建评估记录失败');
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Open edit modal
  const handleOpenEdit = (assessment: any) => {
    setEditingAssessment(assessment);
    editForm.setFieldsValue({
      assessmentType: assessment.assessmentType,
      riskLevel: assessment.riskLevel,
      riskFactors: assessment.riskFactors,
      protectiveFactors: assessment.protectiveFactors,
      interviewSummary: assessment.interviewSummary,
      professionalJudgment: assessment.professionalJudgment,
      recommendations: assessment.recommendations,
      decision: assessment.decision
    });
    setEditModalVisible(true);
  };

  // Submit edit
  const handleEditSubmit = async (values: any) => {
    if (!editingAssessment) return;
    setEditSubmitting(true);
    try {
      await axiosInstance.put(`/assessments/${editingAssessment.id}`, values);
      message.success('心理评估记录修改成功');
      setEditModalVisible(false);
      fetchAssessments();
    } catch (err: any) {
      message.error(err.response?.data?.error || '修改评估记录失败');
    } finally {
      setEditSubmitting(false);
    }
  };

  // Quick decision change
  const handleOpenDecisionModal = (assessmentId: string, currentDecision?: string) => {
    setSelectedAssessmentId(assessmentId);
    decisionForm.setFieldsValue({
      decision: currentDecision || 'CONFIRM_CASE',
      note: ''
    });
    setDecisionModalVisible(true);
  };

  const handleDecisionSubmit = async (values: any) => {
    if (!selectedAssessmentId) return;
    setDecisionSubmitting(true);
    try {
      const res = await axiosInstance.post(`/api/assessments/${selectedAssessmentId}/decision`, {
        decision: values.decision,
        note: values.note
      });
      message.success(res.data?.message || '评估研判决策已生效');
      setDecisionModalVisible(false);
      fetchAssessments();

      if (res.data.signalStatus && onSignalStatusChange) {
        onSignalStatusChange(res.data.signalStatus);
      }
    } catch (err: any) {
      message.error(err.response?.data?.error || '决策执行失败');
    } finally {
      setDecisionSubmitting(false);
    }
  };

  // Decision tag renderer
  const renderDecisionTag = (decision: string) => {
    switch (decision) {
      case 'CONFIRM_CASE':
        return <Tag color="error" className="font-bold">确认风险案源 (CONFIRM_CASE)</Tag>;
      case 'CONTINUE_OBSERVATION':
        return <Tag color="processing" className="font-bold">持续关注研判 (CONTINUE_OBSERVATION)</Tag>;
      case 'REJECT_SIGNAL':
        return <Tag color="default" className="font-bold">排除无异常 (REJECT_SIGNAL)</Tag>;
      case 'NEED_MORE_INFO':
        return <Tag color="warning" className="font-bold">需补充信息 (NEED_MORE_INFO)</Tag>;
      default:
        return <Tag>{decision || '未评估'}</Tag>;
    }
  };

  // Risk Level badge
  const renderRiskLevel = (level: number) => {
    switch (level) {
      case 4:
        return <Tag color="red" className="font-bold">建议等级：一级 (高危)</Tag>;
      case 3:
        return <Tag color="volcano" className="font-bold">建议等级：二级 (重点)</Tag>;
      case 2:
        return <Tag color="orange" className="font-bold">建议等级：三级 (追踪)</Tag>;
      case 1:
        return <Tag color="blue" className="font-bold">建议等级：四级 (关注)</Tag>;
      default:
        return <Tag color="green" className="font-bold">建议等级：0级 (正常)</Tag>;
    }
  };

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Stethoscope size={18} className="text-cyan-400" />
          <h4 className="font-bold text-white text-sm m-0">
            专业心理评估研判记录 (Assessment Workflow)
          </h4>
          <Tag color="purple" className="text-xs">
            {assessments.length} 次研判
          </Tag>
        </div>

        {canOperate && (
          <Button
            type="primary"
            size="small"
            icon={<PlusOutlined />}
            onClick={() => {
              createForm.resetFields();
              createForm.setFieldsValue({
                assessmentType: 'INITIAL',
                riskLevel: 2,
                decision: 'NEED_MORE_INFO'
              });
              setCreateModalVisible(true);
            }}
            className="bg-indigo-600 hover:bg-indigo-700 font-medium text-xs rounded-lg"
          >
            发起专业研判评估
          </Button>
        )}
      </div>

      {/* Head Teacher Privacy & Masking Notice */}
      {isHeadTeacher && (
        <Alert
          type="info"
          showIcon
          icon={<ShieldCheck size={18} className="text-blue-600" />}
          message="保密协同提示：临床研判档案受保密法规保护"
          description={
            <div className="text-xs text-slate-600 space-y-1">
              <div>
                根据教育部心理健康保密规范，临床面谈摘要、详细心理诊断分析属于专职心理教师归档记录，已进行脱敏保护。
              </div>
              <div className="font-medium text-blue-700">
                班主任职责指引：请查看下方【协同指引与状态】，积极协同关注学生日常在校状态、情绪波动与同伴交往。
              </div>
            </div>
          }
          className="rounded-xl border-blue-200 bg-blue-50/70"
        />
      )}

      {/* Grade Director Management Notice */}
      {isGradeDirector && (
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs text-slate-500 flex items-center gap-2">
          <AuditOutlined className="text-slate-400 text-sm" />
          <span>管理座舱视角：已为您展示年级宏观研判结论与干预建议，受试面谈原始文本不予展示。</span>
        </div>
      )}

      {/* Assessments List */}
      {loading ? (
        <div className="py-8 text-center text-slate-400">
          <Spin size="small" /> 正在加载专业评估研判记录...
        </div>
      ) : assessments.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6 text-center">
          <Empty
            description={
              <span className="text-xs text-slate-400">
                {isHeadTeacher
                  ? '专职心理教师正在介入研判中，暂未录入评估记录'
                  : '该线索暂未录入心理教师专业评估记录，点击上方按钮发起专业研判'}
              </span>
            }
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {assessments.map((record, index) => {
            const isAssessor = record.assessorId === currentUser?.id || record.assessor?.id === currentUser?.id;
            return (
              <Card
                key={record.id || index}
                size="small"
                className="rounded-2xl border border-slate-200/90 shadow-sm hover:border-indigo-200 transition-colors"
              >
                {/* Record Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Tag color="geekblue" className="font-bold">
                      {record.assessmentType === 'INITIAL'
                        ? '初次研判'
                        : record.assessmentType === 'CRISIS'
                        ? '危机研判'
                        : '跟进评估'}
                    </Tag>
                    {record.riskLevel !== undefined && renderRiskLevel(record.riskLevel)}
                    {renderDecisionTag(record.decision)}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <ClockCircleOutlined />
                    <span>{dayjs(record.assessmentDate || record.createdAt).format('YYYY-MM-DD HH:mm')}</span>
                    <span>·</span>
                    <UserOutlined />
                    <span className="text-slate-600 font-medium">{record.assessor?.name || '心理教师'}</span>
                  </div>
                </div>

                {/* Content: Head Teacher View (Strictly Masked) */}
                {isHeadTeacher ? (
                  <div className="pt-3 space-y-3">
                    <div className="p-3 bg-white/5 border border-white/10 rounded-xl text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">研判状态：</span>
                        <span className="font-bold text-white">
                          {record.isCompleted ? '已完成专业评估' : '正在评估中'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">协同需要：</span>
                        <span className={`font-bold ${record.needCollaboration ? 'text-amber-400' : 'text-slate-300'}`}>
                          {record.needCollaboration ? '需要班主任协助在校关爱' : '常规关注'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">研判结论建议：</span>
                        <span className="text-slate-200 font-mono">
                          {record.decision === 'CONFIRM_CASE'
                            ? '确认风险案源（等待转入正式干预）'
                            : record.decision === 'CONTINUE_OBSERVATION'
                            ? '保持在校日常情绪与出勤观察'
                            : record.decision === 'REJECT_SIGNAL'
                            ? '暂未发现显著风险指征'
                            : '心理中心正在进一步了解情况'}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Content: Psychology Teacher & Admin Full Clinical View */
                  <div className="pt-3 space-y-3 text-xs">
                    {/* Risk & Protective Factors */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                        <div className="font-bold text-rose-300 mb-1 flex items-center gap-1">
                          <ShieldAlert size={13} />
                          风险诱因与指征：
                        </div>
                        <div className="text-slate-300 whitespace-pre-wrap">
                          {record.riskFactors || '无明确指征'}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                        <div className="font-bold text-emerald-300 mb-1 flex items-center gap-1">
                          <ShieldCheck size={13} />
                          保护性与支持因素：
                        </div>
                        <div className="text-slate-300 whitespace-pre-wrap">
                          {record.protectiveFactors || '无记录'}
                        </div>
                      </div>
                    </div>

                    {/* Interview Summary (Excluded for grade director) */}
                    {!isGradeDirector && (
                      <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                        <div className="font-bold text-slate-300 mb-1 flex items-center gap-1">
                          <FileTextOutlined className="text-cyan-400" />
                          面谈摘要与学生核心自述：
                        </div>
                        <div className="text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {record.interviewSummary || '未填写面谈摘要'}
                        </div>
                      </div>
                    )}

                    {/* Professional Clinical Judgment (Excluded for grade director) */}
                    {!isGradeDirector && (
                      <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                        <div className="font-bold text-indigo-300 mb-1 flex items-center gap-1">
                          <Sparkles size={13} className="text-cyan-400" />
                          心理教师专业临床判断：
                        </div>
                        <div className="text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {record.professionalJudgment || '未填写专业判断'}
                        </div>
                      </div>
                    )}

                    {/* Recommendations (Visible to Psychology Teacher & Grade Director) */}
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                      <div className="font-bold text-amber-300 mb-1 flex items-center gap-1">
                        <HeartHandshake size={13} className="text-amber-400" />
                        跟进干预与协同建议：
                      </div>
                      <div className="text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {record.recommendations || '无跟进建议'}
                      </div>
                    </div>

                    {/* Actions bar for Psychology Teacher & Admin */}
                    {canOperate && (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                        <Button
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => handleOpenEdit(record)}
                          disabled={!isAssessor && !isFullBusiness}
                          className="text-xs"
                        >
                          编辑评估
                        </Button>
                        <Button
                          size="small"
                          type="primary"
                          onClick={() => handleOpenDecisionModal(record.id, record.decision)}
                          className="bg-indigo-600 hover:bg-indigo-700 text-xs"
                        >
                          更新决策
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Create Assessment */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-indigo-700">
            <Stethoscope size={18} />
            <span>发起专业心理评估研判 (Assessment Record)</span>
          </div>
        }
        open={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        footer={null}
        width={720}
        destroyOnClose
      >
        <Form
          form={createForm}
          layout="vertical"
          onFinish={handleCreateSubmit}
          initialValues={{
            assessmentType: 'INITIAL',
            riskLevel: 2,
            decision: 'NEED_MORE_INFO'
          }}
          className="pt-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Form.Item
              name="assessmentType"
              label="评估研判类型"
              rules={[{ required: true, message: '请选择评估类型' }]}
            >
              <Select
                options={[
                  { value: 'INITIAL', label: '初次研判 (INITIAL)' },
                  { value: 'FOLLOW_UP', label: '跟进评估 (FOLLOW_UP)' },
                  { value: 'CRISIS', label: '危机研判 (CRISIS)' }
                ]}
              />
            </Form.Item>

            <Form.Item
              name="riskLevel"
              label="评估后建议预警等级"
              rules={[{ required: true, message: '请选择建议等级' }]}
              extra="注：仅为专业研判建议，不会直接修改学生档案官方预警等级"
            >
              <Select
                options={[
                  { value: 0, label: '0级 - 正常 / 无需预警' },
                  { value: 1, label: '1级 - 四级关注 (轻微情绪困扰)' },
                  { value: 2, label: '2级 - 三级追踪 (中度情绪障碍或人际适应不良)' },
                  { value: 3, label: '3级 - 二级重点 (严重情绪障碍、自伤冲动)' },
                  { value: 4, label: '4级 - 一级高危 (明确危机指征、紧急干预)' }
                ]}
              />
            </Form.Item>
          </div>

          <Form.Item
            name="riskFactors"
            label="风险诱因与临床指征"
            rules={[{ required: true, message: '请填写风险因素' }]}
            extra="如：持续两周情绪低落、学业重压失眠、亲子剧烈冲突、社交孤立言语消极等"
          >
            <TextArea rows={3} placeholder="详细描述学生当前所面临的风险诱因与临床指征..." />
          </Form.Item>

          <Form.Item
            name="protectiveFactors"
            label="保护性与支持因素"
            extra="如：家庭关爱度、重要同伴支持、个人求助动机、兴趣爱好与安全契约意识"
          >
            <TextArea rows={2} placeholder="填写该生的保护性资源（有益于缓解风险的因素）..." />
          </Form.Item>

          <Form.Item
            name="interviewSummary"
            label="面谈摘要与重点自述"
            rules={[{ required: true, message: '请填写面谈摘要' }]}
            extra="记录面谈过程核心要点、主要诉求与情绪眼神/躯体反应（班主任端严格屏蔽）"
          >
            <TextArea rows={3} placeholder="记录面谈倾听过程与学生重要自述..." />
          </Form.Item>

          <Form.Item
            name="professionalJudgment"
            label="心理教师专业临床判断"
            rules={[{ required: true, message: '请填写专业判断' }]}
            extra="归因诊断、动力学评估、危机程度定性（班主任端严格屏蔽）"
          >
            <TextArea rows={3} placeholder="心理教师专业临床判断与归因分析..." />
          </Form.Item>

          <Form.Item
            name="recommendations"
            label="干预建议措施与家校协同方案"
            rules={[{ required: true, message: '请填写跟进建议' }]}
            extra="建议采取的措施，如家校联动、持续心理辅导、医院专科转介、班主任在校常规关爱等"
          >
            <TextArea rows={3} placeholder="提出具体的干预与保护性跟进方案..." />
          </Form.Item>

          <Form.Item
            name="decision"
            label="研判决策结论"
            rules={[{ required: true, message: '请选择研判决策' }]}
            extra="CONFIRM_CASE将线索变更为CONFIRMED（后续可正式建案），REJECT_SIGNAL变更为REJECTED"
          >
            <Radio.Group className="w-full">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Radio value="CONFIRM_CASE" className="p-2 border border-rose-200 rounded-xl bg-rose-50/50">
                  <span className="font-bold text-rose-700">确认风险案源 (CONFIRM_CASE)</span>
                  <div className="text-[11px] text-slate-500">线索转为CONFIRMED，后续可一键立案转干预</div>
                </Radio>
                <Radio value="CONTINUE_OBSERVATION" className="p-2 border border-blue-200 rounded-xl bg-blue-50/50">
                  <span className="font-bold text-blue-700">持续跟进观察 (CONTINUE_OBSERVATION)</span>
                  <div className="text-[11px] text-slate-500">维持ASSESSING状态，保持日常情绪与行为追踪</div>
                </Radio>
                <Radio value="REJECT_SIGNAL" className="p-2 border border-slate-200 rounded-xl bg-slate-50">
                  <span className="font-bold text-slate-700">排除无异常 (REJECT_SIGNAL)</span>
                  <div className="text-[11px] text-slate-500">评估后确认无风险指征，归档排除线索</div>
                </Radio>
                <Radio value="NEED_MORE_INFO" className="p-2 border border-amber-200 rounded-xl bg-amber-50/50">
                  <span className="font-bold text-amber-700">需补充信息 (NEED_MORE_INFO)</span>
                  <div className="text-[11px] text-slate-500">需协同家长或班主任进一步了解背景</div>
                </Radio>
              </div>
            </Radio.Group>
          </Form.Item>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <Button onClick={() => setCreateModalVisible(false)}>取消</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={createSubmitting}
              className="bg-indigo-600 hover:bg-indigo-700 font-bold"
            >
              提交专业研判记录并归档
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal: Edit Assessment */}
      <Modal
        title="修改专业心理评估记录"
        open={editModalVisible}
        onCancel={() => setEditModalVisible(false)}
        footer={null}
        width={720}
        destroyOnClose
      >
        <Form
          form={editForm}
          layout="vertical"
          onFinish={handleEditSubmit}
          className="pt-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Form.Item name="assessmentType" label="评估类型" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 'INITIAL', label: '初次研判 (INITIAL)' },
                  { value: 'FOLLOW_UP', label: '跟进评估 (FOLLOW_UP)' },
                  { value: 'CRISIS', label: '危机研判 (CRISIS)' }
                ]}
              />
            </Form.Item>

            <Form.Item name="riskLevel" label="建议预警等级" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 0, label: '0级 - 正常' },
                  { value: 1, label: '1级 - 四级关注' },
                  { value: 2, label: '2级 - 三级追踪' },
                  { value: 3, label: '3级 - 二级重点' },
                  { value: 4, label: '4级 - 一级高危' }
                ]}
              />
            </Form.Item>
          </div>

          <Form.Item name="riskFactors" label="风险因素" rules={[{ required: true }]}>
            <TextArea rows={3} />
          </Form.Item>

          <Form.Item name="protectiveFactors" label="保护性因素">
            <TextArea rows={2} />
          </Form.Item>

          <Form.Item name="interviewSummary" label="面谈摘要" rules={[{ required: true }]}>
            <TextArea rows={3} />
          </Form.Item>

          <Form.Item name="professionalJudgment" label="心理教师专业判断" rules={[{ required: true }]}>
            <TextArea rows={3} />
          </Form.Item>

          <Form.Item name="recommendations" label="干预建议措施" rules={[{ required: true }]}>
            <TextArea rows={3} />
          </Form.Item>

          <Form.Item name="decision" label="研判决策" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'CONFIRM_CASE', label: '确认风险案源 (CONFIRM_CASE)' },
                { value: 'CONTINUE_OBSERVATION', label: '持续观察 (CONTINUE_OBSERVATION)' },
                { value: 'REJECT_SIGNAL', label: '排除无风险 (REJECT_SIGNAL)' },
                { value: 'NEED_MORE_INFO', label: '需补充信息 (NEED_MORE_INFO)' }
              ]}
            />
          </Form.Item>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <Button onClick={() => setEditModalVisible(false)}>取消</Button>
            <Button type="primary" htmlType="submit" loading={editSubmitting} className="bg-indigo-600">
              保存修改
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal: Update Decision */}
      <Modal
        title="更新评估研判决策"
        open={decisionModalVisible}
        onCancel={() => setDecisionModalVisible(false)}
        footer={null}
        destroyOnClose
      >
        <Form
          form={decisionForm}
          layout="vertical"
          onFinish={handleDecisionSubmit}
          className="pt-2"
        >
          <Form.Item
            name="decision"
            label="目标研判决策"
            rules={[{ required: true, message: '请选择决策类型' }]}
          >
            <Radio.Group className="w-full space-y-2">
              <Radio value="CONFIRM_CASE" className="w-full p-2.5 border rounded-xl bg-rose-50/40 border-rose-200">
                <span className="font-bold text-rose-700">确认风险案源 (CONFIRM_CASE)</span>
                <span className="text-xs text-slate-400 block">线索变更为CONFIRMED，解除研判锁定，允许转入正式案件库</span>
              </Radio>
              <Radio value="CONTINUE_OBSERVATION" className="w-full p-2.5 border rounded-xl bg-blue-50/40 border-blue-200">
                <span className="font-bold text-blue-700">持续关注研判 (CONTINUE_OBSERVATION)</span>
                <span className="text-xs text-slate-400 block">线索保持ASSESSING状态，协同班主任进行日常关怀</span>
              </Radio>
              <Radio value="REJECT_SIGNAL" className="w-full p-2.5 border rounded-xl bg-slate-50 border-slate-200">
                <span className="font-bold text-slate-700">排除无异常 (REJECT_SIGNAL)</span>
                <span className="text-xs text-slate-400 block">排除误报，线索流转为REJECTED</span>
              </Radio>
              <Radio value="NEED_MORE_INFO" className="w-full p-2.5 border rounded-xl bg-amber-50/40 border-amber-200">
                <span className="font-bold text-amber-700">需补充更多背景 (NEED_MORE_INFO)</span>
                <span className="text-xs text-slate-400 block">维持ASSESSING状态</span>
              </Radio>
            </Radio.Group>
          </Form.Item>

          <Form.Item name="note" label="决策说明 / 补充研判意见">
            <TextArea rows={3} placeholder="可填写本次决策依据与说明（将同步记入系统审计日志）..." />
          </Form.Item>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <Button onClick={() => setDecisionModalVisible(false)}>取消</Button>
            <Button type="primary" htmlType="submit" loading={decisionSubmitting} className="bg-indigo-600">
              确认执行决策
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default AssessmentPanel;

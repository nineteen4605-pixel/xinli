import React, { useState, useEffect } from 'react';
import {
  Card as AntdCard,
  Table,
  Button,
  Tag,
  Space,
  Empty,
  Progress,
  Badge,
  Alert,
  Tooltip,
  Segmented,
  Modal,
  Drawer,
  message
} from 'antd';
import {
  SafetyOutlined,
  PlusOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  UserOutlined,
  InfoCircleOutlined,
  ExclamationCircleOutlined,
  CloseCircleOutlined,
  ArrowRightOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { RiskCaseDetail } from './RiskCaseDetail';
import { CreateRiskCaseModal } from './CreateRiskCaseModal';
import { AssessmentPanel } from './AssessmentPanel';
import { Stethoscope } from 'lucide-react';
import { isFullBusinessRoleUI } from '../utils/roleAccess';
import { axiosInstance } from '../App';

const Card = AntdCard as any;

interface StudentRiskCaseHistoryProps {
  studentId: number;
  student: any;
  currentUser?: any;
}

export const StudentRiskCaseHistory: React.FC<StudentRiskCaseHistoryProps> = ({
  studentId,
  student,
  currentUser
}) => {
  const [loading, setLoading] = useState(false);
  const [subView, setSubView] = useState<'cases' | 'signals'>('cases');
  const [cases, setCases] = useState<any[]>([]);
  const [signals, setSignals] = useState<any[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [selectedSignalForAssessment, setSelectedSignalForAssessment] = useState<any>(null);
  const [assessmentDrawerVisible, setAssessmentDrawerVisible] = useState(false);

  const fetchStudentCases = async () => {
    if (!studentId) return;
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/students/${studentId}/risk-cases`);
      setCases(res.data.cases || []);
    } catch (e) {
      console.error('Fetch student risk cases error:', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchStudentSignals = async () => {
    if (!studentId) return;
    try {
      const res = await axiosInstance.get(`/risk-signals?studentId=${studentId}`);
      setSignals(res.data.signals || []);
    } catch (e) {
      console.error('Fetch student risk signals error:', e);
    }
  };

  useEffect(() => {
    fetchStudentCases();
    fetchStudentSignals();
  }, [studentId]);

  const handleUpdateSignalStatus = async (signalId: string, status: string) => {
    try {
      await axiosInstance.put(`/risk-signals/${signalId}/status`, { status });
      message.success(`线索状态已更新为【${status}】`);
      fetchStudentSignals();
    } catch (err: any) {
      message.error(err.response?.data?.error || '状态流转操作失败');
    }
  };

  const handleConvertSignal = async (signalId: string) => {
    try {
      const res = await axiosInstance.post(`/risk-signals/${signalId}/convert`);
      message.success('已成功转为正式风险案件！');
      fetchStudentSignals();
      fetchStudentCases();
      if (res.data?.case?.id) {
        setSelectedCaseId(res.data.case.id);
        setDetailModalVisible(true);
      }
    } catch (err: any) {
      message.error(err.response?.data?.error || '线索转案件失败');
    }
  };

  const renderLevelTag = (level: number) => {
    switch (level) {
      case 1:
        return <Tag color="red" className="font-bold">一级 (危机级)</Tag>;
      case 2:
        return <Tag color="orange" className="font-bold">二级 (重点预警)</Tag>;
      case 3:
        return <Tag color="gold" className="font-bold">三级 (关注预警)</Tag>;
      case 4:
        return <Tag color="blue" className="font-bold">四级 (重点关怀)</Tag>;
      default:
        return <Tag color="default">{level}级</Tag>;
    }
  };

  const renderStatusTag = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Tag color="default">待确认</Tag>;
      case 'ASSESSING':
        return <Tag color="processing">评估中</Tag>;
      case 'INTERVENING':
        return <Tag color="warning">干预中</Tag>;
      case 'REVIEWING':
        return <Tag color="purple">复评中</Tag>;
      case 'RESOLVED':
        return <Tag color="success">已缓解</Tag>;
      case 'CLOSED':
        return <Tag color="default" className="bg-slate-100 text-slate-400">已结案</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  const renderSignalStatusTag = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Tag color="gold" className="font-bold">待研判</Tag>;
      case 'ASSESSING':
        return <Tag color="processing" className="font-bold">研判评估中</Tag>;
      case 'CONFIRMED':
        return <Tag color="error" className="font-bold">已确认风险</Tag>;
      case 'REJECTED':
        return <Tag color="default">已排除风险</Tag>;
      case 'CONVERTED':
        return <Tag color="purple" className="font-bold">已转正式立案</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  const renderSourceTag = (source: string) => {
    switch (source) {
      case 'ASSESSMENT':
        return <Tag color="blue">测评初筛异常</Tag>;
      case 'TEACHER_OBSERVATION':
        return <Tag color="cyan">班主任日常观察</Tag>;
      case 'STUDENT_SELF_REPORT':
        return <Tag color="purple">学生自主求助</Tag>;
      case 'PARENT_FEEDBACK':
        return <Tag color="magenta">家长关切反馈</Tag>;
      case 'CRISIS_EVENT':
        return <Tag color="red">突发危机事件</Tag>;
      default:
        return <Tag color="default">{source || '综合来源'}</Tag>;
    }
  };

  const activeCasesCount = cases.filter((c) => c.status !== 'CLOSED' && c.status !== 'RESOLVED').length;
  const canCreateCase = isFullBusinessRoleUI(currentUser?.role) || currentUser?.role === 'psychology_teacher';
  const isPsychologyOrAdmin = isFullBusinessRoleUI(currentUser?.role) || currentUser?.role === 'psychology_teacher';

  return (
    <div className="space-y-6">
      {/* Official Warning Level vs Case Level Notice */}
      <div className="bg-indigo-950/30 p-5 rounded-2xl border border-indigo-500/20 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs text-indigo-300 font-bold uppercase tracking-wider">档案与案件解耦机制</span>
            <Tag color="purple" className="text-[10px]">独立生命周期</Tag>
          </div>
          <div className="text-sm text-slate-300">
            学生档案当前正式预警等级为：
            <span className="font-bold ml-1">{renderLevelTag(student?.warningLevel || 0)}</span>
          </div>
          <p className="text-xs text-slate-400 mb-0">
            说明：单次风险事件立案的评级专属于该案件；历史案件的最高等级不会擅自覆盖学生当前正式档案等级。
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-xs text-slate-400">统计概览</div>
            <div className="text-sm font-bold text-white font-mono">
              {cases.length} 正式案件 / {signals.length} 风险线索
            </div>
          </div>
          {canCreateCase && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              className="bg-indigo-600 hover:bg-indigo-700"
              onClick={() => setCreateModalVisible(true)}
            >
              建立正式风险案件
            </Button>
          )}
        </div>
      </div>

      {/* Sub-navigation Switcher: RiskCases vs RiskSignals */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <Segmented
          value={subView}
          onChange={(val) => setSubView(val as any)}
          options={[
            {
              label: (
                <span className="px-2 py-1 font-semibold flex items-center gap-2">
                  <span>🛡️ 正式心理风险个案</span>
                  <Badge count={cases.length} overflowCount={99} style={{ backgroundColor: '#4f46e5' }} />
                </span>
              ),
              value: 'cases'
            },
            {
              label: (
                <span className="px-2 py-1 font-semibold flex items-center gap-2">
                  <span>📡 风险线索缓冲池 (Stage 3.1)</span>
                  <Badge count={signals.filter(s => s.status === 'PENDING' || s.status === 'ASSESSING').length} overflowCount={99} style={{ backgroundColor: '#f59e0b' }} />
                </span>
              ),
              value: 'signals'
            }
          ]}
        />
        <div className="text-xs text-slate-400 hidden sm:block">
          {subView === 'cases' ? '仅展示已正式立案且具备独立SOP与闭环的任务集合' : '展示从测评异常、班主任微上报等捕获的前置研判线索'}
        </div>
      </div>

      {/* VIEW 1: Formal Cases List */}
      {subView === 'cases' && (
        <>
          {cases.length === 0 ? (
            <div className="py-16 text-center text-slate-400 bg-white/[0.02] rounded-2xl border border-white/10">
              <SafetyOutlined className="text-4xl text-slate-500 mb-3" />
              <div className="text-sm font-medium">该生暂无心理风险干预案件记录</div>
              <div className="text-xs text-slate-400 mt-1">如发现突发情绪波动或危机隐患，可经线索研判确认后转为正式立案闭环</div>
            </div>
          ) : (
            <div className="space-y-4">
              {cases.map((c) => {
                const totalTasks = c.tasks?.length || 0;
                const completedTasks = (c.tasks || []).filter((t: any) => t.status === 'COMPLETED').length;
                const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

                return (
                  <div
                    key={c.id}
                    className="bg-white/[0.03] p-5 rounded-2xl border border-white/10 shadow-sm hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-base">{c.title}</span>
                        <span className="text-xs font-mono text-slate-300 bg-white/10 px-2 py-0.5 rounded border border-white/10">
                          {c.caseNumber}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {renderLevelTag(c.warningLevel)}
                        {renderStatusTag(c.status)}
                      </div>
                    </div>

                    <div className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed line-clamp-2">
                      {c.triggerEvents || '暂无详细诱因描述'}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs text-slate-400">
                      <div className="flex items-center gap-4">
                        <span>
                          负责老师: <strong className="text-slate-200">{c.responsibleUser?.name || '待指定'}</strong>
                        </span>
                        <span>
                          立案时间: <span className="font-mono">{dayjs(c.createdAt).format('YYYY-MM-DD')}</span>
                        </span>
                        {c.nextReviewDate && (
                          <span>
                            复评期限: <span className="font-mono text-cyan-400 font-semibold">{dayjs(c.nextReviewDate).format('YYYY-MM-DD')}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400 font-mono">
                            任务: {completedTasks}/{totalTasks}
                          </span>
                          <Progress percent={progress} size="small" style={{ width: 80 }} />
                        </div>
                        <Button
                          size="small"
                          type="primary"
                          icon={<EyeOutlined />}
                          className="bg-indigo-600 hover:bg-indigo-700"
                          onClick={() => {
                            setSelectedCaseId(c.id);
                            setDetailModalVisible(true);
                          }}
                        >
                          查看案件闭环
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* VIEW 2: Risk Signals List (Stage 3.1) */}
      {subView === 'signals' && (
        <>
          {signals.length === 0 ? (
            <div className="py-16 text-center text-slate-400 bg-white/[0.02] rounded-2xl border border-white/10">
              <InfoCircleOutlined className="text-4xl text-amber-400 mb-3" />
              <div className="text-sm font-medium">该生暂无心理风险前置线索</div>
              <div className="text-xs text-slate-400 mt-1">测评异常、班主任微上报或紧急约访触发后将在此自动汇入，禁止直接生成正式案件</div>
            </div>
          ) : (
            <div className="space-y-4">
              {signals.map((sig) => (
                <div
                  key={sig.id}
                  className="bg-white/[0.03] p-5 rounded-2xl border border-amber-500/20 shadow-sm hover:shadow-md transition-all space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs text-amber-300 bg-amber-500/20 px-2.5 py-0.5 rounded-full border border-amber-500/30 font-bold">
                        {sig.signalNo}
                      </span>
                      <span className="font-bold text-white text-base">{sig.title}</span>
                      {renderSourceTag(sig.sourceType)}
                    </div>
                    <div className="flex items-center gap-2">
                      {renderLevelTag(sig.warningLevel)}
                      {renderSignalStatusTag(sig.status)}
                    </div>
                  </div>

                  {sig.riskDescription && (
                    <div className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed bg-white/5 p-3 rounded-xl border border-white/10">
                      {sig.riskDescription}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs text-slate-400">
                    <div className="flex items-center gap-4 flex-wrap">
                      <span>
                        上报来源: <strong className="text-slate-200">{sig.createdBy || '系统初筛'}</strong>
                      </span>
                      <span>
                        捕获时间: <span className="font-mono">{dayjs(sig.createdAt).format('YYYY-MM-DD HH:mm')}</span>
                      </span>
                      <span>
                        优先级: <Tag color={sig.priority === 'URGENT' ? 'red' : sig.priority === 'HIGH' ? 'orange' : 'default'} className="font-mono">{sig.priority}</Tag>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="small"
                        icon={<Stethoscope size={13} />}
                        onClick={() => {
                          setSelectedSignalForAssessment(sig);
                          setAssessmentDrawerVisible(true);
                        }}
                        className="text-xs border-cyan-500/30 text-cyan-300 bg-cyan-500/20 hover:bg-cyan-500/30"
                      >
                        专业研判记录
                      </Button>

                      {isPsychologyOrAdmin && (
                        <>
                          {sig.status === 'PENDING' && (
                            <Button
                              size="small"
                              type="primary"
                              onClick={() => handleUpdateSignalStatus(sig.id, 'ASSESSING')}
                              className="bg-amber-500 hover:bg-amber-600 border-none"
                            >
                              启动专业研判
                            </Button>
                          )}
                          {sig.status === 'ASSESSING' && (
                            <>
                              <Button
                                size="small"
                                type="primary"
                                onClick={() => handleUpdateSignalStatus(sig.id, 'CONFIRMED')}
                                className="bg-emerald-600 hover:bg-emerald-700 border-none"
                              >
                                确认风险
                              </Button>
                              <Button
                                size="small"
                                danger
                                onClick={() => handleUpdateSignalStatus(sig.id, 'REJECTED')}
                              >
                                排除无风险
                              </Button>
                            </>
                          )}
                          {sig.status === 'CONFIRMED' && (
                            <Button
                              size="small"
                              type="primary"
                              icon={<ArrowRightOutlined />}
                              onClick={() => handleConvertSignal(sig.id)}
                              className="bg-indigo-600 hover:bg-indigo-700 border-none font-bold"
                            >
                              转为正式风险案件
                            </Button>
                          )}
                          {sig.status === 'CONVERTED' && (
                            <Tag color="purple">已转正式立案闭环</Tag>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Case Detail Modal */}
      <RiskCaseDetail
        caseId={selectedCaseId}
        visible={detailModalVisible}
        onClose={() => setDetailModalVisible(false)}
        onUpdated={() => fetchStudentCases()}
        currentUserRole={currentUser?.role}
      />

      {/* Create Case Modal */}
      <CreateRiskCaseModal
        visible={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        onSuccess={() => {
          setCreateModalVisible(false);
          fetchStudentCases();
        }}
        initialStudent={student}
        initialWarningLevel={student?.warningLevel > 0 ? student.warningLevel : 2}
      />
      {/* Assessment Record Drawer */}
      <Drawer
        title={
          <div className="flex items-center gap-2">
            <Stethoscope size={18} className="text-indigo-400" />
            <span className="font-bold text-white">
              线索专业心理评估研判 ({selectedSignalForAssessment?.signalNo})
            </span>
          </div>
        }
        placement="right"
        width={640}
        open={assessmentDrawerVisible}
        onClose={() => setAssessmentDrawerVisible(false)}
        destroyOnClose
      >
        {selectedSignalForAssessment && (
          <div className="space-y-4">
            <div className="bg-white/[0.03] p-3 rounded-xl border border-white/10 text-xs">
              <div className="font-bold text-white mb-1">{selectedSignalForAssessment.title}</div>
              <div className="text-slate-500 flex items-center gap-2 font-mono">
                <span>线索状态：{selectedSignalForAssessment.status}</span>
                <span>·</span>
                <span>预警评定：{selectedSignalForAssessment.warningLevel}级</span>
              </div>
            </div>

            <AssessmentPanel
              signalId={selectedSignalForAssessment.id}
              signalNo={selectedSignalForAssessment.signalNo}
              studentId={studentId}
              studentName={student?.name}
              currentUser={currentUser}
              signalStatus={selectedSignalForAssessment.status}
              onSignalStatusChange={(newStatus) => {
                setSelectedSignalForAssessment((prev: any) => prev ? { ...prev, status: newStatus } : null);
                fetchStudentSignals();
              }}
            />
          </div>
        )}
      </Drawer>
    </div>
  );
};


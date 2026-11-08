import React, { useState, useEffect, useCallback } from 'react';
import { Table, Button, Tag, Modal, Input, Select, message, Tabs, Space, Tooltip, Popconfirm } from 'antd';
const Option = Select.Option as any;
import {
  LockKeyhole,
  Eye,
  ShieldCheck,
  Archive,
  Clock,
  CheckCircle2,
  XCircle,
  FileSearch,
  Send,
  AlertCircle
} from 'lucide-react';
import { getAuthData } from '../App';

interface DecryptionAndArchiveFlowProps {
  axiosInstance: any;
  studentsList: any[];
  onRefreshData: () => void;
}

export function DecryptionAndArchiveFlow({ axiosInstance, studentsList, onRefreshData }: DecryptionAndArchiveFlowProps) {
  const { user } = getAuthData();
  const [loading, setLoading] = useState(false);
  const [pendingStage1, setPendingStage1] = useState<any[]>([]);
  const [pendingStage2, setPendingStage2] = useState<any[]>([]);
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [allHistory, setAllHistory] = useState<any[]>([]);

  // Apply modal
  const [applyModalVisible, setApplyModalVisible] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Review modal
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [reviewingRequest, setReviewingRequest] = useState<any>(null);
  const [reviewStage, setReviewStage] = useState<'stage1' | 'stage2'>('stage1');
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject'>('approve');
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Archive modal
  const [archiveModalVisible, setArchiveModalVisible] = useState(false);
  const [graduatingCohort, setGraduatingCohort] = useState('23级');
  const [archiving, setArchiving] = useState(false);

  const fetchRequests = useCallback(async () => {
    if (!axiosInstance) return;
    setLoading(true);
    try {
      const res = await axiosInstance.get('/archive-access-requests/pending');
      setPendingStage1(res.data?.pendingStage1 || []);
      setPendingStage2(res.data?.pendingStage2 || []);
      setMyRequests(res.data?.myRequests || []);
      setAllHistory(res.data?.allHistory || []);
    } catch (err: any) {
      console.warn('[Archive Requests] Fetch failed:', err?.message || err);
    } finally {
      setLoading(false);
    }
  }, [axiosInstance]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleApply = async () => {
    if (!selectedStudentId) {
      message.warning('请选择需要调阅档案的学生');
      return;
    }
    if (!reason.trim()) {
      message.warning('请如实填写申请调阅档案的必要事由');
      return;
    }
    setSubmitting(true);
    try {
      await axiosInstance.post(`/students/${selectedStudentId}/archive-access-requests`, {
        reason: reason.trim()
      });
      message.success('档案调阅申请提交成功！已送达同年级心理老师初审。');
      setApplyModalVisible(false);
      setReason('');
      setSelectedStudentId(null);
      fetchRequests();
      onRefreshData();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '提交调阅申请失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenReview = (request: any, stage: 'stage1' | 'stage2', action: 'approve' | 'reject') => {
    setReviewingRequest(request);
    setReviewStage(stage);
    setReviewAction(action);
    setReviewNotes('');
    setReviewModalVisible(true);
  };

  const handleSubmitReview = async () => {
    if (!reviewingRequest) return;
    setReviewSubmitting(true);
    try {
      if (reviewStage === 'stage1') {
        await axiosInstance.post(`/archive-access-requests/${reviewingRequest.id}/psychology-review`, {
          action: reviewAction,
          notes: reviewNotes.trim()
        });
        message.success(reviewAction === 'approve' ? '心理老师初审已通过，已流转中心主任终审' : '已初审驳回该申请');
      } else {
        await axiosInstance.post(`/archive-access-requests/${reviewingRequest.id}/admin-review`, {
          action: reviewAction,
          notes: reviewNotes.trim()
        });
        message.success(reviewAction === 'approve' ? '中心主任终审已批准，申请人已获得 7 天解密调阅权限' : '已终审驳回该申请');
      }
      setReviewModalVisible(false);
      fetchRequests();
      onRefreshData();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '审批操作失败');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleExecuteArchive = async () => {
    setArchiving(true);
    try {
      if (axiosInstance) {
        await axiosInstance.post('/students/archive/batch', {
          cohort: graduatingCohort,
          action: 'GRADUATION_COLD_STORAGE'
        });
      }
      message.success(`【${graduatingCohort}】毕业生心理档案已成功执行加密冷存储归档！`);
      setArchiveModalVisible(false);
      onRefreshData();
    } catch (err: any) {
      message.error(err?.response?.data?.error || '归档处理失败');
    } finally {
      setArchiving(false);
    }
  };

  const renderStatusTag = (status: string, expiresAt?: string) => {
    switch (status) {
      case 'PENDING_PSYCHOLOGY':
        return <Tag color="blue" className="font-bold">待心理老师初审 (Stage 1)</Tag>;
      case 'PENDING_ADMIN':
        return <Tag color="purple" className="font-bold">心理初审通过 · 待主任终审 (Stage 2)</Tag>;
      case 'APPROVED': {
        const isExpired = expiresAt ? new Date(expiresAt).getTime() < Date.now() : false;
        if (isExpired) {
          return <Tag color="default" className="font-bold">已批准 · 7天调阅权限已到期</Tag>;
        }
        return <Tag color="green" className="font-bold">终审批准 · 7天解密调阅中</Tag>;
      }
      case 'REJECTED_PSYCHOLOGY':
        return <Tag color="red" className="font-bold">心理老师初审驳回</Tag>;
      case 'REJECTED_ADMIN':
        return <Tag color="red" className="font-bold">中心主任终审驳回</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  const isPsychologyTeacher = user?.role === 'psychology_teacher';
  const isAdminOrLeader = user?.role === 'admin' || user?.role === 'moral_leader';

  return (
    <div className="space-y-8">
      {/* Header bar */}
      <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-white/10">
          <div>
            <h3 className="text-xl font-black text-white flex items-center gap-2">
              <LockKeyhole size={22} className="text-[#00E5FF]" />
              心理档案两级解密调阅与合规冷存
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              实施“防贴标签”全流程保护：跨班/走班调阅需经【同年级心理老师初审】与【心理中心主任终审】两级授权，审批通过享有 7 天限时解密视角。
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              type="primary"
              onClick={() => setApplyModalVisible(true)}
              className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold rounded-xl border-none shadow-[0_0_15px_rgba(0,229,255,0.3)] h-10 px-4 flex items-center gap-1.5"
            >
              <FileSearch size={16} /> 申请档案两级调阅
            </Button>
            {isAdminOrLeader && (
              <Button
                onClick={() => setArchiveModalVisible(true)}
                className="bg-white/10 hover:bg-white/20 text-white rounded-xl border-white/20 h-10 px-4 flex items-center gap-1.5"
              >
                <Archive size={16} /> 毕业生档案冷存归档
              </Button>
            )}
          </div>
        </div>

        {/* Multi-role dynamic tabs */}
        <Tabs
          defaultActiveKey={isAdminOrLeader ? 'adminReview' : isPsychologyTeacher ? 'psychReview' : 'myRequests'}
          items={[
            ...(isPsychologyTeacher || isAdminOrLeader ? [{
              key: 'psychReview',
              label: (
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={16} />
                  第一级初审 (心理老师)
                  {pendingStage1.length > 0 && (
                    <span className="px-1.5 py-0.2 text-[10px] bg-cyan-500 text-black font-bold rounded-full">
                      {pendingStage1.length}
                    </span>
                  )}
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <AlertCircle size={14} className="text-cyan-400" />
                    管辖年级心理老师初审待办：核对班主任调阅事由是否合规，初审通过后自动流转至心理中心主任终审。
                  </div>
                  <Table
                    dataSource={pendingStage1}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10 }}
                    className="custom-table"
                    locale={{ emptyText: '当前年级暂无待心理老师初审的调阅申请' }}
                    columns={[
                      {
                        title: '学生',
                        render: (_, r) => (
                          <div>
                            <div className="font-bold text-white">{r.student?.name || '未知学生'}</div>
                            <div className="text-xs text-slate-400">{r.student?.grade} {r.student?.class}</div>
                          </div>
                        )
                      },
                      {
                        title: '申请人',
                        render: (_, r) => (
                          <div>
                            <div className="text-slate-200">{r.applicantNameSnapshot || r.applicant?.name}</div>
                            <Tag color="cyan" className="text-[10px] mt-0.5">{r.applicantRoleSnapshot || r.applicant?.role}</Tag>
                          </div>
                        )
                      },
                      {
                        title: '申请事由',
                        dataIndex: 'reason',
                        render: (text) => <div className="text-xs text-slate-300 max-w-xs">{text}</div>
                      },
                      {
                        title: '申请时间',
                        dataIndex: 'requestedAt',
                        render: (t) => <span className="text-xs text-slate-400 font-mono">{t ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '-'}</span>
                      },
                      {
                        title: '初审操作',
                        render: (_, r) => (
                          <Space>
                            <Button
                              size="small"
                              type="primary"
                              onClick={() => handleOpenReview(r, 'stage1', 'approve')}
                              className="bg-[#00E676] text-black font-bold rounded-lg border-none hover:bg-emerald-400"
                            >
                              初审通过
                            </Button>
                            <Button
                              size="small"
                              danger
                              onClick={() => handleOpenReview(r, 'stage1', 'reject')}
                              className="rounded-lg"
                            >
                              初审驳回
                            </Button>
                          </Space>
                        )
                      }
                    ]}
                  />
                </div>
              )
            }] : []),

            ...(isAdminOrLeader ? [{
              key: 'adminReview',
              label: (
                <span className="flex items-center gap-1.5">
                  <LockKeyhole size={16} />
                  第二级终审 (中心主任)
                  {pendingStage2.length > 0 && (
                    <span className="px-1.5 py-0.2 text-[10px] bg-amber-400 text-black font-bold rounded-full">
                      {pendingStage2.length}
                    </span>
                  )}
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <AlertCircle size={14} className="text-amber-400" />
                    心理中心主任/超级管理员终审待办：初审通过的调阅申请需由中心主任终审，批准后开启 7 天限时解密权限。
                  </div>
                  <Table
                    dataSource={pendingStage2}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10 }}
                    className="custom-table"
                    locale={{ emptyText: '暂无待中心主任终审的调阅申请' }}
                    columns={[
                      {
                        title: '学生',
                        render: (_, r) => (
                          <div>
                            <div className="font-bold text-white">{r.student?.name}</div>
                            <div className="text-xs text-slate-400">{r.student?.grade} {r.student?.class}</div>
                          </div>
                        )
                      },
                      {
                        title: '申请人',
                        render: (_, r) => (
                          <div>
                            <div className="text-slate-200">{r.applicantNameSnapshot || r.applicant?.name}</div>
                            <Tag color="cyan" className="text-[10px] mt-0.5">{r.applicantRoleSnapshot || r.applicant?.role}</Tag>
                          </div>
                        )
                      },
                      {
                        title: '申请事由',
                        dataIndex: 'reason',
                        render: (text) => <div className="text-xs text-slate-300 max-w-xs">{text}</div>
                      },
                      {
                        title: '心理老师初审意见',
                        render: (_, r) => (
                          <div className="text-xs">
                            <span className="text-[#00E676] font-bold">[{r.psychologyReviewerNameSnapshot || '心理老师'}]：</span>
                            <span className="text-slate-300">{r.psychologyReviewNotes || '初审通过'}</span>
                          </div>
                        )
                      },
                      {
                        title: '终审操作',
                        render: (_, r) => (
                          <Space>
                            <Button
                              size="small"
                              type="primary"
                              onClick={() => handleOpenReview(r, 'stage2', 'approve')}
                              className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold rounded-lg border-none"
                            >
                              批准 (开通7天解密)
                            </Button>
                            <Button
                              size="small"
                              danger
                              onClick={() => handleOpenReview(r, 'stage2', 'reject')}
                              className="rounded-lg"
                            >
                              终审驳回
                            </Button>
                          </Space>
                        )
                      }
                    ]}
                  />
                </div>
              )
            }] : []),

            {
              key: 'myRequests',
              label: (
                <span className="flex items-center gap-1.5">
                  <FileSearch size={16} />
                  我的调阅申请记录 ({myRequests.length})
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <Table
                    dataSource={myRequests}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10 }}
                    className="custom-table"
                    locale={{ emptyText: '您尚未提交过档案调阅申请' }}
                    columns={[
                      {
                        title: '学生姓名',
                        render: (_, r) => (
                          <div>
                            <span className="font-bold text-white">{r.student?.name}</span>
                            <span className="text-xs text-slate-400 ml-2">({r.student?.grade} {r.student?.class})</span>
                          </div>
                        )
                      },
                      {
                        title: '申请事由',
                        dataIndex: 'reason',
                        render: (t) => <span className="text-xs text-slate-300">{t}</span>
                      },
                      {
                        title: '审批状态',
                        render: (_, r) => renderStatusTag(r.status, r.expiresAt)
                      },
                      {
                        title: '初审情况',
                        render: (_, r) => (
                          <div className="text-xs text-slate-400">
                            {r.psychologyReviewerNameSnapshot ? (
                              <span>{r.psychologyReviewerNameSnapshot}: {r.psychologyReviewNotes || '已处理'}</span>
                            ) : '-'}
                          </div>
                        )
                      },
                      {
                        title: '终审情况',
                        render: (_, r) => (
                          <div className="text-xs text-slate-400">
                            {r.adminReviewerNameSnapshot ? (
                              <span>{r.adminReviewerNameSnapshot}: {r.adminReviewNotes || '已处理'}</span>
                            ) : '-'}
                          </div>
                        )
                      },
                      {
                        title: '授权有效期至',
                        dataIndex: 'expiresAt',
                        render: (t) => t ? (
                          <span className={`text-xs font-mono font-bold ${new Date(t).getTime() < Date.now() ? 'text-slate-500 line-through' : 'text-[#00E676]'}`}>
                            {new Date(t).toLocaleString('zh-CN', { hour12: false })}
                          </span>
                        ) : '-'
                      }
                    ]}
                  />
                </div>
              )
            },

            ...(isAdminOrLeader && allHistory.length > 0 ? [{
              key: 'allHistory',
              label: (
                <span className="flex items-center gap-1.5">
                  <Clock size={16} />
                  全校调阅审批合规全景 ({allHistory.length})
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <Table
                    dataSource={allHistory}
                    rowKey="id"
                    pagination={{ pageSize: 15 }}
                    className="custom-table"
                    columns={[
                      {
                        title: '学生',
                        render: (_, r) => <span>{r.student?.name} ({r.student?.grade} {r.student?.class})</span>
                      },
                      {
                        title: '申请人',
                        render: (_, r) => <span>{r.applicantNameSnapshot || r.applicant?.name} ({r.applicantRoleSnapshot})</span>
                      },
                      {
                        title: '状态',
                        render: (_, r) => renderStatusTag(r.status, r.expiresAt)
                      },
                      {
                        title: '初审人',
                        render: (_, r) => r.psychologyReviewerNameSnapshot || '-'
                      },
                      {
                        title: '终审人',
                        render: (_, r) => r.adminReviewerNameSnapshot || '-'
                      },
                      {
                        title: '到期时间',
                        dataIndex: 'expiresAt',
                        render: (t) => t ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '-'
                      }
                    ]}
                  />
                </div>
              )
            }] : [])
          ]}
        />
      </div>

      {/* Apply Modal */}
      <Modal
        title={<span className="text-white font-extrabold text-base flex items-center gap-2"><LockKeyhole size={18} className="text-[#00E5FF]"/> 申请调阅学生完整档案 (两级合规审批流)</span>}
        open={applyModalVisible}
        onCancel={() => setApplyModalVisible(false)}
        footer={null}
        className="glass-modal"
      >
        <div className="space-y-4 pt-3 text-xs">
          <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/20 text-cyan-200 leading-relaxed">
            为防范“贴标签”与保护隐私，学生的深度心理诊疗笔录默认锁存。提交申请后将流转至【同年级专职心理老师初审】与【心理中心主任终审】，终审批准后开启 7 天限时解密视角。
          </div>

          <div>
            <label className="text-slate-300 font-bold block mb-1.5">选择目标学生 <span className="text-red-400">*</span></label>
            <Select
              showSearch
              placeholder="搜索学生姓名、学号或班级"
              value={selectedStudentId}
              onChange={setSelectedStudentId}
              className="w-full"
              filterOption={(input, option: any) =>
                (option?.children as unknown as string)?.toLowerCase().includes(input.toLowerCase())
              }
            >
              {(studentsList || []).map(s => (
                <Option key={s.id} value={s.id}>
                  {s.name} - {s.grade} {s.class} ({s.studentNumber || `#${s.id}`})
                </Option>
              ))}
            </Select>
          </div>

          <div>
            <label className="text-slate-300 font-bold block mb-1.5">调阅必要性事由 (写入合规审计日志) <span className="text-red-400">*</span></label>
            <Input.TextArea
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="请详述调阅必要性。如：选课走班调入本班后出现严重情绪低落或孤立，需了解此前干预建议以制定关怀方案..."
              className="rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
            <Button onClick={() => setApplyModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              loading={submitting}
              onClick={handleApply}
              className="rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold border-none"
            >
              提交审批申请
            </Button>
          </div>
        </div>
      </Modal>

      {/* Review Modal */}
      <Modal
        title={
          <span className="text-white font-extrabold text-base flex items-center gap-2">
            {reviewAction === 'approve' ? <CheckCircle2 size={18} className="text-[#00E676]"/> : <XCircle size={18} className="text-red-400"/>}
            {reviewStage === 'stage1' ? '【第一级初审】专职心理老师审核' : '【第二级终审】心理中心主任终审'}
          </span>
        }
        open={reviewModalVisible}
        onCancel={() => setReviewModalVisible(false)}
        footer={null}
        className="glass-modal"
      >
        <div className="space-y-4 pt-3 text-xs">
          {reviewingRequest && (
            <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
              <div><span className="text-slate-400">申请学生：</span><span className="font-bold text-white">{reviewingRequest.student?.name} ({reviewingRequest.student?.grade} {reviewingRequest.student?.class})</span></div>
              <div><span className="text-slate-400">申请人：</span><span className="text-cyan-300">{reviewingRequest.applicantNameSnapshot || reviewingRequest.applicant?.name}</span></div>
              <div><span className="text-slate-400">调阅事由：</span><span className="text-slate-200">{reviewingRequest.reason}</span></div>
              {reviewStage === 'stage2' && (
                <div className="pt-1.5 border-t border-white/10 text-[#00E676]">
                  初审老师意见：{reviewingRequest.psychologyReviewNotes || '初审同意流转终审'}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="text-slate-300 font-bold block mb-1.5">
              {reviewAction === 'approve' ? '审核批准意见 / 指导建议' : '驳回原因说明'}
            </label>
            <Input.TextArea
              rows={3}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder={reviewAction === 'approve' ? '如：符合选课转班适应关怀需要，同意调阅' : '请说明驳回原因，如调阅事由不充分'}
              className="rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
            <Button onClick={() => setReviewModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              danger={reviewAction === 'reject'}
              loading={reviewSubmitting}
              onClick={handleSubmitReview}
              className={`rounded-xl font-bold border-none ${reviewAction === 'approve' ? 'bg-[#00E676] text-black hover:bg-emerald-400' : ''}`}
            >
              确认{reviewAction === 'approve' ? '通过' : '驳回'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Graduation Cold Storage Archiving Modal */}
      <Modal
        title={<span className="text-white font-extrabold text-base flex items-center gap-2"><Archive size={18} className="text-[#00E676]"/> 执行毕业生档案一键冷存储归档</span>}
        open={archiveModalVisible}
        onCancel={() => setArchiveModalVisible(false)}
        footer={null}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs pt-3">
          <p className="text-slate-300 leading-relaxed">
            请确认是否将毕业届批次心理档案进行全量加密冷存储？归档后将冻结风险计算，仅供档案室专人持合规授权审计检索。
          </p>

          <div>
            <label className="text-slate-300 font-bold mb-1.5 block">选择毕业届批次</label>
            <Select
              value={graduatingCohort}
              onChange={setGraduatingCohort}
              className="w-full"
            >
              <Option value="23级">23级 (2023届毕业批次)</Option>
              <Option value="24级">24级 (2024届应届批次)</Option>
              <Option value="25级">25级 (2025届预归档)</Option>
            </Select>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
            <Button onClick={() => setArchiveModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              onClick={handleExecuteArchive}
              loading={archiving}
              className="rounded-xl bg-[#00E676] text-black font-bold border-none hover:bg-emerald-400"
            >
              确认加密冷存归档
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

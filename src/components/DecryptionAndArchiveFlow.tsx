import React, { useState } from 'react';
import { Table, Button, Tag, Modal, Form, Input, Select, message, Badge } from 'antd';
const Option = Select.Option as any;
import { LockKeyhole, Eye, ShieldCheck, Archive, Clock, FileKey, CheckCircle2 } from 'lucide-react';

interface DecryptionAndArchiveFlowProps {
  axiosInstance: any;
  studentsList: any[];
  onRefreshData: () => void;
}

export function DecryptionAndArchiveFlow({ axiosInstance, studentsList, onRefreshData }: DecryptionAndArchiveFlowProps) {
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [decryptionReason, setDecryptionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Archive modal
  const [archiveModalVisible, setArchiveModalVisible] = useState(false);
  const [graduatingCohort, setGraduatingCohort] = useState('2023级 (高三毕业批次)');
  const [archiving, setArchiving] = useState(false);

  // Sample data for transferred students
  const [decryptionList, setDecryptionList] = useState<any[]>([
    {
      id: 1,
      studentName: '张立',
      studentNumber: 'S2024019',
      prevClass: '2401班',
      currClass: '2405班',
      riskLevel: '二级关注',
      careGuide: '建议重点关注其数学与物理走班适应性，鼓励多参加班级体育活动。',
      decrypted: false,
      decryptedUntil: null
    },
    {
      id: 2,
      studentName: '赵雨',
      studentNumber: 'S2024082',
      prevClass: '2403班',
      currClass: '2408班',
      riskLevel: '三级一般',
      careGuide: '情绪稳定，需关注其考勤规律性。',
      decrypted: true,
      decryptedUntil: '2026-08-16 (剩余 7 天调阅期)'
    }
  ]);

  const handleApplyDecryption = async () => {
    if (!decryptionReason.trim()) {
      message.warning('请填写申请调阅完整档案的理由');
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      message.success(`已提交调阅申请给【心理中心主任】审批！批准后开启 7 天限时解密调阅权限`);
      setRequestModalVisible(false);
      setDecryptionReason('');
      // Simulate approval
      setDecryptionList(prev => prev.map(item => item.id === selectedStudent.id ? { ...item, decrypted: true, decryptedUntil: '2026-08-16 (已解密 - 7天限时)' } : item));
    }, 1200);
  };

  const handleExecuteArchive = async () => {
    setArchiving(true);
    setTimeout(() => {
      setArchiving(false);
      message.success(`【${graduatingCohort}】共 480 份毕业生心理档案已成功加锁冷存储归档！`);
      setArchiveModalVisible(false);
      onRefreshData();
    }, 1500);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Decryption Approval Flow */}
      <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-white/10">
          <div>
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <LockKeyhole size={20} className="text-[#00E5FF]" />
              防标签化“解密审批流” (跨学段/分班无感交接)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              新班主任默认仅具备【基础关爱视图】（风险等级+关怀建议），极力防范贴标签；深层诊断需申请解密审批
            </p>
          </div>
          <Tag color="cyan" className="bg-[#00E5FF]/20 text-[#00E5FF] border-[#00E5FF]/40 font-mono font-bold px-3 py-1">
            PRIVACY AUDIT VERIFIED
          </Tag>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {decryptionList.map(item => (
            <div key={item.id} className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-[#00E5FF]/40 transition-all space-y-3 relative">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-extrabold text-white text-base flex items-center gap-2">
                    {item.studentName}
                    <span className="text-xs text-slate-400 font-normal">({item.prevClass} ➔ {item.currClass})</span>
                  </div>
                  <div className="text-xs text-slate-400 font-mono mt-0.5">学号: {item.studentNumber}</div>
                </div>
                <Tag color={item.riskLevel === '二级关注' ? 'orange' : 'blue'} className="font-bold">
                  {item.riskLevel}
                </Tag>
              </div>

              {/* Basic Care View */}
              <div className="p-3 rounded-xl bg-black/40 border border-white/5 space-y-1 text-xs">
                <div className="font-bold text-[#00E5FF] flex items-center gap-1">
                  <ShieldCheck size={14} /> 基础关爱视图 (免打标签)
                </div>
                <p className="text-slate-300 leading-relaxed">{item.careGuide}</p>
              </div>

              {/* Full diagnostic note status */}
              <div className="flex items-center justify-between text-xs pt-2">
                <span className="text-slate-400 font-mono">
                  {item.decrypted ? (
                    <span className="text-[#00E676] flex items-center gap-1 font-bold">
                      <CheckCircle2 size={12}/> {item.decryptedUntil}
                    </span>
                  ) : (
                    <span className="text-slate-500 flex items-center gap-1">
                      <LockKeyhole size={12}/> 深度诊断笔录已锁存
                    </span>
                  )}
                </span>

                {!item.decrypted ? (
                  <Button
                    size="small"
                    onClick={() => { setSelectedStudent(item); setRequestModalVisible(true); }}
                    className="rounded-lg bg-[#00E5FF]/20 border-[#00E5FF]/40 text-[#00E5FF] font-bold hover:bg-[#00E5FF]"
                  >
                    申请解密调阅完整档案
                  </Button>
                ) : (
                  <Button size="small" type="dashed" className="rounded-lg border-white/20 text-slate-300 text-xs">
                    <Eye size={12}/> 查阅完整笔录
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: Graduation Cold Storage Archiving */}
      <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-white/10">
          <div>
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <Archive size={20} className="text-[#00E676]" />
              毕业生档案冷存储归档 (Graduation Cold Storage)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              一键离校归档后，毕业班档案自动加密封存并停止动态风险计算，保留档案室专人调阅审计接口
            </p>
          </div>
          <Button
            type="primary"
            onClick={() => setArchiveModalVisible(true)}
            className="bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold rounded-xl h-10 px-6 border-none shadow-[0_0_15px_rgba(0,229,255,0.3)]"
          >
            📦 执行毕业生一键离校归档
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-1">
            <div className="font-bold text-white text-sm">2023级 (2023届毕业生)</div>
            <div className="text-slate-400">已冷存归档 480 份 | 离校日期: 2026-06-30</div>
            <Tag color="green" className="mt-2 font-bold">已加密封存</Tag>
          </div>
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-1">
            <div className="font-bold text-white text-sm">2022级 (2022届毕业生)</div>
            <div className="text-slate-400">已冷存归档 512 份 | 离校日期: 2025-06-30</div>
            <Tag color="green" className="mt-2 font-bold">已加密封存</Tag>
          </div>
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-1">
            <div className="font-bold text-white text-sm">2021级 (2021届毕业生)</div>
            <div className="text-slate-400">已冷存归档 490 份 | 离校日期: 2024-06-30</div>
            <Tag color="green" className="mt-2 font-bold">已加密封存</Tag>
          </div>
        </div>
      </div>

      {/* Decryption Request Modal */}
      <Modal
        title={<span className="text-white font-extrabold text-lg">申请调阅【{selectedStudent?.studentName}】解密完整心理档案</span>}
        open={requestModalVisible}
        onCancel={() => setRequestModalVisible(false)}
        footer={null}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs mt-4">
          <p className="text-slate-300">
            依据校园心理档案保密管理规定，跨班级调阅过往深度心理诊疗笔录需经过【心理中心主任】审批，解密后将开放 7 天调阅期。
          </p>

          <div>
            <label className="text-slate-300 font-semibold mb-1 block">申请调阅事由 (将写入审计日志)</label>
            <Input.TextArea
              rows={3}
              value={decryptionReason}
              onChange={e => setDecryptionReason(e.target.value)}
              placeholder="如: 该生新学期选课调整至本班后出现严重离群现象，需了解其此前在2401班的危机干预历史..."
              className="rounded-xl"
            />
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <Button onClick={() => setRequestModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              onClick={handleApplyDecryption}
              loading={submitting}
              className="rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-bold border-none"
            >
              提交中心主任审批
            </Button>
          </div>
        </div>
      </Modal>

      {/* Archive Modal */}
      <Modal
        title={<span className="text-white font-extrabold text-lg">执行毕业生一键冷存储归档</span>}
        open={archiveModalVisible}
        onCancel={() => setArchiveModalVisible(false)}
        footer={null}
        className="glass-modal"
      >
        <div className="space-y-4 text-xs mt-4">
          <p className="text-slate-300">
            请确认是否将毕业届批次心理档案进行全量加密封存？归档后将冻结风险评估计算，仅供档案室专人审计检索。
          </p>

          <div>
            <label className="text-slate-300 font-semibold mb-1 block">选择毕业届批次</label>
            <Select
              value={graduatingCohort}
              onChange={setGraduatingCohort}
              className="w-full h-11"
            >
              <Option value="2023级 (高三毕业批次)">2023级 (高三毕业批次)</Option>
              <Option value="2023级 (高复毕业批次)">2023级 (高复毕业批次)</Option>
            </Select>
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <Button onClick={() => setArchiveModalVisible(false)} className="rounded-xl border-white/20 text-slate-300">
              取消
            </Button>
            <Button
              type="primary"
              onClick={handleExecuteArchive}
              loading={archiving}
              className="rounded-xl bg-[#00E676] text-black font-bold border-none"
            >
              确认加密归档
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

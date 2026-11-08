import React, { useState } from 'react';
import { Select, Input, Button, Switch, message, Tag } from 'antd';
import { CheckOutlined, UserOutlined, TagOutlined, SendOutlined } from '@ant-design/icons';
import { Zap, AlertTriangle, ShieldCheck } from 'lucide-react';

const Option = Select.Option as any;

export interface QuickReportFormProps {
  studentsList?: any[];
  currentUser?: any;
  axiosInstance?: any;
  onSuccess?: (data: any) => void;
  className?: string;
}

const PRESET_TAGS = [
  { id: '情绪低落', icon: '😔', color: 'border-red-500/30 bg-red-500/10 text-red-300' },
  { id: '迟到缺勤', icon: '⏰', color: 'border-amber-500/30 bg-amber-500/10 text-amber-300' },
  { id: '突然孤立', icon: '🧍', color: 'border-purple-500/30 bg-purple-500/10 text-purple-300' },
  { id: '上课发呆', icon: '🌀', color: 'border-blue-500/30 bg-blue-500/10 text-blue-300' },
  { id: '成绩下滑', icon: '📉', color: 'border-orange-500/30 bg-orange-500/10 text-orange-300' },
  { id: '攻击倾向', icon: '⚠️', color: 'border-rose-500/30 bg-rose-500/10 text-rose-300' },
  { id: '家庭变故', icon: '🏠', color: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300' },
  { id: '物理不适', icon: '🤒', color: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' },
];

export function QuickReportForm({
  studentsList = [],
  currentUser,
  axiosInstance,
  onSuccess,
  className = ''
}: QuickReportFormProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<any>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [remark, setRemark] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filter students by user's homeroom class if available
  const userClass = currentUser?.className || currentUser?.class;
  const filteredStudents = userClass
    ? studentsList.filter(s => s.class === userClass || s.class?.includes(userClass.replace('班', '')))
    : studentsList;
  const displayStudents = filteredStudents.length > 0 ? filteredStudents : studentsList;

  const toggleTag = (tagId: string) => {
    setSelectedTags(prev =>
      prev.includes(tagId) ? prev.filter(t => t !== tagId) : [...prev, tagId]
    );
  };

  const handleSubmit = async () => {
    // 1. Validation Check: Must select at least 1 student and at least 1 tag
    if (!selectedStudentId || !selectedTags || selectedTags.length === 0) {
      message.warning('请选择观察学生及至少一个观察标签！');
      return;
    }

    const selectedStudent = studentsList.find(
      s => s.id === selectedStudentId || s.studentNumber === selectedStudentId
    );

    if (!selectedStudent) {
      message.warning('请选择有效观察学生！');
      return;
    }

    const payload = {
      studentId: selectedStudent.id,
      studentNumber: selectedStudent.studentNumber,
      studentName: selectedStudent.name || '未知学生',
      className: selectedStudent.class || selectedStudent.className || '2301班',
      tags: selectedTags,
      remark: remark || '',
      reportedAt: new Date().toISOString(),
      isAnonymous: isAnonymous
    };

    setSubmitting(true);

    try {
      // Priority HTTP Submission to /api/observations
      if (axiosInstance) {
        // Handle axiosInstance baseURL differences seamlessly
        const endpoint = axiosInstance.defaults?.baseURL?.endsWith('/api')
          ? '/observations'
          : '/api/observations';
        await axiosInstance.post(endpoint, payload);
      } else {
        const response = await fetch('/api/observations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
          },
          body: JSON.stringify(payload)
        });
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
      }

      message.success('日常观察记录已成功提交至心理老师端！');
      // Reset state post-submit only when server explicitly returns success
      setSelectedTags([]);
      setRemark('');
      if (onSuccess) {
        onSuccess(payload);
      }
    } catch (err) {
      console.error('API /api/observations submission failed:', err);
      message.error('日常观察提交失败，数据尚未保存，请检查网络后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`glass-card p-6 rounded-3xl border border-white/10 space-y-5 ${className}`}>
      {/* Title Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/10">
        <h3 className="font-bold text-white text-base flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00E5FF] to-[#00E676] text-black flex items-center justify-center font-extrabold shadow-[0_0_10px_rgba(0,229,255,0.4)]">
            ⚡
          </div>
          3秒日常观察一键快捷上报器
        </h3>
        <span className="text-xs text-slate-400 font-mono">3-SEC REPORT</span>
      </div>

      {/* 1. Student Selection */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-2">
          1. 选择观察学生 <span className="text-red-400">*</span>
        </label>
        <Select
          showSearch
          placeholder="选择学生 (输入姓名或学号)"
          className="w-full h-11"
          value={selectedStudentId}
          onChange={val => setSelectedStudentId(val)}
          optionFilterProp="children"
        >
          {displayStudents.map(s => (
            <Option key={s.id} value={s.id}>
              {s.name} ({s.class || '未分配'} | 学号:{s.studentNumber || s.id})
            </Option>
          ))}
        </Select>
      </div>

      {/* 2. Observation Tags Selection */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-2">
          2. 勾选观察标签 (可多选) <span className="text-red-400">*</span>
        </label>
        <div className="grid grid-cols-2 gap-2">
          {PRESET_TAGS.map(item => {
            const active = selectedTags.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleTag(item.id)}
                className={`p-2.5 rounded-xl text-xs font-medium border text-left transition-all flex items-center justify-between ${
                  active
                    ? 'border-[#00E5FF] bg-[#00E5FF]/20 text-white shadow-[0_0_12px_rgba(0,229,255,0.2)] font-bold'
                    : `${item.color} hover:border-white/30`
                }`}
              >
                <span>
                  {item.icon} {item.id}
                </span>
                {active && <CheckOutlined className="text-[#00E5FF]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Remark / Description */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
          3. 补充备注说明 (选填)
        </label>
        <Input.TextArea
          rows={2}
          placeholder="如: 今晨自习课独自发呆，不愿发言，饭堂未进食..."
          value={remark}
          onChange={e => setRemark(e.target.value)}
          className="rounded-xl text-xs"
        />
      </div>

      {/* 4. Anonymous Toggle & Submit Button */}
      <div className="pt-1 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-300 bg-white/5 p-2.5 rounded-xl border border-white/5">
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#00E5FF]" />
            匿名推送到心理老师端
          </span>
          <Switch
            size="small"
            checked={isAnonymous}
            onChange={checked => setIsAnonymous(checked)}
          />
        </div>

        <Button
          type="primary"
          onClick={handleSubmit}
          loading={submitting}
          className="w-full h-12 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#00E676] text-black font-extrabold text-sm border-none shadow-[0_0_20px_rgba(0,229,255,0.4)] hover:shadow-[0_0_30px_rgba(0,229,255,0.6)]"
        >
          ⚡ 3秒一键{isAnonymous ? '匿名' : ''}发送给心理老师
        </Button>
      </div>
    </div>
  );
}

export default QuickReportForm;

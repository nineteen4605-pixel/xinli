import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { 
  CheckCircle2, 
  AlertCircle, 
  ArrowLeft, 
  HelpCircle, 
  Sparkles, 
  ShieldCheck, 
  User, 
  GraduationCap, 
  Send, 
  Check, 
  RefreshCw,
  Clock,
  BookOpen,
  ArrowRight
} from 'lucide-react';
import { PSYCHO_TESTS, getScaleById, ScaleDefinition } from '../data/psychoTests';
import { getGradeYearCode, getDefaultCampusForGrade, cleanGradeName } from '../utils/gradeCampus';

export default function StudentAssessmentView() {
  const { scaleId } = useParams<{ scaleId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // 1. Resolve Active Scale
  const initialScale = useMemo(() => {
    const queryScale = searchParams.get('scale') || scaleId;
    if (queryScale) {
      return getScaleById(queryScale) || PSYCHO_TESTS['SCL-90 症状自评量表 (标准完整版)'];
    }
    return PSYCHO_TESTS['SCL-90 症状自评量表 (标准完整版)'];
  }, [scaleId, searchParams]);

  const [activeScaleKey, setActiveScaleKey] = useState<string>(
    initialScale ? initialScale.name : 'SCL-90 症状自评量表 (标准完整版)'
  );

  const activeScale: ScaleDefinition = useMemo(() => {
    return PSYCHO_TESTS[activeScaleKey] || initialScale || PSYCHO_TESTS['SCL-90 症状自评量表 (标准完整版)'];
  }, [activeScaleKey, initialScale]);

  const rawQueryGrade = searchParams.get('grade');
  const initialCleanGrade = rawQueryGrade ? cleanGradeName(rawQueryGrade) : '26级';
  const initialCampus = searchParams.get('campus') || getDefaultCampusForGrade(initialCleanGrade);

  // 2. Student Info State
  const [studentInfo, setStudentInfo] = useState({
    studentId: searchParams.get('studentId') || '',
    studentNumber: searchParams.get('studentNumber') || '',
    name: searchParams.get('name') || '',
    grade: initialCleanGrade,
    class: searchParams.get('class') || '2601班',
    campus: initialCampus
  });

  const [isEditingInfo, setIsEditingInfo] = useState(!studentInfo.name);

  // Derive grade year prefix (e.g. '26' from '26级' or '26' or '2026')
  const gradeYearPrefix = useMemo(() => {
    return getGradeYearCode(studentInfo.grade);
  }, [studentInfo.grade]);

  // Handle grade text input and smart prefix sync
  const handleGradeInputChange = (val: string) => {
    setStudentInfo(prev => ({
      ...prev,
      grade: val
    }));
  };

  // Format grade on blur (e.g. '23' -> '23级')
  const handleGradeBlur = () => {
    let raw = studentInfo.grade.trim();
    if (!raw) {
      setStudentInfo(prev => ({ ...prev, grade: '26级', campus: prev.campus || getDefaultCampusForGrade('26级') }));
      return;
    }
    const cleanG = cleanGradeName(raw);
    const prefix = getGradeYearCode(cleanG);
    
    // Check and adapt class if needed
    const oldClass = studentInfo.class || '';
    const classNumMatch = oldClass.match(/\d+/);
    let classSuffix = '01';
    if (classNumMatch) {
      const num = classNumMatch[0];
      if (num.length >= 2) {
        classSuffix = num.slice(-2);
      } else {
        classSuffix = num.padStart(2, '0');
      }
    }
    const updatedClass = `${prefix}${classSuffix}班`;

    setStudentInfo(prev => ({
      ...prev,
      grade: cleanG,
      class: updatedClass,
      campus: prev.campus || getDefaultCampusForGrade(cleanG)
    }));
  };

  // Quick select helper
  const handleQuickGradeSelect = (targetGrade: string) => {
    const cleanG = cleanGradeName(targetGrade);
    const prefix = getGradeYearCode(cleanG);
    const oldClass = studentInfo.class || '';
    const classNumMatch = oldClass.match(/\d+/);
    let classSuffix = '01';
    if (classNumMatch) {
      const num = classNumMatch[0];
      if (num.length >= 2) {
        classSuffix = num.slice(-2);
      } else {
        classSuffix = num.padStart(2, '0');
      }
    }
    setStudentInfo(prev => ({
      ...prev,
      grade: cleanG,
      class: `${prefix}${classSuffix}班`,
      campus: prev.campus || getDefaultCampusForGrade(cleanG)
    }));
  };

  // Check prefix consistency
  const prefixMismatch = useMemo(() => {
    const cls = studentInfo.class.trim();
    const digitsMatch = cls.match(/\d+/);
    if (!digitsMatch) return false;
    const digits = digitsMatch[0];
    if (digits.length === 4) {
      return digits.slice(0, 2) !== gradeYearPrefix;
    }
    return false;
  }, [studentInfo.class, gradeYearPrefix]);

  // 3. Answers State: key is "q0", "q1", ...
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [unansweredIndices, setUnansweredIndices] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<any>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const questionRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Calculate Progress
  const totalQuestions = activeScale.questions.length;
  const answeredCount = Object.keys(answers).filter(k => answers[k] !== undefined && answers[k] !== null).length;
  const progressPercent = Math.min(100, Math.round((answeredCount / totalQuestions) * 100));

  // Switch Scale Reset
  const handleSelectScale = (scaleKey: string) => {
    setActiveScaleKey(scaleKey);
    setAnswers({});
    setUnansweredIndices([]);
    setIsSubmitted(false);
    setSubmissionResult(null);
    setSubmitError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOptionSelect = (qIndex: number, val: number) => {
    setAnswers(prev => ({
      ...prev,
      [`q${qIndex}`]: val
    }));
    // Clear from unanswered list
    setUnansweredIndices(prev => prev.filter(i => i !== qIndex));
  };

  const scrollToQuestion = (index: number) => {
    const el = questionRefs.current[index];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Submit Handler
  const handleSubmit = async () => {
    setSubmitError(null);

    // Validate student info
    if (!studentInfo.name.trim()) {
      setIsEditingInfo(true);
      setSubmitError('请先输入或确认您的姓名');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Check unanswered questions
    const missing: number[] = [];
    for (let i = 0; i < totalQuestions; i++) {
      if (answers[`q${i}`] === undefined || answers[`q${i}`] === null) {
        missing.push(i);
      }
    }

    if (missing.length > 0) {
      setUnansweredIndices(missing);
      setSubmitError(`您还有 ${missing.length} 道题目未完成，请全部完成后再提交。`);
      // Scroll to first unanswered question
      scrollToQuestion(missing[0]);
      return;
    }

    setSubmitting(true);

    try {
      // Calculate assessment evaluation using standard scale logic
      const evaluation = activeScale.evaluate(answers);

      const payload = {
        studentId: studentInfo.studentId ? Number(studentInfo.studentId) : undefined,
        studentNumber: studentInfo.studentNumber.trim() || undefined,
        studentName: studentInfo.name.trim(),
        name: studentInfo.name.trim(),
        gradeName: studentInfo.grade,
        className: studentInfo.class,
        grade: studentInfo.grade,
        class: studentInfo.class,
        campus: studentInfo.campus,
        testName: activeScale.name,
        scaleId: activeScale.id,
        score: evaluation.totalScore,
        suggestion: evaluation.tip,
        detailReport: evaluation.detailReport,
        evaluationLevel: evaluation.level,
        alertScore: evaluation.alertScore,
        dimensions: evaluation.dimensionScores,
        scores: evaluation.dimensionScores,
        answers: answers,
        rawAnswers: answers,
        date: new Date().toISOString()
      };

      const res = await fetch('/api/assessments/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || errJson.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      setSubmissionResult({
        evaluation,
        serverData: data,
        submitTime: new Date().toLocaleString()
      });
      setIsSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Submission failed:', err);
      setSubmitError(`提交失败：${err?.message || '网络连接异常，请重试'}`);
    } finally {
      setSubmitting(false);
    }
  };

  // ----------------------------------------------------
  // SUBMISSION SUCCESS VIEW
  // ----------------------------------------------------
  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 text-slate-100 flex flex-col justify-between antialiased selection:bg-emerald-500 selection:text-black">
        {/* Banner */}
        <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md px-6 py-4">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-black font-black shadow-lg shadow-emerald-500/20">
                洋
              </div>
              <div>
                <h1 className="text-base font-bold text-white tracking-wide">文郡洋沙湖中学心理测评中心</h1>
                <p className="text-xs text-emerald-400 font-medium">学生心理健康大数据关爱体系</p>
              </div>
            </div>
            <span className="text-xs px-3 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> 提交成功已归档
            </span>
          </div>
        </header>

        {/* Content Card */}
        <main className="max-w-2xl w-full mx-auto px-4 py-12 flex-1 flex flex-col justify-center">
          <div className="bg-slate-800/50 border border-slate-700/60 rounded-3xl p-8 sm:p-10 shadow-2xl backdrop-blur-xl text-center relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
            
            <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-xl shadow-emerald-500/20 mb-6 animate-bounce">
              <CheckCircle2 className="w-10 h-10 text-slate-950 stroke-[2.5]" />
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-white mb-2">
              测评作答已成功提交！
            </h2>
            <p className="text-slate-300 text-sm mb-6 leading-relaxed">
              感谢您真诚、认真的填写。系统已自动完成心理常模计分与安全加密归档，结果已直达您的专属<span className="text-emerald-400 font-semibold">“一生一策”</span>心理档案。
            </p>

            {/* Info Summary */}
            <div className="bg-slate-900/60 border border-slate-700/50 rounded-2xl p-5 mb-8 text-left space-y-2.5 text-xs sm:text-sm">
              <div className="flex justify-between items-center text-slate-400">
                <span>答卷量表：</span>
                <span className="text-white font-medium">{activeScale.name}</span>
              </div>
              <div className="flex justify-between items-center text-slate-400">
                <span>作答学生：</span>
                <span className="text-white font-medium">{studentInfo.name} ({studentInfo.grade} {studentInfo.class})</span>
              </div>
              <div className="flex justify-between items-center text-slate-400">
                <span>题目数量：</span>
                <span className="text-white font-medium">{totalQuestions} 题（已全量作答完成）</span>
              </div>
              <div className="flex justify-between items-center text-slate-400">
                <span>提交时间：</span>
                <span className="text-slate-300 font-mono">{submissionResult?.submitTime || new Date().toLocaleString()}</span>
              </div>
            </div>

            {/* Warm Notice */}
            <div className="p-4 bg-emerald-950/30 border border-emerald-800/40 rounded-xl text-left text-xs text-emerald-300/90 leading-relaxed mb-8 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-emerald-300 mb-1">隐私安全与关爱承诺：</p>
                <p>测评数据仅供学校专职心理教师与授权班主任在心理危机干预及健康指导中使用，全过程受到严格的隐私保护与保密原则约束。若在学习或生活中遇到压力，学校心理健康中心随时向您开放。</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  setIsSubmitted(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-6 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition-all flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" /> 再做一份量表
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate('/tests');
                }}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2"
              >
                完成并退出 <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </main>

        <footer className="py-4 text-center text-xs text-slate-400 border-t border-slate-800/80">
          文郡洋沙湖中学心理发展指导中心 · 阳光心灵，健康成长
        </footer>
      </div>
    );
  }

  // ----------------------------------------------------
  // IMMERSIVE QUESTIONNAIRE ANSWERING VIEW
  // ----------------------------------------------------
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100 antialiased selection:bg-cyan-500 selection:text-black">
      
      {/* Top Banner (Pure, Isolated, Distraction-free) */}
      <header className="sticky top-0 z-40 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800/80 px-4 sm:px-6 py-3.5 transition-all shadow-xl">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-emerald-400 flex items-center justify-center text-black font-black shadow-lg shadow-cyan-500/20">
              洋
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-white tracking-wide">
                  文郡洋沙湖中学心理测评中心
                </h1>
                <span className="hidden sm:inline-block text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 rounded-full">
                  学生沉浸式作答
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate max-w-xs sm:max-w-md">
                当前量表：<span className="text-cyan-400 font-semibold">{activeScale.name}</span>
              </p>
            </div>
          </div>

          {/* Quick Stats Pill */}
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-xs text-slate-400">
                答题进度 <span className="font-bold text-cyan-400">{answeredCount}</span> / {totalQuestions}
              </div>
              <div className="w-24 sm:w-32 bg-slate-800 rounded-full h-1.5 mt-1 overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-6">

        {/* 1. Scale Selector Tabs (Clean dropdown or tab strip) */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-3 sm:p-4 backdrop-blur-md shadow-lg">
          <div className="flex items-center justify-between mb-3 px-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <BookOpen className="w-4 h-4 text-cyan-400" />
              <span>测评量表选择：</span>
            </div>
            <span className="text-[11px] text-slate-400">已载入 7 款国家标准心理量表</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {Object.keys(PSYCHO_TESTS).map(scaleKey => {
              const item = PSYCHO_TESTS[scaleKey];
              const isCurrent = item.name === activeScale.name;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectScale(scaleKey)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium transition-all text-left truncate flex flex-col justify-center ${
                    isCurrent
                      ? 'bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 border border-cyan-400 text-cyan-300 font-bold shadow-md shadow-cyan-500/10'
                      : 'bg-slate-800/60 border border-slate-700/50 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="truncate">{item.shortName}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{item.itemCount}题</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Scale Introduction & Scoring Standard Box */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800/70 to-slate-900 border border-slate-700/70 rounded-2xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-700/60 pb-4 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-white">{activeScale.name}</h2>
                <span className="text-xs px-2.5 py-0.5 bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 rounded-full font-mono font-medium">
                  {activeScale.itemCount} 题
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> 预计耗时：{activeScale.estimatedTime} · 适用：{activeScale.target}
              </p>
            </div>

            <div className="text-xs text-right text-slate-400 bg-slate-950/40 px-3 py-2 rounded-xl border border-slate-800">
              <span className="text-emerald-400 font-semibold">5级计分制</span>：1-从无 / 2-轻度 / 3-中度 / 4-偏重 / 5-严重
            </div>
          </div>

          <div className="text-xs sm:text-sm text-slate-300 leading-relaxed bg-slate-950/50 p-4 rounded-xl border border-slate-800/80">
            <span className="font-semibold text-cyan-300">【填答指导语】：</span>
            {activeScale.desc}
          </div>
        </div>

        {/* 3. Student Information Confirmation Bar */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-5 backdrop-blur-md shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
              <User className="w-4 h-4 text-cyan-400" />
              <span>受测学生身份确认</span>
              <span className="text-[11px] text-slate-400 font-normal">（用于自动归档至一生一策记录）</span>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingInfo(!isEditingInfo)}
              className="text-xs text-cyan-400 hover:text-cyan-300 underline font-medium"
            >
              {isEditingInfo ? '收起编辑' : '修改学生信息'}
            </button>
          </div>

          {isEditingInfo ? (
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">学生姓名 <span className="text-rose-400">*</span></label>
                  <input
                    type="text"
                    placeholder="请输入姓名"
                    value={studentInfo.name}
                    onChange={e => setStudentInfo(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full bg-slate-800 border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    所属年级 <span className="text-cyan-400 font-normal">(直接输入，系统自动规范)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="例如：23级 或 23"
                    value={studentInfo.grade}
                    onChange={e => handleGradeInputChange(e.target.value)}
                    onBlur={handleGradeBlur}
                    className="w-full bg-slate-800 border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none placeholder:text-slate-500"
                  />
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-[10px] text-slate-500">快捷:</span>
                    {['26级', '25级', '24级', '23级'].map(gTag => (
                      <button
                        key={gTag}
                        type="button"
                        onClick={() => handleQuickGradeSelect(gTag)}
                        className={`text-[10px] px-1.5 py-0.5 rounded transition-all ${
                          studentInfo.grade === gTag
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-bold'
                            : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {gTag}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">所属班级 (如 {gradeYearPrefix}01班)</label>
                  <input
                    type="text"
                    placeholder={`例如: ${gradeYearPrefix}01班`}
                    value={studentInfo.class}
                    onChange={e => setStudentInfo(prev => ({ ...prev, class: e.target.value }))}
                    className={`w-full bg-slate-800 border ${prefixMismatch ? 'border-rose-500 text-rose-300' : 'border-slate-700 text-white'} focus:border-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">学号 / 考号 (可选)</label>
                  <input
                    type="text"
                    placeholder={`例如: STU${gradeYearPrefix}0101`}
                    value={studentInfo.studentNumber}
                    onChange={e => setStudentInfo(prev => ({ ...prev, studentNumber: e.target.value }))}
                    className="w-full bg-slate-800 border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* Quick Class Selection Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-slate-400 mr-1">{studentInfo.grade} 快捷班级:</span>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(cNum => {
                  const targetCName = `${gradeYearPrefix}${cNum.toString().padStart(2, '0')}班`;
                  const isSelected = studentInfo.class === targetCName;
                  return (
                    <button
                      key={cNum}
                      type="button"
                      onClick={() => setStudentInfo(prev => ({ ...prev, class: targetCName }))}
                      className={`px-2 py-0.5 rounded text-xs transition-all ${
                        isSelected
                          ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                          : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/60'
                      }`}
                    >
                      {targetCName}
                    </button>
                  );
                })}
              </div>

              {prefixMismatch && (
                <div className="text-xs bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl px-3 py-2 flex items-center justify-between">
                  <span>⚠️ 提示：您当前所选年级为 <b>{studentInfo.grade}</b>，班级必须以 <b>{gradeYearPrefix}</b> 开头（如 {gradeYearPrefix}01班）。</span>
                  <button
                    type="button"
                    onClick={() => {
                      const num = studentInfo.class.replace(/[^\d]/g, '').slice(-2) || '01';
                      setStudentInfo(prev => ({ ...prev, class: `${gradeYearPrefix}${num.padStart(2, '0')}班` }));
                    }}
                    className="text-xs text-rose-200 hover:text-white underline font-semibold ml-2"
                  >
                    一键更正为 {gradeYearPrefix}{studentInfo.class.replace(/[^\d]/g, '').slice(-2) || '01'}班
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-300 bg-slate-950/40 p-3 rounded-xl border border-slate-800/80">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">姓名:</span>
                <span className="font-bold text-white">{studentInfo.name || '未填写'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">年级班级:</span>
                <span className="font-semibold text-cyan-300">{studentInfo.grade} {studentInfo.class}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">学部:</span>
                <span className="text-slate-300">{studentInfo.campus}</span>
              </div>
              {studentInfo.studentNumber && (
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">学号:</span>
                  <span className="font-mono text-slate-300">{studentInfo.studentNumber}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. Question Navigation Quick Jump Strip */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 backdrop-blur-md shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-300">题号答题导航 (点击可直达题目)：</span>
            <span className="text-[11px] text-slate-400">
              已完成 <span className="text-emerald-400 font-bold">{answeredCount}</span> 题 / 剩余 <span className="text-amber-400 font-bold">{totalQuestions - answeredCount}</span> 题
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1.5 bg-slate-950/40 rounded-xl border border-slate-800/80">
            {activeScale.questions.map((_, idx) => {
              const isAnswered = answers[`q${idx}`] !== undefined && answers[`q${idx}`] !== null;
              const isMissing = unansweredIndices.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => scrollToQuestion(idx)}
                  className={`w-7 h-7 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                    isMissing
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500 animate-pulse'
                      : isAnswered
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-slate-800/60 text-slate-400 hover:bg-slate-700 hover:text-white border border-slate-700/40'
                  }`}
                  title={`第 ${idx + 1} 题: ${isAnswered ? '已完成' : '未作答'}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Questions List */}
        <div className="space-y-4">
          {activeScale.questions.map((qText, qIdx) => {
            const currentVal = answers[`q${qIdx}`];
            const isUnansweredWarning = unansweredIndices.includes(qIdx);

            return (
              <div
                key={qIdx}
                ref={el => (questionRefs.current[qIdx] = el)}
                className={`bg-slate-900/70 border rounded-2xl p-5 transition-all shadow-md ${
                  isUnansweredWarning
                    ? 'border-rose-500 bg-rose-950/10 ring-2 ring-rose-500/20 shadow-rose-500/10'
                    : currentVal !== undefined
                    ? 'border-slate-700/80 bg-slate-900/90'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Question Header */}
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-start gap-3">
                    <span className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                      currentVal !== undefined
                        ? 'bg-emerald-500 text-slate-950'
                        : isUnansweredWarning
                        ? 'bg-rose-500 text-white animate-bounce'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {qIdx + 1}
                    </span>
                    <p className="text-sm sm:text-base font-semibold text-slate-100 leading-snug">
                      {qText.replace(/^\d+\.\s*/, '')}
                    </p>
                  </div>

                  {currentVal !== undefined && (
                    <span className="text-[11px] px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-md shrink-0">
                      已选
                    </span>
                  )}
                </div>

                {/* Options Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                  {activeScale.options.map(opt => {
                    const isSelected = currentVal === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleOptionSelect(qIdx, opt.value)}
                        className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-medium transition-all text-left flex items-center justify-between border ${
                          isSelected
                            ? 'bg-gradient-to-r from-cyan-500 to-emerald-400 text-slate-950 font-bold border-cyan-400 shadow-lg shadow-cyan-500/20 scale-[1.02]'
                            : 'bg-slate-800/60 border-slate-700/60 text-slate-200 hover:bg-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && <Check className="w-4 h-4 text-slate-950 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Error Alert */}
        {submitError && (
          <div className="p-4 bg-rose-950/40 border border-rose-500/50 rounded-2xl text-rose-200 text-xs sm:text-sm flex items-center gap-3 animate-shake">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            <div className="flex-1">{submitError}</div>
          </div>
        )}

        {/* Bottom Submission Bar */}
        <div className="sticky bottom-4 z-40 bg-slate-900/90 backdrop-blur-xl border border-slate-700/80 rounded-2xl p-4 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <div className="text-xs sm:text-sm text-slate-200 font-medium">
              作答进度：<span className="text-cyan-400 font-bold">{answeredCount}</span> / {totalQuestions} 道题 ({progressPercent}%)
            </div>
            <p className="text-[11px] text-slate-400">
              {answeredCount === totalQuestions ? '✅ 所有题目已作答完毕，可以提交！' : `⚠️ 尚有 ${totalQuestions - answeredCount} 道题未作答`}
            </p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 hover:from-cyan-400 hover:to-emerald-300 text-slate-950 font-bold text-sm shadow-xl shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  正在计分并归档入库...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  提交心理测评
                </>
              )}
            </button>
          </div>
        </div>

      </main>

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-slate-400 border-t border-slate-800/80 mt-12">
        文郡洋沙湖中学心理发展指导中心 · 阳光心灵，健康成长 · 心理咨询预约热线：校内分机 8801
      </footer>

    </div>
  );
}

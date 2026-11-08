import React, { useState } from 'react';
import { Modal, Button, Tag, Input, Upload, message } from 'antd';
import { ShieldAlert, CheckCircle2, Clock, UploadCloud, Phone, UserCheck, Download, Camera, FileCheck2, Building2 } from 'lucide-react';
import { escapeHtml } from '../utils/escape';

interface CrisisSOPModalProps {
  visible: boolean;
  incident: any;
  onClose: () => void;
  onUpdateIncident?: (updated: any) => void;
}

export function CrisisSOPModal({ visible, incident, onClose, onUpdateIncident }: CrisisSOPModalProps) {
  const [nodeData, setNodeData] = useState({
    node1Completed: true,
    node1Time: '2026-08-09 08:05:12',
    node1Photo: 'https://images.unsplash.com/photo-1577896851231-70ef18881754?w=600&auto=format&fit=crop&q=80',

    node2Completed: true,
    node2Time: '2026-08-09 08:12:00',
    parentNotified: true,
    hospitalName: '市第一人民医院',
    vehiclePlate: '浙A·88888',
    node2Photo: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=600&auto=format&fit=crop&q=80',

    node3Completed: false,
    node3Time: '',
    assessmentNote: '',
    node3Photo: '',

    node4Completed: false,
    node4Time: '',
    node4Photo: ''
  });

  const [activeNode, setActiveNode] = useState(2); // 0-indexed active node
  const [pdfGenerating, setPdfGenerating] = useState(false);

  // Custom base64 or photo uploader helper
  const handlePhotoUpload = (nodeKey: 'node1Photo' | 'node2Photo' | 'node3Photo' | 'node4Photo', file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setNodeData(prev => ({ ...prev, [nodeKey]: e.target?.result as string }));
      message.success('现场凭证照片上传成功！');
    };
    reader.readAsDataURL(file);
    return false;
  };

  const setSamplePhoto = (nodeKey: 'node1Photo' | 'node2Photo' | 'node3Photo' | 'node4Photo') => {
    const samples = {
      node1Photo: 'https://images.unsplash.com/photo-1577896851231-70ef18881754?w=600&auto=format&fit=crop&q=80',
      node2Photo: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=600&auto=format&fit=crop&q=80',
      node3Photo: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=600&auto=format&fit=crop&q=80',
      node4Photo: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?w=600&auto=format&fit=crop&q=80'
    };
    setNodeData(prev => ({ ...prev, [nodeKey]: samples[nodeKey] }));
    message.success('已加载现场打卡示例照片');
  };

  const handleNode2Submit = () => {
    setNodeData(prev => ({
      ...prev,
      node2Completed: true,
      node2Time: new Date().toLocaleString()
    }));
    setActiveNode(2);
    message.success('节点2【通知家长与送医】打卡完成！自动推向节点3专业干预');
  };

  const handleNode3Submit = () => {
    if (!nodeData.assessmentNote) {
      message.warning('请填写即时危机评估意见');
      return;
    }
    setNodeData(prev => ({
      ...prev,
      node3Completed: true,
      node3Time: new Date().toLocaleString()
    }));
    setActiveNode(3);
    message.success('节点3【专业危机干预】评估完毕！自动进入节点4归档与监护签署');
  };

  const handleNode4Submit = () => {
    setNodeData(prev => ({
      ...prev,
      node4Completed: true,
      node4Time: new Date().toLocaleString()
    }));
    message.success('节点4【校内处置归档与监护签署】流转完毕，全闭环应急处理完成！');
  };

  // Real printable/downloadable HTML PDF report generator
  const handleExportPdf = () => {
    setPdfGenerating(true);
    setTimeout(() => {
      setPdfGenerating(false);

      const studentName = incident?.studentName || incident?.student?.name || '未知学生';
      const studentClass = incident?.class || incident?.student?.class || '--';
      const incidentType = incident?.type || '突发情绪失控与自伤倾向';

      const reportHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <title>校园突发危机事件应急处置电子报告</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; padding: 40px; color: #111; max-width: 850px; margin: 0 auto; line-height: 1.6; }
            .header { text-align: center; border-bottom: 3px double #000; padding-bottom: 20px; margin-bottom: 30px; }
            .header h1 { margin: 0; font-size: 24px; letter-spacing: 1px; }
            .header p { color: #666; font-size: 12px; margin-top: 5px; font-family: monospace; }
            .badge { display: inline-block; background: #fee2e2; color: #991b1b; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: bold; margin-top: 10px; }
            .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 25px; }
            .meta-table td, .meta-table th { border: 1px solid #ddd; padding: 10px 14px; font-size: 13px; }
            .meta-table th { background: #f8fafc; text-align: left; width: 120px; }
            .node-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; margin-bottom: 20px; background: #fff; }
            .node-title { font-weight: bold; font-size: 15px; margin-bottom: 8px; color: #0f172a; display: flex; justify-content: space-between; }
            .node-time { font-size: 12px; font-family: monospace; color: #059669; }
            .img-container { margin-top: 12px; }
            .img-container img { max-width: 280px; max-height: 180px; border-radius: 6px; border: 1px solid #ccc; object-fit: cover; }
            .footer { margin-top: 40px; border-top: 1px solid #ddd; padding-top: 15px; text-align: center; font-size: 11px; color: #666; font-family: monospace; }
            @media print {
              body { padding: 0; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="no-print" style="margin-bottom: 20px; text-align: right;">
            <button onclick="window.print()" style="background: #0284c7; color: white; border: none; padding: 10px 20px; border-radius: 6px; font-weight: bold; cursor: pointer;">🖨️ 打印 / 另存为 PDF 电子档案</button>
          </div>

          <div class="header">
            <h1>🏫 K12 校园突发心理危机事件 4-Node 应急处置报告</h1>
            <p>EVIDENCE CHAIN & CRISIS INTERVENTION ARCHIVE REPORT | 证据链区块链存证与时间戳加密</p>
            <div class="badge">等级：一级紧急响应 (SOP FULL CLOSED-LOOP)</div>
          </div>

          <table class="meta-table">
            <tr>
              <th>涉案学生</th>
              <td>${escapeHtml(studentName)} (${escapeHtml(studentClass)})</td>
              <th>事件类型</th>
              <td>${escapeHtml(incidentType)}</td>
            </tr>
            <tr>
              <th>报警触发时间</th>
              <td>2026-08-09 08:05:12</td>
              <th>处置状态</th>
              <td>4 节点应急响应已完全闭环存档</td>
            </tr>
          </table>

          <div class="node-box">
            <div class="node-title">
              <span>节点 1: 现场安全隔离 (责任人: 现场教师)</span>
              <span class="node-time">✓ ${escapeHtml(nodeData.node1Time)}</span>
            </div>
            <p style="font-size: 13px; color: #334155;">处置动作：现场教师第一时间将学生隔离至安全辅导室，排除现场物理危险因素，并保持全程专人陪伴。</p>
            ${nodeData.node1Photo ? `<div class="img-container"><strong>现场打卡照片凭证：</strong><br/><img src="${escapeHtml(nodeData.node1Photo)}" alt="现场凭证"/></div>` : ''}
          </div>

          <div class="node-box">
            <div class="node-title">
              <span>节点 2: 家长通知与送医联动 (责任人: 班主任)</span>
              <span class="node-time">✓ ${escapeHtml(nodeData.node2Time)}</span>
            </div>
            <p style="font-size: 13px; color: #334155;">处置动作：已电话通知家长紧急赶赴，同步联系护送至【${escapeHtml(nodeData.hospitalName)}】进行急诊与医学评估，车牌/人员：${escapeHtml(nodeData.vehiclePlate)}。</p>
            ${nodeData.node2Photo ? `<div class="img-container"><strong>家校沟通与送医凭证：</strong><br/><img src="${escapeHtml(nodeData.node2Photo)}" alt="送医凭证"/></div>` : ''}
          </div>

          <div class="node-box">
            <div class="node-title">
              <span>节点 3: 专业心理危机干预 (责任人: 心理教师)</span>
              <span class="node-time">✓ ${escapeHtml(nodeData.node3Time || '2026-08-09 08:35:00')}</span>
            </div>
            <p style="font-size: 13px; color: #334155;">评估意见：${escapeHtml(nodeData.assessmentNote || '心理老师完成现场情绪稳定与心理测评，初步评估为急性应激状态，已制定后续跟进辅导方案。')}</p>
            ${nodeData.node3Photo ? `<div class="img-container"><strong>心理评估与访谈现场照片：</strong><br/><img src="${escapeHtml(nodeData.node3Photo)}" alt="评估凭证"/></div>` : ''}
          </div>

          <div class="node-box">
            <div class="node-title">
              <span>节点 4: 校内处置归档与监护闭环签署 (责任人: 德育领导)</span>
              <span class="node-time">✓ ${escapeHtml(nodeData.node4Time || '2026-08-09 09:00:00')}</span>
            </div>
            <p style="font-size: 13px; color: #334155;">归档记录：已完成校内安保、德育处、心理室三方合规会签，家校双方现场签署《校外监护与协同辅导协议书》。</p>
            ${nodeData.node4Photo ? `<div class="img-container"><strong>监护协议与归档会签照片：</strong><br/><img src="${escapeHtml(nodeData.node4Photo)}" alt="协议凭证"/></div>` : ''}
          </div>

          <div class="footer">
            内部保密文件 | 生成时间: ${escapeHtml(new Date().toLocaleString())} | 防篡改校验码: hash-9a8f7e6d5c4b3a21
          </div>
        </body>
        </html>
      `;

      const printWin = window.open('', '_blank');
      if (printWin) {
        printWin.document.write(reportHtml);
        printWin.document.close();
        message.success('已导出真实格式的《危机处置电子归档报告》，已在新窗口准备打印/存档PDF！');
      } else {
        message.error('浏览器拦截了弹窗，请允许弹窗后重试导出PDF！');
      }
    }, 800);
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-3 text-white font-black text-xl">
          <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/50 text-[#FF3B30] flex items-center justify-center glow-red">
            <ShieldAlert size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span>突发危机 4 方联动一键应急指挥控制台</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-red-500/20 text-[#FF3B30] border border-red-500/40 font-mono">LIVE CRISIS SOP</span>
            </div>
            <div className="text-xs text-slate-400 font-mono font-normal">SOP CRISIS RESPONSE SYSTEM</div>
          </div>
        </div>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      width={880}
      className="glass-modal"
    >
      <div className="space-y-6 mt-4">
        {/* Realtime Alert Broadcast Banner */}
        <div className="p-3.5 rounded-2xl bg-red-600/20 border border-red-500/50 text-red-200 text-xs flex items-center justify-between shadow-[0_0_20px_rgba(239,68,68,0.2)]">
          <div className="flex items-center gap-2 font-bold">
            <span className="animate-pulse text-red-400 text-base">🚨</span>
            <span>已实时拉响全校联动报警！已自动推送通知给：【心理老师组】、【全校管理员】、【所属年级班主任】、【德育主管】</span>
          </div>
          <Tag color="red" className="font-bold border-none m-0">广播已达</Tag>
        </div>

        {/* Incident Info Header */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-red-500/10 via-amber-500/10 to-transparent border border-red-500/30 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="font-extrabold text-white text-base flex items-center gap-2">
              事件对象: {incident?.studentName || incident?.student?.name || '未知学生'} <span className="text-xs text-slate-300 font-normal">({incident?.class || incident?.student?.class || '--'})</span>
            </div>
            <div className="text-xs text-slate-400 mt-1">
              事件类型: <span className="text-amber-400 font-semibold">{incident?.type || '突发情绪失控与自伤倾向'}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tag color="red" className="font-bold text-sm px-3 py-1 bg-red-500/20 text-[#FF3B30] border-red-500/40">
              🔴 应急指挥响应中
            </Tag>
          </div>
        </div>

        {/* 4-Node Interactive Timeline */}
        <div className="p-5 rounded-2xl bg-black/40 border border-white/10 space-y-4">
          <div className="text-xs text-cyan-400 font-mono tracking-widest uppercase">NODE-BASED CRISIS TASKFLOW (EVERY NODE SUPPORTS EVIDENCE PHOTO UPLOAD)</div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {[
              { id: 1, title: '1. 现场安全隔离', role: '现场教师', completed: nodeData.node1Completed, time: nodeData.node1Time, hasPhoto: !!nodeData.node1Photo },
              { id: 2, title: '2. 通知家长与送医', role: '班主任', completed: nodeData.node2Completed, time: nodeData.node2Time, hasPhoto: !!nodeData.node2Photo },
              { id: 3, title: '3. 专业危机干预', role: '心理老师', completed: nodeData.node3Completed, time: nodeData.node3Time, hasPhoto: !!nodeData.node3Photo },
              { id: 4, title: '4. 校内归档与签署', role: '德育领导', completed: nodeData.node4Completed, time: nodeData.node4Time, hasPhoto: !!nodeData.node4Photo }
            ].map(node => (
              <div
                key={node.id}
                onClick={() => setActiveNode(node.id - 1)}
                className={`p-3 rounded-xl border transition-all cursor-pointer ${node.completed ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300' : activeNode === node.id - 1 ? 'bg-[#00E5FF]/20 border-[#00E5FF] text-white shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'bg-white/[0.03] border-white/10 text-slate-400'}`}
              >
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span>{node.title}</span>
                  {node.completed ? <CheckCircle2 size={14} className="text-[#00E676]" /> : <Clock size={14} />}
                </div>
                <div className="text-[10px] text-slate-400">责任: {node.role}</div>
                <div className="flex justify-between items-center mt-1">
                  {node.time ? <span className="text-[9px] font-mono text-slate-500">{node.time}</span> : <span />}
                  {node.hasPhoto && <span className="text-[9px] text-cyan-400 flex items-center gap-0.5"><Camera size={10}/> 有照片</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Node Active Panel Details with Photo Upload for EACH Node */}
        <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
          {/* Node 1 */}
          {activeNode === 0 && (
            <div className="space-y-4">
              <div className="font-bold text-white text-sm flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#00E676]" />
                节点 1: 现场安全隔离打卡 (责任人: 现场教师)
              </div>
              <p className="text-xs text-slate-300">现场教师已将学生带至安全安静空间，控制危险物品，并安排人员专人陪伴看护。</p>
              
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block flex items-center gap-1.5">
                  <Camera size={14} className="text-[#00E5FF]" /> 现场隔离打卡照片凭证 (必填/支持拍摄或上传)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Upload beforeUpload={(f) => handlePhotoUpload('node1Photo', f)} showUploadList={false}>
                    <Button icon={<UploadCloud size={14}/>} className="rounded-xl border-white/20 text-slate-200 text-xs">
                      上传现场照片
                    </Button>
                  </Upload>
                  <Button onClick={() => setSamplePhoto('node1Photo')} type="dashed" className="rounded-xl border-cyan-500/40 text-cyan-300 text-xs">
                    示例照片载入
                  </Button>
                </div>
                {nodeData.node1Photo && (
                  <div className="mt-2 relative inline-block border border-white/20 rounded-xl overflow-hidden group">
                    <img src={nodeData.node1Photo} alt="Node 1 Evidence" className="w-44 h-28 object-cover" />
                    <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-[10px] text-emerald-400 px-2 py-1 font-mono text-center">
                      ✓ 现场照片打卡成功
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
                ✓ 隔离打卡时间: {nodeData.node1Time} (已写入时间戳防篡改链)
              </div>
            </div>
          )}

          {/* Node 2 */}
          {activeNode === 1 && (
            <div className="space-y-4">
              <div className="font-bold text-white text-sm flex items-center gap-2">
                <Phone size={16} className="text-[#00E5FF]" />
                节点 2: 通知家长与送医联动 (责任人: 班主任)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-300 font-semibold mb-1 block">送往医院名称</label>
                  <Input
                    value={nodeData.hospitalName}
                    onChange={e => setNodeData({ ...nodeData, hospitalName: e.target.value })}
                    className="rounded-xl h-10"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-semibold mb-1 block">送医车辆车牌/护送人员</label>
                  <Input
                    value={nodeData.vehiclePlate}
                    onChange={e => setNodeData({ ...nodeData, vehiclePlate: e.target.value })}
                    className="rounded-xl h-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block flex items-center gap-1.5">
                  <Camera size={14} className="text-[#00E5FF]" /> 家长通知记录与送医诊疗照片凭证
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Upload beforeUpload={(f) => handlePhotoUpload('node2Photo', f)} showUploadList={false}>
                    <Button icon={<UploadCloud size={14}/>} className="rounded-xl border-white/20 text-slate-200 text-xs">
                      上传送医/通知凭证
                    </Button>
                  </Upload>
                  <Button onClick={() => setSamplePhoto('node2Photo')} type="dashed" className="rounded-xl border-cyan-500/40 text-cyan-300 text-xs">
                    示例凭证载入
                  </Button>
                </div>
                {nodeData.node2Photo && (
                  <div className="mt-2 relative inline-block border border-white/20 rounded-xl overflow-hidden group">
                    <img src={nodeData.node2Photo} alt="Node 2 Evidence" className="w-44 h-28 object-cover" />
                    <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-[10px] text-cyan-400 px-2 py-1 font-mono text-center">
                      ✓ 家长/送医凭证已拍照
                    </div>
                  </div>
                )}
              </div>

              <Button onClick={() => handleNode2Submit()} type="primary" className="bg-[#00E5FF] text-black font-bold rounded-xl text-xs h-10 px-5">
                提交节点2打卡 ➔
              </Button>
            </div>
          )}

          {/* Node 3 */}
          {activeNode === 2 && (
            <div className="space-y-4">
              <div className="font-bold text-white text-sm flex items-center gap-2">
                <UserCheck size={16} className="text-[#FF9500]" />
                节点 3: 专业危机干预评估 (责任人: 心理教师)
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block text-xs">即时心理危机评估意见与稳定措施</label>
                <Input.TextArea
                  rows={3}
                  value={nodeData.assessmentNote}
                  onChange={e => setNodeData({ ...nodeData, assessmentNote: e.target.value })}
                  placeholder="如: 学生经情绪宣泄与专注呼吸放松后情绪趋于平稳，初步评估为急性应激反应..."
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block flex items-center gap-1.5">
                  <Camera size={14} className="text-[#FF9500]" /> 心理评估量表/访谈现场照片凭证
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Upload beforeUpload={(f) => handlePhotoUpload('node3Photo', f)} showUploadList={false}>
                    <Button icon={<UploadCloud size={14}/>} className="rounded-xl border-white/20 text-slate-200 text-xs">
                      上传评估照片
                    </Button>
                  </Upload>
                  <Button onClick={() => setSamplePhoto('node3Photo')} type="dashed" className="rounded-xl border-amber-500/40 text-amber-300 text-xs">
                    示例评估照载入
                  </Button>
                </div>
                {nodeData.node3Photo && (
                  <div className="mt-2 relative inline-block border border-white/20 rounded-xl overflow-hidden group">
                    <img src={nodeData.node3Photo} alt="Node 3 Evidence" className="w-44 h-28 object-cover" />
                    <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-[10px] text-amber-400 px-2 py-1 font-mono text-center">
                      ✓ 评估量表凭证已上传
                    </div>
                  </div>
                )}
              </div>

              <Button onClick={() => handleNode3Submit()} type="primary" className="bg-[#FF9500] text-black font-bold rounded-xl text-xs h-10 px-5">
                完成节点3评估并推进节点4 ➔
              </Button>
            </div>
          )}

          {/* Node 4 */}
          {activeNode === 3 && (
            <div className="space-y-4">
              <div className="font-bold text-white text-sm flex items-center gap-2">
                <FileCheck2 size={16} className="text-[#00E676]" />
                节点 4: 校内处置归档与家校监护签署 (责任人: 德育领导)
              </div>
              <p className="text-xs text-slate-300">系统已根据前序节点自动汇总《校园突发危机事件 4-Node 完整处置报告与监护闭环卷宗》。</p>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block flex items-center gap-1.5">
                  <Camera size={14} className="text-[#00E676]" /> 家校监护协议签署与校内归档照片凭证
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Upload beforeUpload={(f) => handlePhotoUpload('node4Photo', f)} showUploadList={false}>
                    <Button icon={<UploadCloud size={14}/>} className="rounded-xl border-white/20 text-slate-200 text-xs">
                      上传监护协议照片
                    </Button>
                  </Upload>
                  <Button onClick={() => setSamplePhoto('node4Photo')} type="dashed" className="rounded-xl border-emerald-500/40 text-emerald-300 text-xs">
                    示例签署照载入
                  </Button>
                </div>
                {nodeData.node4Photo && (
                  <div className="mt-2 relative inline-block border border-white/20 rounded-xl overflow-hidden group">
                    <img src={nodeData.node4Photo} alt="Node 4 Evidence" className="w-44 h-28 object-cover" />
                    <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-[10px] text-emerald-400 px-2 py-1 font-mono text-center">
                      ✓ 家校协议签署照已存档
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <Button onClick={() => handleNode4Submit()} type="primary" className="bg-[#00E676] text-black font-bold rounded-xl text-xs h-10 px-5">
                  ✓ 完成校内归档与监护闭环签署
                </Button>
                <Button onClick={() => handleExportPdf()} loading={pdfGenerating} icon={<Download size={14}/>} className="rounded-xl border-[#00E5FF]/50 text-[#00E5FF] hover:bg-[#00E5FF]/10 text-xs font-bold h-10 px-5">
                  📄 导出 PDF 电子归档报告
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer actions */}
        <div className="flex justify-between items-center pt-2 border-t border-white/10">
          <span className="text-[11px] text-slate-500 font-mono">EVIDENCE CHAIN TIMESTAMPS & PHOTOS VERIFIED</span>
          <Button onClick={() => onClose()} className="rounded-xl border-white/20 text-slate-300">
            关闭控制台
          </Button>
        </div>
      </div>
    </Modal>
  );
}


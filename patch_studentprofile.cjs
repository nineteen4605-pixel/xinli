const fs = require('fs');

const content = fs.readFileSync('src/App.tsx', 'utf8');

function replaceFunc(content, funcName, newCode) {
    const pattern = new RegExp(`function ${funcName}\\s*\\(\\)\\s*\\{`);
    const match = content.match(pattern);
    if (!match) return content;
    
    const startIdx = match.index;
    let braceCount = 0;
    let endIdx = -1;
    let started = false;
    
    for (let i = startIdx; i < content.length; i++) {
        if (content[i] === '{') {
            braceCount++;
            started = true;
        } else if (content[i] === '}') {
            braceCount--;
            if (started && braceCount === 0) {
                endIdx = i + 1;
                break;
            }
        }
    }
    
    if (endIdx !== -1) {
        return content.substring(0, startIdx) + newCode + content.substring(endIdx);
    }
    return content;
}

const newStudentProfile = `function StudentProfile() {
  const { id } = useParams();
  const [student, setStudent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editModalVisible, setEditModalVisible] = useState(false);

  useEffect(() => {
    axiosInstance.get(\`/students/\${id}\`).then(res => {
      setStudent(res.data);
      setLoading(false);
    }).catch(() => {
      message.error('加载失败');
      setLoading(false);
    });
  }, [id]);

  const handlePrint = () => {
    window.print();
  };
  
  const handleEditSave = async (values: any) => {
    try {
      const formattedValues = { ...values };
      const arrayFields = ['supportMembers', 'lifeEvents'];
      arrayFields.forEach(field => {
          if (Array.isArray(formattedValues[field])) {
              formattedValues[field] = formattedValues[field].join('，');
          }
      });
      await axiosInstance.post('/students', { id: student.id, ...formattedValues });
      setStudent({ ...student, ...formattedValues });
      message.success('档案保存成功');
      setEditModalVisible(false);
    } catch(err) {
      message.error('保存失败');
    }
  };

  const handlePhotoUpload = async (info: any) => {
    const file = info.file.originFileObj || info.file;
    if (file) {
        const formData = new FormData();
        formData.append('file', file);
        try {
            const res = await axiosInstance.post('/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const photoUrl = res.data.url;
            // Update student
            await axiosInstance.post('/students', { id: student.id, photoUrl });
            setStudent({ ...student, photoUrl });
            message.success('照片上传成功');
        } catch(e) {
            message.error('照片上传失败');
        }
    }
  };

  if (loading) return <div className="p-10 text-center"><Spin size="large" /></div>;
  if (!student) return <div className="p-10 text-center text-gray-400">档案不存在</div>;

  const basicItems = [
     { label: '学号', children: student.studentNumber },
     { label: '性别', children: student.gender },
     { label: '年级', children: student.grade },
     { label: '班级', children: student.class },
     { label: '身份证号', children: student.idCard || '-' },
     { label: '出生年月', children: student.birthDate || '-' },
     { label: '民族', children: student.ethnicity || '-' },
     { label: '监护人', children: student.guardianName || '-' },
     { label: '监护人电话', children: student.guardianPhone || '-' },
     { label: '家庭住址', children: student.homeAddress || '-' },
     { label: '上学方式', children: student.commuteType || '-' },
     { label: '请假记录', children: student.hasLeave ? student.leaveReason || '有' : '无' },
     { label: '转学情况', children: student.transferHistory || '-' }
  ];

  const advancedItems = [
     { label: '班主任', children: student.headTeacher || '-' },
     { label: '生活老师', children: student.lifeTeacher || '-' },
     { label: '问题概述', children: student.issueSummary || '-' },
     { label: '自杀风险评估', children: student.suicideRisk || '-' },
     { label: '支持人员清单', children: student.supportMembers || '-' },
     { label: '家庭主要成员', children: student.familyMembers || '-' },
     { label: '父母婚姻情况', children: student.parentsMarriage || '-' },
     { label: '是否独生子', children: student.isOnlyChild !== null ? (student.isOnlyChild ? '是' : '否') : '-' },
     { label: '住宿或走读', children: student.livingCondition || '-' },
     { label: '躯体疾病史', children: student.medicalHistory || '-' },
     { label: '精神疾病简史', children: student.psychiatricHistory || '-' },
     { label: '家族精神病史', children: student.familyPsychiatricHistory || '-' },
     { label: '重大生活事件', children: student.lifeEvents || '-' },
     { label: '总体印象', children: student.overallImpression || '-' },
     { label: '在校表现概况', children: student.schoolPerformance || '-' },
     { label: '危机表现(重点)', children: student.crisisPerformance || '-' },
     { label: '转介及医疗', children: student.medicalTreatment || '-' }
  ];

  return (
    <div className="p-4 md:p-8 bg-[#F8F9FA] min-h-screen font-sans printable-profile">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6 no-print">
           <Button onClick={() => window.history.back()} type="text" className="text-gray-500 hover:text-indigo-600 pl-0"><span className="text-xl leading-none mr-1 font-mono">←</span> 返回列表</Button>
           <Space>
              <Button type="primary" className="bg-indigo-600 hover:bg-indigo-700 rounded-full" onClick={() => setEditModalVisible(true)}>编辑档案</Button>
              <Button onClick={handlePrint} className="rounded-full shadow-sm icon-btn">🖨️ 打印档案</Button>
           </Space>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 relative">
             <div className="col-span-1 md:col-span-1 border-r-0 md:border-r border-gray-100 pr-0 md:pr-6">
                 <div className="bg-white p-6 rounded-3xl shadow-[0_4px_16px_rgba(0,0,0,0.03)] border border-gray-100 flex flex-col items-center">
                     <Upload showUploadList={false} customRequest={handlePhotoUpload} className="w-full">
                         <div className="w-32 h-32 md:w-40 md:h-40 mx-auto rounded-full bg-gray-50 border-2 border-dashed border-gray-200 flex items-center justify-center overflow-hidden cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors group relative shadow-inner">
                            {student.photoUrl ? (
                                <img src={student.photoUrl} alt="avatar" className="w-full h-full object-cover" />
                            ) : (
                                <div className="text-4xl text-gray-300 group-hover:scale-110 transition-transform">👤</div>
                            )}
                            <div className="absolute inset-x-0 bottom-0 bg-black/50 text-white text-[10px] py-1 text-center opacity-0 group-hover:opacity-100 transition-opacity">点击更换照片</div>
                         </div>
                     </Upload>
                     <h2 className="text-2xl font-bold mt-5 text-gray-900 tracking-tight">{student.name}</h2>
                     <Tag color="geekblue" className="mt-2 text-sm px-3 py-1 rounded-full font-mono">{student.grade} {student.class}</Tag>
                     {student.warningLevel > 0 && (
                         <div className="mt-4 px-4 py-1.5 bg-red-50 border border-red-100 text-red-600 rounded-full text-xs font-bold shadow-[0_0_10px_rgba(239,68,68,0.1)] flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                            当前处于预警状态
                         </div>
                     )}
                 </div>
                 
                 <div className="bg-white p-6 rounded-3xl shadow-[0_4px_16px_rgba(0,0,0,0.03)] border border-gray-100 mt-6 md:sticky md:top-6 hidden md:block">
                     <h4 className="font-bold text-gray-800 mb-4 flex items-center"><span className="text-lg mr-2 opacity-80">📱</span> 快速联系</h4>
                     <div className="space-y-3 font-mono text-sm">
                        <div className="p-3 bg-gray-50 rounded-xl">
                            <div className="text-gray-400 text-xs mb-0.5">监护人 ({student.guardianName || "\\\\"})</div>
                            <div className="font-medium text-gray-700">{student.guardianPhone || "未录入"}</div>
                        </div>
                     </div>
                 </div>
             </div>

             <div className="col-span-1 md:col-span-3 pb-20">
                <Tabs defaultActiveKey="1" size="large" className="bg-white rounded-3xl shadow-[0_4px_16px_rgba(0,0,0,0.03)] border border-gray-100 px-6 pt-4 pb-8 profile-tabs">
                   <Tabs.TabPane tab="基础信息" key="1">
                       <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6 px-4">
                          {basicItems.map((item, idx) => (
                              <div key={idx} className="border-b border-gray-100/60 pb-3 hover:bg-gray-50/50 rounded transition-colors group">
                                  <div className="text-xs text-gray-400 mb-1 font-medium">{item.label}</div>
                                  <div className="font-medium text-gray-800">{item.children}</div>
                              </div>
                          ))}
                       </div>
                   </Tabs.TabPane>
                   
                   <Tabs.TabPane tab="深度背景 (一生一策)" key="2">
                       <div className="pt-4 grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-5 px-4">
                          {advancedItems.map((item, idx) => (
                              <div key={idx} className="bg-gray-50/60 p-4 rounded-2xl hover:shadow-md transition-shadow hover:bg-white border border-transparent hover:border-gray-100 cursor-default">
                                  <div className="text-xs text-indigo-500 mb-1.5 font-bold uppercase tracking-wider">{item.label}</div>
                                  <div className="font-medium text-gray-700 whitespace-pre-wrap text-sm leading-relaxed">{item.children}</div>
                              </div>
                          ))}
                       </div>
                   </Tabs.TabPane>
                   
                   <Tabs.TabPane tab={<Space><Badge dot={student.trackings?.length > 0 || student.consultations?.length > 0 || student.incidents?.length > 0 || student.tests?.length > 0} color="red">记录追踪归档</Badge></Space>} key="3">
                       <div className="px-4 pt-4">
                           <h3 className="font-bold text-gray-800 mb-6 text-lg border-l-4 border-indigo-500 pl-3">全量追踪归档记录</h3>
                           
                           {(!student.consultations?.length && !student.trackings?.length && !student.incidents?.length && !student.tests?.length) ? (
                               <div className="py-12 text-center text-gray-400 bg-gray-50 rounded-2xl border border-dashed border-gray-200">暂无任何与该生相关的跟进、测试或预警事件记录。</div>
                           ) : (
                               <Timeline mode="left" className="mt-8">
                                   {[
                                      ...(student.consultations || []).map((c: any) => ({ ...c, _category: 'consultation', _date: c.date })),
                                      ...(student.trackings || []).map((t: any) => ({ ...t, _category: 'tracking', _date: t.date })),
                                      ...(student.incidents || []).map((i: any) => ({ ...i, _category: 'incident', _date: i.date })),
                                      ...(student.tests || []).map((t: any) => ({ ...t, _category: 'test', _date: t.date }))
                                   ].sort((a,b) => new Date(b._date).getTime() - new Date(a._date).getTime()).map((record, i) => (
                                       <Timeline.Item key={i} color={
                                           record._category === 'consultation' ? 'green' : 
                                           record._category === 'incident' ? 'red' : 
                                           record._category === 'test' ? 'blue' : 'orange'
                                       }>
                                           <div className="mb-2 text-gray-400 text-sm font-mono">{new Date(record._date).toLocaleDateString()}</div>
                                           <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
                                              {record._category === 'consultation' && (
                                                  <>
                                                    <div className="font-bold flex items-center justify-between"><Tag color="green">咨访记录</Tag> <span>{record.type}辅导</span></div>
                                                    <div className="text-gray-600 mt-2 text-sm leading-relaxed"><span className="text-gray-400 font-bold block mb-1">主要议题与原因:</span> {record.topic}</div>
                                                    <div className="text-gray-600 mt-2 text-sm leading-relaxed"><span className="text-gray-400 font-bold block mb-1">干预与处理:</span> {record.intervention || '暂无详细干预记录'}</div>
                                                  </>
                                              )}
                                              {record._category === 'tracking' && (
                                                  <>
                                                    <div className="font-bold flex items-center justify-between"><Tag color="orange">高危跟踪 / 家访</Tag> <span>{record.type}</span></div>
                                                    <div className="text-gray-600 mt-2 text-sm whitespace-pre-wrap"><span className="text-gray-400 font-bold block mb-1">详情描述:</span> {record.description}</div>
                                                    {record.attachments && <div className="mt-2"><a href={record.attachments} target="_blank" rel="noreferrer" className="text-indigo-600 hover:text-indigo-800 font-medium whitespace-break-spaces break-all line-clamp-2">📎 查看附件</a></div>}
                                                  </>
                                              )}
                                              {record._category === 'incident' && (
                                                  <>
                                                    <div className="font-bold flex items-center justify-between"><Tag color="red">危机事件</Tag> <span className="text-red-500">{record.location}</span></div>
                                                    <div className="text-gray-600 mt-2 text-sm whitespace-pre-wrap"><span className="text-gray-400 font-bold block mb-1">事件经过:</span> {record.process}</div>
                                                    <div className="text-gray-600 mt-2 text-sm"><span className="text-gray-400 font-bold block mb-1">处理结果:</span> {record.result}</div>
                                                    <div className="mt-3 flex gap-2">
                                                        {record.notifiedGrade ? <Tag color="warning">已通知年级部</Tag> : null}
                                                        {record.notifiedParent ? <Tag color="warning">已通知家长</Tag> : null}
                                                    </div>
                                                  </>
                                              )}
                                              {record._category === 'test' && (
                                                  <>
                                                    <div className="font-bold flex items-center justify-between"><Tag color="blue">心理测评分析</Tag></div>
                                                    <div className="text-gray-800 font-medium mt-2">{record.testName} <span className="text-indigo-600 ml-2 font-mono">{record.score}分</span></div>
                                                    <div className="text-gray-600 mt-2 text-sm bg-blue-50 p-3 rounded-lg"><span className="text-blue-500 font-bold block mb-1">测试倾向:</span> {record.suggestion}</div>
                                                  </>
                                              )}
                                           </div>
                                       </Timeline.Item>
                                   ))}
                               </Timeline>
                           )}
                       </div>
                   </Tabs.TabPane>
                </Tabs>
             </div>
        </div>

        <Modal title={<span className="text-lg font-bold">编辑学生个人档案</span>} open={editModalVisible} onCancel={() => setEditModalVisible(false)} footer={null} destroyOnHidden width={900}>
            <Form initialValues={{...student, supportMembers: student.supportMembers ? student.supportMembers.split('，') : [], lifeEvents: student.lifeEvents ? student.lifeEvents.split('，') : []}} onFinish={handleEditSave} layout="vertical" className="mt-4">
              <Tabs defaultActiveKey="basic" className="h-[60vh] overflow-y-auto pr-4 custom-scrollbar">
                <Tabs.TabPane tab="基础与家庭" key="basic">
                   <div className="grid grid-cols-3 gap-x-6 gap-y-2">
                     <Form.Item name="name" label="姓名" rules={[{required: true}]}><Input className="rounded-lg h-10 bg-gray-50" /></Form.Item>
                     <Form.Item name="studentNumber" label="学号"><Input disabled className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="gender" label="性别"><Select className="h-10"><Option value="男">男</Option><Option value="女">女</Option></Select></Form.Item>
                     <Form.Item name="grade" label="年级" rules={[{required: true}]}><Input className="rounded-lg h-10 bg-gray-50" /></Form.Item>
                     <Form.Item name="class" label="班级" rules={[{required: true}]}><Input className="rounded-lg h-10 bg-gray-50" /></Form.Item>
                     <Form.Item name="idCard" label="身份证号"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="ethnicity" label="民族"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="birthDate" label="出生年月"><Input className="rounded-lg h-10" type="date" /></Form.Item>
                     <Form.Item name="hasLeave" label="缺席/请假" valuePropName="checked"><Switch /></Form.Item>
                   </div>
                   <div className="grid grid-cols-2 gap-x-6 gap-y-2 mt-2 border-t pt-4">
                     <Form.Item name="guardianName" label="主要监护人"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="guardianPhone" label="监护人电话"><Input className="rounded-lg h-10" /></Form.Item>
                     <Form.Item name="homeAddress" label="家庭住址" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
                     <Form.Item name="parentsMarriage" label="父母婚姻情况"><Select className="h-10 text-center"><Option value="良好">良好</Option><Option value="离异">离异</Option><Option value="丧偶">丧偶</Option><Option value="不合">不合</Option></Select></Form.Item>
                     <Form.Item name="isOnlyChild" label="是否独生子"><Select className="h-10 text-center"><Option value={true}>是</Option><Option value={false}>否</Option></Select></Form.Item>
                     <Form.Item name="familyMembers" label="家庭主要成员记录" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" placeholder="简述其他重要成员或同吃住的人员" /></Form.Item>
                   </div>
                </Tabs.TabPane>
                <Tabs.TabPane tab="医学与历史" key="history">
                   <div className="grid grid-cols-1 gap-4 pt-2">
                      <Form.Item name="medicalHistory" label="躯体疾病史"><Input.TextArea rows={2} className="rounded-lg bg-gray-50 hover:bg-white" /></Form.Item>
                      <Form.Item name="psychiatricHistory" label="精神疾病简史"><Input.TextArea rows={2} className="rounded-lg bg-gray-50 hover:bg-white" /></Form.Item>
                      <Form.Item name="familyPsychiatricHistory" label="家族精神病史"><Input.TextArea rows={2} className="rounded-lg bg-gray-50 hover:bg-white" /></Form.Item>
                      <Form.Item name="lifeEvents" label="重大生活事件 (多标签)">
                         <Select mode="tags" className="rounded-lg min-h-10" placeholder="可自行输入并回车">
                             <Option value="亲人离世">亲人离世</Option>
                             <Option value="父母离异">父母离异</Option>
                             <Option value="校园欺凌">校园欺凌</Option>
                             <Option value="重大疾病">重大疾病</Option>
                             <Option value="严重意外">严重意外</Option>
                         </Select>
                      </Form.Item>
                   </div>
                </Tabs.TabPane>
                <Tabs.TabPane tab="学校表现与危机评估" key="school">
                   <div className="grid grid-cols-2 gap-4 pt-2">
                       <Form.Item name="issueSummary" label="问题概述 (核心问题)" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
                       <Form.Item name="suicideRisk" label="自杀风险程度"><Select className="h-10"><Option value="无风险">无风险</Option><Option value="低风险">低风险</Option><Option value="中风险">中风险</Option><Option value="高风险(须立即通报)">高风险(须立即通报)</Option></Select></Form.Item>
                       <Form.Item name="supportMembers" label="校内外重要支持系统">
                          <Select mode="tags" className="rounded-lg min-h-10" placeholder="班主任等支持人员列表">
                             <Option value="班主任">班主任</Option>
                             <Option value="心理老师">心理老师</Option>
                             <Option value="家长">家长</Option>
                             <Option value="社工">社工</Option>
                             <Option value="医生">专业医生</Option>
                          </Select>
                       </Form.Item>
                       <Form.Item name="overallImpression" label="班主任/心理老师总体印象" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
                       <Form.Item name="schoolPerformance" label="近期在校表现概况"><Input.TextArea rows={2} className="rounded-lg" /></Form.Item>
                       <Form.Item name="crisisPerformance" label="危机具体表现形式"><Input.TextArea rows={2} className="rounded-lg" placeholder="重点描述自伤、过激等具体行为表现" /></Form.Item>
                       <Form.Item name="medicalTreatment" label="转介医疗及医院建议记录" className="col-span-2"><Input.TextArea rows={2} className="rounded-lg bg-red-50/30" /></Form.Item>
                   </div>
                </Tabs.TabPane>
              </Tabs>
              <Form.Item className="mt-6 mb-0 text-right sticky bottom-0 bg-white/80 backdrop-blur-sm pt-4 pb-1 border-t border-gray-100 z-10 hidden-print">
                 <Button onClick={() => setEditModalVisible(false)} className="mr-3 rounded-full h-10 px-6 font-medium">取消并丢弃</Button>
                 <Button type="primary" htmlType="submit" className="rounded-full h-10 px-8 font-bold shadow-md bg-indigo-600 hover:bg-indigo-700 hover:shadow-lg transition-all">确认并归档信息</Button>
              </Form.Item>
            </Form>
        </Modal>
      </div>
    </div>
  );
}`;

let newStr = replaceFunc(content, 'StudentProfile', newStudentProfile);
fs.writeFileSync('src/App.tsx', newStr);

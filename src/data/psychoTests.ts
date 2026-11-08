// 标准化心理量表题库与评估计算引擎 (涵盖中学生临床常模与标准计分规则)

export interface ScaleOption {
  label: string;
  value: number;
}

export interface ScaleDefinition {
  id: string;
  type: string;
  name: string;
  shortName: string;
  category: 'clinical' | 'screening' | 'school' | 'career';
  version?: string;
  sourceStatus?: 'VERIFIED' | 'UNVERIFIED' | 'ADAPTED' | 'PUBLIC_RECONSTRUCTED';
  sourceNote?: string;
  validated?: boolean;
  desc: string;
  target: string;
  itemCount: number;
  estimatedTime: string;
  options: ScaleOption[];
  questions: string[];
  factors?: { name: string; items: number[]; desc: string }[];
  scoring?: {
    responseMin: number;
    responseMax: number;
    calculateRawScore?: (rawValues: Record<string, any>) => number;
    calculateTotalMean?: (rawScore: number, itemCount: number) => number;
    factorMap?: Record<string, number[]>;
    [key: string]: any;
  };
  riskRules?: {
    specialItems?: { questionIndex: number; itemNumber: number; triggerCondition: string; currentAction: string }[];
    gradingThresholds?: { min: number; max: number; level: string; alertScore: number; tipTemplate: string }[];
    [key: string]: any;
  };
  evaluate: (rawValues: Record<string, any>) => {
    totalScore: number;
    level: string;
    assessmentLevel?: string;
    schoolAlertLevel?: number;
    tip: string;
    alertScore: number; // 0: 正常, 1: 一级预警(红), 2: 二级预警(橙), 3: 三级预警(黄)
    detailReport: string;
    dimensionScores?: Record<string, { score: number; avg: number; level: string; desc?: string }>;
    metrics?: Record<string, any>;
    [key: string]: any;
  };
}

// MSSMHS 因子与题号映射常量 (公开来源重建版)
export const MSSMHS_FACTOR_MAP: Record<string, number[]> = {
  '强迫症状': [3, 10, 12, 22, 23, 48],
  '偏执': [11, 20, 24, 26, 47, 49],
  '敌对': [19, 21, 25, 50, 52, 58],
  '人际关系紧张与敏感': [4, 17, 18, 45, 51, 59],
  '抑郁': [5, 13, 14, 16, 44, 57],
  '焦虑': [6, 15, 34, 43, 46, 56],
  '学习压力': [31, 33, 36, 38, 40, 55],
  '适应不良': [1, 8, 9, 29, 39, 41],
  '情绪不平衡': [2, 7, 27, 32, 35, 53],
  '心理不平衡': [28, 30, 37, 42, 54, 60]
};

// MSSMHS 学校系统展示与筛查分级阈值配置 (注：属于学校系统展示与业务筛查分级，非临床医学诊断标准)
export const MSSMHS_GRADING_THRESHOLDS = [
  { min: 1.0, max: 1.99, level: '心理健康状况良好', alertScore: 0, tipTemplate: '总均分 {totalMean} 分（<2.0分）。心理适应良好，情绪平稳，能在高中日常学习生活中保持积极心态。' },
  { min: 2.0, max: 2.99, level: '存在轻度心理健康问题', alertScore: 0, tipTemplate: '总均分 {totalMean} 分（2.0-2.99分）。存在个别轻度困扰，主要表现在：{abnormalFactors}。建议自主调节并参与校园文体活动。' },
  { min: 3.0, max: 3.99, level: '存在中度心理健康问题', alertScore: 3, tipTemplate: '总均分 {totalMean} 分（3.0-3.99分）。中等程度心理困扰，影响到部分学科学习与同伴交往。主要建议关注维度：{abnormalFactors}。建议心理教师开展谈心帮扶。' },
  { min: 4.0, max: 4.99, level: '存在较重心理健康问题', alertScore: 2, tipTemplate: '总均分 {totalMean} 分（4.0-4.99分）。较重程度心理困扰，身心负荷较大，主要建议关注维度：{abnormalFactors}。建议家校协同进行心理疏导并重点关注。' },
  { min: 5.0, max: 5.0, level: '存在严重心理健康问题', alertScore: 1, tipTemplate: '总均分 5.0 分。严重程度心理健康状态提示，身心压力极重，主要建议关注维度：{abnormalFactors}。建议由专业心理咨询或医疗机构进一步评估。' }
];

/**
 * MSSMHS 学校系统预警与展示分级匹配纯函数
 */
export function getMssmhsSchoolAlert(totalMean: number, abnormalFactors: string[] = []): {
  level: string;
  assessmentLevel: string;
  alertScore: number;
  schoolAlertLevel: number;
  tip: string;
} {
  let matched = MSSMHS_GRADING_THRESHOLDS[0];
  if (totalMean < 2.0) {
    matched = MSSMHS_GRADING_THRESHOLDS[0];
  } else if (totalMean < 3.0) {
    matched = MSSMHS_GRADING_THRESHOLDS[1];
  } else if (totalMean < 4.0) {
    matched = MSSMHS_GRADING_THRESHOLDS[2];
  } else if (totalMean < 5.0) {
    matched = MSSMHS_GRADING_THRESHOLDS[3];
  } else {
    matched = MSSMHS_GRADING_THRESHOLDS[4];
  }

  const factorText = abnormalFactors.length > 0 ? abnormalFactors.slice(0, 3).join('、') : '局部压力';
  const tip = matched.tipTemplate
    .replace('{totalMean}', String(totalMean))
    .replace('{abnormalFactors}', factorText);

  return {
    level: matched.level,
    assessmentLevel: matched.level,
    alertScore: matched.alertScore,
    schoolAlertLevel: matched.alertScore,
    tip
  };
}

export const PSYCHO_TESTS: Record<string, ScaleDefinition> = {
  'PHQ-9 抑郁症筛查量表': {
    id: 'phq-9',
    type: 'PHQ-9',
    name: 'PHQ-9 抑郁症筛查量表',
    shortName: 'PHQ-9',
    category: 'screening',
    desc: '在过去的两周里，请根据生活中以下症状出现的频率选择最符合的情况。',
    target: '中学生情绪状态筛查与抑郁风险评估',
    itemCount: 9,
    estimatedTime: '2-3 分钟',
    options: [
      { label: '完全不会(0分)', value: 0 },
      { label: '好几天(1分)', value: 1 },
      { label: '一半以上天数(2分)', value: 2 },
      { label: '几乎每天(3分)', value: 3 },
    ],
    questions: [
      '1. 做事时提不起劲或没有兴趣',
      '2. 感到心情低落、沮丧或绝望',
      '3. 入睡困难、睡不稳或睡眠过多',
      '4. 感觉疲倦或没有活力',
      '5. 食欲不振或吃得过多',
      '6. 觉得自己很糟——或觉得自己很失败，让自己或家人失望',
      '7. 对事物专注有困难，例如阅读、听课或做作业时',
      '8. 动作或说话速度缓慢到别人已经察觉？或正好相反——烦躁坐立不安，动来动去比平常多',
      '9. 有不如死掉或用某种方式伤害自己的念头'
    ],
    evaluate: (rawValues: Record<string, any>) => {
      let totalScore = 0;
      for (let i = 0; i < 9; i++) {
        totalScore += Number(rawValues[`q${i}`] ?? rawValues[i] ?? 0);
      }
      const item9Score = Number(rawValues['q8'] ?? rawValues[8] ?? 0);

      let level = '正常';
      let tip = '';
      let alertScore = 0;

      if (totalScore <= 4) {
        level = '正常 (无抑郁症状)';
        tip = '【0-4分】心理状态良好，未见明显抑郁倾向。建议保持规律作息与积极健康的生活学习节奏。';
        alertScore = 0;
      } else if (totalScore <= 9) {
        level = '轻度抑郁';
        tip = '【5-9分】存在轻度抑郁情绪反应。多与近期学业压力或环境适应有关，建议班主任与家长适度关注，学生可通过运动、倾诉进行自我调节。';
        alertScore = 0;
      } else if (totalScore <= 14) {
        level = '中度抑郁';
        tip = '【10-14分】存在中度抑郁症状。情绪可能已影响课堂注意力和人际交往，建议心理教师进行谈话筛查并安排个案辅导。';
        alertScore = 3;
      } else if (totalScore <= 19) {
        level = '中重度抑郁';
        tip = '【15-19分】存在明显的中重度抑郁症状。建议及时联系家长，协同专业心理医生进行临床评估。';
        alertScore = 2;
      } else {
        level = '重度抑郁';
        tip = '【20-27分】存在重度抑郁症状，情绪危机风险极高。必须立即启动危机干预流程，通知监护人并协助前往专科医院就诊！';
        alertScore = 1;
      }

      // 第9题自伤自杀危机一票否决
      if (item9Score >= 1 && alertScore > 2) {
        alertScore = 2;
        tip += '\n⚠️ 注意：第9项（自伤/消极念头）有检出，需启动重点关爱与风险排查。';
      }
      if (item9Score >= 2 && alertScore > 1) {
        alertScore = 1;
        tip += '\n🚨 紧急：第9项存在频繁自伤自杀意念，必须立即通知值班心理教师与校医护人员。';
      }

      const detailReport = `【PHQ-9 抑郁筛查报告】\n总分：${totalScore} / 27分\n评估等级：${level}\n自伤意念项得分：${item9Score}分\n指导建议：${tip}`;

      return {
        totalScore,
        level,
        tip,
        alertScore,
        detailReport,
        dimensionScores: {
          '抑郁核心因子': { score: totalScore, avg: Number((totalScore / 9).toFixed(2)), level }
        }
      };
    }
  },

  'GAD-7 焦虑症筛查量表': {
    id: 'gad-7',
    type: 'GAD-7',
    name: 'GAD-7 焦虑症筛查量表',
    shortName: 'GAD-7',
    category: 'screening',
    desc: '在过去的两周里，请根据生活中以下困扰出现的频率选择最符合的情况。',
    target: '广泛性焦虑倾向、考试紧张与情绪压力筛查',
    itemCount: 7,
    estimatedTime: '2 分钟',
    options: [
      { label: '完全不会(0分)', value: 0 },
      { label: '好几天(1分)', value: 1 },
      { label: '一半以上天数(2分)', value: 2 },
      { label: '几乎每天(3分)', value: 3 },
    ],
    questions: [
      '1. 感觉紧张、焦虑或急躁',
      '2. 不能停止或控制担忧',
      '3. 对各种各样的事情担忧过多',
      '4. 很难放松下来',
      '5. 由于坐立不安而无法静坐',
      '6. 变得容易烦恼或急躁',
      '7. 感到似乎将有可怕的事情发生而害怕'
    ],
    evaluate: (rawValues: Record<string, any>) => {
      let totalScore = 0;
      for (let i = 0; i < 7; i++) {
        totalScore += Number(rawValues[`q${i}`] ?? rawValues[i] ?? 0);
      }

      let level = '正常';
      let tip = '';
      let alertScore = 0;

      if (totalScore <= 4) {
        level = '正常 (无焦虑症状)';
        tip = '【0-4分】心理放松度良好，无明显焦虑情绪。继续保持平稳的学习与生活心态。';
        alertScore = 0;
      } else if (totalScore <= 9) {
        level = '轻度焦虑';
        tip = '【5-9分】存在轻度焦虑反应，可能属于阶段性考试紧张或生活事件引起的应激，可通过深呼吸、运动和积极暗示进行放松。';
        alertScore = 0;
      } else if (totalScore <= 14) {
        level = '中度焦虑';
        tip = '【10-14分】存在中度焦虑状态，伴有明显的紧张烦躁感，可能影响睡眠或学习效率，建议班主任予以关怀并安排心理老师疏导。';
        alertScore = 3;
      } else {
        level = '重度焦虑';
        tip = '【15-21分】存在重度焦虑症状，持续精神高度紧绷并影响身心机能，建议联系监护人前往专科医疗机构进一步诊断评估。';
        alertScore = 1;
      }

      const detailReport = `【GAD-7 焦虑筛查报告】\n总分：${totalScore} / 21分\n评估等级：${level}\n指导建议：${tip}`;

      return {
        totalScore,
        level,
        tip,
        alertScore,
        detailReport,
        dimensionScores: {
          '焦虑核心因子': { score: totalScore, avg: Number((totalScore / 7).toFixed(2)), level }
        }
      };
    }
  },

  'SAS 焦虑自评量表 (标准完整版)': {
    id: 'sas',
    type: 'SAS',
    name: 'SAS 焦虑自评量表 (标准完整版)',
    shortName: 'SAS',
    category: 'clinical',
    desc: '请仔细阅读每一条，结合您最近一周的实际身心感觉，选择最符合您情况的选项。',
    target: '主观焦虑感受与躯体化自主神经症状量化评定',
    itemCount: 20,
    estimatedTime: '4-5 分钟',
    options: [
      { label: '没有或很少时间(1分)', value: 1 },
      { label: '小部分时间(2分)', value: 2 },
      { label: '相当多时间(3分)', value: 3 },
      { label: '绝大部分或全部时间(4分)', value: 4 },
    ],
    questions: [
      '1. 我觉得比平时容易紧张和着急',
      '2. 我无缘无故地感到害怕',
      '3. 我容易心里烦乱或觉得惊恐',
      '4. 我觉得我可能将要发疯',
      '5. 我觉得一切都很好 (反向计分)',
      '6. 我手脚发抖打颤',
      '7. 我因为头痛、颈痛和背痛而苦恼',
      '8. 我感觉容易衰弱和疲乏',
      '9. 我觉得心平气和，并且容易安静坐着 (反向计分)',
      '10. 我觉得心跳很快',
      '11. 我因为一阵阵头晕而苦恼',
      '12. 我有晕倒发作或觉得要晕倒似的',
      '13. 我呼气吸气都感到很容易 (反向计分)',
      '14. 我手脚麻木和刺痛',
      '15. 我因为胃痛和消化不良而苦恼',
      '16. 我常常要小便',
      '17. 我的手经常是干燥温暖的 (反向计分)',
      '18. 我脸红发热',
      '19. 我容易入睡并且一夜睡得很好 (反向计分)',
      '20. 我做恶梦'
    ],
    evaluate: (rawValues: Record<string, any>) => {
      let rawScore = 0;
      const reverseIndices = [4, 8, 12, 16, 18]; // 0-indexed (5, 9, 13, 17, 19)

      for (let i = 0; i < 20; i++) {
        let val = Number(rawValues[`q${i}`] ?? rawValues[i] ?? 1);
        if (isNaN(val) || val < 1) val = 1;
        if (val > 4) val = 4;
        if (reverseIndices.includes(i)) {
          val = 5 - val;
        }
        rawScore += val;
      }

      const standardScore = Math.floor(rawScore * 1.25);
      let level = '正常';
      let tip = '';
      let alertScore = 0;

      if (standardScore < 50) {
        level = '正常 (无焦虑)';
        tip = `标准分 ${standardScore} 分（<50分）。未达焦虑临界值，身心状态平稳。`;
        alertScore = 0;
      } else if (standardScore <= 59) {
        level = '轻度焦虑';
        tip = `标准分 ${standardScore} 分（50-59分）。存在轻度焦虑情绪，伴随轻微躯体紧张，建议安排放松训练与谈心谈话。`;
        alertScore = 0;
      } else if (standardScore <= 69) {
        level = '中度焦虑';
        tip = `标准分 ${standardScore} 分（60-69分）。中度焦虑状态，自主神经症状较为明显，建议由心理老师进行系统干预。`;
        alertScore = 3;
      } else {
        level = '重度焦虑';
        tip = `标准分 ${standardScore} 分（≥70分）。严重焦虑状态，存在极高的身心疲惫与恐慌感，必须由家长陪同就医评估。`;
        alertScore = 1;
      }

      const detailReport = `【SAS 焦虑自评量表报告】\n粗分：${rawScore} 分\n标准分(粗分×1.25)：${standardScore} 分\n评估等级：${level}\n指导建议：${tip}`;

      return {
        totalScore: standardScore,
        level,
        tip,
        alertScore,
        detailReport,
        dimensionScores: {
          'SAS标准分': { score: standardScore, avg: Number((standardScore / 20).toFixed(2)), level }
        },
        metrics: { rawScore, standardScore }
      };
    }
  },

  'SDS 抑郁自评量表 (标准完整版)': {
    id: 'sds',
    type: 'SDS',
    name: 'SDS 抑郁自评量表 (标准完整版)',
    shortName: 'SDS',
    category: 'clinical',
    desc: '请根据您过去一周以来的真实实际感受选择最相符的频率选项。',
    target: '主观抑郁心境、精神运动性迟滞及躯体伴随症状量化评定',
    itemCount: 20,
    estimatedTime: '4-5 分钟',
    options: [
      { label: '没有或很少时间(1分)', value: 1 },
      { label: '小部分时间(2分)', value: 2 },
      { label: '相当多时间(3分)', value: 3 },
      { label: '绝大部分或全部时间(4分)', value: 4 },
    ],
    questions: [
      '1. 我觉得闷闷不乐，情绪低沉',
      '2. 我觉得早晨常常是最好的一天 (反向计分)',
      '3. 我一阵阵哭出来或觉得想哭',
      '4. 我晚上睡眠不好',
      '5. 我吃的跟平时一样多 (反向计分)',
      '6. 我与异性接触时和以往一样感到愉快 (反向计分)',
      '7. 我发觉我的体重在下降',
      '8. 我有便秘的苦恼',
      '9. 我心跳比平时快',
      '10. 我无缘无故地感到疲乏',
      '11. 我的头脑跟平常一样清楚 (反向计分)',
      '12. 我觉得经常做的事情并没有困难 (反向计分)',
      '13. 我觉得不安而平静不下来',
      '14. 我对将来抱有希望 (反向计分)',
      '15. 我比平常容易生气激动',
      '16. 我觉得作决定是容易的 (反向计分)',
      '17. 我觉得我是一个有用的人，有人需要我 (反向计分)',
      '18. 我的生活过得很有意思 (反向计分)',
      '19. 我认为如果我死掉会更好些',
      '20. 我平常感兴趣的事我仍然照样喜欢 (反向计分)'
    ],
    evaluate: (rawValues: Record<string, any>) => {
      let rawScore = 0;
      const reverseIndices = [1, 4, 5, 10, 11, 13, 15, 16, 17, 19]; // 0-indexed (2, 5, 6, 11, 12, 14, 16, 17, 18, 20)

      for (let i = 0; i < 20; i++) {
        let val = Number(rawValues[`q${i}`] ?? rawValues[i] ?? 1);
        if (isNaN(val) || val < 1) val = 1;
        if (val > 4) val = 4;
        if (reverseIndices.includes(i)) {
          val = 5 - val;
        }
        rawScore += val;
      }

      const standardScore = Math.floor(rawScore * 1.25);
      const item19Score = Number(rawValues['q18'] ?? rawValues[18] ?? 1);

      let level = '正常';
      let tip = '';
      let alertScore = 0;

      if (standardScore < 53) {
        level = '正常 (无抑郁)';
        tip = `标准分 ${standardScore} 分（<53分）。未达抑郁临界值，心境良好。`;
        alertScore = 0;
      } else if (standardScore <= 62) {
        level = '轻度抑郁';
        tip = `标准分 ${standardScore} 分（53-62分）。存在轻度抑郁情绪，建议关注学业与人际适应，多组织阳光体育活动。`;
        alertScore = 0;
      } else if (standardScore <= 72) {
        level = '中度抑郁';
        tip = `标准分 ${standardScore} 分（63-72分）。中度抑郁状态，动力与兴趣明显减退，建议心理中心进行个体建档跟踪。`;
        alertScore = 3;
      } else {
        level = '重度抑郁';
        tip = `标准分 ${standardScore} 分（≥73分）。严重抑郁状态，存在明显负面认知与无价值感，需立即通知监护人协同专科治疗。`;
        alertScore = 1;
      }

      if (item19Score >= 2 && alertScore > 2) {
        alertScore = 2;
        tip += '\n⚠️ 注意：第19项（自杀意念）有阳性反应，需排查危机等级。';
      }
      if (item19Score >= 3 && alertScore > 1) {
        alertScore = 1;
        tip += '\n🚨 紧急：第19项检出严重消极轻生念头，必须立即触发一级危机干预流程。';
      }

      const detailReport = `【SDS 抑郁自评量表报告】\n粗分：${rawScore} 分\n标准分(粗分×1.25)：${standardScore} 分\n评估等级：${level}\n指导建议：${tip}`;

      return {
        totalScore: standardScore,
        level,
        tip,
        alertScore,
        detailReport,
        dimensionScores: {
          'SDS标准分': { score: standardScore, avg: Number((standardScore / 20).toFixed(2)), level }
        },
        metrics: { rawScore, standardScore }
      };
    }
  },

  'SCL-90 症状自评量表 (标准完整版)': {
    id: 'scl-90',
    type: 'SCL-90',
    name: 'SCL-90 症状自评量表 (标准完整版 - 90题)',
    shortName: 'SCL-90',
    category: 'clinical',
    desc: '请仔细阅读每一道题目，根据最近一周（包括今天）内这些情况使您感到苦恼的真实程度作答。',
    target: '心理健康全面体检、临床症状群筛查与精神卫生评估',
    itemCount: 90,
    estimatedTime: '15-20 分钟',
    options: [
      { label: '从无 (1分)', value: 1 },
      { label: '轻度 (2分)', value: 2 },
      { label: '中度 (3分)', value: 3 },
      { label: '偏重 (4分)', value: 4 },
      { label: '严重 (5分)', value: 5 },
    ],
    factors: [
      { name: '躯体化', items: [1, 4, 12, 27, 40, 42, 48, 49, 52, 53, 56, 58], desc: '主要反映主观身体不适感（头痛、胸闷、胃部不适、肌肉酸痛等自主神经功能障碍表现）' },
      { name: '强迫症状', items: [3, 9, 10, 28, 38, 45, 46, 51, 55, 65], desc: '主要反映明知没有必要但无法摆脱的无意义思想、冲动、行为以及一般认知障碍' },
      { name: '人际关系敏感', items: [6, 21, 34, 36, 37, 41, 61, 69, 73], desc: '主要反映与人相处时的自卑、不自在、过度敏感、期待被理解及人际沟通不良' },
      { name: '抑郁', items: [5, 14, 15, 20, 22, 26, 29, 30, 31, 32, 54, 71, 79], desc: '主要反映苦闷情感、兴趣丧失、缺乏动力、悲观失望以及生活无意义感' },
      { name: '焦虑', items: [2, 17, 23, 33, 39, 57, 72, 78, 80, 86], desc: '主要反映精神性焦虑、惊恐发作、坐立不安、神经过敏及无明确原因的紧张' },
      { name: '敌对', items: [11, 24, 63, 67, 74, 81], desc: '主要反映易怒、烦躁、冲动、不可控制的发脾气及摔物打人的攻击性冲动' },
      { name: '恐怖', items: [13, 25, 47, 50, 70, 75, 82], desc: '主要反映广场恐怖、社交恐怖、对特定交通工具、人多场所或空旷场合的回避' },
      { name: '偏执', items: [8, 18, 43, 68, 76, 83], desc: '主要反映猜疑、被针对感、被监视感、责怪他人以及固执己见的认知偏颇' },
      { name: '精神病性', items: [7, 16, 35, 62, 77, 84, 85, 87, 88, 89, 90], desc: '主要反映幻听、思维被控、严重的自罪感、荒谬念头或精神退缩等异常体验' },
      { name: '其他 (饮食/睡眠)', items: [19, 44, 59, 60, 64, 66, 89], desc: '主要反映睡眠障碍（入睡难、早醒、多梦）及饮食摄入异常（暴饮暴食或食欲减退）' }
    ],
    questions: [
      '1. 头痛',
      '2. 神经过敏，心中不踏实',
      '3. 脑子里有一些不必要的想法或词句盘旋',
      '4. 感到头晕或晕倒',
      '5. 对异性的兴趣减退',
      '6. 对旁人责备求全',
      '7. 感到别人能控制您的思想',
      '8. 责怪别人制造麻烦',
      '9. 忘记性大',
      '10. 担心自己的衣着打扮',
      '11. 容易烦恼和激动',
      '12. 胸痛',
      '13. 害怕空旷的场所或街道',
      '14. 感到自己的精力下降，活动减慢',
      '15. 想结束自己的生命',
      '16. 听到旁人听不到的声音',
      '17. 发抖',
      '18. 感到大多数人都不可靠',
      '19. 胃口不好',
      '20. 容易哭泣',
      '21. 同异性相处时感到害羞不自然',
      '22. 感到受骗、中了圈套或有人想害您',
      '23. 无缘无故地突然感到害怕',
      '24. 自己不能控制的暴怒脾气',
      '25. 怕单独出门',
      '26. 经常责怪自己',
      '27. 腰痛',
      '28. 感到难以完成任务',
      '29. 感到孤独',
      '30. 感到发愁',
      '31. 过分担忧',
      '32. 对事物不感兴趣',
      '33. 感到害怕',
      '34. 您的感情容易受到伤害',
      '35. 旁人能知道您的私下想法',
      '36. 感到别人不理解您、不同情您',
      '37. 感到人们对您不友好，不喜欢您',
      '38. 做事必须做得很慢以保证做得正确',
      '39. 心跳得很厉害',
      '40. 恶心或胃部不舒服',
      '41. 感到比不上他人',
      '42. 肌肉酸痛',
      '43. 感到有人在监视您、谈论您',
      '44. 难以入睡',
      '45. 做事必须反复检查',
      '46. 难以作决定',
      '47. 怕乘电车、公共汽车、地铁或火车',
      '48. 呼吸有困难',
      '49. 一阵阵发冷或发热',
      '50. 因为感到害怕而避开某些东西、场合或活动',
      '51. 脑子变空了',
      '52. 身体发麻或刺痛',
      '53. 喉咙有梗塞感',
      '54. 感到前途没有希望',
      '55. 不能集中注意力',
      '56. 感到身体的某一部分软弱无力',
      '57. 感到紧张或容易紧张',
      '58. 感到手或脚发沉',
      '59. 想到死亡的事',
      '60. 吃得太多',
      '61. 当别人看着您或谈论您时感到不自在',
      '62. 有一些不属于您自己的想法',
      '63. 有想打人或伤害他人的冲动',
      '64. 早醒',
      '65. 必须反复洗手、点数目或触摸某些东西',
      '66. 睡得不稳不深',
      '67. 有想摔坏或破坏东西的冲动',
      '68. 有一些别人没有的念头或想法',
      '69. 感到对别人神经过敏',
      '70. 在商店或电影院等人多的地方感到不自在',
      '71. 感到任何事情都很困难',
      '72. 阵阵恐惧或惊恐',
      '73. 感到在公共场合吃东西很不舒服',
      '74. 经常与人争论',
      '75. 单独一人时神经很紧张',
      '76. 别人对您的成绩没有做出恰当的评价',
      '77. 即使和别人在一起也感到孤单',
      '78. 感到坐立不安、心神不定',
      '79. 感到自己没有什么价值',
      '80. 感到熟悉的东西变成陌生或不像真的',
      '81. 大叫或摔东西',
      '82. 害怕会在公共场合晕倒',
      '83. 感到别人想占您的便宜或控制您',
      '84. 为一些有关性的想法而苦恼',
      '85. 您认为应该因为自己的过错而受到惩罚',
      '86. 感到要赶快把事情做完',
      '87. 感到自己的身体有严重缺陷',
      '88. 从未感到和其他人很亲近',
      '89. 感到自己有罪',
      '90. 感到自己的脑子有毛病'
    ],
    evaluate: (rawValues: Record<string, any>) => {
      let totalScore = 0;
      let positiveItems = 0;
      let negativeItems = 0;

      const factorScores: Record<string, { sum: number; count: number; items: number[] }> = {
        '躯体化': { sum: 0, count: 0, items: [1, 4, 12, 27, 40, 42, 48, 49, 52, 53, 56, 58] },
        '强迫症状': { sum: 0, count: 0, items: [3, 9, 10, 28, 38, 45, 46, 51, 55, 65] },
        '人际关系敏感': { sum: 0, count: 0, items: [6, 21, 34, 36, 37, 41, 61, 69, 73] },
        '抑郁': { sum: 0, count: 0, items: [5, 14, 15, 20, 22, 26, 29, 30, 31, 32, 54, 71, 79] },
        '焦虑': { sum: 0, count: 0, items: [2, 17, 23, 33, 39, 57, 72, 78, 80, 86] },
        '敌对': { sum: 0, count: 0, items: [11, 24, 63, 67, 74, 81] },
        '恐怖': { sum: 0, count: 0, items: [13, 25, 47, 50, 70, 75, 82] },
        '偏执': { sum: 0, count: 0, items: [8, 18, 43, 68, 76, 83] },
        '精神病性': { sum: 0, count: 0, items: [7, 16, 35, 62, 77, 84, 85, 87, 88, 89, 90] },
        '其他': { sum: 0, count: 0, items: [19, 44, 59, 60, 64, 66, 89] }
      };

      for (let i = 1; i <= 90; i++) {
        let val = Number(rawValues[`q${i - 1}`] ?? rawValues[i - 1] ?? 1);
        if (isNaN(val) || val < 1) val = 1;
        if (val > 5) val = 5;

        totalScore += val;
        if (val >= 2) positiveItems++;
        else negativeItems++;

        for (const fName in factorScores) {
          if (factorScores[fName].items.includes(i)) {
            factorScores[fName].sum += val;
            factorScores[fName].count++;
          }
        }
      }

      const totalMean = Number((totalScore / 90).toFixed(2));
      const positiveMean = positiveItems > 0 
        ? Number(((totalScore - negativeItems) / positiveItems).toFixed(2)) 
        : 0;

      const dimensionScores: Record<string, { score: number; avg: number; level: string; desc?: string }> = {};
      const abnormalFactors: string[] = [];

      for (const fName in factorScores) {
        const itemObj = factorScores[fName];
        const avg = Number((itemObj.sum / (itemObj.count || 1)).toFixed(2));
        let fLevel = '正常';
        if (avg >= 2 && avg < 3) fLevel = '轻度困扰';
        else if (avg >= 3 && avg < 4) fLevel = '中度问题';
        else if (avg >= 4) fLevel = '严重症状';

        dimensionScores[fName] = { score: itemObj.sum, avg, level: fLevel };
        if (avg >= 2) {
          abnormalFactors.push(`${fName}(均分:${avg}, ${fLevel})`);
        }
      }

      // 常模阳性标准判定：总分>160，或阳性项目数>43，或任一因子分>=2
      const isPositive = totalScore > 160 || positiveItems > 43 || abnormalFactors.length > 0;
      let level = '正常';
      let alertScore = 0;
      let tip = '';

      if (!isPositive) {
        level = '正常 (心理健康状态良好)';
        tip = `总粗分 ${totalScore} 分（总均分 ${totalMean}），阳性项目数 ${positiveItems} 项。各项因子得分均在常模正常范围内，表明当前心理防御良好，身心适应稳定。`;
        alertScore = 0;
      } else {
        if (totalScore >= 250 || positiveItems >= 65 || dimensionScores['抑郁']?.avg >= 3.5 || dimensionScores['精神病性']?.avg >= 3.5) {
          level = '重度异常 (高危预警)';
          alertScore = 1;
        } else if (totalScore >= 200 || positiveItems >= 50 || abnormalFactors.length >= 4) {
          level = '中度异常 (建议干预)';
          alertScore = 2;
        } else {
          level = '轻度异常 (阳性检出)';
          alertScore = 3;
        }

        tip = `总粗分 ${totalScore} 分（总均分 ${totalMean}），阳性项目数 ${positiveItems} 项，阳性均分 ${positiveMean}。\n异常因子提示：${abnormalFactors.join('、') || '总分偏高'}。\n建议学校心理咨询室结合学生日常表现进一步排查，适时开展家校沟通。`;
      }

      // 高危单项重点检查 (第15题想结束生命、第59题想到死亡)
      const q15 = Number(rawValues['q14'] ?? 1);
      const q59 = Number(rawValues['q58'] ?? 1);
      if (q15 >= 3 || q59 >= 4) {
        alertScore = 1;
        tip += '\n🚨 紧急危机提示：测评中检出明显的自杀/自伤相关高分反应（第15题或第59题得分较高），已自动升级为一级危机预警！';
      }

      const detailReport = `【SCL-90 症状自评量表全面诊断报告】
总粗分：${totalScore} / 450 分 (全国常模临界值：160分)
总均分 (GSI)：${totalMean}
阳性项目数：${positiveItems} 项 (临界值：43项)
阳性症状均分：${positiveMean}
评估等级：${level}
预警评级：${alertScore === 0 ? '无预警' : alertScore === 1 ? '🔴 一级高危预警' : alertScore === 2 ? '🟠 二级中度预警' : '🟡 三级关注预警'}

【各维度因子分详情】：
${Object.entries(dimensionScores).map(([k, v]) => `• ${k}：总分 ${v.score}，均分 ${v.avg} (${v.level})`).join('\n')}

【综合分析与建议】：
${tip}`;

      return {
        totalScore,
        level,
        tip,
        alertScore,
        detailReport,
        dimensionScores,
        metrics: { totalScore, totalMean, positiveItems, positiveMean }
      };
    }
  },

  'MSSMHS 中学生心理健康量表 (标准完整版)': {
    id: 'mssmhs',
    type: 'MSSMHS',
    name: 'MSSMHS / MMHI-60 公开来源重建版',
    shortName: 'MSSMHS',
    category: 'school',
    version: 'public-reconstructed-1.0',
    sourceStatus: 'PUBLIC_RECONSTRUCTED',
    sourceNote: '依据公开教育与心理资料交叉核验重建，不代表原始出版物或商业授权电子版本。',
    validated: false,
    desc: '本量表依据公开教育及心理资料交叉核验重建，用于评估中学生在学习压力、人际交往、情绪稳定性与心理适应性等方面的状态。（注：公开来源重建版本，不代表原始出版物或授权电子版，结果仅供筛查参考）',
    target: '中学生学习压力、人际交往、情绪状态与心理适应性公开参考筛查',
    itemCount: 60,
    estimatedTime: '10-12 分钟',
    options: [
      { label: '从无 (1分)', value: 1 },
      { label: '轻度 (2分)', value: 2 },
      { label: '中度 (3分)', value: 3 },
      { label: '偏重 (4分)', value: 4 },
      { label: '严重 (5分)', value: 5 },
    ],
    factors: [
      { name: '强迫症状', items: [3, 10, 12, 22, 23, 48], desc: '主要反映在思维或行为上反复出现某种明知不必要却难以自控的表现，如反复检查、反复思虑等' },
      { name: '偏执', items: [11, 20, 24, 26, 47, 49], desc: '主要反映猜疑、不信任感以及对他人评价和态度的过敏倾向' },
      { name: '敌对', items: [19, 21, 25, 50, 52, 58], desc: '主要反映容易冲动、烦躁易怒、缺乏控制以及攻击性冲动倾向' },
      { name: '人际关系紧张与敏感', items: [4, 17, 18, 45, 51, 59], desc: '主要反映在社交与同伴交往中的不自在感、自卑退缩及过高的完美要求' },
      { name: '抑郁', items: [5, 13, 14, 16, 44, 57], desc: '主要反映情绪低落、苦闷悲观、自责、无精打采等心境体验' },
      { name: '焦虑', items: [6, 15, 34, 43, 46, 56], desc: '主要反映紧张不安、心神不定、莫名担忧与躯体化烦躁感' },
      { name: '学习压力', items: [31, 33, 36, 38, 40, 55], desc: '主要反映对学业负担的沉重感、考试紧张焦虑以及厌学情绪' },
      { name: '适应不良', items: [1, 8, 9, 29, 39, 41], desc: '主要反映对学校、班级风气、家庭及社会环境的适应困难' },
      { name: '情绪不平衡', items: [2, 7, 27, 32, 35, 53], desc: '主要反映情绪及学习生活态度的起伏波动大、不稳定倾向' },
      { name: '心理不平衡', items: [28, 30, 37, 42, 54, 60], desc: '主要反映因与他人比较或感知不公平而产生的失衡、失落与不服气感' }
    ],
    scoring: {
      responseMin: 1,
      responseMax: 5,
      factorMap: MSSMHS_FACTOR_MAP
    },
    riskRules: {
      specialItems: [],
      gradingThresholds: MSSMHS_GRADING_THRESHOLDS
    },
    questions: [
      '1. 我不喜欢参加学校的课外活动',
      '2. 我心情时好时坏',
      '3. 做作业必须反复检查',
      '4. 感到人们对我不友好，不喜欢我',
      '5. 我感到苦闷',
      '6. 我感到紧张或容易紧张',
      '7. 我学习劲头时高时低',
      '8. 我对现在的学校生活感到不适应',
      '9. 我看不惯现在的社会风气',
      '10. 为保证正确，做事必须做得很慢',
      '11. 别人对我的表现评价不恰当',
      '12. 总担心自己的衣服是否整齐',
      '13. 容易哭泣',
      '14. 我感到前途没有希望',
      '15. 我感到坐立不安，心神不定',
      '16. 经常责怪自己',
      '17. 当别人看着我或谈论我时，感到不自在',
      '18. 感到别人不理解我，不同情我',
      '19. 我常发脾气，想控制但控制不住',
      '20. 觉得别人想占我的便宜',
      '21. 大叫或摔东西',
      '22. 总在想一些不必要的事情',
      '23. 必须反复洗手或反复数数',
      '24. 总感到有人在背后议论我',
      '25. 时常与人争论、抬杠',
      '26. 我觉得对大多数人都不可信任',
      '27. 我对做作业的热情忽高忽低',
      '28. 我对考试成绩比我好的同学并不服气',
      '29. 我不适应老师的教学方法',
      '30. 老师对我不公平',
      '31. 我感到学习负担很重',
      '32. 我对同学忽冷忽热',
      '33. 上课时，总担心老师会提问自己',
      '34. 我无缘无故地突然感到害怕',
      '35. 我对老师时而亲近，时而疏远',
      '36. 一听说要考试，心里就感到紧张',
      '37. 别的同学穿戴比我好、有钱，我感到不舒服',
      '38. 我讨厌做作业',
      '39. 家里环境干扰我的学习',
      '40. 我讨厌上学',
      '41. 我不喜欢班里的风气',
      '42. 父母对我不公平',
      '43. 感到心里烦躁',
      '44. 我常常无精打采，提不起劲来',
      '45. 我感情容易受到别人的伤害',
      '46. 觉得心里不踏实',
      '47. 别人批评我，我总觉得是跟我过不去',
      '48. 明知担心没有用，但总害怕考不好',
      '49. 总觉得别人在跟我作对',
      '50. 我容易激动和烦恼',
      '51. 同异性在一起时，感到害羞不自在',
      '52. 有想伤害他人或打人的冲动',
      '53. 我对父母时而亲热，时而冷淡',
      '54. 我对比我强的同学并不服气',
      '55. 我讨厌考试',
      '56. 心里总觉得有事',
      '57. 经常有自杀的念头',
      '58. 有想摔东西的冲动',
      '59. 要求别人十全十美',
      '60. 同学考试成绩比我高，但能力并不比我强'
    ],
    evaluate: (rawValues: Record<string, any>) => {
      let rawScore = 0;
      const dimensionScores: Record<string, { score: number; avg: number; level: string; desc?: string }> = {};

      for (let i = 1; i <= 60; i++) {
        let val = Number(rawValues[`q${i - 1}`] ?? rawValues[i - 1] ?? 1);
        if (isNaN(val) || val < 1) val = 1;
        if (val > 5) val = 5;
        rawScore += val;
      }

      const totalMean = Number((rawScore / 60).toFixed(2));
      const abnormalFactors: string[] = [];

      for (const fName in MSSMHS_FACTOR_MAP) {
        const items = MSSMHS_FACTOR_MAP[fName];
        let fSum = 0;
        for (const itemIndex of items) {
          let val = Number(rawValues[`q${itemIndex - 1}`] ?? rawValues[itemIndex - 1] ?? 1);
          if (isNaN(val) || val < 1) val = 1;
          if (val > 5) val = 5;
          fSum += val;
        }
        const avg = Number((fSum / items.length).toFixed(2));
        let fLevel = '良好';
        if (avg >= 2 && avg < 3) fLevel = '轻度问题';
        else if (avg >= 3 && avg < 4) fLevel = '中度困扰';
        else if (avg >= 4 && avg < 5) fLevel = '较重问题';
        else if (avg >= 5) fLevel = '严重问题';

        dimensionScores[fName] = { score: fSum, avg, level: fLevel };
        if (avg >= 2) {
          abnormalFactors.push(`${fName}(均分:${avg}, ${fLevel})`);
        }
      }

      // 统一调用学校预警与分级引擎
      const grading = getMssmhsSchoolAlert(totalMean, abnormalFactors);
      const level = grading.level;
      const assessmentLevel = grading.assessmentLevel;
      const alertScore = grading.alertScore;
      const schoolAlertLevel = grading.schoolAlertLevel;
      const tip = grading.tip;

      const detailReport = `【MSSMHS / MMHI-60 公开来源重建版筛查报告】
总粗分：${rawScore} / 300 分
全量表总均分：${totalMean} (1-5分制)
筛查状态：${level}
学校系统预警级别：${alertScore === 0 ? '正常 (无预警)' : alertScore === 1 ? '🔴 一级高危预警' : alertScore === 2 ? '🟠 二级中度预警' : '🟡 三级关注预警'}
说明：本量表依据公开教育及心理资料交叉核验重建，不代表原始出版物或授权电子版，结果仅供心理健康筛查和学校心理工作参考，不构成临床医学诊断。

【十项心理健康维度均分】：
${Object.entries(dimensionScores).map(([k, v]) => `• ${k}：均分 ${v.avg} (${v.level})`).join('\n')}

【分析与指导建议】：
${tip}`;

      return {
        totalScore: totalMean,
        totalMean,
        rawScore,
        level,
        assessmentLevel,
        schoolAlertLevel,
        tip,
        alertScore,
        detailReport,
        dimensionScores,
        metrics: { rawScore, totalMean }
      };
    }
  },

  'Holland 理论职业兴趣探索（校本探索版）': {
    id: 'holland',
    type: 'Holland',
    name: 'Holland 理论职业兴趣探索（校本探索版）',
    shortName: 'Holland',
    category: 'career',
    version: 'school-exploratory-1.0',
    sourceStatus: 'ADAPTED',
    sourceNote: '本模块基于霍兰德（John Holland）职业兴趣理论框架校本编制，用于中学生职业兴趣与选科探索，非标准化商业版权量表，不作为确定性职业或专业诊断依据。',
    validated: false,
    desc: '请根据自己对各项活动的真实喜好作答（1分非常不喜欢 ~ 5分非常喜欢），这有助于探索您的高中选科、大学专业与职业兴趣。（注：校本探索版，结果仅供兴趣探索参考，不构成标准化诊断）',
    target: '高中生职业生涯规划、新高考选科思考与职业兴趣自我探索',
    itemCount: 60,
    estimatedTime: '8-10 分钟',
    options: [
      { label: '非常不喜欢 (1分)', value: 1 },
      { label: '不喜欢 (2分)', value: 2 },
      { label: '无所谓 (3分)', value: 3 },
      { label: '喜欢 (4分)', value: 4 },
      { label: '非常喜欢 (5分)', value: 5 },
    ],
    factors: [
      { name: '实际型 (R - Realistic)', items: [1, 7, 13, 19, 25, 31, 37, 43, 49, 55], desc: '动手能力强，喜欢操作工具、机械、技术应用与户外实践类活动' },
      { name: '研究型 (I - Investigative)', items: [2, 8, 14, 20, 26, 32, 38, 44, 50, 56], desc: '逻辑思维敏捷，好奇心强，喜欢探索科学原理、分析数据与解决抽象问题' },
      { name: '艺术型 (A - Artistic)', items: [3, 9, 15, 21, 27, 33, 39, 45, 51, 57], desc: '富有创造力和想象力，追求美感，喜欢写作、音乐、设计与艺术自我表达' },
      { name: '社会型 (S - Social)', items: [4, 10, 16, 22, 28, 34, 40, 46, 52, 58], desc: '热情友善，善解人意，乐于帮助、倾听、交流、服务他人与团队合作' },
      { name: '企业型 (E - Enterprising)', items: [5, 11, 17, 23, 29, 35, 41, 47, 53, 59], desc: '自信有魄力，善于表达说服，喜欢组织协调、竞争挑战与活动策划' },
      { name: '传统型 (C - Conventional)', items: [6, 12, 18, 24, 30, 36, 42, 48, 54, 60], desc: '细致严谨，遵规守纪，善于数据核对、资料整理、流程规划与规范化操作' }
    ],
    questions: [
      '1. 组装修理家用电器或电子设备',
      '2. 阅读科技文献或自然科学探索文章',
      '3. 画素描、油画、水彩画或进行艺术创作',
      '4. 倾听别人的诉求与困惑并提供热心建议',
      '5. 向他人推销产品、分享新点子或说服别人',
      '6. 整理核对文件、表格和财务账目',
      '7. 修理自行车、汽车或机械部件',
      '8. 在实验室做物理、化学或生物实验',
      '9. 参加合唱团、乐队排练或舞台表演',
      '10. 帮助身边的同学或朋友解决生活困难',
      '11. 组织和领导一个团队完成集体任务',
      '12. 熟练操作办公软件输入和分类管理数据',
      '13. 使用木工工具或手工材料制作工艺品',
      '14. 观测星象、天体运行或研究太空知识',
      '15. 演奏乐器、创作音乐或欣赏高雅音乐',
      '16. 教低年级同学或小孩子算术与阅读',
      '17. 在班级或大众面前发表公开演讲',
      '18. 为图书、文档或班级资料分类建立档案',
      '19. 驾驶汽车、操作工程车辆或机械设备',
      '20. 研究化学分子反应与物质合成现象',
      '21. 写作诗歌、小说、散文或剧本',
      '22. 作为青年志愿者积极参与社区服务活动',
      '23. 竞选班干部、学生会职务或社团骨干',
      '24. 制定详细的消费预算并坚持记账',
      '25. 使用金属工具或3D打印制作零件物品',
      '26. 深入观察和研究植物生长或动物行为',
      '27. 设计服装、发型、居室装潢或产品外观',
      '28. 参与心理健康普及或同伴心理互助活动',
      '29. 创办或独立运营一个校园兴趣小社团',
      '30. 仔细检查文书的错别字、标点与排版格式',
      '31. 改装升级电脑硬件或机械设备',
      '32. 阅读医学、生理学或脑科学相关书籍',
      '33. 参与戏剧、小品或微电影表演排练',
      '34. 主动帮助残疾人、老人或弱势群体',
      '35. 督促并指导团队成员高效完成既定目标',
      '36. 规划清晰无误的每日作息与备考时间表',
      '37. 参与木工、泥瓦、园艺等体力技能劳动',
      '38. 使用显微镜观察微观细胞或晶体结构',
      '39. 阅读文学名著、艺术评论或参观博物馆',
      '40. 策划组织班级春游、晚会等大型集体活动',
      '41. 积极参与辩论赛或模拟商务谈判',
      '42. 规范处理信件、电子邮件和日常行政事务',
      '43. 订阅并阅读机械电子、计算机类的科技刊物',
      '44. 挑战并解答高难度的数学奥数难题',
      '45. 听古典音乐、看芭蕾舞或观赏高水平画展',
      '46. 耐心安慰失落、受伤或难过的同学',
      '47. 设法提升班级学习小组的整体效率与表现',
      '48. 在电脑键盘上快速准确地录入文字与报表',
      '49. 动手修补损坏的桌椅、门窗或家具',
      '50. 代表学校参加青少年科技创新与学科竞赛',
      '51. 练习舞蹈、形体艺术或健美操',
      '52. 调解并协调化解同学之间的摩擦与矛盾',
      '53. 策划一份具有创新亮点的学期活动方案',
      '54. 统计分析并归纳大批量的调查问卷数据',
      '55. 参与野外勘探、远足拓展或户外实践考察',
      '56. 深入研究自然现象与社会事物背后的本质原理',
      '57. 尝试各种具有原创性的广告创意或视觉设计',
      '58. 用通俗易懂的语言向他人传授学科知识',
      '59. 积极结识并主动向优秀榜样人物请教交流',
      '60. 严格按照既定规则和标准流程高标准完成任务'
    ],
    evaluate: (rawValues: Record<string, any>) => {
      let R = 0, I = 0, A = 0, S = 0, E = 0, C = 0;

      for (let i = 0; i < 60; i++) {
        let v = Number(rawValues[`q${i}`] ?? rawValues[i] ?? 3);
        if (isNaN(v) || v < 1) v = 1;
        if (v > 5) v = 5;

        const mod = i % 6;
        if (mod === 0) R += v;
        else if (mod === 1) I += v;
        else if (mod === 2) A += v;
        else if (mod === 3) S += v;
        else if (mod === 4) E += v;
        else if (mod === 5) C += v;
      }

      const typeList = [
        { code: 'R', name: '实际型 (R)', score: R, subject: '工程技术、机械制造、计算机与技术应用等领域', desc: '动手能力强，喜欢具体实践操作与技术应用' },
        { code: 'I', name: '研究型 (I)', score: I, subject: '自然科学、数学、物理、化学、生命科学等领域', desc: '善于理性思考、科学探究与逻辑推理' },
        { code: 'A', name: '艺术型 (A)', score: A, subject: '设计艺术、文学传媒、影视戏剧、音乐美术等领域', desc: '富于创造想象、审美感知与个性表达' },
        { code: 'S', name: '社会型 (S)', score: S, subject: '教育学、心理学、社会工作、公共服务等领域', desc: '热心关怀他人、人际亲和、善于交流与合作' },
        { code: 'E', name: '企业型 (E)', score: E, subject: '经济管理、市场营销、组织管理、公共关系等领域', desc: '具有组织策划能力、表达说服力与探索精神' },
        { code: 'C', name: '传统型 (C)', score: C, subject: '财务会计、数据统计、图书档案、事务管理等领域', desc: '严谨细致、遵章守纪、善于流程梳理与数据核对' },
      ];

      typeList.sort((a, b) => b.score - a.score);

      const topThreeCodes = typeList.slice(0, 3).map(t => t.code).join('');
      const topThreeNames = typeList.slice(0, 3).map(t => `${t.name}(${t.score}分)`).join(' - ');

      const dimensionScores: Record<string, { score: number; avg: number; level: string; desc?: string }> = {};
      typeList.forEach(item => {
        dimensionScores[item.name] = {
          score: item.score,
          avg: Number((item.score / 10).toFixed(2)),
          level: `得分 ${item.score} / 50分`,
          desc: item.desc
        };
      });

      const careerAdvice = `【Holland 理论职业兴趣探索结果】（校本探索版）
• 探索核心兴趣代码 (RIASEC)：${topThreeCodes}
• 突出兴趣倾向：${topThreeNames}

【职业兴趣与选科探索参考】：
1. 优势兴趣倾向（${typeList[0].name}）：可关注方向包括 ${typeList[0].subject}。
2. 复合兴趣拓展（${typeList[1].name} + ${typeList[2].name}）：在选科与活动规划中可结合自身学科能力，探索跨学科领域或多维度实践。
3. 进一步探索建议：学生在“${typeList[0].desc}”方面展现出较高的兴趣倾向，建议在高中阶段多通过社团实践、职业体验、主题阅读等方式加深自我认知与行业了解。

⚠️ 探索提示：本测评为校本职业兴趣探索活动，仅提供个人兴趣倾向参考，不能自动决定学生的高中选科、大学专业或未来职业。请结合个人实际学业能力、家庭规划与专业教师建议综合考量。`;

      return {
        totalScore: R + I + A + S + E + C,
        level: `职业兴趣探索结果：${topThreeCodes}`,
        assessmentLevel: `职业兴趣探索代码：${topThreeCodes}`,
        tip: careerAdvice,
        alertScore: 0,
        schoolAlertLevel: 0,
        detailReport: careerAdvice,
        dimensionScores,
        metrics: { R, I, A, S, E, C, hollandCode: topThreeCodes }
      };
    }
  }
};

export function getScaleById(idOrName: string): ScaleDefinition | null {
  if (!idOrName) return null;
  const cleanKey = idOrName.trim().toLowerCase();

  // Exact match on keys
  if (PSYCHO_TESTS[idOrName]) return PSYCHO_TESTS[idOrName];

  // Match by id or shortName or includes
  for (const key in PSYCHO_TESTS) {
    const scale = PSYCHO_TESTS[key];
    if (
      scale.id === cleanKey ||
      scale.shortName.toLowerCase() === cleanKey ||
      scale.type.toLowerCase() === cleanKey ||
      key.toLowerCase().includes(cleanKey) ||
      cleanKey.includes(scale.id)
    ) {
      return scale;
    }
  }

  return null;
}

export { validatePsychoTestDefinitions, printPsychoTestValidationReport } from './psychoTestsValidator';

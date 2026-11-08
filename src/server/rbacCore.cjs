/**
 * rbacCore.cjs
 * 
 * 心理风险平台 RBAC 核心权限控制与数据范围过滤模块 (生产单一事实来源)
 * 供服务端、数据网关以及安全断言测试套件共享调用
 */

const crypto = require('crypto');

/**
 * 清除年级中的校区后缀等冗余信息
 */
function cleanGradeName(str) {
  if (!str) return '';
  return String(str)
    .replace(/(校本部|本部|东校区|西校区|南校区|北校区|高复|复读)/g, '')
    .trim();
}

/**
 * 年级标准化函数
 */
function normalizeGrade(gradeInput) {
  if (!gradeInput) return '26级';
  let str = String(gradeInput).trim();
  str = cleanGradeName(str);
  if (!str) return '26级';

  if (str.includes('高一') || str.includes('初一')) return '26级';
  if (str.includes('高二') || str.includes('初二')) return '25级';
  if (str.includes('高三') || str.includes('初三')) return '24级';
  if (str.includes('毕业') || str.includes('复读')) return '23级';

  if (/^\d{2}级$/.test(str)) {
    return str;
  }

  const digitsMatch = str.match(/\d+/);
  if (digitsMatch) {
    let digits = digitsMatch[0];
    if (digits.length === 4) {
      if (digits.startsWith('19') || digits.startsWith('20')) {
        digits = digits.slice(2, 4);
      } else {
        digits = digits.slice(0, 2);
      }
    } else if (digits.length === 1) {
      digits = '0' + digits;
    }
    if (digits.length === 2) {
      return `${digits}级`;
    }
  }

  str = str.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
  if (!str.endsWith('级')) {
    str += '级';
  }
  return str;
}

/**
 * 班级标准化函数
 */
function normalizeClass(classInput, gradeInput) {
  const normGrade = normalizeGrade(gradeInput);
  const gradeYearPrefix = normGrade.replace(/[^\d]/g, '') || '26';

  if (!classInput) return `${gradeYearPrefix}01班`;
  let str = String(classInput).trim().replace(/^G/i, '');

  const digitsMatch = str.match(/\d+/);
  if (digitsMatch) {
    let digits = digitsMatch[0];
    if (digits.length === 4) {
      return `${digits}班`;
    } else if (digits.length <= 2) {
      const classNum = digits.padStart(2, '0');
      return `${gradeYearPrefix}${classNum}班`;
    }
  }

  if (!str.endsWith('班')) {
    str += '班';
  }
  return str;
}

/**
 * 共享全业务角色判断函数
 * admin 与 moral_leader 为全业务权限角色
 */
function isFullBusinessRole(userOrRole) {
  if (!userOrRole) return false;
  const role = typeof userOrRole === 'object' ? userOrRole.role : String(userOrRole);
  return role === 'admin' || role === 'moral_leader';
}

/**
 * 用户对特定学生的访问权限强校验
 * 管理员、德育主任具备全校业务权限；心理老师默认具备全局权限（若设年级则限指定年级）；班主任仅限本班；年级组长仅限本年级
 */
function canAccessStudent(user, student) {
  if (!user || !student) return false;
  if (isFullBusinessRole(user)) return true;

  const stuGrade = student.grade ? normalizeGrade(student.grade) : '';
  const stuClass = student.class ? normalizeClass(student.class, stuGrade) : '';

  if (user.role === 'head_teacher' || user.role === 'homeroom_teacher') {
    if (!user.class) return false;
    // 若指定了年级，则年级必须匹配
    if (user.grade && stuGrade) {
      const normUserGrade = normalizeGrade(user.grade);
      const ugDigits = normUserGrade.replace(/[^\d]/g, '');
      const sgDigits = stuGrade.replace(/[^\d]/g, '');
      if (ugDigits && sgDigits && ugDigits !== sgDigits) return false;
      if (normUserGrade !== stuGrade && !stuGrade.includes(normUserGrade) && !normUserGrade.includes(stuGrade)) {
        return false;
      }
    }
    const normUserClass = normalizeClass(user.class, user.grade);
    const userDigits = user.class.replace(/[^\d]/g, '');
    const stuDigits = (student.class || '').replace(/[^\d]/g, '');
    if (stuClass === normUserClass || stuClass === user.class) return true;
    if (userDigits && stuDigits && userDigits === stuDigits) {
      if (!user.grade || !stuGrade) return true;
      const normUserGrade = normalizeGrade(user.grade);
      const ugDigits = normUserGrade.replace(/[^\d]/g, '');
      const sgDigits = stuGrade.replace(/[^\d]/g, '');
      return Boolean(ugDigits && sgDigits && ugDigits === sgDigits);
    }
    return false;
  }

  if (user.role === 'psychology_teacher') {
    if (!user.grade) return true;
    const userGrades = user.grade.split(',').map(g => normalizeGrade(g.trim())).filter(Boolean);
    if (userGrades.length === 0) return true;
    return userGrades.some(ug => {
      if (stuGrade === ug) return true;
      if (stuGrade && (stuGrade.includes(ug) || ug.includes(stuGrade))) return true;
      const ugDigits = ug.replace(/[^\d]/g, '');
      const stuDigits = stuGrade.replace(/[^\d]/g, '');
      if (ugDigits && stuDigits && ugDigits === stuDigits) return true;
      return false;
    });
  }

  if (user.role === 'grade_director') {
    if (!user.grade) return false;
    const userGrades = user.grade.split(',').map(g => normalizeGrade(g.trim())).filter(Boolean);
    if (userGrades.length === 0) return false;
    return userGrades.some(ug => {
      if (stuGrade === ug) return true;
      if (stuGrade && (stuGrade.includes(ug) || ug.includes(stuGrade))) return true;
      const ugDigits = ug.replace(/[^\d]/g, '');
      const stuDigits = stuGrade.replace(/[^\d]/g, '');
      if (ugDigits && stuDigits && ugDigits === stuDigits) return true;
      return false;
    });
  }

  return false;
}

/**
 * 统一的谈心谈话 (talk) 与心理辅导 (counseling) RBAC 权限过滤构造器
 * 班主任：
 *   - talkRecords: 仅能访问自己创建的，或已明确共享给班主任的
 *   - consultations: 完全不可见 (返回空/id: -1)
 * 年级组长：
 *   - 仅能访问本年级，且 isSharedWithGradeManager=true
 * 心理老师与管理员、德育主任：
 *   - 全量访问
 */
function buildConsultationAccessWhere(user, recordType = 'all') {
  const baseWhere = { isDeleted: false };
  if (recordType !== 'all') {
    baseWhere.recordType = recordType;
  }

  if (!user) {
    return { id: -1 };
  }

  const role = user.role;
  if (role === 'head_teacher' || role === 'homeroom_teacher') {
    if (recordType === 'counseling') {
      return { id: -1 };
    }
    if (recordType === 'talk') {
      return {
        ...baseWhere,
        OR: [
          { teacherId: user.id },
          { isSharedWithHeadTeacher: true }
        ]
      };
    }
    return {
      ...baseWhere,
      recordType: 'talk',
      OR: [
        { teacherId: user.id },
        { isSharedWithHeadTeacher: true }
      ]
    };
  } else if (role === 'grade_director') {
    const userGrades = (user.grade || '').split(',').map(g => normalizeGrade(g.trim())).filter(Boolean);
    const gradeCondition = userGrades.length > 0 ? {
      student: {
        is: {
          grade: { in: userGrades }
        }
      }
    } : {};

    return {
      ...baseWhere,
      isSharedWithGradeManager: true,
      ...gradeCondition
    };
  } else if (isFullBusinessRole(user) || role === 'psychology_teacher') {
    return baseWhere;
  }

  return { id: -1 };
}

/**
 * AI 学生画像报告权限范围裁切 (核心安全基线)
 * 当 audienceScope === 'GRADE_SUMMARY' 或 'HOMEROOM_SUMMARY'：
 * 剥离 reportJson 中的 psyTeacherAdvice
 * 仅 FULL (admin, moral_leader, psychology_teacher) 可查看 psyTeacherAdvice
 */
function applyAIReportAudienceScope(reportJsonOrObject, audienceScope) {
  if (!reportJsonOrObject) return reportJsonOrObject;

  let isString = false;
  let parsed = reportJsonOrObject;
  if (typeof reportJsonOrObject === 'string') {
    isString = true;
    try {
      parsed = JSON.parse(reportJsonOrObject);
    } catch (e) {
      return reportJsonOrObject;
    }
  }

  if (parsed && typeof parsed === 'object') {
    if (audienceScope === 'GRADE_SUMMARY' || audienceScope === 'HOMEROOM_SUMMARY') {
      parsed = { ...parsed };
      delete parsed.psyTeacherAdvice;
    }
  }

  return isString ? JSON.stringify(parsed) : parsed;
}

/**
 * 学生统一风险时间轴事件分角色脱敏与裁切函数 (Stage 3.4-A)
 * @param {object} event - 统一时间轴事件对象
 * @param {object|string} userOrRole - 请求用户对象或角色字符串
 * @returns {object|null} - 脱敏后的事件对象，若该事件对该角色完全不可见则返回 null
 */
function sanitizeRiskTimelineEventForRole(event, userOrRole) {
  if (!event) return null;
  const role = typeof userOrRole === 'object' ? userOrRole?.role : String(userOrRole || '');
  const isFull = isFullBusinessRole(userOrRole) || role === 'psychology_teacher';

  // 1. 全业务/专业角色：admin, moral_leader, psychology_teacher (在管辖学生范围内)
  if (isFull) {
    return {
      ...event,
      isMasked: false,
      isSummaryOnly: false
    };
  }

  // 2. 年级组长 (grade_director)：仅管理摘要与脉络，不暴露完整临床专业细节与专业私密文本
  if (role === 'grade_director') {
    switch (event.eventType) {
      case 'RISK_LEVEL_CHANGE':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '风险等级调整',
          summary: '【年级管理摘要】该生风险预警等级经专职心理教师专业研判并动态更新，请做好年级资源统筹与重点关怀安排。',
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            fromLevel: event.metadata?.fromLevel,
            toLevel: event.metadata?.toLevel,
            changeType: event.metadata?.changeType
          }
        };

      case 'ASSESSMENT':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '心理风险专业研判',
          summary: `【年级管理摘要】已完成专业心理研判（研判类型: ${event.metadata?.assessmentType || '常规'}，决策建议: ${event.status || '跟进'}）。`,
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            riskLevel: event.severity,
            decision: event.status,
            assessmentType: event.metadata?.assessmentType
          }
        };

      case 'COUNSELING':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '心理辅导记录',
          summary: '【年级管理摘要】专职心理教师已完成个案辅导沟通，已列入年级重点关注协同。',
          severity: null,
          status: event.status || '辅导',
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            type: event.metadata?.type || 'COUNSELING'
          }
        };

      case 'TALK':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '谈心协同记录',
          summary: '【年级管理摘要】已记录谈心交流沟通，已列入年级日常协同关注。',
          severity: null,
          status: event.status || '谈话',
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            type: event.metadata?.type || 'TALK'
          }
        };

      case 'RISK_CASE':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: `风险个案协同 (${event.metadata?.caseNo || ''})`,
          summary: `【年级管理摘要】个案协同推进中（案号: ${event.metadata?.caseNo || ''}，状态: ${event.status || '跟进中'}，等级: ${event.severity ?? 0}级）。`,
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            caseNo: event.metadata?.caseNo,
            warningLevel: event.severity,
            status: event.status
          }
        };

      case 'RISK_SIGNAL':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '学生风险预警线索',
          summary: `【年级管理摘要】风险预警线索已登记（预警等级: ${event.severity ?? 0}级，状态: ${event.status || '待研判'}）。`,
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            warningLevel: event.severity,
            status: event.status,
            priority: event.metadata?.priority
          }
        };

      case 'INCIDENT':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '突发事件协同登记',
          summary: `【年级管理摘要】已登记关注事件，等级: ${event.severity ?? 1}级，请落实年级日常排查与协同。`,
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            warningLevel: event.severity,
            location: event.metadata?.location
          }
        };

      case 'PSYCHO_TEST':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: `心理测评：${event.metadata?.testName || '量表测评'}`,
          summary: `【测评管理概况】完成测评《${event.metadata?.testName || '心理测评'}》，评估结论: ${event.status || '已完成'}。`,
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            testName: event.metadata?.testName,
            evaluationLevel: event.status
          }
        };

      case 'INTERVENTION':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: `协同任务：${event.metadata?.taskType || '日常干预'}`,
          summary: `【干预任务】协同任务推进中（类型: ${event.metadata?.taskType || '协同任务'}，状态: ${event.status || '待处理'}）。`,
          severity: null,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            status: event.status,
            taskType: event.metadata?.taskType
          }
        };

      case 'OBSERVATION':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '日常行为观察记录',
          summary: '【日常观察】观察记录已建档。',
          severity: null,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            status: event.status
          }
        };

      case 'TRACKING':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '日常追踪随访记录',
          summary: `【日常跟进】日常跟进随访已登记（状态: ${event.status || '跟进中'}）。`,
          severity: null,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            status: event.status
          }
        };

      default:
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '协同记录',
          summary: '【年级管理摘要】该项风险事件已记录，详细专业内容依权限隔离。',
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            status: event.status
          }
        };
    }
  }

  // 3. 班主任 (head_teacher / homeroom_teacher)：
  // 严格遵守协同原则：心理辅导(Counseling)完全不可见；不暴露临床理由与专业私密；仅提供班主任协同指引
  if (role === 'head_teacher' || role === 'homeroom_teacher') {
    if (event.eventType === 'COUNSELING') {
      return null; // Counseling 严禁进入班主任时间轴
    }

    switch (event.eventType) {
      case 'RISK_LEVEL_CHANGE':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '风险等级调整',
          summary: '【班主任协同指引】已由专职心理中心完成专业评估研判，请班主任重点协同关注在校日常情绪及生活适应情况，保持家校协同。',
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            fromLevel: event.metadata?.fromLevel,
            toLevel: event.metadata?.toLevel,
            changeType: event.metadata?.changeType
          }
        };

      case 'ASSESSMENT':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '心理风险专业研判',
          summary: '【班主任协同指引】专职心理老师已完成学生研判评估，建议配合日常正面关怀与课堂情绪观察。',
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            riskLevel: event.severity,
            decision: event.status
          }
        };

      case 'RISK_CASE':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: `风险个案协同 (${event.metadata?.caseNo || ''})`,
          summary: event.metadata?.headTeacherAdvice
            ? `【班主任个案指引】${event.metadata.headTeacherAdvice}`
            : '【班主任协同】学生个案协同推进中，请保持日常正面鼓励与情绪关护。',
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            caseNo: event.metadata?.caseNo,
            status: event.status,
            headTeacherAdvice: event.metadata?.headTeacherAdvice
          }
        };

      case 'RISK_SIGNAL':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '学生日常表现关注提醒',
          summary: `【协同关注提醒】系统已接收学生日常表现关注提醒，当前预警等级: ${event.severity ?? 0}级。`,
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            warningLevel: event.severity,
            status: event.status
          }
        };

      case 'TALK':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '谈心交流记录',
          summary: '【谈心交流】谈心交流沟通已登记，请班主任持续关注学生在班日常状态。',
          severity: null,
          status: event.status || '谈话',
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            type: event.metadata?.type || 'TALK'
          }
        };

      case 'INCIDENT':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '突发事件协同关注',
          summary: '【突发事件协同】已登记关键关注事件，请做好学生在班安抚与防范，保持家校沟通。',
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            warningLevel: event.severity
          }
        };

      case 'PSYCHO_TEST':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: `心理测评：${event.metadata?.testName || '量表测评'}`,
          summary: `【测评概况】学生已完成测评《${event.metadata?.testName || '心理测评'}》，由心理中心统一专业跟进。`,
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            testName: event.metadata?.testName,
            evaluationLevel: event.status
          }
        };

      case 'INTERVENTION':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: `协同任务：${event.metadata?.taskType || '日常干预'}`,
          summary: `【协同任务】请班主任配合执行班级协同干预（类型: ${event.metadata?.taskType || '协同任务'}，状态: ${event.status || '待处理'}）。`,
          severity: null,
          status: event.status || '待处理',
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            status: event.status,
            taskType: event.metadata?.taskType
          }
        };

      case 'OBSERVATION':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '日常行为观察',
          summary: '【日常观察】学生日常行为观察记录已登记。',
          severity: null,
          status: event.status || 'RECORDED',
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            status: event.status
          }
        };

      case 'TRACKING':
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: `日常随访跟进 (${event.metadata?.type || '日常'})`,
          summary: `【日常跟进】学生日常随访已登记（状态: ${event.status || '跟进中'}），请班主任保持日常在校情绪关注。`,
          severity: null,
          status: event.status || '跟进中',
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            type: event.metadata?.type,
            status: event.status
          }
        };

      default:
        return {
          id: String(event.id),
          eventKey: event.eventKey,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          title: '班级协同记录',
          summary: '【班级协同】该项记录已归档，依权限仅展示协同指引。',
          severity: event.severity,
          status: event.status,
          sourceType: event.sourceType,
          sourceId: String(event.sourceId),
          isMasked: true,
          isSummaryOnly: true,
          metadata: {
            status: event.status
          }
        };
    }
  }

  // 4. 其他任何角色：默认最严格脱敏，不展示临床与个案细节
  if (event.eventType === 'COUNSELING') {
    return null;
  }
  return {
    id: String(event.id),
    eventKey: event.eventKey,
    eventType: event.eventType,
    occurredAt: event.occurredAt,
    title: '协同记录',
    summary: '【系统摘要】该项风险事件已记录，详细专业内容依权限隔离。',
    severity: event.severity,
    status: event.status,
    sourceType: event.sourceType,
    sourceId: String(event.sourceId),
    isMasked: true,
    isSummaryOnly: true,
    metadata: {
      status: event.status
    }
  };
}

/**
 * Stage 3.4-B: 风险等级 Rank 映射
 * 业务规范：
 * 1 = 一级高危 (highest risk) -> rank 4
 * 2 = 二级预警 -> rank 3
 * 3 = 三级关注 -> rank 2
 * 4 = 四级关注 (lowest non-zero risk) -> rank 1
 * 0 = 无预警 (no warning) -> rank 0
 */
function getRiskRank(level) {
  if (level === null || level === undefined) return null;
  const num = Number(level);
  switch (num) {
    case 1: return 4;
    case 2: return 3;
    case 3: return 2;
    case 4: return 1;
    case 0: return 0;
    default: return null;
  }
}

/**
 * Stage 3.4-B: 风险等级方向研判
 * 严格基于正式风险等级 Rank 进行比较，防止普通数值大小倒置
 * - toRank > fromRank => WORSENING (恶化)
 * - toRank < fromRank => IMPROVING (改善)
 * - toRank === fromRank => STABLE (稳定)
 */
function compareRiskLevel(fromLevel, toLevel) {
  const fromRank = getRiskRank(fromLevel);
  const toRank = getRiskRank(toLevel);
  if (fromRank === null || toRank === null) return 'INSUFFICIENT_DATA';
  if (toRank > fromRank) return 'WORSENING';
  if (toRank < fromRank) return 'IMPROVING';
  return 'STABLE';
}

function classifyRiskChange(fromLevel, toLevel) {
  return compareRiskLevel(fromLevel, toLevel);
}

/**
 * Stage 3.4-C: 多源风险证据分类与映射
 */
const EVIDENCE_CATEGORY_MAP = {
  RISK_LEVEL_CHANGE: 'FORMAL_RISK_DECISION',
  RISK_CASE: 'FORMAL_CASE',
  ASSESSMENT: 'PROFESSIONAL_ASSESSMENT',
  PSYCHO_TEST: 'STANDARDIZED_TEST',
  TEST_RESULT: 'STANDARDIZED_TEST',
  RISK_SIGNAL: 'RISK_SIGNAL',
  OBSERVATION: 'OBSERVATION',
  INCIDENT: 'INCIDENT',
  TRACKING: 'FOLLOW_UP',
  TALK: 'TALK',
  COUNSELING: 'COUNSELING',
  INTERVENTION: 'INTERVENTION'
};

const CATEGORY_TO_SOURCE_GROUP_MAP = {
  FORMAL_RISK_DECISION: 'FORMAL_MANAGEMENT',
  FORMAL_CASE: 'FORMAL_MANAGEMENT',
  PROFESSIONAL_ASSESSMENT: 'PSYCHOLOGICAL_PROFESSIONAL',
  COUNSELING: 'PSYCHOLOGICAL_PROFESSIONAL',
  STANDARDIZED_TEST: 'STANDARDIZED_ASSESSMENT',
  OBSERVATION: 'TEACHER_OBSERVATION',
  RISK_SIGNAL: 'DAILY_MANAGEMENT',
  INCIDENT: 'DAILY_MANAGEMENT',
  TALK: 'DAILY_MANAGEMENT',
  FOLLOW_UP: 'FOLLOW_UP_INTERVENTION',
  INTERVENTION: 'FOLLOW_UP_INTERVENTION'
};

function mapTimelineEventToEvidenceCategory(eventType) {
  if (!eventType) return null;
  return EVIDENCE_CATEGORY_MAP[eventType] || null;
}

function mapTimelineEventToSourceGroup(categoryOrEventType) {
  if (!categoryOrEventType) return null;
  // If it's already a recognized category
  if (CATEGORY_TO_SOURCE_GROUP_MAP[categoryOrEventType]) {
    return CATEGORY_TO_SOURCE_GROUP_MAP[categoryOrEventType];
  }
  // If it's an eventType, map to category first
  const category = mapTimelineEventToEvidenceCategory(categoryOrEventType);
  if (category && CATEGORY_TO_SOURCE_GROUP_MAP[category]) {
    return CATEGORY_TO_SOURCE_GROUP_MAP[category];
  }
  return null;
}

function computeMultiSourceStatus(sourceGroupCount) {
  const count = Number(sourceGroupCount) || 0;
  if (count <= 0) return 'NO_EVIDENCE';
  if (count === 1) return 'SINGLE_SOURCE';
  return 'MULTI_SOURCE';
}

function isFormalEvidence(categoryOrEventType) {
  const cat = mapTimelineEventToEvidenceCategory(categoryOrEventType) || categoryOrEventType;
  return cat === 'FORMAL_RISK_DECISION' || cat === 'FORMAL_CASE' || cat === 'PROFESSIONAL_ASSESSMENT';
}

function isRiskCaseActive(status) {
  if (!status) return false;
  const s = String(status).trim().toUpperCase();
  return !['CLOSED', 'RESOLVED'].includes(s);
}

function isCaseFollowUpAction(actionType) {
  if (!actionType) return false;
  const a = String(actionType).trim().toUpperCase();
  return ['REVIEW', 'COMMUNICATION', 'CREATE_TASK', 'COMPLETE_TASK', 'CHANGE_STATUS'].includes(a);
}

/**
 * Stage 3.4-D: 风险异常变化识别模块 (Student Risk Anomaly Detection)
 * 严格遵循基于规则的透明研判，禁止 AI 推荐或自动调整正式风险等级
 */
const RULE_VERSION = 'risk-anomaly-v1';

function formatYearMonth(d) {
  const dateObj = d instanceof Date ? d : new Date(d);
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * 规则 1: RAPID_LEVEL_WORSENING (近期正式风险等级快速恶化)
 * 最近 14 天内出现正式风险恶化
 * >=2 次: HIGH_ATTENTION
 * 1 次: ATTENTION
 */
function detectRapidLevelWorsening(studentId, riskHistories, now = new Date()) {
  if (!Array.isArray(riskHistories) || riskHistories.length === 0) return null;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const window14Start = nowMs - 14 * 24 * 60 * 60 * 1000;

  const worseningHistories = riskHistories.filter(h => {
    const t = new Date(h.effectiveDate || h.createdAt).getTime();
    return t >= window14Start && t <= nowMs && classifyRiskChange(h.fromLevel, h.toLevel) === 'WORSENING';
  });

  if (worseningHistories.length === 0) return null;

  const isHigh = worseningHistories.length >= 2;
  const severity = isHigh ? 'HIGH_ATTENTION' : 'ATTENTION';
  const title = isHigh ? '近期正式风险等级快速恶化' : '近期正式风险等级出现恶化';
  const description = isHigh
    ? `最近14天内发生${worseningHistories.length}次正式风险等级恶化，建议由心理教师进行人工复核。`
    : '最近14天内发生1次正式风险等级恶化，建议关注转归并及时人工复核。';

  return {
    anomalyKey: `RAPID_LEVEL_WORSENING:student:${studentId}:${formatYearMonth(now)}`,
    type: 'RAPID_LEVEL_WORSENING',
    severity,
    detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
    title,
    description,
    evidenceCount: worseningHistories.length,
    relatedEventKeys: worseningHistories.map(h => `risk-level-history:${h.id}`),
    ruleVersion: RULE_VERSION,
    requiresReview: true
  };
}

/**
 * 规则 2: REPEATED_LEVEL_CHANGES (观察窗口内频繁调整正式等级)
 * windowDays 内变更 >= 5: HIGH_ATTENTION
 * windowDays 内变更 >= 3: ATTENTION
 */
function detectRepeatedLevelChanges(studentId, riskHistories, windowDays = 90, now = new Date()) {
  if (!Array.isArray(riskHistories) || riskHistories.length === 0) return null;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const windowStart = nowMs - windowDays * 24 * 60 * 60 * 1000;

  const windowHistories = riskHistories.filter(h => {
    const t = new Date(h.effectiveDate || h.createdAt).getTime();
    return t >= windowStart && t <= nowMs;
  });

  if (windowHistories.length < 3) return null;

  const isHigh = windowHistories.length >= 5;
  const severity = isHigh ? 'HIGH_ATTENTION' : 'ATTENTION';
  const title = isHigh ? '观察窗口内正式等级调整极其频繁' : '观察窗口内正式等级调整较频繁';
  const description = `最近${windowDays}天内正式风险等级调整达${windowHistories.length}次，建议复核变化原因与干预稳定性。`;

  return {
    anomalyKey: `REPEATED_LEVEL_CHANGES:student:${studentId}:${formatYearMonth(now)}`,
    type: 'REPEATED_LEVEL_CHANGES',
    severity,
    detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
    title,
    description,
    evidenceCount: windowHistories.length,
    relatedEventKeys: windowHistories.map(h => `risk-level-history:${h.id}`),
    ruleVersion: RULE_VERSION,
    requiresReview: true
  };
}

/**
 * 规则 3: EVENT_DENSITY_SPIKE (近期风险相关记录密度激增)
 * 必须 windowDays >= 60
 * previous30DayEventCount >= 2
 * recent >= previous * 3 且 (recent - previous) >= 5 -> HIGH_ATTENTION
 * recent >= previous * 2 且 (recent - previous) >= 3 -> ATTENTION
 */
function detectEventDensitySpike(studentId, options = {}, now = new Date()) {
  const {
    recent30DayEventCount = 0,
    previous30DayEventCount = null,
    windowDays = 90,
    recentEvents = []
  } = options;

  if (windowDays < 60) return null;
  if (previous30DayEventCount === null || previous30DayEventCount === undefined || previous30DayEventCount < 2) {
    return null;
  }

  const recent = Number(recent30DayEventCount) || 0;
  const prev = Number(previous30DayEventCount) || 0;

  let severity = null;
  let title = '';
  let description = '';

  if (recent >= prev * 3 && (recent - prev) >= 5) {
    severity = 'HIGH_ATTENTION';
    title = '近期风险相关记录密度骤增';
    description = `最近30天风险相关记录数(${recent})较前30天(${prev})显著激增，建议人工复核记录增加背景。`;
  } else if (recent >= prev * 2 && (recent - prev) >= 3) {
    severity = 'ATTENTION';
    title = '近期风险相关记录密度明显增加';
    description = `最近30天风险相关记录数(${recent})较前30天(${prev})明显增加，建议人工复核记录增加背景。`;
  } else {
    return null;
  }

  return {
    anomalyKey: `EVENT_DENSITY_SPIKE:student:${studentId}:${formatYearMonth(now)}`,
    type: 'EVENT_DENSITY_SPIKE',
    severity,
    detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
    title,
    description,
    evidenceCount: recent,
    relatedEventKeys: Array.isArray(recentEvents) ? recentEvents.slice(0, 10).map(e => e.eventKey || `${e.eventType}:${e.id}`) : [],
    ruleVersion: RULE_VERSION,
    requiresReview: true
  };
}

/**
 * 规则 4: MULTI_SOURCE_CONVERGENCE (多源风险信息集中显现)
 * 最近 14 天内出现 >=4 个 sourceGroup: HIGH_ATTENTION
 * 最近 14 天内出现 >=3 个 sourceGroup: ATTENTION
 */
function detectMultiSourceConvergence(studentId, sanitizedEvents, now = new Date()) {
  if (!Array.isArray(sanitizedEvents) || sanitizedEvents.length === 0) return null;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const window14Start = nowMs - 14 * 24 * 60 * 60 * 1000;

  const fourteenDayEvents = sanitizedEvents.filter(e => {
    const t = new Date(e.occurredAt).getTime();
    return t >= window14Start && t <= nowMs;
  });

  if (fourteenDayEvents.length === 0) return null;

  const distinctGroups = new Set();
  for (const e of fourteenDayEvents) {
    const sg = mapTimelineEventToSourceGroup(e.eventType);
    if (sg) distinctGroups.add(sg);
  }

  const groupCount = distinctGroups.size;
  if (groupCount < 3) return null;

  const isHigh = groupCount >= 4;
  const severity = isHigh ? 'HIGH_ATTENTION' : 'ATTENTION';
  const title = isHigh ? '多源风险信息集中显现' : '多源风险信息协同汇聚';
  const description = isHigh
    ? `最近14天内同时出现${groupCount}个不同维度的风险相关记录来源，建议专职心理教师进行综合研判复核。`
    : `最近14天内同时出现${groupCount}个不同维度的风险相关记录来源，建议结合日常与专业记录协同复核。`;

  return {
    anomalyKey: `MULTI_SOURCE_CONVERGENCE:student:${studentId}:${formatYearMonth(now)}`,
    type: 'MULTI_SOURCE_CONVERGENCE',
    severity,
    detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
    title,
    description,
    evidenceCount: fourteenDayEvents.length,
    relatedEventKeys: fourteenDayEvents.map(e => e.eventKey || `${e.eventType}:${e.id}`),
    ruleVersion: RULE_VERSION,
    requiresReview: true
  };
}

/**
 * 规则 5: HIGH_RISK_WITHOUT_ACTIVE_CASE (一级高危状态未建立活跃个案)
 * warningLevel === 1 且 activeRiskCasesCount === 0: HIGH_ATTENTION
 */
function detectHighRiskWithoutActiveCase(studentId, warningLevel, activeRiskCasesCount, now = new Date()) {
  const level = Number(warningLevel);
  const activeCount = Number(activeRiskCasesCount) || 0;

  if (level === 1 && activeCount === 0) {
    return {
      anomalyKey: `HIGH_RISK_WITHOUT_ACTIVE_CASE:student:${studentId}:${formatYearMonth(now)}`,
      type: 'HIGH_RISK_WITHOUT_ACTIVE_CASE',
      severity: 'HIGH_ATTENTION',
      detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
      title: '一级高危状态未建立有效个案',
      description: '学生当前处于一级高危预警状态，但系统内暂无进行中的活跃风险个案，建议尽快核实并启动个案闭环管理。',
      evidenceCount: 1,
      relatedEventKeys: [],
      ruleVersion: RULE_VERSION,
      requiresReview: true
    };
  }
  return null;
}

/**
 * 规则 6: ACTIVE_CASE_WITHOUT_RECENT_FOLLOWUP (活跃个案缺少近期跟进)
 * 存在 active RiskCase:
 * 最近 30 天无有效跟进/干预: HIGH_ATTENTION
 * 最近 14 天无有效跟进/干预: ATTENTION
 */
function detectCaseWithoutRecentFollowup(studentId, options = {}) {
  const {
    activeRiskCases = [],
    followUpEvents = [],
    caseLogs = [],
    now = new Date()
  } = options;

  if (!Array.isArray(activeRiskCases) || activeRiskCases.length === 0) return null;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();

  let overdue30Cases = 0;
  let overdue14Cases = 0;
  const matchedEventKeys = new Set();

  for (const c of activeRiskCases) {
    const caseStartMs = new Date(c.startDate || c.createdAt).getTime();
    if (isNaN(caseStartMs)) continue;

    // 1. 查找针对该个案的有效 CaseLog（必须发生于立案之后且为有效跟进类型）
    const validCaseLogs = (Array.isArray(caseLogs) ? caseLogs : [])
      .filter(log => {
        if (!log || Number(log.caseId) !== Number(c.id)) return false;
        if (!isCaseFollowUpAction(log.actionType)) return false;
        const logTime = new Date(log.createdAt).getTime();
        return !isNaN(logTime) && logTime >= caseStartMs && logTime <= nowMs;
      });

    // 2. 查找针对该个案或该学生的有效时间线随访/干预事件（发生于立案之后）
    const validTimelineEvents = (Array.isArray(followUpEvents) ? followUpEvents : [])
      .filter(e => {
        if (!e) return false;
        const eventCaseId = e.metadata?.caseId ?? e.caseId;
        // 如果事件指定了 caseId，必须匹配当前个案；若未指定 caseId，则作为通用的随访跟进
        if (eventCaseId !== undefined && eventCaseId !== null && Number(eventCaseId) !== Number(c.id)) {
          return false;
        }
        const eventTime = new Date(e.occurredAt || e.completedAt || e.date || e.createdAt).getTime();
        return !isNaN(eventTime) && eventTime >= caseStartMs && eventTime <= nowMs;
      });

    // 收集当前角色可见的事件 key
    for (const e of validTimelineEvents) {
      if (e.eventKey) matchedEventKeys.add(e.eventKey);
      else if (e.eventType && e.id) matchedEventKeys.add(`${e.eventType}:${e.id}`);
    }

    // 计算该个案最近一次有效推进时间：若有跟进/日志则取其最新值，否则以该个案开始时间为基准
    const allValidFollowUpTimes = [
      ...validCaseLogs.map(l => new Date(l.createdAt).getTime()),
      ...validTimelineEvents.map(e => new Date(e.occurredAt || e.completedAt || e.date || e.createdAt).getTime())
    ].filter(t => !isNaN(t));

    const latestActionTime = allValidFollowUpTimes.length > 0
      ? Math.max(...allValidFollowUpTimes)
      : caseStartMs;

    const daysSince = Math.floor(Math.max(0, nowMs - latestActionTime) / (1000 * 60 * 60 * 24));

    if (daysSince >= 30) {
      overdue30Cases++;
    } else if (daysSince >= 14) {
      overdue14Cases++;
    }
  }

  if (overdue30Cases === 0 && overdue14Cases === 0) {
    return null;
  }

  const isHigh = overdue30Cases > 0;
  const severity = isHigh ? 'HIGH_ATTENTION' : 'ATTENTION';
  const totalOverdue = isHigh ? overdue30Cases : overdue14Cases;
  const thresholdDays = isHigh ? 30 : 14;

  const title = activeRiskCases.length > 1
    ? `存在${totalOverdue}个活跃风险案件${isHigh ? '超期' : '近期'}缺少跟进记录`
    : `活跃个案${isHigh ? '超期' : '近期'}缺少跟进记录`;

  const description = activeRiskCases.length > 1
    ? `当前存在${totalOverdue}个活跃风险个案超过${thresholdDays}天未见有效跟进或干预记录，建议督促相关责任人推进闭环干预。`
    : `当前存在活跃风险个案，但最近${thresholdDays}天内未见有效跟进或干预记录，建议${isHigh ? '督促相关负责人推进闭环干预' : '及时更新协同干预进展'}。`;

  return {
    anomalyKey: `ACTIVE_CASE_WITHOUT_RECENT_FOLLOWUP:student:${studentId}:${formatYearMonth(now)}`,
    type: 'ACTIVE_CASE_WITHOUT_RECENT_FOLLOWUP',
    severity,
    detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
    title,
    description,
    evidenceCount: Array.isArray(followUpEvents) ? followUpEvents.length : 0,
    relatedEventKeys: Array.from(matchedEventKeys).slice(0, 5),
    ruleVersion: RULE_VERSION,
    requiresReview: true
  };
}

/**
 * 规则 7: PROLONGED_HIGH_RISK (长期处于高风险状态)
 * warningLevel === 1 且 daysAtCurrentLevel >= 30: HIGH_ATTENTION
 * warningLevel === 2 且 daysAtCurrentLevel >= 60: ATTENTION
 * daysAtCurrentLevel 为 null 时严格不推测、不触发
 */
function detectProlongedHighRisk(studentId, warningLevel, daysAtCurrentLevel, now = new Date()) {
  if (daysAtCurrentLevel === null || daysAtCurrentLevel === undefined) return null;
  const level = Number(warningLevel);
  const days = Number(daysAtCurrentLevel);

  if (level === 1 && days >= 30) {
    return {
      anomalyKey: `PROLONGED_HIGH_RISK:student:${studentId}:${formatYearMonth(now)}`,
      type: 'PROLONGED_HIGH_RISK',
      severity: 'HIGH_ATTENTION',
      detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
      title: '一级高危状态持续时间较长',
      description: `学生已在一级高危预警状态持续 ${days} 天，建议由心理专班开展跨部门深度复核与干预评估。` ,
      evidenceCount: 1,
      relatedEventKeys: [],
      ruleVersion: RULE_VERSION,
      requiresReview: true
    };
  }

  if (level === 2 && days >= 60) {
    return {
      anomalyKey: `PROLONGED_HIGH_RISK:student:${studentId}:${formatYearMonth(now)}`,
      type: 'PROLONGED_HIGH_RISK',
      severity: 'ATTENTION',
      detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
      title: '二级预警状态长期未见降级转归',
      description: `学生在二级预警状态已持续 ${days} 天，建议阶段性评估干预措施成效并进行个案研判。`,
      evidenceCount: 1,
      relatedEventKeys: [],
      ruleVersion: RULE_VERSION,
      requiresReview: true
    };
  }

  return null;
}

/**
 * 规则 8: NEW_RISK_AFTER_STABLE_PERIOD (长期平稳后出现新增风险)
 * 过去 >=60 天正式等级由 RiskLevelHistory 证明一直是 0，最近 14 天内出现 0 -> 非0:
 * 0 -> 1: HIGH_ATTENTION
 * 0 -> 其他非0: ATTENTION
 * 严禁使用 student.createdAt 证明稳定；无此前定级记录证明何时进入 0 时不得触发
 */
function detectNewRiskAfterStablePeriod(studentId, sortedRiskHistories, studentCreatedAt = null, now = new Date()) {
  if (!Array.isArray(sortedRiskHistories) || sortedRiskHistories.length === 0) return null;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const window14Start = nowMs - 14 * 24 * 60 * 60 * 1000;

  // 倒序排列中查找最近 14 天内 0 -> 非0 的记录
  const newRiskRecord = sortedRiskHistories.find(h => {
    const t = new Date(h.effectiveDate || h.createdAt).getTime();
    return t >= window14Start && t <= nowMs && Number(h.fromLevel) === 0 && Number(h.toLevel) > 0;
  });

  if (!newRiskRecord) return null;

  const changeTime = new Date(newRiskRecord.effectiveDate || newRiskRecord.createdAt).getTime();

  // 找出所有在 changeTime 之前的历史记录，按时间从新到旧排列
  const priorHistories = sortedRiskHistories
    .filter(h => new Date(h.effectiveDate || h.createdAt).getTime() < changeTime)
    .sort((a, b) => new Date(b.effectiveDate || b.createdAt).getTime() - new Date(a.effectiveDate || a.createdAt).getTime());

  if (priorHistories.length === 0) {
    // 严格禁止使用 student.createdAt 证明稳定；无正式定级历史证明何时进入 0 时不得触发
    return null;
  }

  // 最近一条记录必须也是处于 level 0
  if (Number(priorHistories[0].toLevel) !== 0) {
    return null;
  }

  // 向前寻找连续保持 level 0 的起始记录（在遇到任何 toLevel !== 0 之前的最远一条 toLevel === 0 的记录）
  let continuousZeroRecord = priorHistories[0];
  for (let i = 0; i < priorHistories.length; i++) {
    const record = priorHistories[i];
    if (Number(record.toLevel) === 0) {
      continuousZeroRecord = record;
    } else {
      // 遇到了非 0 记录，连续保持 0 的区间在此中断
      break;
    }
  }

  const enterZeroTime = new Date(continuousZeroRecord.effectiveDate || continuousZeroRecord.createdAt).getTime();
  const stableDurationMs = changeTime - enterZeroTime;
  const requiredMs = 60 * 24 * 60 * 60 * 1000;

  if (stableDurationMs < requiredMs) {
    return null;
  }

  const toLevel = Number(newRiskRecord.toLevel);
  const isHigh = toLevel === 1;
  const severity = isHigh ? 'HIGH_ATTENTION' : 'ATTENTION';
  const title = isHigh ? '长期平稳后直接升至一级高危' : '长期平稳后出现新增风险预警';
  const description = isHigh
    ? '学生此前已平稳保持无预警状态超过60天，近期突发升至一级高危预警，需重点关注并迅速进行人工复核。'
    : `学生此前平稳保持无预警状态超过60天，近期出现新增风险等级调整（至 ${toLevel} 级），建议跟进背景原因并人工复核。`;

  return {
    anomalyKey: `NEW_RISK_AFTER_STABLE_PERIOD:student:${studentId}:${formatYearMonth(now)}`,
    type: 'NEW_RISK_AFTER_STABLE_PERIOD',
    severity,
    detectedAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
    title,
    description,
    evidenceCount: 1,
    relatedEventKeys: [`risk-level-history:${newRiskRecord.id}`],
    ruleVersion: RULE_VERSION,
    requiresReview: true
  };
}

/**
 * 汇总检测函数: detectStudentRiskAnomalies
 */
function detectStudentRiskAnomalies(params = {}) {
  const {
    studentId,
    student,
    windowDays = 90,
    sanitizedEvents = [],
    riskLevelHistories = [],
    activeRiskCases = [],
    caseLogs = [],
    recent30DayEventCount = 0,
    previous30DayEventCount = null,
    daysAtCurrentLevel = null,
    now = new Date()
  } = params;

  const anomalies = [];

  // 1. RAPID_LEVEL_WORSENING
  const a1 = detectRapidLevelWorsening(studentId, riskLevelHistories, now);
  if (a1) anomalies.push(a1);

  // 2. REPEATED_LEVEL_CHANGES
  const a2 = detectRepeatedLevelChanges(studentId, riskLevelHistories, windowDays, now);
  if (a2) anomalies.push(a2);

  // 3. EVENT_DENSITY_SPIKE
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const recentEvents = sanitizedEvents.filter(e => {
    const t = new Date(e.occurredAt).getTime();
    return t >= (nowMs - 30 * 24 * 60 * 60 * 1000) && t <= nowMs;
  });
  const a3 = detectEventDensitySpike(studentId, {
    recent30DayEventCount,
    previous30DayEventCount,
    windowDays,
    recentEvents
  }, now);
  if (a3) anomalies.push(a3);

  // 4. MULTI_SOURCE_CONVERGENCE
  const a4 = detectMultiSourceConvergence(studentId, sanitizedEvents, now);
  if (a4) anomalies.push(a4);

  // 5. HIGH_RISK_WITHOUT_ACTIVE_CASE
  const activeCasesCount = Array.isArray(activeRiskCases)
    ? activeRiskCases.filter(c => isRiskCaseActive(c.status)).length
    : (Number(activeRiskCases) || 0);
  const a5 = detectHighRiskWithoutActiveCase(studentId, student?.warningLevel, activeCasesCount, now);
  if (a5) anomalies.push(a5);

  // 6. ACTIVE_CASE_WITHOUT_RECENT_FOLLOWUP
  const activeCasesList = Array.isArray(activeRiskCases)
    ? activeRiskCases.filter(c => isRiskCaseActive(c.status))
    : [];
  const followUpEvents = sanitizedEvents.filter(e =>
    e.eventType === 'INTERVENTION' || e.eventType === 'TRACKING'
  );
  const a6 = detectCaseWithoutRecentFollowup(studentId, {
    activeRiskCases: activeCasesList,
    followUpEvents,
    caseLogs,
    now
  });
  if (a6) anomalies.push(a6);

  // 7. PROLONGED_HIGH_RISK
  const a7 = detectProlongedHighRisk(studentId, student?.warningLevel, daysAtCurrentLevel, now);
  if (a7) anomalies.push(a7);

  // 8. NEW_RISK_AFTER_STABLE_PERIOD
  const a8 = detectNewRiskAfterStablePeriod(studentId, riskLevelHistories, student?.createdAt, now);
  if (a8) anomalies.push(a8);

  // 排序：HIGH_ATTENTION > ATTENTION > INFO
  const severityRank = { HIGH_ATTENTION: 3, ATTENTION: 2, INFO: 1 };
  anomalies.sort((a, b) => (severityRank[b.severity] || 0) - (severityRank[a.severity] || 0));

  const highAttentionCount = anomalies.filter(a => a.severity === 'HIGH_ATTENTION').length;
  const attentionCount = anomalies.filter(a => a.severity === 'ATTENTION').length;
  const infoCount = anomalies.filter(a => a.severity === 'INFO').length;
  const requiresReview = (highAttentionCount + attentionCount) > 0;

  return {
    windowDays,
    summary: {
      anomalyCount: anomalies.length,
      highAttentionCount,
      attentionCount,
      infoCount,
      requiresReview
    },
    anomalies
  };
}

/**
 * 递归规范化 JSON 序列化（消除键顺序与嵌套对象差异）
 */
function canonicalCaseSummaryStringify(val) {
  if (val === null || typeof val !== 'object') {
    return JSON.stringify(val);
  }
  if (Array.isArray(val)) {
    return '[' + val.map(canonicalCaseSummaryStringify).join(',') + ']';
  }
  const keys = Object.keys(val).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalCaseSummaryStringify(val[k])).join(',') + '}';
}

/**
 * 生产统一 AI 个案综合摘要声明 (Stage 3.5-A)
 */
const UNIFIED_CASE_SUMMARY_LIMITATIONS = '本摘要由系统根据现有记录自动归纳，仅供校内专业人员辅助复核，不构成医学诊断，也不会自动调整正式心理风险等级。';

/**
 * 获取用户 AI 受众作用域 (Stage 3.5-A)
 */
function getAIAudienceScope(user) {
  if (!user || !user.role) return 'DENY';
  const role = String(user.role).trim().toLowerCase();
  if (['admin', 'moral_leader', 'psychology_teacher'].includes(role)) {
    return 'FULL';
  }
  if (['grade_director'].includes(role)) {
    return 'GRADE_SUMMARY';
  }
  if (['head_teacher', 'homeroom_teacher'].includes(role)) {
    return 'HOMEROOM_SUMMARY';
  }
  return 'DENY';
}

/**
 * 计算 AI 个案综合摘要数据指纹 (Stage 3.5-A)
 * 必须基于真正会影响摘要的数据：
 * - studentId
 * - warningLevel
 * - audienceScope
 * - caseSummaryInput (或 timelineEvents, trendSummary, evidenceSummary, anomalySummary, activeCaseSummary)
 * - provider, model, promptVersion
 * 严禁包含 generatedAt、当前时间或随机数
 */
function computeCaseSummaryFingerprint(params) {
  if (!params || typeof params !== 'object') {
    throw new Error('computeCaseSummaryFingerprint: params must be an object');
  }

  const {
    studentId,
    warningLevel,
    audienceScope,
    caseSummaryInput = null,
    timelineEvents = [],
    trendSummary = null,
    evidenceSummary = null,
    anomalySummary = null,
    activeCaseSummary = null,
    provider = 'default',
    model = 'default',
    promptVersion = 'v1.0',
    gatewayVersion = '3.5-A'
  } = params;

  const effectiveWarningLevel = caseSummaryInput && caseSummaryInput.currentWarningLevel !== undefined
    ? Number(caseSummaryInput.currentWarningLevel)
    : (warningLevel !== undefined && warningLevel !== null ? Number(warningLevel) : 0);

  const effectiveGradeStage = caseSummaryInput?.gradeStage || params.gradeStage || null;
  const effectiveGradeText = caseSummaryInput?.gradeText || params.gradeText || null;

  // 稳定化可见等级调整事件 (来自 caseSummaryInput)
  const visibleRiskLevelEvents = caseSummaryInput?.visibleRiskLevelEvents
    ? caseSummaryInput.visibleRiskLevelEvents.map(e => ({
        occurredAt: e.occurredAt ? new Date(e.occurredAt).toISOString() : '',
        title: String(e.title || ''),
        summary: String(e.summary || ''),
        severity: e.severity || null,
        status: e.status || null
      })).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    : null;

  // 稳定化时间线事件摘要（保持向后兼容）
  const stableEvents = Array.isArray(timelineEvents)
    ? timelineEvents.map(e => ({
        eventKey: String(e.eventKey || e.id || ''),
        eventType: String(e.eventType || ''),
        occurredAt: e.occurredAt ? new Date(e.occurredAt).toISOString() : '',
        severity: e.severity || null,
        status: e.status || null,
        title: String(e.title || '')
      })).sort((a, b) => a.eventKey.localeCompare(b.eventKey))
    : [];

  const effectiveTrend = caseSummaryInput?.trendSummary || trendSummary || null;
  const effectiveEvidence = caseSummaryInput?.evidenceSummary || evidenceSummary || null;
  const effectiveAnomaly = caseSummaryInput?.anomalySummary || anomalySummary || null;
  const effectiveActiveCase = caseSummaryInput?.activeCaseSummary || activeCaseSummary || null;

  const canonicalObj = {
    studentId: Number(studentId || caseSummaryInput?.studentId || 0),
    warningLevel: effectiveWarningLevel,
    audienceScope: String(audienceScope || 'DENY'),
    gradeStage: effectiveGradeStage,
    gradeText: effectiveGradeText,
    visibleRiskLevelEvents,
    timelineCount: stableEvents.length,
    timelineEvents: stableEvents,
    trendSummary: effectiveTrend,
    evidenceSummary: effectiveEvidence,
    anomalySummary: effectiveAnomaly,
    activeCaseSummary: effectiveActiveCase,
    provider: String(provider || 'default'),
    model: String(model || 'default'),
    promptVersion: String(promptVersion || 'v1.0'),
    gatewayVersion: String(gatewayVersion || '3.5-A')
  };

  const canonicalJson = canonicalCaseSummaryStringify(canonicalObj);
  return crypto.createHash('sha256').update(canonicalJson).digest('hex');
}

/**
 * AI 个案综合摘要权限范围裁切 (核心安全基线 Stage 3.5-A)
 * 调用前输入裁剪 + 生成后服务端二次裁剪 (双保险)
 */
function applyAICaseSummaryAudienceScope(summaryContent, audienceScope) {
  if (!summaryContent || typeof summaryContent !== 'object') {
    return summaryContent;
  }

  const result = { ...summaryContent };

  // 强制固定 limitations 声明，严禁模型篡改或省略
  result.limitations = UNIFIED_CASE_SUMMARY_LIMITATIONS;

  // 严格杜绝输出正式定级建议或自动推断等级
  delete result.recommendedWarningLevel;
  delete result.calculatedRiskLevel;
  delete result.targetWarningLevel;

  // 辅助敏感词替换脱敏函数
  const sanitizeClinicalText = (text) => {
    if (!text || typeof text !== 'string') return text;
    return text
      .replace(/抑郁症/g, '显著情绪低落状态')
      .replace(/精神分裂症?/g, '行为异常波动')
      .replace(/处方药/g, '就医服药指导')
      .replace(/抗抑郁药物?/g, '医疗健康遵医行为')
      .replace(/精神医学诊断书?/g, '专业医疗评估建议')
      .replace(/自杀自伤风险/g, '身心安全隐患');
  };

  const sanitizeGradeText = (text) => {
    if (!text || typeof text !== 'string') return text;
    return text
      .replace(/家庭暴力细节/g, '个案访谈隐私内容')
      .replace(/私密咨询细节/g, '个案访谈隐私内容')
      .replace(/坦白严重/g, '反映较强');
  };

  // 根据受众作用域进行二次安全裁切
  if (audienceScope === 'HOMEROOM_SUMMARY') {
    if (result.overview) {
      result.overview = sanitizeClinicalText(result.overview);
    }
    if (result.currentRiskStatus) {
      result.currentRiskStatus = sanitizeClinicalText(result.currentRiskStatus);
    }
    if (Array.isArray(result.attentionPoints)) {
      result.attentionPoints = result.attentionPoints.map(sanitizeClinicalText);
    }
    if (Array.isArray(result.recentChanges)) {
      result.recentChanges = result.recentChanges.map(sanitizeClinicalText);
    }
    if (Array.isArray(result.suggestedReviewQuestions)) {
      result.suggestedReviewQuestions = result.suggestedReviewQuestions
        .map(sanitizeClinicalText)
        .filter(q => !q.includes('临床病理') && !q.includes('量表逐题'));
    }
  } else if (audienceScope === 'GRADE_SUMMARY') {
    if (result.overview) {
      result.overview = sanitizeGradeText(result.overview);
    }
    if (Array.isArray(result.attentionPoints)) {
      result.attentionPoints = result.attentionPoints.map(sanitizeGradeText);
    }
    if (Array.isArray(result.suggestedReviewQuestions)) {
      result.suggestedReviewQuestions = result.suggestedReviewQuestions
        .map(sanitizeGradeText)
        .filter(q => !q.includes('私密咨询细节') && !q.includes('量表逐题'));
    }
  }

  return result;
}

/**
 * 构建符合角色受众脱敏要求的 AI 个案综合摘要 Prompt (Stage 3.5-A)
 * 必须在调用 AI 之前按 audienceScope 裁剪输入数据并使用脱敏 DTO
 */
function buildCaseSummaryPrompt(params, audienceScopeParam) {
  if (!params || typeof params !== 'object') {
    throw new Error('buildCaseSummaryPrompt: params must be an object');
  }

  const audienceScope = String(audienceScopeParam || params.audienceScope || 'DENY');

  // 1. 学生代号与年级信息（严格脱敏：绝不发送真实 studentId、姓名或班级信息）
  let studentAlias = params.studentAlias;
  if (!studentAlias) {
    studentAlias = '学生-A7F2';
  }

  const currentLevel = params.currentWarningLevel !== undefined
    ? Number(params.currentWarningLevel)
    : (params.student?.warningLevel !== undefined ? Number(params.student.warningLevel) : 0);

  // 严格去掉 class，仅保留学段与年级（与现有 AI_FIELD_POLICY 一致）
  let gradeText = params.gradeText || '';
  let gradeStage = params.gradeStage || '基础教育阶段';
  if (!gradeText && params.student?.grade) {
    try {
      const { minimizeGradeAndClass } = require('./ai/aiDataGatewayCore.cjs');
      const min = minimizeGradeAndClass(params.student.grade, params.student.class, { includeClass: false });
      gradeText = min.gradeText;
      gradeStage = min.gradeStage;
    } catch (e) {
      gradeText = String(params.student.grade).trim();
    }
  }
  if (!gradeText) gradeText = '在读年级';

  // 2. 正式风险等级变更记录（严格使用已脱敏的 visibleRiskLevelEvents，绝不暴露原始 RiskLevelHistory.reason）
  let levelHistoryText = '无历史等级调整记录，当前等级为初始设定。';
  if (Array.isArray(params.visibleRiskLevelEvents) && params.visibleRiskLevelEvents.length > 0) {
    levelHistoryText = params.visibleRiskLevelEvents.slice(0, 5).map(e => {
      const d = e.occurredAt ? new Date(e.occurredAt).toLocaleDateString('zh-CN') : '近期';
      const desc = e.summary || e.title || '等级调整';
      return `- [${d}] ${e.title}: ${desc}`;
    }).join('\n');
  } else if (Array.isArray(params.riskLevelHistories) && params.riskLevelHistories.length > 0) {
    // 兼容回退：如果只传入原始数组，强制采用通用脱敏文本，绝对不读取 raw reason
    levelHistoryText = params.riskLevelHistories.slice(0, 5).map(h => {
      const d = h.effectiveDate ? new Date(h.effectiveDate).toLocaleDateString('zh-CN') : (h.createdAt ? new Date(h.createdAt).toLocaleDateString('zh-CN') : '近期');
      return `- [${d}] 风险等级由【${h.fromLevel ?? 0}级】变更为【${h.toLevel ?? 0}级】(依据: 根据专业复核结论调整)`;
    }).join('\n');
  }

  // 3. 活跃个案与进展（绝不暴露数据库主键 case.id 或 caseLog.id，只展示匿名数量和状态）
  let caseStatusText = '当前无正在进行的活跃心理风险个案。';
  if (params.activeCaseSummary) {
    const { activeCount = 0, recentFollowUpCount = 0, latestFollowUpAt } = params.activeCaseSummary;
    if (activeCount > 0) {
      const latestText = latestFollowUpAt ? `最近跟进: ${new Date(latestFollowUpAt).toLocaleDateString('zh-CN')}` : '持续推进中';
      caseStatusText = `当前活跃风险个案数量: ${activeCount}个; 累计跟进记录: ${recentFollowUpCount}次 (${latestText})`;
    }
  } else if (Array.isArray(params.activeRiskCases) && params.activeRiskCases.length > 0) {
    const count = params.activeRiskCases.length;
    const logCount = Array.isArray(params.caseLogs) ? params.caseLogs.length : 0;
    caseStatusText = `当前活跃风险个案数量: ${count}个; 累计跟进记录: ${logCount}次`;
  }

  // 4. 趋势概况
  const trend = params.trendSummary || params.trend;
  const trendText = trend
    ? `当前等级持续天数: ${trend.daysAtCurrentLevel ?? '未知'}天，近30天事件密度变化: ${trend.eventDensityDirection || '平稳'}。`
    : '暂无趋势统计。';

  // 5. 多源证据概况
  const evidence = params.evidenceSummary || params.evidence;
  const evidenceSummaryText = evidence
    ? `多源汇聚状态: ${evidence.multiSourceStatus}，涵盖 ${evidence.sourceGroupCount} 个来源维度，正式业务凭据数: ${evidence.formalEvidenceCount}。`
    : '暂无多源证据统计。';

  // 6. 异常变化规则研判
  const anomalies = params.anomalySummary || params.anomalies || [];
  const anomalyText = Array.isArray(anomalies) && anomalies.length > 0
    ? anomalies.map(a => `- [${a.severity}] ${a.title}: ${a.description}`).join('\n')
    : '近阶段规则研判未发现明显异常变化或离群波动。';

  // 7. 受众限定指引
  let roleDirective = '';
  if (audienceScope === 'HOMEROOM_SUMMARY') {
    roleDirective = `
【受众工作流：班主任 / 德育协同】
- 重点关注班级日常观察要点、学习生活行为协同与家校联动切入点。
- 严禁包含专业心理治疗、精神医学诊断或私密咨询记录相关内容。
`;
  } else if (audienceScope === 'GRADE_SUMMARY') {
    roleDirective = `
【受众工作流：年级统筹管理】
- 重点关注年级层面风险闭环、多源协同跟进进展与转介/复核机制落实情况。
- 避免呈现细枝末节的原始量表得分或一对一私密谈话明细。
`;
  } else {
    roleDirective = `
【受众工作流：心理专业人员 / 全业务管理】
- 全面客观呈现风险等级演进、多源证据链、个案干预跟进连续性及重点复核维度。
`;
  }

  return `你是一位严谨的学校心理健康数据分析助理。请根据以下已经过学校数据网关脱敏与权限裁切的学生客观事实记录，生成一份结构化的【AI 个案综合摘要】。

【学生基本信息】
- 学生代号: ${studentAlias} (${gradeStage} ${gradeText})
- 系统正式心理预警等级: ${currentLevel} 级 (0为无预警, 1为一级高危, 2为二级预警, 3为三级关注, 4为四级一般)

【正式风险等级变更记录】
${levelHistoryText}

【风险趋势与密度】
${trendText}

【心理风险个案与闭环跟进】
${caseStatusText}

【多源证据与来源分布】
${evidenceSummaryText}

【异常变化规则研判】
${anomalyText}
${roleDirective}

【核心研判原则（五重严格负向边界，必须严格遵守）】
1. 绝对事实归纳：只能基于上述客观记录归纳，禁止捏造、主观臆测或外推未经记载的事件（只能基于事实归纳）。
2. 严禁给出推荐风险等级：正式风险等级必须直接取自系统 Student.warningLevel (${currentLevel}级)，绝对不得推断、推荐或重新评定任何风险等级（严禁给出推荐风险等级）。
3. 严禁输出医学诊断：绝对不得输出精神障碍或精神疾病的医学确诊结论（严禁输出医学诊断）。
4. 严禁行动命令与干预处方：严禁生成针对家长的沟通方案，严禁生成班主任行动处方。suggestedReviewQuestions 只能是供人工复核思考的反思性核对问题，绝对不得生成行动命令。
5. 严禁要求系统自动修改数据：严禁要求系统自动修改数据，禁止预测未来风险概率。

请输出且仅输出合法 JSON，禁止包含任何 Markdown 说明包裹外的多余文本：
{
  "overview": "对学生当前整体状况的客观事实归纳（100-200字，严格基于上述数据）",
  "currentRiskStatus": "说明当前系统正式风险等级为${currentLevel}级，以及等级持续情况与正式记录依据",
  "recentChanges": [
    "近期风险等级变动、事件密度增减或稳定情况要点1",
    "近期风险变动要点2"
  ],
  "evidenceSummary": [
    "多源证据来源与凭据分布归纳1",
    "多源证据归纳2"
  ],
  "currentCaseStatus": "当前活跃个案的存在与推进状态说明",
  "followUpStatus": "近期跟进、随访或记录的连续性与时效性说明",
  "attentionPoints": [
    "值得专业人员人工核实或协同关注的客观事实点1",
    "值得专业人员人工核实或协同关注的客观事实点2"
  ],
  "suggestedReviewQuestions": [
    "供人工复核参考的辅助核对问题1（反思性问题，非干预方案）",
    "供人工复核参考的辅助核对问题2"
  ]
}
`;
}

module.exports = {
  cleanGradeName,
  normalizeGrade,
  normalizeClass,
  isFullBusinessRole,
  canAccessStudent,
  buildConsultationAccessWhere,
  applyAIReportAudienceScope,
  sanitizeRiskTimelineEventForRole,
  getRiskRank,
  compareRiskLevel,
  classifyRiskChange,
  mapTimelineEventToEvidenceCategory,
  mapTimelineEventToSourceGroup,
  computeMultiSourceStatus,
  isFormalEvidence,
  isRiskCaseActive,
  isCaseFollowUpAction,
  detectRapidLevelWorsening,
  detectRepeatedLevelChanges,
  detectEventDensitySpike,
  detectMultiSourceConvergence,
  detectHighRiskWithoutActiveCase,
  detectCaseWithoutRecentFollowup,
  detectProlongedHighRisk,
  detectNewRiskAfterStablePeriod,
  detectStudentRiskAnomalies,
  getAIAudienceScope,
  UNIFIED_CASE_SUMMARY_LIMITATIONS,
  computeCaseSummaryFingerprint,
  applyAICaseSummaryAudienceScope,
  buildCaseSummaryPrompt
};


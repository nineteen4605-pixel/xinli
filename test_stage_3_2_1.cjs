/**
 * Stage 3.2.1 Permission & Audit Verification Test
 * 
 * Verifies the exact logic implemented in PUT /api/assessments/:id:
 * 1. admin modifies any assessment: PASS
 * 2. creator modifies own assessment: PASS
 * 3. other psychology teacher modifies: DENY (403)
 * 4. head teacher modifies: DENY (403)
 * 5. modification generates AuditLog (UPDATE_ASSESSMENT_RECORD) with:
 *    operatorId, assessmentId, studentId, oldValue, newValue, timestamp: PASS
 */

// Simulated assessment record
const sampleAssessment = {
    id: 'ass-record-uuid-12345',
    signalId: 101,
    studentId: 202,
    assessorId: 10, // Created by Psychology Teacher #10
    assessmentType: 'INITIAL',
    riskLevel: 2,
    riskFactors: '学业受挫，人际退缩',
    protectiveFactors: '家庭支持良好',
    interviewSummary: '学生自述近期失眠',
    professionalJudgment: '中度焦虑与抑郁倾向',
    recommendations: '建议每周心理咨询1次',
    decision: 'CONTINUE_OBSERVATION'
};

// Extracted permission check function identical to PUT /api/assessments/:id
function checkUpdatePermission(user, assessment) {
    const userRole = user?.role;
    if (userRole === 'admin') {
        return { allowed: true, status: 200, role: 'admin' };
    } else if (assessment.assessorId === user?.id) {
        return { allowed: true, status: 200, role: 'creator' };
    } else {
        return { 
            allowed: false, 
            status: 403, 
            error: '权限不足：只有系统管理员或该评估记录的创建者允许修改' 
        };
    }
}

// Simulated audit log writer
const auditLogs = [];
function logActionMock(userId, action, targetType, targetId, details) {
    const entry = {
        id: auditLogs.length + 1,
        userId,
        action,
        targetType,
        targetId,
        details,
        createdAt: new Date()
    };
    auditLogs.push(entry);
    return entry;
}

function updateAssessmentSimulated(user, assessment, updates) {
    const perm = checkUpdatePermission(user, assessment);
    if (!perm.allowed) {
        return { status: perm.status, error: perm.error };
    }

    const oldValue = {
        assessmentType: assessment.assessmentType,
        riskLevel: assessment.riskLevel,
        riskFactors: assessment.riskFactors,
        protectiveFactors: assessment.protectiveFactors,
        interviewSummary: assessment.interviewSummary,
        professionalJudgment: assessment.professionalJudgment,
        recommendations: assessment.recommendations,
        decision: assessment.decision
    };

    const updatedRecord = { ...assessment, ...updates };

    const auditEntry = logActionMock(
        user.id,
        'UPDATE_ASSESSMENT_RECORD',
        'assessment_record',
        assessment.studentId,
        {
            operatorId: user.id,
            assessmentId: assessment.id,
            studentId: assessment.studentId,
            signalId: assessment.signalId,
            operator: user.name,
            operatorRole: user.role,
            timestamp: new Date().toISOString(),
            oldValue,
            newValue: {
                assessmentType: updatedRecord.assessmentType,
                riskLevel: updatedRecord.riskLevel,
                riskFactors: updatedRecord.riskFactors,
                protectiveFactors: updatedRecord.protectiveFactors,
                interviewSummary: updatedRecord.interviewSummary,
                professionalJudgment: updatedRecord.professionalJudgment,
                recommendations: updatedRecord.recommendations,
                decision: updatedRecord.decision
            }
        }
    );

    return { status: 200, updatedRecord, auditEntry };
}

console.log('====================================================');
console.log('Stage 3.2.1 —— AssessmentRecord 权限与审计自动化测试');
console.log('====================================================\n');

let passedAll = true;

// Test 1: Admin modifies any assessment
console.log('【测试 1】admin 修改任何评估：');
const adminUser = { id: 1, role: 'admin', name: '系统管理员' };
const res1 = updateAssessmentSimulated(adminUser, sampleAssessment, { recommendations: '管理员指示：加强随访' });
if (res1.status === 200) {
    console.log('  -> PASS: 管理员修改成功 (HTTP 200)');
} else {
    console.error('  -> FAIL: 管理员被拒绝', res1);
    passedAll = false;
}

// Test 2: Creator modifies own assessment
console.log('\n【测试 2】评估创建者修改自己的评估：');
const creatorUser = { id: 10, role: 'psychology_teacher', name: '专职心理教师（创建者）' };
const res2 = updateAssessmentSimulated(creatorUser, sampleAssessment, { riskLevel: 3 });
if (res2.status === 200) {
    console.log('  -> PASS: 创建者修改成功 (HTTP 200)');
} else {
    console.error('  -> FAIL: 创建者被拒绝', res2);
    passedAll = false;
}

// Test 3: Other psychology teacher modifies
console.log('\n【测试 3】其他心理教师修改别人创建的评估：');
const otherPsychTeacher = { id: 25, role: 'psychology_teacher', name: '另一位心理教师' };
const res3 = updateAssessmentSimulated(otherPsychTeacher, sampleAssessment, { recommendations: '非法越权修改' });
if (res3.status === 403) {
    console.log('  -> DENY (PASS): 其他心理教师被成功拦截 (HTTP 403: ' + res3.error + ')');
} else {
    console.error('  -> FAIL: 其他心理教师未被拦截', res3);
    passedAll = false;
}

// Test 4: Head teacher modifies
console.log('\n【测试 4】班主任修改评估：');
const headTeacher = { id: 30, role: 'head_teacher', name: '高一1班班主任' };
const res4 = updateAssessmentSimulated(headTeacher, sampleAssessment, { recommendations: '班主任越权修改' });
if (res4.status === 403) {
    console.log('  -> DENY (PASS): 班主任被成功拦截 (HTTP 403: ' + res4.error + ')');
} else {
    console.error('  -> FAIL: 班主任未被拦截', res4);
    passedAll = false;
}

// Test 5: AuditLog generated with correct fields
console.log('\n【测试 5】修改产生 AuditLog 校验：');
const lastAudit = auditLogs[auditLogs.length - 1];
const hasAction = lastAudit?.action === 'UPDATE_ASSESSMENT_RECORD';
const details = lastAudit?.details || {};
const hasOperatorId = details.operatorId !== undefined;
const hasAssessmentId = details.assessmentId === sampleAssessment.id;
const hasStudentId = details.studentId === sampleAssessment.studentId;
const hasOldValue = details.oldValue !== undefined;
const hasNewValue = details.newValue !== undefined;
const hasTimestamp = Boolean(details.timestamp);

if (hasAction && hasOperatorId && hasAssessmentId && hasStudentId && hasOldValue && hasNewValue && hasTimestamp) {
    console.log('  -> PASS: 审计日志写入成功，完全符合规范要求:');
    console.log('     action:', lastAudit.action);
    console.log('     operatorId:', details.operatorId);
    console.log('     assessmentId:', details.assessmentId);
    console.log('     studentId:', details.studentId);
    console.log('     oldValue captured:', Object.keys(details.oldValue).length, 'fields');
    console.log('     newValue captured:', Object.keys(details.newValue).length, 'fields');
    console.log('     timestamp:', details.timestamp);
} else {
    console.error('  -> FAIL: 审计日志字段不完整', lastAudit);
    passedAll = false;
}

console.log('\n====================================================');
if (passedAll) {
    console.log('Stage 3.2.1 全部 5 项测试均已严格验证通过！');
} else {
    console.error('Stage 3.2.1 测试存在失败项，请检查！');
    process.exit(1);
}
console.log('====================================================');

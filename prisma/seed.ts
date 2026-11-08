import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('❌ [CRITICAL SECURITY] 检测到当前处于生产环境 (NODE_ENV=production)！');
    console.error('❌ [FORBIDDEN] 严禁在生产数据库执行 seed 脚本，以防止任何测试数据污染真实生产库！');
    process.exit(0);
  }

  console.log('[Seed] Starting database initialization with strict YY级 / YYxx班 naming...');

  // 1. Initialize Grades & Classes
  const standardGrades = [
    { name: '26级', year: 2026, campus: '普高' },
    { name: '25级', year: 2025, campus: '普高' },
    { name: '24级', year: 2024, campus: '普高' },
    { name: '23级', year: 2023, campus: '普高' },
  ];

  for (const g of standardGrades) {
    const gradeRecord = await prisma.grade.upsert({
      where: { name: g.name },
      update: { year: g.year, campus: g.campus },
      create: { name: g.name, year: g.year, campus: g.campus },
    });

    await prisma.customGrade.upsert({
      where: { name: g.name },
      update: { campus: g.campus },
      create: { name: g.name, campus: g.campus },
    });

    const prefix = g.name.replace('级', '');
    for (let c = 1; c <= 8; c++) {
      const classCode = `${prefix}${c.toString().padStart(2, '0')}`;
      const className = `${classCode}班`;

      await prisma.class.upsert({
        where: {
          gradeId_name: {
            gradeId: gradeRecord.id,
            name: className,
          },
        },
        update: { code: classCode, campus: g.campus },
        create: {
          name: className,
          code: classCode,
          gradeId: gradeRecord.id,
          campus: g.campus,
        },
      });

      const existingCustomClass = await prisma.customClass.findFirst({
        where: { grade: g.name, name: className },
      });
      if (!existingCustomClass) {
        await prisma.customClass.create({
          data: { grade: g.name, name: className, campus: g.campus },
        });
      }
    }
  }

  // 2. Check and create default admin
  const admin = await prisma.user.findUnique({ where: { username: 'admin' } });
  if (!admin) {
    const hashedPassword = await bcrypt.hash('admin123', 10);
    await prisma.user.create({
      data: {
        username: 'admin',
        password: hashedPassword,
        name: '系统管理员',
        role: 'admin',
      },
    });
    console.log('[Seed] Admin user created: admin / admin123');
  }

  // 3. Create Grade Directors & Psych Teachers & Head Teachers
  const usersToSeed = [
    { username: 'psych', name: '全校专职心理辅导员', role: 'psychology_teacher', grade: '26级,25级,24级,23级' },
    { username: 'lin_psych', name: '林老师', role: 'psychology_teacher', grade: '26级,25级' },
    { username: 'wang_psych', name: '王老师', role: 'psychology_teacher', grade: '25级,24级' },
    { username: 'zhang_psych', name: '张老师', role: 'psychology_teacher', grade: '26级,24级' },
    { username: 'director_26', name: '刘主任 (26级)', role: 'grade_director', grade: '26级' },
    { username: 'director_25', name: '陈主任 (25级)', role: 'grade_director', grade: '25级' },
    { username: 'director_24', name: '赵主任 (24级)', role: 'grade_director', grade: '24级' },
    { username: 'teacher_2601', name: '李老师 (2601班)', role: 'head_teacher', grade: '26级', class: '2601班' },
    { username: 'teacher_2502', name: '黄老师 (2502班)', role: 'head_teacher', grade: '25级', class: '2502班' },
  ];

  for (const u of usersToSeed) {
    const existing = await prisma.user.findUnique({ where: { username: u.username } });
    if (!existing) {
      const hashedPassword = await bcrypt.hash('123456', 10);
      await prisma.user.create({
        data: {
          username: u.username,
          password: hashedPassword,
          name: u.name,
          role: u.role,
          grade: u.grade,
          class: (u as any).class || null,
        },
      });
      console.log(`[Seed] Created user: ${u.username} (${u.name}) / 123456`);
    }
  }

  // 4. Seed Mock Students
  const count = await prisma.student.count();
  if (count === 0) {
    console.log('[Seed] Seeding mock students with strictly matching YY级 -> YYxx班...');
    const gradeList = ['26级', '25级', '24级', '23级'];
    
    for (let i = 1; i <= 60; i++) {
        const grade = gradeList[i % gradeList.length];
        const prefix = grade.replace('级', '');
        const classNum = (i % 6) + 1;
        const cls = `${prefix}${classNum.toString().padStart(2, '0')}班`;
        const warning = i % 10 === 0 ? 1 : i % 7 === 0 ? 2 : i % 5 === 0 ? 3 : 0;
        
        let riskFactors = null;
        let issueSummary = null;
        let suicideRisk = null;
        let crisisPerformance = null;
        if (warning === 1) {
          riskFactors = '【一级危险】极其严重情绪危象与自残言行，伴重大家庭变故，需24小时密切监护与紧急家校医疗联动干预。';
          issueSummary = '严重心理危机，伴自伤言行与情绪暴躁不安。';
          suicideRisk = '高风险(须立即通报)';
          crisisPerformance = '情绪失控发泄，言语提及轻生，拒绝与他人沟通。';
        } else if (warning === 2) {
          riskFactors = '【二级关注】中重度抑郁焦虑情绪伴睡眠障碍，近期成绩下滑明显，缺乏社会支持感。需每周心理面谈。';
          issueSummary = '中度抑郁状态，伴社交回避与厌学情绪。';
          suicideRisk = '中风险';
          crisisPerformance = '上课走神，经常独自发呆，言语低落消极。';
        } else if (warning === 3) {
          riskFactors = '【三级预警】轻度适应不良与考试焦虑，情绪波动较大，同伴关系较紧张。双周跟进关爱。';
          issueSummary = '学习压力过大，适应不良。';
          suicideRisk = '低风险';
          crisisPerformance = '过度敏感易怒，偶尔旷课。';
        }

        await prisma.student.create({
            data: {
                studentNumber: `STU${prefix}${i.toString().padStart(4, '0')}`,
                name: `学生_${prefix}_${i}`,
                gender: i % 2 === 0 ? '男' : '女',
                grade: grade,
                class: cls,
                warningLevel: warning,
                riskFactors: riskFactors,
                issueSummary: issueSummary,
                suicideRisk: suicideRisk,
                crisisPerformance: crisisPerformance,
            }
        });
    }
    console.log('[Seed] Created 60 compliant mock students.');
  }

  console.log('[Seed] Initialization completed successfully.');
}

main()
  .catch((e) => {
    console.error('[Seed Error]', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

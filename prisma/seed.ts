import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // Check if admin exists
  const admin = await prisma.user.findUnique({ where: { username: 'admin' } });
  if (!admin) {
    const hashedPassword = await bcrypt.hash('123456', 10);
    await prisma.user.create({
      data: {
        username: 'admin',
        password: hashedPassword,
        name: '系统管理员',
        role: 'admin',
      },
    });
    console.log('Created admin user: admin / 123456');
  }

  // Create psychological teacher
  const psychTeacher = await prisma.user.findUnique({ where: { username: 'psych' } });
  if (!psychTeacher) {
    const hashedPassword = await bcrypt.hash('123456', 10);
    await prisma.user.create({
      data: {
        username: 'psych',
        password: hashedPassword,
        name: '心理辅导员',
        role: 'psychology_teacher',
      },
    });
    console.log('Created psychology teacher: psych / 123456');
  }

  // Generate 50 mock students
  const count = await prisma.student.count();
  if (count === 0) {
    console.log('Seeding 50 mock students...');
    const grades = ['23级', '24级', '25级'];
    
    for (let i = 1; i <= 50; i++) {
        const grade = grades[Math.floor(Math.random() * grades.length)];
        const cls = `${grade.replace('级', '')}0${Math.floor(Math.random() * 5) + 1}班`;
        const warning = Math.random() > 0.8 ? Math.floor(Math.random() * 4) + 1 : 0;
        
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
        } else if (warning === 4) {
          riskFactors = '【四级常态】特殊家庭背景（离异/单亲），情绪平稳，月度常态化关爱追踪。';
          issueSummary = '家庭变故后处于心理适应巩固期。';
          suicideRisk = '无风险';
          crisisPerformance = '暂无危机表现。';
        }

        await prisma.student.create({
            data: {
                studentNumber: `STU2026${i.toString().padStart(4, '0')}`,
                name: `学生${i}`,
                gender: Math.random() > 0.5 ? '男' : '女',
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
    console.log('Created 50 mock students.');
  } else {
    console.log('Students already exist, skipping mock generation.');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

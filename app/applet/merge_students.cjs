const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function mergeStudents() {
  const students = await prisma.student.findMany({
    where: { isDeleted: false },
    orderBy: { createdAt: 'asc' }
  });

  const nameMap = new Map();

  for (const st of students) {
    if (!nameMap.has(st.name)) {
      nameMap.set(st.name, []);
    }
    nameMap.get(st.name).push(st);
  }

  for (const [name, list] of nameMap.entries()) {
    if (list.length > 1) {
      console.log(`Merging duplicates for ${name}... (${list.length} records)`);
      const primary = list[0];
      const duplicates = list.slice(1);

      for (const curr of duplicates) {
        // Move consultations
        await prisma.consultation.updateMany({
          where: { studentId: curr.id },
          data: { studentId: primary.id }
        });
        // Move trackings
        await prisma.tracking.updateMany({
          where: { studentId: curr.id },
          data: { studentId: primary.id }
        });
        // Move incidents
        await prisma.incident.updateMany({
          where: { studentId: curr.id },
          data: { studentId: primary.id }
        });
        // Move test results
        await prisma.testResult.updateMany({
          where: { studentId: curr.id },
          data: { studentId: primary.id }
        });

        // Copy other logic fields if missing in primary?
        // Let's just delete the duplicate
        await prisma.student.update({
          where: { id: curr.id },
          data: { isDeleted: true }
        });
      }
    }
  }
  console.log("Merge complete!");
}

mergeStudents().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });

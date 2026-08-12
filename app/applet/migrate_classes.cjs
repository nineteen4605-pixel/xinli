const fs = require('fs');

async function migrate() {
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    
    // Get all classes
    const classes = await prisma.customClass.findMany();
    for (const cls of classes) {
        // e.g. "2301班" -> "G2301", "2401班" -> "G2401"
        const digits = cls.name.replace(/[^\d]/g, '');
        if (digits.length >= 2 && !cls.name.startsWith('G')) {
            let newName = `G${digits}`;
            // check if exists
            const existing = await prisma.customClass.findFirst({ where: { grade: cls.grade, name: newName }});
            if (!existing) {
                await prisma.customClass.update({
                    where: { id: cls.id },
                    data: { name: newName }
                });
            } else {
                // remove duplicate
                await prisma.customClass.delete({ where: { id: cls.id }});
            }
        }
    }

    // Also update students
    const students = await prisma.student.findMany();
    for (const st of students) {
         const digits = st.class.replace(/[^\d]/g, '');
         if (digits.length >= 2 && !st.class.startsWith('G')) {
             let newName = `G${digits}`;
             await prisma.student.update({
                 where: { id: st.id },
                 data: { class: newName }
             });
         }
    }

    // Also update users (head_teachers)
    const users = await prisma.user.findMany({ where: { role: 'head_teacher' }});
    for (const u of users) {
        if (u.class) {
             const digits = u.class.replace(/[^\d]/g, '');
             if (digits.length >= 2 && !u.class.startsWith('G')) {
                 let newName = `G${digits}`;
                 await prisma.user.update({
                     where: { id: u.id },
                     data: { class: newName }
                 });
             }
        }
    }
    
    console.log("Migration finished.");
}

migrate();

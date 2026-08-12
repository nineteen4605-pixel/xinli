const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const newStructureLogic = `
    const customGrades = await prisma.customGrade.findMany();
    const customClasses = await prisma.customClass.findMany();

    customGrades.forEach(g => {
        if (!gradesMap[g.name]) gradesMap[g.name] = { classes: {}, totalWarnings: 0 };
    });

    customClasses.forEach(c => {
        if (!gradesMap[c.grade]) gradesMap[c.grade] = { classes: {}, totalWarnings: 0 };
        if (!gradesMap[c.grade].classes[c.name]) gradesMap[c.grade].classes[c.name] = { warningCount: 0 };
    });

    const result = Object.keys(gradesMap).map(grade => ({`;

content = content.replace(/    const result = Object\.keys\(gradesMap\)\.map\(grade => \(\{/, newStructureLogic);

const newRoutes = `
// --- STRUCTURE WRITE APIs ---
app.post('/api/structure/grade', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    // any user role can potentially create, let's just let admin or grade_director do it
    if (req.user?.role !== 'admin' && req.user?.role !== 'grade_director') return res.status(403).json({ error: 'Forbidden' });
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Grade name is required' });
    try {
        await prisma.customGrade.create({ data: { name } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '可能年级已存在' });
    }
}));

app.post('/api/structure/class', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'grade_director') return res.status(403).json({ error: 'Forbidden' });
    const { grade, name } = req.body;
    if (!grade || !name) return res.status(400).json({ error: 'Grade and Class name are required' });
    try {
        await prisma.customClass.create({ data: { grade, name } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '创建失败' });
    }
}));

// --- AUDIT API ---`;

content = content.replace(/\/\/ --- AUDIT API ---/, newRoutes);

fs.writeFileSync('server.ts', content);

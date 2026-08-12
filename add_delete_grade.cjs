const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

const route = `
app.delete('/api/structure/grade', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'grade_director') return res.status(403).json({ error: 'Forbidden' });
    const { name } = req.query;
    try {
        await prisma.customClass.deleteMany({ where: { grade: String(name) } });
        await prisma.customGrade.deleteMany({ where: { name: String(name) } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '删除失败' });
    }
}));
`;

code = code.replace(/app\.post\('\/api\/structure\/grade'[\s\S]*?\}\)\);/, match => match + "\n" + route);

fs.writeFileSync('server.ts', code);

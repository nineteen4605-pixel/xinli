const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

const deleteRoute = `
app.delete('/api/users/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    await prisma.user.delete({ where: { id: Number(req.params.id) } });
    res.json({ success: true });
}));
`;

code = code.replace(/app\.put\('\/api\/users\/:id',[\s\S]*?\}\)\);/, match => match + "\n" + deleteRoute);

fs.writeFileSync('server.ts', code);

const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

code = code.replace(/app\.delete\('\/api\/users\/:id',[\s\S]*?\}\)\);/g, `app.delete('/api/users/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) }});
    if (user) {
        await prisma.user.update({ 
            where: { id: Number(req.params.id) }, 
            data: { 
                isDeleted: true, 
                username: \`deleted_\${Date.now()}_\${user.username}\` 
            } 
        });
    }
    res.json({ success: true });
}));`);

fs.writeFileSync('server.ts', code);

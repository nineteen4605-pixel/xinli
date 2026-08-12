const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

const regex = /app\.put\('\/api\/users\/:id', authMiddleware, asyncHandler\(async \(req: Request, res: Response\) => \{[\s\S]*?delete data\.password;\n    \}/;

code = code.replace(regex, match => match + `
    if (data.role) {
        if (data.role === 'admin') {
            data.grade = null;
            data.class = null;
        } else if (data.role === 'psychology_teacher') {
            data.class = null;
            if (!data.grade) data.grade = null; // some psych teachers have grade, some dont
        } else if (data.role === 'grade_director') {
            data.class = null;
        }
    }
`);

fs.writeFileSync('server.ts', code);

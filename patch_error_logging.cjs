const fs = require('fs');
let s = fs.readFileSync('server.ts', 'utf8');

s = s.replace(`const asyncHandler = (fn: any) => (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};`, `const asyncHandler = (fn: any) => (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(err => {
        console.error('API Error: ', err);
        res.status(500).json({error: 'Internal Server Error', details: err.message});
    });
};`);

fs.writeFileSync('server.ts', s);

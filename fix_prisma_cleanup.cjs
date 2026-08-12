const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

const cleanupPayload = `
const cleanupPayload = (data: any) => {
    delete data.fileUpload;
    for (const key in data) {
        if (data[key] === '') {
            data[key] = null;
        }
    }
    return data;
};
`;

code = code.replace(/const genericCreate = \(modelStr: any\) => async \(req: Request, res: Response\) => \{/, 
  cleanupPayload + "\nconst genericCreate = (modelStr: any) => async (req: Request, res: Response) => {\n");

code = code.replace(/await \(prisma as any\)\[modelStr\]\.create\(\{ data: req\.body \}\);/, 
  "await (prisma as any)[modelStr].create({ data: cleanupPayload({...req.body}) });");

code = code.replace(/await \(prisma as any\)\[modelStr\]\.update\(\{ where: \{ id: Number\(req\.params\.id\) \}, data: req\.body \}\);/, 
  "await (prisma as any)[modelStr].update({ where: { id: Number(req.params.id) }, data: cleanupPayload({...req.body}) });");

// Also for student endpoint
code = code.replace(/const data = req\.body;/g, 'const data = cleanupPayload({...req.body});');

fs.writeFileSync('server.ts', code);

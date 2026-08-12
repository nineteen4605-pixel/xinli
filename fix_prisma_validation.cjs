const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

code = code.replace(/const data = req\.body;/, `const data = req.body;
        // Strip out relations if any
        delete data.trackings;
        delete data.tests;
        delete data.consultations;
        delete data.incidents;
        delete data._count;
        delete data.createdAt;
        delete data.updatedAt;
        delete data.isDeleted;`);

fs.writeFileSync('server.ts', code);

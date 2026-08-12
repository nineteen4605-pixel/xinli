const fs = require('fs');
let s = fs.readFileSync('server.ts', 'utf8');

s = s.replace(`        if (!data.studentNumber) {`, `        if (!data.studentNumber) {
            data.studentNumber = \`S\${Date.now()}\${Math.floor(Math.random()*1000)}\`;
        }
        if (!data.gender) data.gender = '未知';
        if (!data.studentNumber) {`);

fs.writeFileSync('server.ts', s);

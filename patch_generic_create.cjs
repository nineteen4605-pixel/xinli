const fs = require('fs');
let s = fs.readFileSync('server.ts', 'utf8');

s = s.replace(`        res.status(500).json({ error: 'Failed to create' });`, `        console.error(e); res.status(500).json({ error: 'Failed to create', msg: e?.message });`);

fs.writeFileSync('server.ts', s);

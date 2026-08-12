const fs = require('fs');
let s = fs.readFileSync('server.ts', 'utf8');

s = s.replace(`console.error(err); res.status(500).json({ error: 'Failed to save student' });`, `res.status(500).json({ error: 'Failed to save student', msg: err?.message });`);

fs.writeFileSync('server.ts', s);

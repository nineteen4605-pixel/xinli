const fs = require('fs');
let s = fs.readFileSync('server.ts', 'utf8');

s = s.replace(`res.status(500).json({ error: 'Failed to save student' });`, `console.error(err); res.status(500).json({ error: 'Failed to save student' });`);

fs.writeFileSync('server.ts', s);

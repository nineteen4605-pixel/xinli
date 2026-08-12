const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');
code = code.replace(/bordered={false}/g, 'variant="borderless"');
fs.writeFileSync('src/App.tsx', code);

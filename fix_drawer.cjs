const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');
code = code.replace(/bodyStyle={{ padding: 0 }}/g, 'styles={{ body: { padding: 0 } }}');
code = code.replace(/<Drawer([\s\S]*?)width={window.innerWidth > 768 \? 600 : '100%'}([\s\S]*?)>/, '<Drawer$1size="large" width={window.innerWidth > 768 ? 600 : "100%"}$2>');
fs.writeFileSync('src/App.tsx', code);

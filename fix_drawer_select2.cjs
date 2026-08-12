const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// For Drawer
code = code.replace(/<Drawer([\s\S]*?)width=\{([^}]+)\}([\s\S]*?)>/g, '<Drawer$1$3>');
code = code.replace(/<Drawer([\s\S]*?)width=\{([^}]+)\}([\s\S]*?)>/g, '<Drawer$1$3>');

// For Select popupClassName
code = code.replace(/popupClassName="[^"]*"/g, '');

fs.writeFileSync('src/App.tsx', code);

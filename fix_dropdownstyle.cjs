const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');
code = code.replace(/dropdownStyle=/g, 'popupClassName="custom-popup" popupStyle=');
fs.writeFileSync('src/App.tsx', code);

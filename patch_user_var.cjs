const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

code = code.replace(/function SchoolStructure\(\) \{/, 'function SchoolStructure() {\n  const { user } = getAuthData();');
code = code.replace(/function StudentProfile\(\) \{/, 'function StudentProfile() {\n  const { user } = getAuthData();');

fs.writeFileSync('src/App.tsx', code);

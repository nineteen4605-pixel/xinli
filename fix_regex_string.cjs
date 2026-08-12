const fs = require('fs');
let s = fs.readFileSync('server.ts', 'utf8');
s = s.replace("const gradeMatch = grade.match(/(\\\\d{2})(?:.*)$/);", "const gradeMatch = grade.match(/(\\\\d{2})(?:[^\\\\d]*)$/);");
fs.writeFileSync('server.ts', s);

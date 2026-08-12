const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src', 'App.tsx');
let fileContent = fs.readFileSync(filePath, 'utf-8');

const regex = /function Consultations\(\) \{[\s\S]*?return \([\s\S]*?className="p-6 md:p-10[\s\S]*?\n\s*\);\n\}/m;

const newComponent = fs.readFileSync(path.join(__dirname, 'raw_talks.txt'), 'utf-8');

fileContent = fileContent.replace(regex, newComponent);

fs.writeFileSync(filePath, fileContent);
console.log('Successfully patched App.tsx');

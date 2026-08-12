const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

code = code.replace(/<List\s+className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"\s+dataSource=\{classStudents\}\s+renderItem=\{\(s: any\) => \(\s+<List\.Item className="px-4 hover:bg-gray-50 cursor-pointer border-b last:border-b-0 group transition-colors"([\s\S]*?)<\/List\.Item>\s+\)\}\s+\/>/g, (match, body) => {
    return `<div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {classStudents.map((s: any) => (
            <div key={s.id} className="px-4 py-3 hover:bg-gray-50 cursor-pointer border-b last:border-b-0 group transition-colors" ${body}</div>
        ))}
    </div>`;
});

fs.writeFileSync('src/App.tsx', code);

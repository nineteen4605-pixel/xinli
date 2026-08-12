const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

const target = `<h3 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                             {item.grade}
                             {item.totalWarnings > 0 && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-md font-bold shadow-sm">{item.totalWarnings}预警</span>}
                          </h3>`;

const replaced = `<h3 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                             {item.grade}
                             {item.totalWarnings > 0 && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-md font-bold shadow-sm">{item.totalWarnings}预警</span>}
                             {user?.role === 'admin' && (
                                <Button size="small" type="text" danger onClick={(e) => { e.stopPropagation(); handleDeleteGrade(item.grade); }} className="opacity-0 group-hover:opacity-100 transition-opacity">删除</Button>
                             )}
                          </h3>`;

code = code.replace(target, replaced);

fs.writeFileSync('src/App.tsx', code);

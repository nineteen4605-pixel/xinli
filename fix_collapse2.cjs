const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// The replacement for Collapse
code = code.replace(/<Collapse ghost size="large" expandIconPosition="end">([\s\S]*?)<\/Collapse\.Panel>\s*<\/Collapse>/g, (match) => {
    return `
                  <Collapse 
                     ghost 
                     size="large" 
                     expandIconPlacement="end" 
                     items={[{
                       key: gradeLevel.grade,
                       label: (
                         <div className="flex justify-between items-center pr-4">
                           <span className="font-bold text-lg text-gray-800">{gradeLevel.grade}</span>
                           {gradeLevel.totalWarnings > 0 && <Tag color="red" className="border-0 rounded-full px-3">{gradeLevel.totalWarnings} 名预警学生</Tag>}
                         </div>
                       ),
                       children: (
                         <Collapse 
                           ghost 
                           onChange={(keys) => {}}
                           items={gradeLevel.classes.map((cls: any, cIdx: number) => {
                             const key = \`\${gradeLevel.grade}-\${cls.name}\`;
                             return {
                               key: key,
                               label: (
                                 <div onClick={() => handleClassExpand(gradeLevel.grade, cls.name, true)} className="flex items-center gap-4 text-gray-700 font-medium">
                                   <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                                   <span>{cls.name}</span>
                                   {cls.warningCount > 0 && <span className="text-xs bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full">{cls.warningCount} 预警</span>}
                                 </div>
                               ),
                               children: loadingClasses[key] ? <div className="py-4 text-center text-gray-400">加载数据中...</div> : (
                                 <AnimatePresence>
                                   <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-gray-50 rounded-lg p-2 border border-gray-100">
                                     <Table 
                                         dataSource={classData[key] || []} 
                                         columns={columns} 
                                         rowKey="id" 
                                         size="small" 
                                         pagination={false}
                                         locale={{ emptyText: '该班级暂无咨询记录' }}
                                     />
                                   </motion.div>
                                 </AnimatePresence>
                               )
                             };
                           })}
                         />
                       )
                     }]}
                   />`;
});

fs.writeFileSync('src/App.tsx', code);

const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');
code = code.replace(/<Timeline mode="left"/g, '<Timeline mode="start"');

code = code.replace(/<Timeline mode="start" className="pt-4">([\s\S]*?)<\/Timeline>/, (match, body) => {
    // we need to construct items
    return `
                          <Timeline mode="start" className="pt-4" items={[
                              ...(student.trackings || []).map((t: any) => ({ ...t, _category: 'tracking', _time: t.date })),
                              ...(student.incidents || []).map((i: any) => ({ ...i, _category: 'incident', _time: i.date }))
                          ].sort((a,b) => new Date(b._time).getTime() - new Date(a._time).getTime()).map((item, i) => ({
                              color: item._category === 'incident' ? 'red' : 'orange',
                              children: (
                                  <>
                                      <div className="mb-1 text-gray-400 text-xs font-mono">{new Date(item._time).toLocaleString()}</div>
                                      <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm">
                                          {item._category === 'incident' ? (
                                              <>
                                                 <div className="text-red-500 font-bold mb-2">🔴突发事件 ({item.location})</div>
                                                 <div className="text-gray-700 text-sm">{item.description}</div>
                                              </>
                                          ) : (
                                              <>
                                                 <div className="text-orange-500 font-bold mb-2">⚠️预警跟踪 ({item.type})</div>
                                                 <div className="text-gray-700 text-sm whitespace-pre-wrap">{item.description}</div>
                                                 {item.attachments && (
                                                     <div className="mt-3 overflow-hidden rounded-lg border border-gray-200">
                                                         {item.attachments.includes('data:image') || item.attachments.match(/\\.(jpeg|jpg|gif|png)$/) ? (
                                                            <img src={item.attachments} alt="attachment" className="w-full max-h-40 object-cover" />
                                                         ) : (
                                                            <a href={item.attachments} target="_blank" rel="noreferrer" className="block p-3 bg-gray-50 text-indigo-600 font-medium text-sm">💾 下载附件查看详细记录</a>
                                                         )}
                                                     </div>
                                                 )}
                                              </>
                                          )}
                                      </div>
                                  </>
                              )
                          }))} />`;
});

fs.writeFileSync('src/App.tsx', code);

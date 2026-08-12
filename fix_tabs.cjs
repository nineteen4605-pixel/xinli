const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// Replace Tabs.TabPane with items
code = code.replace(/<Tabs defaultActiveKey="basic" className="h-\[60vh\] overflow-y-auto pr-4 custom-scrollbar">\s*<Tabs\.TabPane tab="([^"]+)" key="([^"]+)">([\s\S]*?)<\/Tabs\.TabPane>\s*<Tabs\.TabPane tab="([^"]+)" key="([^"]+)">([\s\S]*?)<\/Tabs\.TabPane>\s*<Tabs\.TabPane tab="([^"]+)" key="([^"]+)">([\s\S]*?)<\/Tabs\.TabPane>\s*<\/Tabs>/, (match, t1, k1, c1, t2, k2, c2, t3, k3, c3) => {
    return `<Tabs defaultActiveKey="basic" className="h-[60vh] overflow-y-auto pr-4 custom-scrollbar" items={[
        { key: "${k1}", label: "${t1}", children: <>{ /* child 1 */ }${c1}</> },
        { key: "${k2}", label: "${t2}", children: <>{ /* child 2 */ }${c2}</> },
        { key: "${k3}", label: "${t3}", children: <>{ /* child 3 */ }${c3}</> }
    ]} />`;
});

fs.writeFileSync('src/App.tsx', code);

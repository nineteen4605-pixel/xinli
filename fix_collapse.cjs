const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

code = code.replace(/<Collapse ghost size="large" expandIconPosition="end">\s*<Collapse\.Panel\s+key=\{gradeLevel\.grade\}\s+header=\{([\s\S]*?)\}\s*>\s*<Collapse ghost onChange=\{\(keys\) => \{\}\}>\s*\{gradeLevel\.classes\.map\(\(cls: any, cIdx: number\) => \{\s*const key = `\$\{gradeLevel\.grade\}-\$\{cls\.name\}`;\s*return \(\s*<Collapse\.Panel\s+key=\{key\}\s+header=\{([\s\S]*?)\}\s*>\s*([\s\S]*?)\s*<\/Collapse\.Panel>\s*\);\s*\}\)\}\s*<\/Collapse>\s*<\/Collapse\.Panel>\s*<\/Collapse>/g, 
  (match, gHeader, cHeader, cBody) => {
    return `<Collapse ghost size="large" expandIconPlacement="end" items={[{
      key: gradeLevel.grade,
      label: ${gHeader},
      children: (
         <Collapse ghost items={gradeLevel.classes.map((cls: any, cIdx: number) => {
            const key = \`\${gradeLevel.grade}-\${cls.name}\`;
            return {
               key: key,
               label: ${cHeader},
               children: (
                  ${cBody}
               )
            };
         })} />
      )
    }]} />`;
  }
);

fs.writeFileSync('src/App.tsx', code);

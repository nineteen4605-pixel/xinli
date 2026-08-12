const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

code = code.replace(/<Modal([^>]*)destroyOnHidden([^>]*)>\s*<Form/g, '<Modal$1$2 forceRender>\n<Form');
// the above replaces <Modal ... destroyOnHidden ...> <Form..
// but since some have wrapper divs between Modal and Form, let's just do a blanket replace:
code = code.replace(/destroyOnHidden/g, 'forceRender');

fs.writeFileSync('src/App.tsx', code);

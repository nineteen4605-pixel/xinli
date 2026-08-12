const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');
code = code.replace(/popupClassName="custom-popup"/g, '');
code = code.replace(/<Drawer([\s\S]*?)width=\{([^}]+)\}([\s\S]*?)>/g, (match, p1, p2, p3) => {
    // If it's width={800} or width={'100%'} or width={window.innerWidth > 768 ? 600 : "100%"}
    // For Drawer, 'width' is deprecated? Actually, we'll replace with size="large" or whatever and omit width, or just keep it and ignore the warning if it's too complex. The user wants to fix the warning. Drawer uses 'size' or 'width' but maybe we just replace width with style={{ width: ... }}? But wait, the warning is "use 'size' instead". Let's change 'width={...}' to 'size="large"' for Drawers.
    return `<Drawer${p1}size="large"${p3}>`;
});
fs.writeFileSync('src/App.tsx', code);

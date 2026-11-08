/**
 * replace-script.js
 * 
 * 优化 lucide-react 图标导入安全度：
 * 先分别检测代码中是否已包含 TrendingUp 和 Layers，
 * 仅补全缺失的图标，避免产生 Identifier 'Layers' has already been declared 的重复声明编译报错。
 */

import fs from 'fs';
import path from 'path';

export function updateLucideImports(sourceCode) {
  // 查找 import { ... } from 'lucide-react'
  const lucideImportRegex = /import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]lucide-react['"];?/;
  const match = sourceCode.match(lucideImportRegex);

  if (!match) {
    // 如果没有任何 lucide-react 导入，添加新导入
    return `import { TrendingUp, Layers } from 'lucide-react';\n` + sourceCode;
  }

  const existingImportBody = match[1];
  const importedIcons = existingImportBody
    .split(',')
    .map(name => name.trim())
    .filter(Boolean);

  const missingIcons = [];
  if (!importedIcons.includes('TrendingUp')) {
    missingIcons.push('TrendingUp');
  }
  if (!importedIcons.includes('Layers')) {
    missingIcons.push('Layers');
  }

  // 若均已存在，无需更改
  if (missingIcons.length === 0) {
    return sourceCode;
  }

  const updatedImportBody = [...importedIcons, ...missingIcons].join(', ');
  const newImportStatement = `import { ${updatedImportBody} } from 'lucide-react';`;

  return sourceCode.replace(lucideImportRegex, newImportStatement);
}

export function processFile(targetPath = 'src/App.tsx') {
  const absolutePath = path.resolve(process.cwd(), targetPath);
  if (!fs.existsSync(absolutePath)) {
    console.log(`[replace-script] 目标文件未找到: ${absolutePath}`);
    return;
  }

  const originalContent = fs.readFileSync(absolutePath, 'utf-8');
  const updatedContent = updateLucideImports(originalContent);

  if (originalContent !== updatedContent) {
    fs.writeFileSync(absolutePath, updatedContent, 'utf-8');
    console.log(`[replace-script] 成功安全更新 ${targetPath} 中的 lucide-react 图标导入`);
  } else {
    console.log(`[replace-script] ${targetPath} 中的 lucide-react 图标已完备，无需更新`);
  }
}

// 自动执行处理
processFile();

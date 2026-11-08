/**
 * scripts/check-release-runtime-files.cjs
 *
 * Stage 3.3-FINAL-R2-B1: Release Runtime File Check
 * 真实扫描项目根目录及 dist/release 产物目录。
 * 严禁在源码或发布包中打包运行时 JSON 数据文件 (observations.json, ai_config.json)。
 *
 * Exit Code:
 * 0: 正常，未发现任何运行时 JSON 文件
 * 1: 失败，发现了 observations.json 或 ai_config.json
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const FORBIDDEN_FILES = ['observations.json', 'ai_config.json'];

const violations = [];

function scanDirectory(dirPath, isRecursive = false) {
  if (!fs.existsSync(dirPath)) return;

  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isFile()) {
        if (FORBIDDEN_FILES.includes(entry.name)) {
          violations.push(fullPath);
        }
      } else if (entry.isDirectory() && isRecursive) {
        // Skip node_modules and .git
        if (entry.name !== 'node_modules' && entry.name !== '.git') {
          scanDirectory(fullPath, true);
        }
      }
    }
  } catch (err) {
    console.error(`[Scan Error] Failed to read directory ${dirPath}:`, err.message);
  }
}

console.log('====================================================');
console.log('🔍 [Release Audit] 检查发布源码与构建产物中是否存在运行时 JSON 数据文件');
console.log('====================================================\n');

// 1. 扫描项目根目录 (非递归，直接检查根目录下的文件)
console.log(`[1/3] 正在扫描项目根目录: ${ROOT_DIR}`);
scanDirectory(ROOT_DIR, false);

// 2. 扫描 dist 产物目录 (递归扫描)
const distDir = path.join(ROOT_DIR, 'dist');
console.log(`[2/3] 正在扫描 dist 构建产物目录: ${distDir}`);
if (fs.existsSync(distDir)) {
  scanDirectory(distDir, true);
} else {
  console.log('      (dist 目录当前未生成，跳过递归扫描)');
}

// 3. 扫描 release 产物目录 (递归扫描)
const releaseDir = path.join(ROOT_DIR, 'release');
console.log(`[3/3] 正在扫描 release 发布产物目录: ${releaseDir}`);
if (fs.existsSync(releaseDir)) {
  scanDirectory(releaseDir, true);
} else {
  console.log('      (release 目录当前未生成，跳过递归扫描)');
}

console.log('\n----------------------------------------------------');
if (violations.length > 0) {
  console.error(`❌ [FAIL] 发现被禁止的运行时数据文件存在于源码或发布产物中:`);
  violations.forEach(v => console.error(`   -> ${path.relative(ROOT_DIR, v)} (${v})`));
  console.error('业务数据与配置必须统一持久化至 MySQL，严禁发布 JSON 数据文件！');
  console.log('====================================================\n');
  process.exit(1);
} else {
  console.log(`✅ [PASS] 检查通过：根目录及 dist/release 均未发现 observations.json 或 ai_config.json。`);
  console.log('====================================================\n');
  process.exit(0);
}

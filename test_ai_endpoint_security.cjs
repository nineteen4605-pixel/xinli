/**
 * test_ai_endpoint_security.cjs
 * 
 * Stage 3.3-FINAL-R2: AI 出口安全、SSRF 防护与数据脱敏网关专项测试
 * 
 * 核心验证内容：
 * 1. SSRF 严苛防御: 拦截 127.0.0.1, localhost, 内网私有段 (10/172/192), 云元数据 169.254.169.254 及 IPv6 回环
 * 2. 协议安全限制: 外部 AI BaseUrl 强制限定 https: 协议，禁止明文 http 或非标/恶意协议
 * 3. AES-256-GCM 敏感密钥加密完整性与抗篡改 (Authenticated Encryption)
 * 4. 自由文本数据脱敏: 手机号/身份证/违规敏感信息清洗与 Prompt Injection 过滤
 * 5. 异常日志安全脱敏: 错误日志中绝不得外泄完整 API Key
 */

const assert = require('assert');

// 为本地单测环境注入合规的 32 字节测试密钥
process.env.AI_CONFIG_ENCRYPTION_KEY = process.env.AI_CONFIG_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef';

const {
  validateExternalAIEndpoint,
  sanitizeFreeTextForAI,
  safeFormatAIErrorLog
} = require('./src/server/ai/aiDataGatewayCore.cjs');

const {
  encryptAISecret,
  decryptAISecret
} = require('./src/server/ai/aiSecretManagerCore.cjs');

console.log('====================================================');
console.log('🧪 启动 Stage 3.3-FINAL-R2: AI 出口安全与防护网关专项测试');
console.log('====================================================\n');

let totalTests = 0;
let passedTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`[PASS] 测试 ${totalTests}: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] 测试 ${totalTests}: ${name}`);
    console.error(`       原因: ${err.message}`);
    process.exit(1);
  }
}

// ----------------------------------------------------
// 测试 1: SSRF 防护 - 拦截回环地址与本地端口
// ----------------------------------------------------
runTest('SSRF 防护: 拦截 127.0.0.1, localhost 与本地端口调用', () => {
  const loopbackEndpoints = [
    'http://127.0.0.1:3000/v1',
    'https://127.0.0.1/v1',
    'http://localhost:8080',
    'https://localhost/api',
    'http://127.0.0.2',
    'http://[::1]:8000'
  ];

  for (const ep of loopbackEndpoints) {
    const res = validateExternalAIEndpoint(ep);
    assert.strictEqual(res.valid, false, `端点 ${ep} 必须被拦截`);
    assert.ok(res.error, `端点 ${ep} 必须包含拦截错误信息`);
  }
});

// ----------------------------------------------------
// 测试 2: SSRF 防护 - 拦截私有内网 IP 与云厂商元数据服务
// ----------------------------------------------------
runTest('SSRF 防护: 拦截 10.x, 172.16.x, 192.168.x 与 169.254.169.254 云元数据', () => {
  const privateEndpoints = [
    'http://10.0.0.1/v1',
    'https://10.255.255.255/api',
    'http://172.16.0.1:8000',
    'http://172.31.255.255',
    'http://192.168.1.1',
    'http://192.168.0.100:8080',
    'http://169.254.169.254/latest/meta-data', // AWS/GCP 元数据
    'http://169.254.169.254'
  ];

  for (const ep of privateEndpoints) {
    const res = validateExternalAIEndpoint(ep);
    assert.strictEqual(res.valid, false, `内网/元数据端点 ${ep} 必须被拦截`);
  }
});

// ----------------------------------------------------
// 测试 3: 协议安全 - 仅允许合规的 https 协议
// ----------------------------------------------------
runTest('协议安全: 拦截非 https 协议 (http, file, ftp, gopher 等)', () => {
  const invalidProtocols = [
    'http://api.deepseek.com/v1',      // 明文 http
    'ftp://api.openai.com/v1',         // ftp
    'file:///etc/passwd',              // 本地文件系统
    'gopher://evil.com',
    'javascript:alert(1)'
  ];

  for (const ep of invalidProtocols) {
    const res = validateExternalAIEndpoint(ep);
    assert.strictEqual(res.valid, false, `协议异常端点 ${ep} 必须被拦截`);
  }

  // 合规的 https 域名必须通过
  const validEndpoint = 'https://api.deepseek.com/v1';
  const validRes = validateExternalAIEndpoint(validEndpoint);
  assert.strictEqual(validRes.valid, true, `合规端点 ${validEndpoint} 应通过`);
});

// ----------------------------------------------------
// 测试 4: AES-256-GCM 敏感密钥加密与认证防篡改
// ----------------------------------------------------
runTest('AES-256-GCM 密钥加密有效且密文/AuthTag 篡改时 Fail-Closed 抛错', () => {
  const rawKey = 'sk-stage33finalr2productionsecurekey-9988776655';
  
  // 1. 正常加密
  const encrypted = encryptAISecret(rawKey);
  assert.ok(encrypted.ciphertext, '密文非空');
  assert.ok(encrypted.iv, 'IV 非空');
  assert.ok(encrypted.authTag, 'AuthTag 非空');
  assert.notStrictEqual(encrypted.ciphertext, rawKey, '密文不得等于明文');

  // 2. 正常解密
  const decrypted = decryptAISecret(encrypted.ciphertext, encrypted.iv, encrypted.authTag);
  assert.strictEqual(decrypted, rawKey, '解密明文必须与原密钥完全一致');

  // 3. 篡改密文 -> 解密失败
  const tamperedCiphertext = (encrypted.ciphertext[0] === 'a' ? 'b' : 'a') + encrypted.ciphertext.slice(1);
  assert.throws(() => {
    decryptAISecret(tamperedCiphertext, encrypted.iv, encrypted.authTag);
  }, /AI_SECRET_DECRYPTION_FAILED|Failed to decrypt|bad decrypt|unsupported state/i, '篡改密文必须导致解密抛错');

  // 4. 篡改 AuthTag -> 认证失败
  const tamperedAuthTag = (encrypted.authTag[0] === 'a' ? 'b' : 'a') + encrypted.authTag.slice(1);
  assert.throws(() => {
    decryptAISecret(encrypted.ciphertext, encrypted.iv, tamperedAuthTag);
  }, /AI_SECRET_DECRYPTION_FAILED|Failed to decrypt|bad decrypt|unsupported state|unable to authenticate/i, '篡改 AuthTag 必须导致认证抛错');
});

// ----------------------------------------------------
// 测试 5: 自由文本脱敏 - 手机号/身份证/地址/医疗就诊清洗
// ----------------------------------------------------
runTest('自由文本清洗: 手机号掩码、身份证脱敏及高危敏感医疗机构与地址抹除', () => {
  const dirtyText = '学生李四（身份证 110101199003072345），联系电话 13912345678。平时在北京市安定医院找张医生看病，家住阳光花园3栋102室。';
  const cleaned = sanitizeFreeTextForAI(dirtyText);

  assert.strictEqual(cleaned.includes('13912345678'), false, '真实手机号必须脱敏');
  assert.strictEqual(cleaned.includes('110101199003072345'), false, '真实身份证号必须脱敏');
  assert.strictEqual(cleaned.includes('102室'), false, '具体房间住址必须脱敏');
  assert.strictEqual(cleaned.includes('北京市安定医院'), false, '具体精神专科医院名称必须脱敏');
  assert.strictEqual(cleaned.includes('张医生'), false, '接诊医生姓名必须脱敏');
  assert.ok(cleaned.includes('[已脱敏手机号]'), '包含手机脱敏标记');
  assert.ok(cleaned.includes('[已脱敏身份证号]'), '包含身份证脱敏标记');
});

// ----------------------------------------------------
// 测试 6: 错误日志格式化 - 严防 API Key 泄露到日志
// ----------------------------------------------------
runTest('错误日志安全格式化: safeFormatAIErrorLog 严禁包含真实 API Key 明文', () => {
  const sensitiveKey = 'sk-super-secret-key-123456789';
  const rawError = new Error(`Request failed with status 401: Unauthorized for key ${sensitiveKey}`);
  
  const formatted = safeFormatAIErrorLog(rawError, { provider: 'deepseek', model: 'deepseek-chat' });
  const formattedStr = JSON.stringify(formatted);
  assert.strictEqual(formattedStr.includes(sensitiveKey), false, '错误日志中严禁泄露完整 API Key');
});

console.log(`\n====================================================`);
console.log(`✅ [SUCCESS] AI 出口安全与防护网关专项测试全部通过！(${passedTests}/${totalTests})`);
console.log(`====================================================\n`);
process.exit(0);

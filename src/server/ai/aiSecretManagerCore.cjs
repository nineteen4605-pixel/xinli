/**
 * src/server/ai/aiSecretManagerCore.cjs
 *
 * AES-256-GCM AI API Key Encryption and Management Core
 */

const crypto = require('crypto');

function getEncryptionKeyBuffer() {
  const rawKey = process.env.AI_CONFIG_ENCRYPTION_KEY || '';
  if (!rawKey) {
    return null;
  }
  const trimmed = rawKey.trim();
  if (trimmed.length === 64 && /^[0-9a-fA-F]+$/.test(trimmed)) {
    const buf = Buffer.from(trimmed, 'hex');
    if (buf.length === 32) return buf;
  }
  if (Buffer.byteLength(trimmed, 'utf8') === 32) {
    return Buffer.from(trimmed, 'utf8');
  }
  // Try sha256 derivation only if explicitly allowed, but user required 32-byte key
  return null;
}

function isEncryptionKeyConfigured() {
  return getEncryptionKeyBuffer() !== null;
}

function encryptAISecret(plainText, customKeyBuffer = null) {
  if (!plainText || typeof plainText !== 'string' || plainText.trim().length === 0) {
    return { ciphertext: '', iv: '', authTag: '' };
  }
  const key = customKeyBuffer || getEncryptionKeyBuffer();
  if (!key) {
    throw new Error('AI_CONFIG_ENCRYPTION_KEY_NOT_CONFIGURED: Missing valid 32-byte AI_CONFIG_ENCRYPTION_KEY in environment');
  }

  const iv = crypto.randomBytes(12); // Standard 96-bit IV for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText.trim(), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('hex'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex')
  };
}

function decryptAISecret(ciphertext, iv, authTag, customKeyBuffer = null) {
  if (!ciphertext || !iv || !authTag) {
    return '';
  }
  const key = customKeyBuffer || getEncryptionKeyBuffer();
  if (!key) {
    throw new Error('AI_CONFIG_ENCRYPTION_KEY_NOT_CONFIGURED: Missing valid 32-byte AI_CONFIG_ENCRYPTION_KEY in environment');
  }

  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'hex')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  } catch (err) {
    throw new Error(`AI_SECRET_DECRYPTION_FAILED: ${err.message}`);
  }
}

function maskApiKey(apiKey) {
  if (!apiKey || typeof apiKey !== 'string') return '';
  const trimmed = apiKey.trim();
  if (trimmed.length <= 6) {
    return '***';
  }
  if (trimmed.length <= 12) {
    return trimmed.slice(0, 2) + '***' + trimmed.slice(-2);
  }
  return trimmed.slice(0, 4) + '***' + trimmed.slice(-4);
}

module.exports = {
  getEncryptionKeyBuffer,
  isEncryptionKeyConfigured,
  encryptAISecret,
  decryptAISecret,
  maskApiKey
};

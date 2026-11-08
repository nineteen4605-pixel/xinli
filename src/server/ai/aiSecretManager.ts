import core from './aiSecretManagerCore.cjs';

export interface EncryptedSecretResult {
  ciphertext: string;
  iv: string;
  authTag: string;
}

export const getEncryptionKeyBuffer = core.getEncryptionKeyBuffer as () => Buffer | null;
export const isEncryptionKeyConfigured = core.isEncryptionKeyConfigured as () => boolean;
export const encryptAISecret = core.encryptAISecret as (plainText: string, customKey?: Buffer | null) => EncryptedSecretResult;
export const decryptAISecret = core.decryptAISecret as (ciphertext: string, iv: string, authTag: string, customKey?: Buffer | null) => string;
export const maskApiKey = core.maskApiKey as (apiKey?: string | null) => string;

export default {
  getEncryptionKeyBuffer,
  isEncryptionKeyConfigured,
  encryptAISecret,
  decryptAISecret,
  maskApiKey
};

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  validatePfxCertificate,
} from '../../api/_utils/certVault';

describe('Cofre Multi-Tenant de Certificados A1 (AES-256-GCM)', () => {
  const originalKey = process.env.CERT_VAULT_MASTER_KEY;

  beforeEach(() => {
    process.env.CERT_VAULT_MASTER_KEY = 'chave-mestra-de-teste-gestao360-256-bits-segura';
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.CERT_VAULT_MASTER_KEY;
    } else {
      process.env.CERT_VAULT_MASTER_KEY = originalKey;
    }
  });

  it('criptografa e descriptografa segredos com AES-256-GCM usando IV único por operação', () => {
    const plain = 'MinhaSenhaSuperSecretaA1#2026';
    const enc1 = encryptSecret(plain);
    const enc2 = encryptSecret(plain);

    expect(enc1.ciphertext).not.toBe(plain);
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(enc1.ciphertext).not.toBe(enc2.ciphertext);
    expect(decryptSecret(enc1)).toBe(plain);
    expect(decryptSecret(enc2)).toBe(plain);
  });

  it('rejeita ciphertext adulterado (integridade GCM authTag)', () => {
    const enc = encryptSecret('segredo-prefeitura-torixoreu');
    const tampered = {
      ...enc,
      ciphertext: Buffer.from('conteudo-adulterado').toString('base64'),
    };
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it('rejeita arquivo .pfx inválido ou corrompido antes de salvar no cofre', () => {
    expect(validatePfxCertificate(Buffer.from('curto'), '1234').valid).toBe(false);
    const fakeLarge = Buffer.alloc(1024, 0x41);
    const res = validatePfxCertificate(fakeLarge, '1234');
    expect(res.valid).toBe(false);
    expect(res.error).toBeTruthy();
  });
});

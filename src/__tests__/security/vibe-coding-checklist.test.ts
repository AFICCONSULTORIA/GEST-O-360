import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isBlockedUploadFile, sanitizeMimeType } from '../../../api/_utils/driveUploadHandlers';

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Checklist de Segurança (Vibe Coding — 6 Blocos)', () => {
  describe('Bloco 1 & 2 — Controle de Acesso, Cross-Tenant e Rate Limit', () => {
    it('provision-staff-account exige papel de gestor e bloqueia Account Takeover cross-tenant / Super Admin', () => {
      const src = readRepoFile('api/education/provision-staff-account.ts');
      expect(src).toContain('canProvisionStaff(adminProfile.role)');
      expect(src).toContain('isSuperAdminRole(existingAdminTarget.role)');
      expect(src).toContain('targetInst !== institutionId');
      expect(src).toContain('existingInst !== institutionId');
      expect(src).toContain('checkRateLimitAsync');
      expect(src).toContain('resolveAllowedOrigin');
    });

    it('nenhum endpoint chama check_public_rpc_rate_limit com parâmetros quebrados (p_action / p_identifier)', () => {
      const filesToCheck = [
        'api/education/student-auth.ts',
        'api/education/family-portal.ts',
        'api/support/special-action.ts',
      ];
      for (const rel of filesToCheck) {
        const src = readRepoFile(rel);
        expect(src, `${rel} não deve usar p_action`).not.toContain('p_action');
        expect(src, `${rel} não deve usar p_identifier`).not.toContain('p_identifier');
        expect(src, `${rel} deve usar checkRateLimitAsync`).toContain('checkRateLimitAsync');
        expect(src, `${rel} deve usar resolveAllowedOrigin`).toContain('resolveAllowedOrigin');
      }
    });

    it('verify-certificate aplica rate limit por IP e CORS allowlist', () => {
      const src = readRepoFile('api/verify-certificate.ts');
      expect(src).toContain('checkRateLimitAsync');
      expect(src).toContain('resolveAllowedOrigin');
    });

    it('admin-reset-password e support/special-action revogam sessões ativas ao redefinir senha', () => {
      const adminReset = readRepoFile('api/admin-reset-password.ts');
      const specialAction = readRepoFile('api/support/special-action.ts');
      expect(adminReset).toContain('/logout');
      expect(specialAction).toContain('/logout');
      expect(specialAction).toContain('must_change_password: true');
    });
  });

  describe('Bloco 5 — Uploads Seguros, Anti-XSS e Prompt Injection', () => {
    it('bloqueia extensões e MIME types executáveis/ativos (HTML, SVG, JS, PHP, EXE, SH)', () => {
      expect(isBlockedUploadFile('relatorio.html', 'text/html')).toBe(true);
      expect(isBlockedUploadFile('icone.svg', 'image/svg+xml')).toBe(true);
      expect(isBlockedUploadFile('payload.php', 'application/octet-stream')).toBe(true);
      expect(isBlockedUploadFile('foto.png', 'text/html')).toBe(true);
      expect(isBlockedUploadFile('script.js', 'application/javascript')).toBe(true);
      expect(isBlockedUploadFile('instalador.exe', 'application/octet-stream')).toBe(true);
      expect(isBlockedUploadFile('ataque.bat', 'text/plain')).toBe(true);
      expect(isBlockedUploadFile('shell.sh', 'text/plain')).toBe(true);

      expect(isBlockedUploadFile('decreto.pdf', 'application/pdf')).toBe(false);
      expect(isBlockedUploadFile('foto.png', 'image/png')).toBe(false);
      expect(isBlockedUploadFile('planilha.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')).toBe(false);
      expect(isBlockedUploadFile('oficio.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe(false);
    });

    it('sanitiza MIME types contra injeção CRLF/cabeçalho', () => {
      expect(sanitizeMimeType('application/pdf\r\nX-Injected: 1')).toBe('application/octet-stream');
      expect(sanitizeMimeType('  IMAGE/PNG  ')).toBe('image/png');
      expect(sanitizeMimeType('invalid mime')).toBe('application/octet-stream');
    });

    it('api/drive/files.ts restringe inline a allowlist segura e força nosniff', () => {
      const src = readRepoFile('api/drive/files.ts');
      expect(src).toContain('isSafeInlineMime');
      expect(src).toContain("res.setHeader('X-Content-Type-Options', 'nosniff')");
      expect(src).toContain("effectiveInline ? 'inline' : 'attachment'");
    });

    it('api/analyze-risk.ts isola entrada do usuário em fronteira anti-prompt-injection', () => {
      const src = readRepoFile('api/analyze-risk.ts');
      expect(src).toContain('cenario_nao_confiavel_do_usuario');
      expect(src).toContain('systemInstruction');
    });
  });

  describe('Bloco 6 — E-mail Institucional & Hardening de Edge Functions', () => {
    it('institutional-email-send remove wildcard *.vercel.app, valida servidor ativo e aplica rate limit', () => {
      const src = readRepoFile('supabase/functions/institutional-email-send/index.ts');
      expect(src).not.toContain(".endsWith('.vercel.app')");
      expect(src).toContain("from('admin_users')");
      expect(src).toContain('check_public_rpc_rate_limit');
      expect(src).toContain('p_bucket');
      expect(src).toContain('p_subject');
      expect(src).not.toContain('details: resendJson');
    });

    it('institutional-email-inbound usa comparação em tempo constante e não vaza erros internos', () => {
      const src = readRepoFile('supabase/functions/institutional-email-inbound/index.ts');
      expect(src).toContain('timingSafeEqualStrings(c, expectedSig)');
      expect(src).not.toContain('error: accErr.message');
      expect(src).not.toContain('error: insertErr.message');
    });
  });
});

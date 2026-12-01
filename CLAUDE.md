# CLAUDE.md — Contexto do Projeto GESTÃO 360

Este arquivo fornece o contexto arquitetural, funcional, de domínio público e de qualidade do projeto **Gestão 360** para uso no Claude (Claude Code / Claude Projects).

---

## 1. Visão Geral do Sistema
O **Gestão 360** (`gestao-360`, v0.0.18.x) é uma plataforma SaaS **GovTech multi-tenant** para gestão, controle interno, transparência e governança pública municipal brasileira.

### Marco Legal e Regras de Negócio
- **Lei nº 14.133/2021** (Nova Lei de Licitações e Contratos): publicidade, matriz de riscos, planejamento, termos aditivos.
- **LC nº 101/2000 (LRF):** limites de despesa com pessoal, endividamento, RREO e RGF.
- **Resoluções ATRICON (PNTP):** transparência ativa (receitas, despesas, repasses, diárias, quadro de pessoal, licitações).
- **LGPD (Lei nº 13.709/2018):** proteção e mascaramento de dados sensíveis (CPF, prontuários, cadastros sociais, eleitores).
- **Educação (LDB / BNCC / SAEB / TAC-MP):** frequência mínima legal, avaliação qualitativa, fila de creche e eleição democrática escolar.

---

## 2. Stack Tecnológica
- **Frontend:** React 19 (`react`, `react-dom`), TypeScript (`~5.8`), Vite 6 (`vite-plugin-pwa`), Tailwind CSS v4.
- **UI & Animações:** `lucide-react` (ícones), `motion` (Framer Motion), `recharts` (gráficos).
- **Backend / Banco / Auth:** Supabase (`@supabase/supabase-js` — PostgreSQL, RLS por tenant `institution_id`, RPCs, Realtime) + Vercel Serverless Functions (`api/`).
- **IA:** Google Gemini API (`@google/genai`).
- **Documentos & Planilhas:** `exceljs`, `jspdf`, `html2canvas`, `pdf-lib`, `pdfjs-dist`, `qrcode`, `file-saver`, `dompurify`.
- **Testes:** Vitest (`vitest run`).

---

## 3. Estrutura Principal do Repositório
- `src/modules/` — Módulos de domínio do sistema:
  - **Administração & Finanças:** `AdminFinancas`, `Administracao`, `Contracts`, `Orders`, `DocumentNumbers`, `Patrimonio`.
  - **Controle, Fiscal & Transparência:** `Controls` (auditoria de abastecimento/frotas, trava de tanque, protocolo Top-Off, semáforo antifraude, validação fiscal), `Risk`, `PNTP`, `Norms`, `Laws`.
  - **Educação (`Education`):**
    - Gestão de Alunos & Turmas (importação/exportação ExcelJS, paginação de 30 por página, persistência Supabase).
    - Emissor em Lote & Banco de Certificados (PDF Frente e Verso com QR Code de validação).
    - Eleição Direta Escolar — Gestão 2027/2028 (`EducationVotingAdmin.tsx`, `PublicVotingPortal.tsx`, `votingService.ts`), com consulta de CPF em eleitores/alunos/funcionários (`lookup_voting_voter_by_cpf`), **Boletim Oficial da Urna** (`VotingBulletinModal.tsx` + `votingBulletinPrint.ts`) e **Boletim Oficial de Auditoria** (`VotingAuditBulletinModal.tsx` + `votingAuditPrint.ts`).
    - Matrículas, Boletim Escolar, Diário de Classe, Busca Ativa e Conselhos.
  - **Saúde & Social:** `Saude` (PEP SOAP, fila SUS, farmácia RENAME/FEFO, sigilo médico LGPD), `AssistenciaSocial`, `MeioAmbiente`, `ServicosPublicos`.
  - **Atendimento & Comunicação:** `Ouvidoria`, `Protocol`, `PublicForms`, `Noticias`, `DiarioOficial`, `SiteInstitucional`, `CommunicationCenter`, `EmailInstitucional`.
  - **Arquivos & Governança:** `DriveFiles` (integração Google Drive + pastas virtuais), `Certificates`, `Templates`, `Camara`, `Reports`, `Calendar`, `Support`, `Settings`, `SaaSControlCenter` (superadmin multi-tenant).
- `src/components/AIAssistant/` — Copilot do Servidor Público em linguagem natural com ações executáveis.
- `src/lib/` — Clientes Supabase (`supabase.ts`), APIs tipadas (`src/lib/api/`), logger (`logger.ts`), máscaras e utilitários.
- `api/` — Endpoints serverless Node/Vercel (`analyze-risk.ts`, `chat-assistant.ts`, `extract-pdf.ts`, `validate-nota.ts`, `admin-reset-password.ts`, `health.ts`, `drive/`).
- `supabase/migrations/` — Migrações SQL, políticas RLS multi-tenant e funções RPC.
- `src/__tests__/` — Suítes de segurança, RLS e saúde de código (`code-health.test.ts`).

---

## 4. Regras Obrigatórias de Qualidade, Segurança e Catracas (Ratchets)
O repositório possui testes automatizados de qualidade em `src/__tests__/quality/code-health.test.ts` e segurança em `src/__tests__/security/`. **Qualquer alteração deve respeitar:**

1. **Tipagem Estrita:** Não introduzir `any` explícito (catraca `explicit-any`), `@ts-ignore` ou `@ts-nocheck`.
2. **Tratamento de Erros:** Proibido bloco `catch` vazio e `.catch(() => {})` que engole erros silenciosamente.
3. **Tamanho de Arquivos:**
   - **Nenhum arquivo novo** pode ultrapassar **800 linhas** (`medium-files-over-800`).
   - **Arquivos existentes acima de 1.500 linhas** (`large-files`) só podem diminuir de tamanho — ao alterar telas grandes (ex.: `EducationVotingAdmin.tsx`, `EducationCertificatesManager.tsx`), extraia subcomponentes ou helpers em arquivos separados.
4. **Baselines e Testes:** Nunca editar manualmente `src/__tests__/baselines/*.json` nem enfraquecer asserções de teste.
5. **Segurança & LGPD:**
   - Nunca referenciar `service_role` no frontend (`src/`) nem expor segredos em variáveis `VITE_*`.
   - Nunca retornar `error.message` ou stack cru ao cliente nos endpoints `api/*`.
   - Todo uso de `dangerouslySetInnerHTML` deve passar por sanitizador (`DOMPurify`).
   - Em novas políticas RLS no Supabase, isolar por `institution_id` (considerando `is_super_admin()` quando aplicável) e usar `(SELECT auth.uid())` (padrão InitPlan) para performance.
6. **Higiene:** Não deixar `console.log` em código de produção (usar `logger` quando necessário) nem duplicar componentes com sufixos `-copy`, `-old`, `-backup`, `.bak`.

---

## 5. Comandos Úteis
- **Desenvolvimento:** `npm run dev`
- **Checagem de tipos:** `npx tsc --noEmit`
- **Testes (qualidade, segurança e regras):** `npm test`
- **Build de produção (sem alterar versão):** `npx vite build`
- **Build completo (com bump de versão):** `npm run build`

---

## 6. Preferências de Trabalho
- Responder sempre em **português (PT-BR)**, de forma objetiva e clara.
- Manter comentários e docstrings existentes que não façam parte da alteração.
- Sempre validar após alterações com `npx tsc --noEmit`, `npm test` e `npx vite build`.

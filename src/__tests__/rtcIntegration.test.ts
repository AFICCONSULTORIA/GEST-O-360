import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildRtcPayloadFromXml,
  calculateRegimeGeral,
  isRtcCalculatorConfigured,
  validateXmlOfficial,
  type RtcClientConfig,
} from '../../api/_utils/rtcCalculatorClient';
import { validateChaveNFSeNacional } from '../utils/fiscalValidatorEngine';
import { buildXmlFromExtractedData, parseFiscalPdfText } from '../utils/pdfFiscalReader';
import { parseAndValidateFiscalXml } from '../services/notaFiscalValidatorService';

const SAMPLE_NFE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc>
  <NFe>
    <infNFe>
      <ide>
        <nNF>12345</nNF>
        <dhEmi>2026-04-10T10:15:00-03:00</dhEmi>
        <cMunFG>5103403</cMunFG>
      </ide>
      <dest>
        <xNome>PREFEITURA MUNICIPAL DE CUIABA</xNome>
        <enderDest>
          <cMun>5103403</cMun>
          <UF>MT</UF>
        </enderDest>
      </dest>
      <det nItem="1">
        <prod>
          <xProd>MEDICAMENTO PARACETAMOL 500MG</xProd>
          <NCM>30049099</NCM>
          <uCom>CX</uCom>
          <qCom>10.0000</qCom>
          <vProd>1500.00</vProd>
        </prod>
        <imposto>
          <IBSCBS>
            <CST>200</CST>
            <cClassTrib>200030</cClassTrib>
            <vBC>1500.00</vBC>
          </IBSCBS>
        </imposto>
      </det>
    </infNFe>
  </NFe>
  <protNFe><infProt><chNFe>51260412345678000199550010000123451000123456</chNFe></infProt></protNFe>
</nfeProc>`;

const SAMPLE_NFSE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<NFSe>
  <infNFSe>
    <nNFSe>987</nNFSe>
    <dhEmi>2026-05-01T14:00:00-03:00</dhEmi>
    <cLocIncid>5103403</cLocIncid>
    <toma><xNome>PREFEITURA MUNICIPAL</xNome><UF>MT</UF></toma>
    <valores>
      <vServ>4200.50</vServ>
    </valores>
    <IBSCBS>
      <CST>000</CST>
      <cClassTrib>000001</cClassTrib>
      <vBC>4200.50</vBC>
    </IBSCBS>
  </infNFSe>
</NFSe>`;

const TEST_CONFIG: RtcClientConfig = {
  baseUrl: 'http://localhost:8080',
  timeoutMs: 3000,
  engineVersion: '1.0.0-rfb',
  engineHash: 'sha256:abc123',
};

describe('Integração Calculadora RTC (Receita Federal)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('constrói payload oficial de regime-geral a partir de XML NF-e 55', () => {
    const payload = buildRtcPayloadFromXml(SAMPLE_NFE_XML);
    expect(payload).not.toBeNull();
    expect(payload?.municipio).toBe(5103403);
    expect(payload?.uf).toBe('MT');
    expect(payload?.itens).toHaveLength(1);
    expect(payload?.itens[0]).toMatchObject({
      numero: 1,
      ncm: '30049099',
      cst: '200',
      cClassTrib: '200030',
      baseCalculo: 1500,
      quantidade: 10,
      unidade: 'CX',
    });
  });

  it('constrói payload oficial de regime-geral a partir de XML NFS-e Padrão Nacional', () => {
    const payload = buildRtcPayloadFromXml(SAMPLE_NFSE_XML);
    expect(payload).not.toBeNull();
    expect(payload?.municipio).toBe(5103403);
    expect(payload?.uf).toBe('MT');
    expect(payload?.itens).toHaveLength(1);
    expect(payload?.itens[0]).toMatchObject({
      numero: 1,
      cst: '000',
      cClassTrib: '000001',
      baseCalculo: 4200.5,
    });
  });

  it('retorna null quando o XML não possui código de município IBGE de 7 dígitos', () => {
    expect(buildRtcPayloadFromXml('<NFe><infNFe><det><prod><vProd>100</vProd></prod></det></infNFe></NFe>')).toBeNull();
  });

  it('identifica corretamente se a URL da calculadora está configurada', () => {
    expect(isRtcCalculatorConfigured({ baseUrl: '', timeoutMs: 3000 })).toBe(false);
    expect(isRtcCalculatorConfigured(TEST_CONFIG)).toBe(true);
  });

  it('envia cálculo para /observabilidade/regime-geral e retorna versão/hash', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          versao: '1.2.0',
          hashMotor: 'sha256:official',
          total: { vIBSUF: 1.5, vIBSMun: 0, vCBS: 13.5 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const payload = buildRtcPayloadFromXml(SAMPLE_NFE_XML)!;
    const result = await calculateRegimeGeral(payload, { config: TEST_CONFIG });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8080/api/calculadora/observabilidade/regime-geral',
      expect.objectContaining({ method: 'POST' })
    );
    expect(result.ok).toBe(true);
    expect(result.engineVersion).toBe('1.2.0');
    expect(result.engineHash).toBe('sha256:official');
    expect(result.data?.total?.vCBS).toBe(13.5);
  });

  it('interpreta erros 422 do validador XSD oficial (/xml/validate)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          erros: [{ linha: 14, coluna: 8, mensagem: 'Tag cClassTrib inválida para o CST informado' }],
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await validateXmlOfficial(SAMPLE_NFE_XML, 'nfe', 'nota', TEST_CONFIG);
    expect(res.ok).toBe(true);
    expect(res.data?.valid).toBe(false);
    expect(res.data?.errors).toEqual([
      { line: 14, column: 8, message: 'Tag cClassTrib inválida para o CST informado' },
    ]);
  });

  it('faz fallback seguro quando o container RTC está indisponível', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const payload = buildRtcPayloadFromXml(SAMPLE_NFE_XML)!;
    const res = await calculateRegimeGeral(payload, { config: TEST_CONFIG });

    expect(res.ok).toBe(false);
    expect(res.error).toContain('ECONNREFUSED');
  });

  it('decodifica corretamente todos os campos oficiais da chave de 50 posições da NFS-e Padrão Nacional', () => {
    // 5103403 (cMun) + 2 (Sefin Nacional) + 2 (CNPJ) + 12345678000190 (CNPJ) + 0000000001024 (nNFSe) + 2612 (AAMM) + 123456789 (cCodigo) + 0 (DV)
    const chave = 'NFS51034032212345678000190000000000102426121234567890';
    const decoded = validateChaveNFSeNacional(chave);

    expect(decoded.valid).toBe(true);
    expect(decoded.cMun).toBe('5103403');
    expect(decoded.ambGer).toBe('2');
    expect(decoded.ambGerNome).toContain('Sefin Nacional');
    expect(decoded.tipoInscricaoNome).toBe('CNPJ');
    expect(decoded.inscFormatada).toBe('12.345.678/0001-90');
    expect(decoded.nNFSe).toBe('1024');
    expect(decoded.competencia).toBe('12/2026');
    expect(decoded.dv).toBe('0');
  });

  it('extrai fielmente todos os campos de um DANFSe v2.0 real (CLINGAC -> MUNICIPIO DE TORIXOREU) e valida fechamento + retenção ISS', () => {
    const sampleDanfseText = `
DANFSe v2.0 Documento Auxiliar da NFS-e
Município: BARRA DO GARCAS - MT
CHAVE DE ACESSO DA NFS-e
51018031246098585000125000000000032526120065540712
NÚMERO DA NFS-e COMPETÊNCIA DA NFS-e DATA E HORA DA EMISSÃO DA NFS-e
325 04/12/2026 04/12/2026 13:31:07
PRESTADOR / FORNECEDOR CNPJ / CPF / NIF 46.098.585/0001-25
Nome / Nome Empresarial
CLINGAC SERVICOS MEDICOS LTDA
TOMADOR / ADQUIRENTE CNPJ / CPF / NIF 03.503.646/0001-80
Nome / Nome Empresarial
MUNICIPIO DE TORIXOREU
SERVIÇO PRESTADO
Descrição do Serviço
SERVICO DE PLANTAO MEDICO CLINICO GERAL REFERENTE AO 1o TERMO ADITIVO
TRIBUTAÇÃO MUNICIPAL (ISSQN)
BC ISSQN R$ 2.400,00 Alíquota Aplicada 3,00 % Retenção do ISSQN Não Retido ISSQN Apurado R$ 72,00
TRIBUTAÇÃO FEDERAL (EXCETO CBS)
IRRF R$ 28,80
TRIBUTAÇÃO IBS / CBS
CST / cClassTrib 200 / 200029 Indicador de Operação / Código IBGE Incidência 030102 / 5108204 / TORIXOREU / MT
Exclusões e Reduções da Base de Cálculo R$ 72,00 Base de Cálculo Após Exclusões e Reduções R$ 2.328,00
Alíq. Efetiva Municipal - IBS 0,00 % Valor Apurado Municipal - IBS R$ 0,00 Alíq. Efetiva Estadual - IBS 0,04 % Valor Apurado Estadual - IBS R$ 0,93
Alíquota - CBS 0,90 % Alíquota Efetiva - CBS 0,36 % Valor Total Apurado - CBS R$ 8,38
VALOR TOTAL DA NFS-e
VALOR DA OPERAÇÃO / SERVIÇO R$ 2.400,00
Total das Retenções (ISSQN / Federais) R$ 28,80
VALOR LÍQUIDO DA NFS-e R$ 2.371,20
Total do IBS/CBS R$ 9,31
VALOR LÍQUIDO DA NFS-e + IBS/CBS R$ 2.371,20
`;

    const parsed = parseFiscalPdfText(sampleDanfseText);
    expect(parsed).not.toBeNull();
    expect(parsed?.docType).toBe('NFSE_NACIONAL');
    expect(parsed?.nNF).toBe('325');
    expect(parsed?.chNFSe).toBe('51018031246098585000125000000000032526120065540712');
    expect(parsed?.emitter?.nome).toBe('CLINGAC SERVICOS MEDICOS LTDA');
    expect(parsed?.emitter?.cnpj).toBe('46.098.585/0001-25');
    expect(parsed?.recipient?.nome).toBe('MUNICIPIO DE TORIXOREU');
    expect(parsed?.cst).toBe('200');
    expect(parsed?.cClassTrib).toBe('200029');
    expect(parsed?.issRetido).toBe(false);
    expect(parsed?.totals?.vServ).toBe(2400);
    expect(parsed?.totals?.vBCReforma).toBe(2328);
    expect(parsed?.totals?.vIBSUF).toBe(0.93);
    expect(parsed?.totals?.vCBS).toBe(8.38);
    expect(parsed?.totals?.vRetFederais).toBe(28.8);
    expect(parsed?.totals?.vLiq).toBe(2371.2);

    // Validação do XML gerado: não deve acusar erro falso de fechamento líquido nem de cClassTrib,
    // mas deve gerar o aviso correto de ISSQN Não Retido para Órgão Público (Município de Torixoréu)
    const xml = buildXmlFromExtractedData(parsed!);
    const analysis = parseAndValidateFiscalXml(xml);
    expect(analysis.resumo.numero).toBe('325');
    expect(analysis.problemas.filter((p) => p.gravidade === 'erro')).toHaveLength(0);
    expect(analysis.problemas.some((p) => p.problema.includes('ISSQN'))).toBe(true);
  });

  it('extrai colunas multi-coluna do DANFSe v2.0 usando coordenadas espaciais 2D (X/Y)', () => {
    const tokens = [
      { page: 1, x: 20, y: 700, str: 'DANFSe v2.0' },
      { page: 1, x: 20, y: 660, str: '51018031246098585000125000000000032526120065540712' },
      { page: 1, x: 20, y: 630, str: 'NÚMERO DA NFS-e' },
      { page: 1, x: 20, y: 618, str: '325' },
      { page: 1, x: 20, y: 550, str: 'Nome / Nome Empresarial' },
      { page: 1, x: 20, y: 538, str: 'CLINGAC SERVICOS MEDICOS LTDA' },
      { page: 1, x: 20, y: 490, str: 'Nome / Nome Empresarial' },
      { page: 1, x: 20, y: 478, str: 'MUNICIPIO DE TORIXOREU' },
      // Linha de rótulos multi-coluna ISSQN
      { page: 1, x: 20, y: 400, str: 'BC ISSQN' },
      { page: 1, x: 160, y: 400, str: 'Alíquota Aplicada' },
      { page: 1, x: 300, y: 400, str: 'Retenção do ISSQN' },
      { page: 1, x: 440, y: 400, str: 'ISSQN Apurado' },
      // Linha de valores imediatamente abaixo
      { page: 1, x: 20, y: 388, str: 'R$ 2.400,00' },
      { page: 1, x: 160, y: 388, str: '3,00 %' },
      { page: 1, x: 300, y: 388, str: 'Não Retido' },
      { page: 1, x: 440, y: 388, str: 'R$ 72,00' },
      // Linha IBS/CBS multi-coluna
      { page: 1, x: 160, y: 340, str: 'CST / cClassTrib' },
      { page: 1, x: 160, y: 328, str: '200 / 200029' },
      { page: 1, x: 160, y: 300, str: 'Base de Cálculo Após Exclusões e Reduções' },
      { page: 1, x: 160, y: 288, str: 'R$ 2.328,00' },
      { page: 1, x: 440, y: 260, str: 'Valor Apurado Estadual - IBS' },
      { page: 1, x: 440, y: 248, str: 'R$ 0,93' },
      { page: 1, x: 440, y: 220, str: 'Valor Total Apurado - CBS' },
      { page: 1, x: 440, y: 208, str: 'R$ 8,38' },
      // Linha Totais multi-coluna
      { page: 1, x: 160, y: 180, str: 'VALOR DA OPERAÇÃO / SERVIÇO' },
      { page: 1, x: 160, y: 168, str: 'R$ 2.400,00' },
      { page: 1, x: 20, y: 140, str: 'Total das Retenções (ISSQN / Federais)' },
      { page: 1, x: 160, y: 140, str: 'VALOR LÍQUIDO DA NFS-e' },
      { page: 1, x: 20, y: 128, str: 'R$ 28,80' },
      { page: 1, x: 160, y: 128, str: 'R$ 2.371,20' },
    ];
    const rawText = tokens.map((t) => t.str).join('\n');
    const parsed = parseFiscalPdfText(rawText, tokens);

    expect(parsed?.nNF).toBe('325');
    expect(parsed?.emitter?.nome).toBe('CLINGAC SERVICOS MEDICOS LTDA');
    expect(parsed?.recipient?.nome).toBe('MUNICIPIO DE TORIXOREU');
    expect(parsed?.cst).toBe('200');
    expect(parsed?.cClassTrib).toBe('200029');
    expect(parsed?.totals?.vServ).toBe(2400);
    expect(parsed?.totals?.vBCReforma).toBe(2328);
    expect(parsed?.totals?.vIBSUF).toBe(0.93);
    expect(parsed?.totals?.vCBS).toBe(8.38);
    expect(parsed?.totals?.vRetFederais).toBe(28.8);
    expect(parsed?.totals?.vLiq).toBe(2371.2);
  });
});

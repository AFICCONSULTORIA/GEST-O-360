import { describe, expect, it } from 'vitest';
import {
  buildOfficialDpsId,
  buildOfficialDpsXml,
  compressDpsToGzipBase64,
} from '../../api/_utils/nfseDpsSigner';
import zlib from 'node:zlib';

describe('Emissor Oficial NFS-e Nacional — Gerador de DPS v1.00', () => {
  it('gera o Id oficial da DPS com exatamente 45 caracteres (DPS + 42 dígitos)', () => {
    const id = buildOfficialDpsId({
      cLocEmi: '5101803',
      prestadorCpfCnpj: '46.098.585/0001-25',
      serie: '1',
      nDPS: 325,
    });

    expect(id).toHaveLength(45);
    expect(id).toBe('DPS510180324609858500012500001000000000000325');
  });

  it('monta XML DPS v1.00 conforme leiaute Sefin Nacional e compacta em GZip Base64', () => {
    const { dpsId, xml } = buildOfficialDpsXml({
      ambiente: 'homologacao',
      serie: '1',
      nDPS: 10,
      dataCompetencia: '2026-12-16',
      cLocEmi: '5108204',
      prestadorCpfCnpj: '46.098.585/0001-25',
      tomadorCpfCnpj: '03.503.646/0001-80',
      tomadorNome: 'MUNICIPIO DE TORIXOREU',
      cTribNac: '04.01.01',
      cNBS: '1.2301.22.00',
      xDescServ: 'Serviço de plantão médico clínico geral',
      valorServico: 2400,
      aliquotaIss: 3,
      issRetido: true,
      valorIrrf: 28.8,
    });

    expect(dpsId).toHaveLength(45);
    expect(xml).toContain('xmlns="http://www.sped.fazenda.gov.br/nfse"');
    expect(xml).toContain('<tpAmb>2</tpAmb>');
    expect(xml).toContain('<cTribNac>040101</cTribNac>');
    expect(xml).toContain('<cNBS>123012200</cNBS>');
    expect(xml).toContain('<tpRetISSQN>2</tpRetISSQN>');
    expect(xml).toContain('<vRetIRRF>28.80</vRetIRRF>');
    expect(xml).toContain('<vServ>2400.00</vServ>');

    const gzipB64 = compressDpsToGzipBase64(xml);
    const unzipped = zlib.gunzipSync(Buffer.from(gzipB64, 'base64')).toString('utf8');
    expect(unzipped).toBe(xml);
  });
});

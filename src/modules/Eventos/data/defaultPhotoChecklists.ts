import type { EventPhotoChecklistPhase } from '../types';

export interface DefaultChecklistTemplateItem {
  phase: EventPhotoChecklistPhase;
  item_key: string;
  label: string;
  display_order: number;
}

export const PHOTO_CHECKLIST_PHASES: {
  id: EventPhotoChecklistPhase;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'materiais',
    title: 'Materiais',
    subtitle: 'Equipamentos, insumos de impressão e acabamento',
  },
  {
    id: 'antes',
    title: 'Antes do evento',
    subtitle: 'Preparação técnica, testes e alinhamento da equipe',
  },
  {
    id: 'durante',
    title: 'Durante o evento',
    subtitle: 'Captura, organização dos lotes, impressão e entrega',
  },
  {
    id: 'depois',
    title: 'Depois do evento',
    subtitle: 'Encerramento, limpeza das fotos locais e balanço final',
  },
];

export const DEFAULT_EVENT_PHOTO_CHECKLIST: DefaultChecklistTemplateItem[] = [
  // Materiais
  {
    phase: 'materiais',
    item_key: 'mat_camera_celular',
    label: 'Câmera ou celular com bateria 100%, carregador e espaço livre',
    display_order: 1,
  },
  {
    phase: 'materiais',
    item_key: 'mat_notebook_carregador',
    label: 'Notebook com carregador e cabo/leitor de cartão para transferir fotos',
    display_order: 2,
  },
  {
    phase: 'materiais',
    item_key: 'mat_impressora_tinta',
    label: 'Impressora colorida testada e níveis de tinta cheios (com refil reserva)',
    display_order: 3,
  },
  {
    phase: 'materiais',
    item_key: 'mat_papel_fotografico',
    label: 'Papel fotográfico A4 (quantidade calculada + 10% de sobra)',
    display_order: 4,
  },
  {
    phase: 'materiais',
    item_key: 'mat_guilhotina_tesoura',
    label: 'Guilhotina, régua e tesoura para corte preciso nas marcas da folha',
    display_order: 5,
  },
  {
    phase: 'materiais',
    item_key: 'mat_extensao_energia',
    label: 'Extensão elétrica, filtro de linha e mesa de apoio para impressão',
    display_order: 6,
  },
  {
    phase: 'materiais',
    item_key: 'mat_saquinhos_envelopes',
    label: 'Saquinhos plásticos, envelopes ou ímãs para proteger e entregar as fotos',
    display_order: 7,
  },

  // Antes do evento
  {
    phase: 'antes',
    item_key: 'ant_moldura_aprovada',
    label: 'Moldura PNG transparente (700 × 930) enviada e conferida na prévia',
    display_order: 1,
  },
  {
    phase: 'antes',
    item_key: 'ant_teste_impressao',
    label: 'Folha teste impressa em A4 (sem margem) e conferida medida 70 × 93 mm',
    display_order: 2,
  },
  {
    phase: 'antes',
    item_key: 'ant_tela_aberta_offline',
    label: 'Tela "Montar e imprimir" aberta no notebook antes do evento (uso offline)',
    display_order: 3,
  },
  {
    phase: 'antes',
    item_key: 'ant_cenario_iluminacao',
    label: 'Cenário e iluminação verificados no local das fotos (evitar contraluz)',
    display_order: 4,
  },
  {
    phase: 'antes',
    item_key: 'ant_equipe_alinhada',
    label: 'Responsáveis por fotografia, impressão e entrega confirmados e alinhados',
    display_order: 5,
  },

  // Durante o evento
  {
    phase: 'durante',
    item_key: 'dur_lotes_8_fotos',
    label: 'Organizar fotos em lotes múltiplos de 8 para aproveitar toda a folha A4',
    display_order: 1,
  },
  {
    phase: 'durante',
    item_key: 'dur_conferir_enquadramento',
    label: 'Conferir enquadramento dos rostos dentro da moldura antes de imprimir',
    display_order: 2,
  },
  {
    phase: 'durante',
    item_key: 'dur_qualidade_tinta',
    label: 'Monitorar qualidade da impressão, secagem da tinta e reposição de papel',
    display_order: 3,
  },
  {
    phase: 'durante',
    item_key: 'dur_corte_entrega',
    label: 'Recortar nas marcas de corte e entregar organizadamente às famílias/turmas',
    display_order: 4,
  },

  // Depois do evento
  {
    phase: 'depois',
    item_key: 'dep_registrar_resultado',
    label: 'Registrar fotos entregues, folhas usadas, custo total e aprendizados',
    display_order: 1,
  },
  {
    phase: 'depois',
    item_key: 'dep_limpar_lote_lgpd',
    label: 'Limpar lote local no navegador e remover cópias temporárias de fotos de crianças (LGPD)',
    display_order: 2,
  },
  {
    phase: 'depois',
    item_key: 'dep_guardar_equipamentos',
    label: 'Recolher impressora, cabos, guilhotina e sobra de papel fotográfico',
    display_order: 3,
  },
];

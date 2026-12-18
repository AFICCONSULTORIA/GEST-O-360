export type View = 'home' | 'mayor' | 'controls' | 'accounting_changes' | 'fleet_fuel' | 'calendar' | 'norms' | 'risk' | 'pntp' | 'protocol' | 'contracts' | 'education' | 'orders' | 'doc_numbers' | 'reports' | 'certificates' | 'laws' | 'diario_oficial' | 'obras' | 'admin_financas' | 'administracao' | 'financas' | 'saude' | 'consultorio_medico' | 'servicos_publicos' | 'meio_ambiente' | 'tributos' | 'agricultura' | 'assistencia_social' | 'esporte' | 'planejamento' | 'settings' | 'patrimonio' | 'templates' | 'camara' | 'support' | 'communication' | 'forms' | 'noticias' | 'eventos' | 'ouvidoria' | 'notafiscal' | 'course_certificates' | 'institutional_site' | 'institutional_email' | 'drive_files' | 'recreacao';

export type LawType = 
  | 'Lei Orgânica' 
  | 'Lei Complementar' 
  | 'Lei Ordinária' 
  | 'Decreto' 
  | 'Portaria' 
  | 'Resolução' 
  | 'Emenda à LOM' 
  | 'Outros';

export type LawStatus = 
  | 'Em Vigor' 
  | 'Revogada' 
  | 'Alterada' 
  | 'Regulamentada' 
  | 'Em Tramitação';

export type LawCategory = 
  | 'Administração Geral' 
  | 'Finanças e Tributos' 
  | 'Saúde' 
  | 'Educação' 
  | 'Meio Ambiente' 
  | 'Viação e Obras' 
  | 'Servidores e RH' 
  | 'Assistência Social' 
  | 'Urbanismo e Patrimônio' 
  | 'Geral';

export type LawOriginPower = 'executivo' | 'legislativo' | 'conjunto';

export interface MunicipalLaw {
  id: string;
  number: string;
  title: string;
  type: LawType;
  category: LawCategory;
  ementa: string;
  full_text?: string;
  compiled_text?: string;
  is_compiled?: boolean;
  publication_date: string;
  status: LawStatus;
  author?: string;
  origin_power?: LawOriginPower;
  materia_id?: string;             // Vínculo com a matéria legislativa da Câmara
  materia_numero?: string;         // Ex: "PL 014/2023"
  parent_law_id?: string;          // Vínculo se este ato regulamenta uma Lei Mãe (ex: Decreto regulamentador)
  parent_law_number?: string;      // Ex: "Lei nº 1.420/2023"
  parent_law_title?: string;
  revoked_by_id?: string;          // ID da lei que a revogou
  revoked_by_number?: string;      // Ex: "Lei nº 1.950/2025"
  file_url?: string;
  external_link?: string;
  tags?: string[];
  publish_on_site?: boolean;       // Exibe a norma na seção de Legislação do Site Institucional
  site_featured?: boolean;         // Fixa a norma em destaque no topo do Site Institucional
  institution_id?: string;
  created_at?: string;
}

export type GazetteEditionType = 'Ordinária' | 'Extraordinária';
export type GazetteEditionStatus = 'draft' | 'published';
export type GazetteActStatus = 'draft' | 'queued' | 'published';
export type GazetteActCategory =
  | 'Decreto'
  | 'Portaria'
  | 'Lei'
  | 'Licitação & Edital'
  | 'Contrato & Extrato'
  | 'Nomeação & RH'
  | 'Resolução & Instrução'
  | 'Aviso & Comunicado';

export interface OfficialGazetteEdition {
  id: string;
  institution_id?: string;
  edition_number: string;
  sequence_number: number;
  year: number;
  edition_type: GazetteEditionType;
  publication_date: string;
  title: string;
  summary?: string;
  status: GazetteEditionStatus;
  pdf_url?: string;
  verification_code: string;
  signed_by?: string;
  signed_role?: string;
  published_at?: string;
  created_by?: string;
  updated_by?: string;
  created_at?: string;
  updated_at?: string;
}

export interface OfficialGazetteAct {
  id: string;
  institution_id?: string;
  edition_id?: string | null;
  category: GazetteActCategory;
  department?: string;
  act_number: string;
  title: string;
  summary?: string;
  content: string;
  attachment_url?: string;
  status: GazetteActStatus;
  order_index?: number;
  created_by?: string;
  updated_by?: string;
  created_at?: string;
  updated_at?: string;
}


export interface SupportTicket {
  id: string;
  title: string;
  description: string;
  type: 'Bug' | 'Dúvida' | 'Sugestão';
  status: 'Aberto' | 'Em Análise' | 'Fechado' | 'Respondido';
  user_id: string;
  user_name?: string;
  institution_id?: string;
  created_at: string;
}

export interface SupportTicketMessage {
  id: string;
  ticket_id: string;
  user_id: string;
  user_name?: string;
  message: string;
  attachment_url?: string;
  is_admin: boolean;
  created_at: string;
}

export type ChatMode = 'bot' | 'waiting_human' | 'human_active' | 'closed';

export interface SaasSupportTicket {
  id: string;
  protocol?: string;
  institution_id?: string;
  institution_name?: string;
  requester_name?: string;
  requester_email?: string;
  subject?: string;
  category?: string;
  priority?: string;
  status?: string;
  description?: string;
  chat_mode?: ChatMode;
  session_id?: string;
  attendant_id?: string;
  attendant_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SaasLiveMessage {
  id: string;
  ticket_id: string;
  sender_type: 'user' | 'bot' | 'admin';
  sender_name: string;
  content: string;
  created_at?: string;
}
export interface ProtocolHistoryEntry {
  date: string;
  user: string;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  comment?: string;
}

export interface ProtocolSignature {
  user: string;
  date: string;
  hash: string;
  role?: string;
}

export interface Protocol {
  id: string;
  subject: string;
  type: string;
  from: string;
  to: string;
  status: 'Pendente' | 'Recebido' | 'Em Análise' | 'Concluído';
  date: string;
  attachment?: string;
  history?: ProtocolHistoryEntry[];
  signatures?: ProtocolSignature[];
}

export interface HistoryEntry {
  id: string;
  user: string;
  date: string;
  action: string;
  changes: string;
}

export interface CheckItem {
  id: string;
  task: string;
  status: 'pending' | 'completed' | 'urgent';
  department: string;
  deadline: string;
  notes?: string;
  history?: HistoryEntry[];
}

export type OrderType = 'obras_abrange' | 'veiculos_gtf';
export type OrderStatus = 'pendente' | 'em_cotacao' | 'concluido' | 'cancelado';

export interface OrderItem {
  id: string;
  type: OrderType;
  description: string;
  requester: string;
  projectSite?: string;
  dateRequested: string;
  quotationNumber?: string;
  winningSupplier?: string;
  status: OrderStatus;
}

export type DocType = 'Ofício' | 'Decreto' | 'Portaria' | 'Memorando';

export interface DocumentRecord {
  id: string;
  type: DocType;
  number: number;
  year: number;
  requester: string;
  subject: string;
  dateCreated: string;
  attachment?: string;
}

export interface PatrimonioTransferEntry {
  id: string;
  date: string;
  fromDepartment: string;
  toDepartment: string;
  fromLocation?: string;
  toLocation?: string;
  fromResponsible?: string;
  toResponsible?: string;
  reason?: string;
  user: string;
}

export interface PatrimonioItem {
  id: string;
  itemType: 'Geral' | 'Veículo';
  code: string;
  objectName: string;
  location: string;
  status: 'Servível' | 'Inservível' | 'Ocioso' | 'Em Manutenção' | 'Baixado';
  condition: 'Excelente' | 'Bom' | 'Ruim' | 'Muito Ruim';
  department: string;
  year: number;
  imageUrls?: string[];
  plate?: string;
  chassis?: string;
  model?: string;
  renavam?: string;
  fuelType?: string;
  color?: string;
  powerCv?: string;
  description?: string;
  createdByName?: string;
  createdAt?: string;
  acquisitionValue?: number;
  acquisitionDate?: string;
  invoiceNumber?: string;
  responsiblePerson?: string;
  transferHistory?: PatrimonioTransferEntry[];
}

export interface Evidence {
  label: string;
  type: 'URL' | 'PDF' | 'DOCX';
  link: string;
}

export interface PNTPItem {
  name: string;
  status: 'compliant' | 'partial' | 'non-compliant';
  score: number;
  weight: number;
  evidences: Evidence[];
}

export interface PNTPCategory {
  category: string;
  score: number;
  items: PNTPItem[];
}

export type CertificateTypeKey =
  | 'Trabalhista'
  | 'Federal'
  | 'Estadual'
  | 'Municipal'
  | 'FGTS'
  | 'Falência e Concordata'
  | 'CEIS/CNEP'
  | 'TCU/TCE';

export interface CertificateRecord {
  issueDate: string;
  expiryDate: string;
  fileUrl?: string;
}

export interface CompanyCertificates {
  id: string;
  companyName: string;
  cnpj: string;
  certificates: {
    Trabalhista: CertificateRecord | null;
    Federal: CertificateRecord | null;
    Estadual: CertificateRecord | null;
    Municipal: CertificateRecord | null;
    FGTS: CertificateRecord | null;
    'Falência e Concordata'?: CertificateRecord | null;
    'CEIS/CNEP'?: CertificateRecord | null;
    'TCU/TCE'?: CertificateRecord | null;
    [key: string]: CertificateRecord | null | undefined;
  };
}

export interface Institution {
  id: string;
  name: string;
  subdomain?: string;
  custom_domain?: string;
  /** Configuração do Site Institucional (fonte oficial; cert_links.__institutional_site é legado) */
  site_config?: { customDomain?: string; [key: string]: unknown } | null;
  logo_url?: string;
  theme_color?: string;
  cert_links?: any;
  state_links?: any;
  active_modules?: string[];
  contact_phone?: string;
  status?: 'ativo' | 'implantacao' | 'suspenso' | 'cancelado';
  plan_tier?: 'starter' | 'pro' | 'enterprise' | 'custom';
  cnpj?: string;
  uf?: string;
  ibge_code?: string;
  contract_start?: string;
  contract_end?: string;
  max_users?: number;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PlatformAuditLog {
  id: string;
  created_at: string;
  actor_id?: string;
  actor_email?: string;
  actor_name?: string;
  action: string;
  target_type: 'institution' | 'user' | 'module' | 'system';
  target_id?: string;
  target_name?: string;
  details?: Record<string, any>;
  ip_address?: string;
}

export interface PlatformAnnouncement {
  id: string;
  created_at: string;
  title: string;
  message: string;
  priority: 'baixa' | 'normal' | 'alta' | 'critica';
  target_institutions?: string[];
  valid_until?: string | null;
  is_active: boolean;
  created_by?: string;
  show_login_banner?: boolean;
  logo_url?: string;
  action_label?: string;
  action_url?: string;
  updated_at?: string;
}

export type ModuleMaintenanceId = View | '__all__';

export interface ModuleMaintenanceConfig {
  module_id: ModuleMaintenanceId;
  is_under_maintenance: boolean;
  title: string;
  message: string;
  estimated_return?: string | null;
  target_institutions?: string[];
  allow_super_admin_bypass: boolean;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Department {
  id: string;
  name: string;
  institution_id: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'Super Admin' | 'Admin' | 'Prefeito' | 'Visualizador' | 'Editor' | 'Professor';
  status: 'Ativo' | 'Inativo' | 'Bloqueado';
  lastLogin: string;
  permissions: View[];
  institution_id?: string;
  department_id?: string;
  subject?: string;
  classes?: string[];
}

export interface DocumentTemplate {
  id: string;
  title: string;
  description: string;
  category: string;
  format: 'Word' | 'Excel' | 'PDF' | 'PowerPoint' | 'Editor Web' | 'Outro';
  fileUrl: string;
  updatedAt?: string;
  downloads?: number;
  content?: string;
  header?: string;
  footer?: string;
}

export interface Contract {
  id: string;
  title?: string;
  contractor?: string;
  value?: number;
  startDate?: string;
  endDate?: string;
  status: 'active' | 'expiring' | 'expired' | 'risk' | 'review';
  department?: string;
  alertSent?: boolean;
  number?: string;
  object?: string;
  vendorName?: string;
  vendorCnpj?: string;
  amount?: number;
  category?: string;
  deadline?: string;
  fiscalName?: string;
  processNumber?: string;
  notes?: string;
  institution_id?: string;
}

export interface EnvironmentalReport {
  id: string;
  protocolo?: string;
  description: string;
  location: string;
  referencePoint?: string;
  isAnonymous: boolean;
  reporterName?: string;
  reporterContact?: string;
  photoUrl?: string;
  status: 'Pendente' | 'Em Análise' | 'Resolvido';
  dateReported: string;
  institution_id?: string;
}

export type FormFieldType = 
  | 'text' 
  | 'textarea' 
  | 'radio' 
  | 'checkbox' 
  | 'select' 
  | 'rating_stars' 
  | 'rating_emojis' 
  | 'scale_nps' 
  | 'date' 
  | 'time' 
  | 'cpf' 
  | 'phone' 
  | 'neighborhood' 
  | 'file_link' 
  | 'yes_no' 
  | 'section_header';

export interface FormField {
  id: string;
  type: FormFieldType;
  label: string;
  placeholder?: string;
  description?: string;
  required: boolean;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
  allowOther?: boolean;
}

export interface PublicForm {
  id: string;
  institution_id?: string;
  title: string;
  description: string;
  category: string;
  slug?: string;
  cover_theme: string; // gradient / color identifier
  cover_image_url?: string;
  status: 'published' | 'draft' | 'closed';
  is_anonymous: boolean;
  require_cpf: boolean;
  max_responses?: number;
  start_date?: string;
  end_date?: string;
  thank_you_title?: string;
  thank_you_message?: string;
  redirect_url?: string;
  questions: FormField[];
  created_by?: string;
  created_at?: string;
  updated_at?: string;
  response_count?: number;
}

export interface FormResponse {
  id: string;
  form_id: string;
  institution_id?: string;
  respondent_name?: string;
  respondent_cpf?: string;
  respondent_phone?: string;
  respondent_neighborhood?: string;
  answers: Record<string, any>;
  protocol: string;
  created_at: string;
}

export type NewsCategory = 
  | 'Obras & Infraestrutura'
  | 'Saúde'
  | 'Educação'
  | 'Projetos & Planos'
  | 'Cultura & Eventos'
  | 'Meio Ambiente'
  | 'Assistência Social'
  | 'Esporte & Lazer'
  | 'Agricultura & Rural'
  | 'Nota Oficial';

export type NewsStatus = 'published' | 'draft' | 'archived';
export type ProjectStatus = 'Planejamento' | 'Em Execução' | 'Concluído' | 'Contínuo';

export interface MunicipalNews {
  id: string;
  institution_id?: string;
  title: string;
  slug?: string;
  subtitle?: string;
  content: string;
  category: NewsCategory;
  department?: string;
  cover_image_url?: string;
  gallery_urls?: string[];
  is_featured?: boolean;
  badge?: string;
  project_status?: ProjectStatus;
  project_budget?: number;
  status: NewsStatus;
  author_name?: string;
  published_at: string;
  views_count?: number;
  created_at?: string;
  updated_at?: string;
}

export type OuvidoriaTipo = 'Sugestao' | 'Elogio' | 'Solicitacao' | 'Reclamacao' | 'Denuncia';
export type OuvidoriaPrivacidade = 'identificada' | 'sigilosa' | 'anonima';
export type OuvidoriaStatus = 'Nova' | 'Em Analise' | 'Encaminhada' | 'Prorrogada' | 'Respondida' | 'Arquivada';
export type OuvidoriaPrioridade = 'Baixa' | 'Normal' | 'Alta' | 'Urgente';

export interface OuvidoriaAnexo {
  name: string;
  size?: number | string;
  type?: string;
  url: string;
}

export interface OuvidoriaManifestacao {
  id: string;
  protocolo: string;
  codigo_acesso: string;
  tipo: OuvidoriaTipo;
  assunto: string;
  descricao: string;
  bairro?: string;
  logradouro?: string;
  ponto_referencia?: string;
  privacidade: OuvidoriaPrivacidade;
  cidadao_nome?: string;
  cidadao_cpf?: string;
  cidadao_email?: string;
  cidadao_telefone?: string;
  status: OuvidoriaStatus;
  prioridade: OuvidoriaPrioridade;
  secretaria_sugerida?: string;
  secretaria_destino?: string;
  data_manifestacao: string;
  prazo_limite: string;
  prorrogado?: boolean;
  justificativa_prorrogacao?: string;
  resposta_oficial?: string;
  respondido_por?: string;
  respondido_em?: string;
  anexos?: (string | OuvidoriaAnexo)[];
  anexos_resposta?: (string | OuvidoriaAnexo)[];
  institution_id?: string;
  created_at: string;
  updated_at?: string;
}

export interface OuvidoriaHistorico {
  id: string;
  manifestacao_id: string;
  autor_nome: string;
  autor_tipo: 'Sistema' | 'Ouvidor' | 'Secretaria' | 'Cidadao';
  acao: string;
  descricao?: string;
  visivel_ao_cidadao: boolean;
  created_at: string;
}

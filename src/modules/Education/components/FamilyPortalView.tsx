import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Bell,
  Calendar,
  AlertCircle,
  FileText,
  Printer,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MessageSquare,
  Sparkles,
  BookOpen,
  ShieldCheck,
  HeartHandshake,
  Lightbulb,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Zap,
  Compass,
  Check,
  LayoutDashboard,
  QrCode
} from 'lucide-react';
import {
  AnnouncementRecord,
  StudentReportCardData,
  ProficiencyLevel,
  getFamilyAnnouncements,
  getStudentReportCardData,
  getEnrollments,
  EnrollmentRecord,
  getFamilyAnnouncementAcks,
  acknowledgeFamilyAnnouncement
} from '../../../lib/api/education';
import {
  acknowledgeGuardianAnnouncement,
  buildRealReportCardFromPortalData,
  fetchGuardianStudentPortal
} from '../../../lib/api/familyPortal';
import { BoletimEscolarPDF } from './BoletimEscolarPDF';
import { FamilyAppQrModal } from './FamilyAppQrModal';
import { SubjectIcon } from './SubjectIcon';
import { EducationAvatar } from './EducationAvatar'; import { bestEffort } from '../../../lib/logger';

export interface FamilyPortalStudentContext {
  id: string;
  name: string;
  className?: string;
  avatar?: string;
  streak?: number;
  xp?: number;
  level?: number;
  weeklyActivity?: boolean[];
}

export interface FamilyDigitalProgressStats {
  completedLessons: number;
  totalLessons: number;
  completedTrails: number;
  quickActivitiesDone: number;
}

interface FamilyPortalViewProps {
  initialStudentId?: string;
  /** 'student' trava estritamente nos dados do aluno logado (LGPD); 'admin' permite seleção pela Secretaria */
  mode?: 'student' | 'admin';
  institutionId?: string;
  guardianSessionToken?: string;
  studentProfile?: FamilyPortalStudentContext;
  completedActivitiesStats?: FamilyDigitalProgressStats;
  onOpenTeacherChat?: () => void;
}

interface StageVisualConfig {
  emoji: string;
  title: string;
  shortTitle: string;
  saebRef: string;
  step: 1 | 2 | 3 | 4;
  summary: string;
  familyTipPrefix: string;
  chipClass: string;
  barClass: string;
  cardBorder: string;
}

const DEVELOPMENT_STAGES: Record<ProficiencyLevel, StageVisualConfig> = {
  abaixo_do_basico: {
    emoji: '🌱',
    title: 'Apoio Inicial',
    shortTitle: 'Apoio Inicial',
    saebRef: 'Abaixo do Básico',
    step: 1,
    summary: 'A criança está dando os primeiros passos nesta habilidade e conta com mediação próxima do professor.',
    familyTipPrefix: 'Acolha sem cobranças e pratique junto por 10 minutinhos:',
    chipClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70',
    barClass: 'bg-rose-400',
    cardBorder: 'border-rose-200/80 dark:border-rose-800/50'
  },
  basico: {
    emoji: '🧭',
    title: 'Em Construção',
    shortTitle: 'Em Construção',
    saebRef: 'Básico',
    step: 2,
    summary: 'Já compreende a base do conteúdo e está praticando para ganhar mais segurança no dia a dia.',
    familyTipPrefix: 'Incentive a confiança com situações simples da rotina:',
    chipClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70',
    barClass: 'bg-amber-400',
    cardBorder: 'border-amber-200/80 dark:border-amber-800/50'
  },
  adequado: {
    emoji: '⭐',
    title: 'Aprendizado Consolidado',
    shortTitle: 'Consolidado',
    saebRef: 'Adequado',
    step: 3,
    summary: 'Desenvolveu com segurança todas as habilidades esperadas para a sua etapa escolar neste período.',
    familyTipPrefix: 'Parabéns pelo percurso! Para manter a curiosidade:',
    chipClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70',
    barClass: 'bg-emerald-500',
    cardBorder: 'border-emerald-200/80 dark:border-emerald-800/50'
  },
  avancado: {
    emoji: '🚀',
    title: 'Autonomia & Destaque',
    shortTitle: 'Autonomia',
    saebRef: 'Avançado',
    step: 4,
    summary: 'Demonstra grande autonomia, criatividade e vai além dos objetivos previstos para o bimestre.',
    familyTipPrefix: 'Estimule novos desafios e protagonismo em casa:',
    chipClass: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/70',
    barClass: 'bg-sky-500',
    cardBorder: 'border-sky-200/80 dark:border-sky-800/50'
  }
};

const SUBJECT_VISUAL_META: Record<string, { icon: string; bgIcon: string; textIcon: string; homeTip: string }> = {
  'Língua Portuguesa': {
    icon: 'BookOpen',
    bgIcon: 'bg-amber-100 dark:bg-amber-500/20',
    textIcon: 'text-amber-600 dark:text-amber-400',
    homeTip: 'Reserve 15 minutos para leitura compartilhada de gibis, contos ou receitas e peça para a criança recontar a história com suas próprias palavras.'
  },
  Matemática: {
    icon: 'Calculator',
    bgIcon: 'bg-sky-100 dark:bg-sky-500/20',
    textIcon: 'text-sky-600 dark:text-sky-400',
    homeTip: 'Brinque de contar objetos em casa, dividir alimentos em partes iguais (metade, um quarto) ou conferir horários no relógio juntos.'
  },
  'Ciências da Natureza': {
    icon: 'FlaskConical',
    bgIcon: 'bg-emerald-100 dark:bg-emerald-500/20',
    textIcon: 'text-emerald-600 dark:text-emerald-400',
    homeTip: 'Observe plantas, animais, o clima do dia e hábitos de higiene/alimentação saudável, estimulando perguntas sobre "por que isso acontece?".'
  },
  História: {
    icon: 'Landmark',
    bgIcon: 'bg-purple-100 dark:bg-purple-500/20',
    textIcon: 'text-purple-600 dark:text-purple-400',
    homeTip: 'Converse sobre fotos antigas da família, como era o bairro antigamente e as tradições culturais da comunidade.'
  },
  Geografia: {
    icon: 'Globe',
    bgIcon: 'bg-indigo-100 dark:bg-indigo-500/20',
    textIcon: 'text-indigo-600 dark:text-indigo-400',
    homeTip: 'No caminho para a escola, observe pontos de referência, ruas, paisagens naturais e cuidados com o lixo e a água.'
  },
  Arte: {
    icon: 'Palette',
    bgIcon: 'bg-rose-100 dark:bg-rose-500/20',
    textIcon: 'text-rose-600 dark:text-rose-400',
    homeTip: 'Valorize os desenhos, músicas, colagens e brincadeiras criativas da criança, expondo suas produções em um cantinho especial.'
  },
  'Educação Física': {
    icon: 'Trophy',
    bgIcon: 'bg-teal-100 dark:bg-teal-500/20',
    textIcon: 'text-teal-600 dark:text-teal-400',
    homeTip: 'Incentive brincadeiras ao ar livre, pular corda, jogos cooperativos e o respeito às regras e aos colegas.'
  }
};

export const FamilyPortalView: React.FC<FamilyPortalViewProps> = ({
  initialStudentId = '00000000-0000-0000-0000-000000000001',
  mode = 'admin',
  institutionId = 'inst_1',
  guardianSessionToken,
  studentProfile,
  completedActivitiesStats,
  onOpenTeacherChat
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState(
    studentProfile?.id || initialStudentId
  );
  const [studentsList, setStudentsList] = useState<EnrollmentRecord[]>([]);
  const [reportCard, setReportCard] = useState<StudentReportCardData | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isBoletimModalOpen, setIsBoletimModalOpen] = useState(false);
  const [isFamilyQrModalOpen, setIsFamilyQrModalOpen] = useState(false);

  // Interações didáticas
  const [showScaleGuide, setShowScaleGuide] = useState(false);
  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const [announcementFilter, setAnnouncementFilter] = useState<'todos' | 'urgente' | 'reuniao' | 'turma'>('todos');
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([]);
  const [mobileTab, setMobileTab] = useState<'resumo' | 'materias' | 'pareceres' | 'recados'>('resumo');

  // Sincroniza ID quando vem do Portal do Aluno
  useEffect(() => {
    if (mode === 'student') {
      const targetId = studentProfile?.id || initialStudentId;
      if (targetId && targetId !== selectedStudentId) {
        setSelectedStudentId(targetId);
      }
    }
  }, [mode, studentProfile?.id, initialStudentId, selectedStudentId]);

  useEffect(() => {
    if (guardianSessionToken) return;
    let active = true;
    const key = `edu_family_ack_${selectedStudentId}`;

    async function loadAcks() {
      const remoteAcks = await getFamilyAnnouncementAcks(selectedStudentId, institutionId);
      if (!active) return;
      if (remoteAcks.length > 0) {
        setAcknowledgedIds(remoteAcks);
        return;
      }
      try {
        const saved = localStorage.getItem(key);
        setAcknowledgedIds(saved ? JSON.parse(saved) : []);
      } catch {
        setAcknowledgedIds([]);
      }
    }

    loadAcks();
    return () => {
      active = false;
    };
  }, [selectedStudentId, institutionId, guardianSessionToken]);

  const toggleAcknowledge = (announcementId: string) => {
    const willAck = !acknowledgedIds.includes(announcementId);
    if (guardianSessionToken) {
      if (!willAck) return;
      setAcknowledgedIds((prev) => (prev.includes(announcementId) ? prev : [...prev, announcementId]));
      void acknowledgeGuardianAnnouncement({
        sessionToken: guardianSessionToken,
        studentId: selectedStudentId,
        announcementId
      });
      return;
    }

    const key = `edu_family_ack_${selectedStudentId}`;
    setAcknowledgedIds((prev) => {
      const next = willAck ? [...prev, announcementId] : prev.filter((id) => id !== announcementId);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch (caughtErr) { bestEffort('armazenamento local indisponível', caughtErr); }
      return next;
    });
    void acknowledgeFamilyAnnouncement(announcementId, selectedStudentId, willAck, institutionId);
  };

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setIsLoading(true);
      try {
        if (guardianSessionToken) {
          const studentIdToUse = studentProfile?.id || selectedStudentId;
          const { data: portal } = await fetchGuardianStudentPortal(guardianSessionToken, studentIdToUse);
          if (isMounted && portal) {
            setReportCard(buildRealReportCardFromPortalData(portal));
            setAnnouncements(portal.announcements || []);
            setAcknowledgedIds((portal.acknowledgements || []).map((a) => a.announcement_id));
          }
          return;
        }
        if (mode === 'admin') {
          const enrollments = await getEnrollments({ institutionId });
          if (isMounted) setStudentsList(enrollments);
          const currentStudent =
            enrollments.find((e) => e.student_id === selectedStudentId || e.id === selectedStudentId) ||
            enrollments[0];
          const studentIdToUse = currentStudent ? currentStudent.student_id : selectedStudentId;
          const [cardData, annData] = await Promise.all([
            getStudentReportCardData(studentIdToUse, 2026),
            getFamilyAnnouncements(studentIdToUse, currentStudent?.class_name, institutionId)
          ]);
          if (isMounted) {
            setReportCard(cardData);
            setAnnouncements(annData);
          }
        } else {
          const studentIdToUse = studentProfile?.id || selectedStudentId;
          const hint = studentProfile ? { name: studentProfile.name, className: studentProfile.className } : undefined;
          const cardData = await getStudentReportCardData(studentIdToUse, 2026, hint);
          const annData = await getFamilyAnnouncements(
            studentIdToUse,
            cardData.enrollment.class_name || studentProfile?.className,
            institutionId
          );
          if (isMounted) {
            setReportCard(cardData);
            setAnnouncements(annData);
          }
        }
      } catch (err) {
        bestEffort('FamilyPortalView:loadData', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadData();

    const handleRealtimeRefresh = () => { loadData(); };
    window.addEventListener('school-announcement-created', handleRealtimeRefresh);
    window.addEventListener('proficiencies-updated', handleRealtimeRefresh);
    window.addEventListener('students-updated', handleRealtimeRefresh);
    return () => {
      isMounted = false;
      window.removeEventListener('school-announcement-created', handleRealtimeRefresh);
      window.removeEventListener('proficiencies-updated', handleRealtimeRefresh);
      window.removeEventListener('students-updated', handleRealtimeRefresh);
    };
  }, [selectedStudentId, mode, guardianSessionToken, institutionId, studentProfile?.id, studentProfile?.name, studentProfile?.className]);

  const isInfantil = useMemo(() => {
    const cls = reportCard?.enrollment.class_name || studentProfile?.className || '';
    return /infantil|creche|cmei|maternal|berçário|pré|pre/i.test(cls);
  }, [reportCard?.enrollment.class_name, studentProfile?.className]);

  const minLegalAttendance = isInfantil ? 60 : 75;

  const overallStage = useMemo(() => {
    const lvl = reportCard?.overallProficiency || 'adequado';
    return DEVELOPMENT_STAGES[lvl] || DEVELOPMENT_STAGES.adequado;
  }, [reportCard?.overallProficiency]);

  const filteredAnnouncements = useMemo(() => {
    return announcements.filter((ann) => {
      if (announcementFilter === 'todos') return true;
      if (announcementFilter === 'urgente') return ann.category === 'urgente' || ann.category === 'falta';
      if (announcementFilter === 'reuniao') return ann.category === 'reuniao';
      if (announcementFilter === 'turma') return Boolean(ann.target_class);
      return true;
    });
  }, [announcements, announcementFilter]);

  const pendingAnnouncementsCount = announcements.filter((a) => !acknowledgedIds.includes(a.id)).length;

  const getCategoryBadge = (cat: string) => {
    switch (cat) {
      case 'urgente':
        return {
          label: 'Importante / Saúde',
          bg: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800',
          icon: <AlertCircle size={14} className="text-rose-600 dark:text-rose-400" />
        };
      case 'reuniao':
        return {
          label: 'Encontro Família-Escola',
          bg: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800',
          icon: <Calendar size={14} className="text-amber-600 dark:text-amber-400" />
        };
      case 'falta':
        return {
          label: 'Atenção à Frequência',
          bg: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-300 dark:border-orange-800',
          icon: <AlertTriangle size={14} className="text-orange-600 dark:text-orange-400" />
        };
      default:
        return {
          label: 'Comunicado Escolar',
          bg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
          icon: <Bell size={14} className="text-indigo-600 dark:text-indigo-400" />
        };
    }
  };

  const renderStageChip = (level: ProficiencyLevel | null | undefined, compact = false) => {
    if (!level) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-neutral-100 dark:bg-neutral-800 text-neutral-400 border border-neutral-200/70 dark:border-neutral-700">
          Em curso
        </span>
      );
    }
    const cfg = DEVELOPMENT_STAGES[level] || DEVELOPMENT_STAGES.adequado;
    return (
      <span
        title={`${cfg.title}: ${cfg.summary}`}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-bold border transition-transform ${
          compact ? 'text-[11px]' : 'text-xs'
        } ${cfg.chipClass}`}
      >
        <span>{cfg.emoji}</span>
        <span>{compact ? cfg.shortTitle : cfg.title}</span>
      </span>
    );
  };

  const weekLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  return (
    <div
      className={`space-y-4 sm:space-y-8 animate-in fade-in duration-300 max-w-7xl mx-auto w-full ${
        mode === 'admin' ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12' : 'pb-4 md:pb-12'
      }`}
    >
      {/* Top Banner Acolhedor: Vida Escolar & Família (no celular aparece na aba Resumo ou modo Admin) */}
      <div
        className={`${
          mode === 'admin' || mobileTab === 'resumo' ? 'block' : 'hidden md:block'
        } ${
          mode === 'student'
            ? 'bg-gradient-to-br from-neutral-950 via-neutral-900 to-amber-950 border border-amber-500/30 shadow-amber-500/10'
            : 'bg-gradient-to-r from-indigo-600 via-teal-600 to-emerald-600 shadow-indigo-500/15'
        } rounded-2xl sm:rounded-[32px] p-4 sm:p-8 text-white shadow-xl relative overflow-hidden`}
      >
        <div className="absolute -top-16 -right-16 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 left-10 w-64 h-64 bg-emerald-300/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 sm:gap-6">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-5">
            {mode === 'student' && reportCard ? (
              <div className="p-1 rounded-full bg-white/25 backdrop-blur-md shrink-0 shadow-lg">
                <EducationAvatar
                  src={studentProfile?.avatar}
                  name={reportCard.enrollment.student_name}
                  role="student"
                  size="lg"
                />
              </div>
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0 shadow-inner">
                <HeartHandshake size={30} className="text-white" />
              </div>
            )}

            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-black tracking-tight">
                {mode === 'student' && reportCard
                  ? reportCard.enrollment.student_name
                  : 'Boletim & Portal da Família'}
              </h2>

              <p className="text-emerald-50/90 text-xs sm:text-sm mt-0.5 max-w-2xl font-medium">
                {reportCard ? (
                  <>
                    <strong>{reportCard.enrollment.school_name}</strong> •{' '}
                    <strong>{reportCard.enrollment.class_name}</strong> ({reportCard.enrollment.shift || 'Matutino'}) • {reportCard.enrollment.academic_year}
                  </>
                ) : (
                  'Acompanhamento escolar simplificado para a família.'
                )}
              </p>
            </div>
          </div>

          {/* Ações Rápidas ou Seletor (Seletor visível APENAS no modo Admin da Secretaria) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
            {mode === 'admin' && studentsList.length > 0 && (
              <div className="bg-white/15 backdrop-blur-md p-2 rounded-2xl border border-white/20 flex flex-col gap-1 w-full sm:min-w-[230px]">
                <span className="text-[10px] font-black uppercase tracking-wider text-white/90 px-2 flex items-center gap-1">
                  <Users size={11} /> Selecionar Matrícula (Secretaria)
                </span>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 bg-white text-neutral-900 rounded-xl text-xs font-bold focus:outline-none cursor-pointer"
                >
                  {studentsList.map((st) => (
                    <option key={st.id} value={st.student_id}>
                      {st.student_name} ({st.class_name})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {mode === 'admin' && (
              <button
                type="button"
                onClick={() => setIsFamilyQrModalOpen(true)}
                className="min-h-[44px] px-4 py-3 bg-white/15 hover:bg-white/25 text-white border border-white/30 font-black text-xs uppercase tracking-wider rounded-2xl backdrop-blur-md transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
                title="Gerar QR Code e cartaz para os pais baixarem o aplicativo"
              >
                <QrCode size={16} />
                <span>QR Code App (Pais)</span>
              </button>
            )}

            {reportCard && (
              <button
                onClick={() => setIsBoletimModalOpen(true)}
                className="min-h-[44px] px-4 sm:px-5 py-3 sm:py-3.5 bg-white text-indigo-700 hover:bg-indigo-50 font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 hover:scale-[1.02] active:scale-95"
              >
                <Printer size={16} />
                <span className="sm:hidden">Boletim Oficial (PDF)</span>
                <span className="hidden sm:inline">Emitir Boletim Oficial (PDF)</span>
              </button>
            )}
          </div>
        </div>

        {/* Faixa Rápida para Celular: Visão Instantânea sem Rolagem */}
        {reportCard && (
          <div className="relative z-10 grid grid-cols-3 gap-2 mt-4 pt-3.5 border-t border-white/20 md:hidden">
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-2.5 text-center">
              <div className="text-[9px] font-black uppercase tracking-wider text-white/80">Desempenho</div>
              <div className="text-xs font-black mt-0.5 truncate">
                {overallStage.emoji} {overallStage.shortTitle}
              </div>
            </div>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-2.5 text-center">
              <div className="text-[9px] font-black uppercase tracking-wider text-white/80">Frequência</div>
              <div className="text-sm font-black mt-0.5 tabular-nums">
                {reportCard.attendanceRate}%
              </div>
            </div>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-2.5 text-center">
              <div className="text-[9px] font-black uppercase tracking-wider text-white/80">Faltas</div>
              <div className="text-sm font-black mt-0.5 tabular-nums">
                {reportCard.totalAbsences}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navegação Inferior Fixa no Celular (App dos Pais) */}
      <nav
        aria-label="Navegação do Portal dos Pais"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border-t border-neutral-200 dark:border-neutral-800 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] px-2 pt-1.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] grid grid-cols-4 gap-1"
      >
        {(
          [
            { id: 'resumo', label: 'Resumo', icon: LayoutDashboard },
            { id: 'materias', label: 'Matérias', icon: BookOpen },
            { id: 'pareceres', label: 'Pareceres', icon: MessageSquare },
            { id: 'recados', label: 'Recados', icon: Bell, badge: pendingAnnouncementsCount },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMobileTab(tab.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`relative min-h-[54px] py-1.5 px-1 rounded-2xl select-none active:scale-95 transition-all flex flex-col items-center justify-center gap-0.5 ${
                isActive
                  ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/90 dark:bg-indigo-950/50'
                  : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800/70'
              }`}
            >
              <span
                className={`w-6 h-1 rounded-full mb-0.5 transition-all ${
                  isActive ? 'bg-indigo-600 dark:bg-indigo-400' : 'bg-transparent'
                }`}
              />
              <div className="relative">
                <Icon size={19} strokeWidth={isActive ? 2.4 : 2} />
                {'badge' in tab && (tab.badge ?? 0) > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className={`text-[10px] leading-tight ${isActive ? 'font-black' : 'font-bold'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Guia das 4 Etapas (compacto e recolhido por padrão para não poluir a tela) */}
      <div className={`${mobileTab === 'resumo' ? 'block' : 'hidden md:block'}`}>
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setShowScaleGuide(!showScaleGuide)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 text-xs font-bold hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <HelpCircle size={14} className="text-amber-500" />
            <span>{showScaleGuide ? 'Ocultar legenda das etapas' : 'Como funcionam as etapas?'}</span>
            {showScaleGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        {showScaleGuide && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3 animate-in fade-in duration-200">
            {(['abaixo_do_basico', 'basico', 'adequado', 'avancado'] as ProficiencyLevel[]).map((lvl) => {
              const st = DEVELOPMENT_STAGES[lvl];
              return (
                <div
                  key={lvl}
                  className={`bg-white dark:bg-neutral-900 p-3.5 rounded-2xl border ${st.cardBorder} space-y-1.5 shadow-xs`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xl">{st.emoji}</span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                      Etapa {st.step} de 4
                    </span>
                  </div>
                  <h4 className="font-black text-xs text-neutral-900 dark:text-white">{st.title}</h4>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">{st.summary}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-neutral-400">
          <div className="w-10 h-10 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-bold">Carregando acompanhamento pedagógico...</span>
        </div>
      ) : (
        reportCard && (
          <>
            {/* 3 Cards de Resumo Didático: Desenvolvimento Global + Frequência Escolar + Atividades Digitais */}
            <div className={`${mobileTab === 'resumo' ? 'grid' : 'hidden md:grid'} grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6`}>
              {/* Card 1: Síntese Qualitativa Global */}
              <div className="bg-white dark:bg-neutral-900 p-4 sm:p-6 rounded-2xl sm:rounded-[28px] border border-neutral-200/70 dark:border-neutral-800 shadow-sm flex flex-col justify-between space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-black uppercase tracking-wider text-neutral-400">
                      Desenvolvimento Geral
                    </span>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <TrendingUp size={13} /> Percurso Ativo
                    </span>
                  </div>

                  <div className="flex items-center gap-3.5 my-2">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 flex items-center justify-center text-3xl shrink-0">
                      {overallStage.emoji}
                    </div>
                    <div>
                      <h3 className="text-xl font-black text-neutral-900 dark:text-white leading-tight">
                        {overallStage.title}
                      </h3>
                      <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                        {reportCard.finalStatus}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed mt-3">
                    {overallStage.summary}
                  </p>
                </div>

                {/* Barra de 4 blocos qualitativos (sem números de nota) */}
                <div className="space-y-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                  <div className="flex justify-between text-[11px] font-bold text-neutral-500">
                    <span>Caminhada de Aprendizagem</span>
                    <span className="text-neutral-800 dark:text-neutral-200">
                      Etapa {overallStage.step} de 4
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-2.5 rounded-full transition-all ${
                          step <= overallStage.step
                            ? overallStage.barClass
                            : 'bg-neutral-100 dark:bg-neutral-800'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Card 2: Frequência Escolar Viva */}
              <div className="bg-white dark:bg-neutral-900 p-4 sm:p-6 rounded-2xl sm:rounded-[28px] border border-neutral-200/70 dark:border-neutral-800 shadow-sm flex flex-col justify-between space-y-5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-xs font-black uppercase tracking-wider text-neutral-400">
                      Presença na Escola
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 ${
                        reportCard.attendanceRate >= minLegalAttendance
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 animate-pulse'
                      }`}
                    >
                      {reportCard.attendanceRate >= minLegalAttendance
                        ? 'Presença Saudável'
                        : 'Atenção às Faltas'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <span className="text-4xl font-black text-neutral-900 dark:text-white">
                      {reportCard.attendanceRate}%
                    </span>
                    <span className="text-xs text-neutral-500 font-semibold">
                      ({reportCard.totalClasses - reportCard.totalAbsences} presenças • {reportCard.totalAbsences} faltas)
                    </span>
                  </div>

                  <div className="w-full bg-neutral-100 dark:bg-neutral-800 h-3 rounded-full mt-3.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        reportCard.attendanceRate >= minLegalAttendance
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                          : 'bg-gradient-to-r from-rose-500 to-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, reportCard.attendanceRate)}%` }}
                    />
                  </div>

                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-3 leading-relaxed">
                    <strong>Regra LDB:</strong> Mínimo de <strong>{minLegalAttendance}%</strong> de frequência anual para{' '}
                    {isInfantil ? 'Educação Infantil (Pré-Escola)' : 'o Ensino Fundamental'}.
                  </p>
                </div>

                {onOpenTeacherChat ? (
                  <button
                    onClick={onOpenTeacherChat}
                    className="w-full py-2.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <MessageSquare size={15} />
                    <span>Falar com o Professor / Justificar Ausência</span>
                  </button>
                ) : (
                  <div className="p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl text-[11px] text-neutral-500 font-medium">
                    A presença diária fortalece os vínculos e as experiências em sala de aula.
                  </div>
                )}
              </div>

              {/* Card 3: Participação nas Atividades do Portal */}
              <div className="bg-white dark:bg-neutral-900 p-4 sm:p-6 rounded-2xl sm:rounded-[28px] border border-neutral-200/70 dark:border-neutral-800 shadow-sm flex flex-col justify-between space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-black uppercase tracking-wider text-neutral-400">
                      Atividades no Portal
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 flex items-center gap-1">
                      <Zap size={11} /> {studentProfile?.streak ?? 12} dias ativos
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 my-2">
                    <div className="p-3 rounded-2xl bg-sky-50/80 dark:bg-sky-500/10 border border-sky-100 dark:border-sky-500/20">
                      <span className="text-2xl font-black text-sky-700 dark:text-sky-300 block">
                        {completedActivitiesStats?.completedLessons ?? 6}
                      </span>
                      <span className="text-[11px] font-bold text-sky-900/70 dark:text-sky-200/80">
                        Aulas & Missões feitas
                      </span>
                    </div>
                    <div className="p-3 rounded-2xl bg-purple-50/80 dark:bg-purple-500/10 border border-purple-100 dark:border-purple-500/20">
                      <span className="text-2xl font-black text-purple-700 dark:text-purple-300 block">
                        {completedActivitiesStats?.completedTrails ?? 1}
                      </span>
                      <span className="text-[11px] font-bold text-purple-900/70 dark:text-purple-200/80">
                        Trilhas concluídas
                      </span>
                    </div>
                  </div>
                </div>

                {/* Constância Semanal Visual */}
                <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800">
                  <span className="text-[11px] font-bold text-neutral-500 block mb-2">
                    Hábito de estudo nesta semana:
                  </span>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {weekLabels.map((day, idx) => {
                      const active = studentProfile?.weeklyActivity
                        ? studentProfile.weeklyActivity[idx]
                        : idx >= 1 && idx <= 4;
                      return (
                        <div key={day} className="flex flex-col items-center gap-1">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black ${
                              active
                                ? 'bg-emerald-500 text-white shadow-xs'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-400'
                            }`}
                          >
                            {active ? '✓' : '·'}
                          </div>
                          <span className="text-[9px] font-bold text-neutral-400">{day}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Mapa Evolutivo Bimestral por Componente Curricular (100% Sem Notas Numéricas) */}
            <section className={`${mobileTab === 'materias' ? 'block' : 'hidden md:block'} bg-white dark:bg-neutral-900 rounded-2xl sm:rounded-[32px] p-4 sm:p-8 border border-neutral-200/70 dark:border-neutral-800 shadow-sm space-y-4 sm:space-y-6`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <h3 className="text-lg sm:text-2xl font-black text-neutral-900 dark:text-white flex items-center gap-2">
                    <Compass className="text-indigo-600 dark:text-indigo-400 shrink-0" size={22} />
                    <span className="sm:hidden">Matérias</span>
                    <span className="hidden sm:inline">Acompanhamento por Componente Curricular</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-500 mt-0.5">
                    Toque em uma matéria para ver bimestres, parecer e dicas em casa.
                  </p>
                </div>

                <div className="hidden sm:flex items-center gap-2 text-xs font-bold text-neutral-500 bg-neutral-100 dark:bg-neutral-800 px-3.5 py-2 rounded-xl self-start sm:self-auto">
                  <Sparkles size={14} className="text-amber-500" />
                  <span>Toque na matéria para abrir dicas</span>
                </div>
              </div>

              {reportCard.subjects.length === 0 ? (
                <div className="p-6 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/70 dark:border-neutral-800 text-center space-y-1">
                  <p className="text-sm font-black text-neutral-700 dark:text-neutral-200">
                    Nenhuma matéria lançada ainda
                  </p>
                  <p className="text-xs text-neutral-500">
                    Assim que a escola publicar as avaliações do bimestre, elas aparecerão aqui.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 sm:space-y-3">
                  {reportCard.subjects.map((sub) => {
                    const meta = SUBJECT_VISUAL_META[sub.subject] || {
                      icon: 'BookOpen',
                      bgIcon: 'bg-indigo-100 dark:bg-indigo-500/20',
                      textIcon: 'text-indigo-600 dark:text-indigo-400',
                      homeTip: 'Converse sobre o que foi aprendido na aula de hoje e valorize cada descoberta da criança.'
                    };

                    const currentLevel: ProficiencyLevel = sub.proficiencyLevel || 'adequado';
                    const stageCfg = DEVELOPMENT_STAGES[currentLevel] || DEVELOPMENT_STAGES.adequado;
                    const isExpanded = expandedSubject === sub.subject;

                    const firstStep = sub.b1Proficiency ? DEVELOPMENT_STAGES[sub.b1Proficiency].step : stageCfg.step;
                    const latestStep = stageCfg.step;
                    const hasProgressed = latestStep > firstStep;

                    return (
                      <div
                        key={sub.subject}
                        className={`rounded-2xl border transition-all overflow-hidden ${
                          isExpanded
                            ? 'border-indigo-300 dark:border-indigo-500/50 bg-indigo-50/20 dark:bg-indigo-950/10 shadow-sm'
                            : 'border-neutral-200/70 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/60 hover:border-neutral-300 dark:hover:border-neutral-700'
                        }`}
                      >
                        {/* Linha Principal Limpa e Compacta */}
                        <button
                          type="button"
                          onClick={() => setExpandedSubject(isExpanded ? null : sub.subject)}
                          className="w-full min-h-[62px] p-3 sm:p-4 text-left flex items-center justify-between gap-2 sm:gap-3 cursor-pointer active:bg-neutral-100/80 dark:active:bg-neutral-800/60 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                            <div className={`w-10 h-10 rounded-xl ${meta.bgIcon} ${meta.textIcon} flex items-center justify-center shrink-0`}>
                              <SubjectIcon icon={meta.icon} size={19} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h4 className="font-black text-[13px] sm:text-base leading-snug line-clamp-2 text-neutral-900 dark:text-white">
                                  {sub.subject}
                                </h4>
                                {hasProgressed && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                    <TrendingUp size={10} /> Evoluiu
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-neutral-500 font-medium">
                                Faltas: <strong>{sub.totalAbsences}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                            {renderStageChip(currentLevel, true)}
                            <div className="w-7 h-7 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-center text-neutral-500">
                              {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                            </div>
                          </div>
                        </button>

                      {/* Painel Expandido: 4 Bimestres + Parecer + Dica em Casa */}
                      {isExpanded && (
                        <div className="px-3.5 sm:px-5 pb-4 pt-2 border-t border-indigo-100 dark:border-indigo-900/40 space-y-3 animate-in fade-in duration-200">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              { label: '1º Bim', val: sub.b1Proficiency },
                              { label: '2º Bim', val: sub.b2Proficiency },
                              { label: '3º Bim', val: sub.b3Proficiency },
                              { label: '4º Bim', val: sub.b4Proficiency }
                            ].map((bim) => (
                              <div
                                key={bim.label}
                                className="bg-white dark:bg-neutral-900/90 border border-neutral-200/60 dark:border-neutral-800 rounded-xl p-2 flex flex-col items-center justify-center gap-1"
                              >
                                <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
                                  {bim.label}
                                </span>
                                {renderStageChip(bim.val, true)}
                              </div>
                            ))}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="bg-white dark:bg-neutral-900 p-3.5 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 space-y-1">
                              <span className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                                <BookOpen size={13} /> Observação do Professor
                              </span>
                              <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                                {sub.descriptiveOpinion
                                  ? `"${sub.descriptiveOpinion}"`
                                  : stageCfg.summary}
                              </p>
                            </div>

                            <div className="bg-amber-50/70 dark:bg-amber-950/20 p-3.5 rounded-2xl border border-amber-200/70 dark:border-amber-800/40 space-y-1">
                              <span className="text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                                <Lightbulb size={13} /> Como apoiar em casa
                              </span>
                              <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                                <strong className="text-neutral-900 dark:text-white">{stageCfg.familyTipPrefix}</strong>{' '}
                                {meta.homeTip}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                </div>
              )}
            </section>

            {/* Seção em Destaque: O Olhar do Professor (Pareceres Descritivos Bimestrais) */}
            <section className={`${mobileTab === 'pareceres' ? 'block' : 'hidden md:block'} space-y-4`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white">
                    O Olhar do Professor (Pareceres Descritivos)
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Registros qualitativos elaborados pelos educadores sobre as conquistas e vivências da criança
                  </p>
                </div>
              </div>

              {reportCard.opinions && reportCard.opinions.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {reportCard.opinions.map((op, idx) => (
                    <div
                      key={`${op.subject}-${op.bimester}-${idx}`}
                      className="bg-white dark:bg-neutral-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-neutral-200/70 dark:border-neutral-800 shadow-sm flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-3 py-1 rounded-full text-[11px] font-black bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-500/30">
                            {op.subject}
                          </span>
                          <span className="text-[11px] font-bold text-neutral-400">
                            {op.bimester}º Bimestre
                          </span>
                        </div>
                        <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed italic">
                          &ldquo;{op.opinion}&rdquo;
                        </p>
                      </div>

                      <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs text-neutral-500 font-semibold">
                        <span>{op.teacherName || 'Professor(a) Regente'}</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle2 size={13} /> Registrado
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl sm:rounded-3xl border border-neutral-200/70 dark:border-neutral-800 text-center space-y-1">
                  <p className="text-sm font-black text-neutral-700 dark:text-neutral-200">
                    Ainda não há pareceres descritivos publicados neste bimestre.
                  </p>
                  <p className="text-xs text-neutral-500">
                    Quando o(a) professor(a) registrar os comentários qualitativos, eles ficarão disponíveis aqui.
                  </p>
                </div>
              )}
            </section>
          </>
        )
      )}

      {/* Mural Família-Escola Interativo */}
      <section className={`${mobileTab === 'recados' ? 'block' : 'hidden md:block'} space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center relative">
              <Bell size={20} />
              {pendingAnnouncementsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                  {pendingAnnouncementsCount}
                </span>
              )}
            </div>
            <div>
              <h3 className="text-xl font-black text-neutral-900 dark:text-white">
                Agenda & Comunicados da Escola
              </h3>
              <p className="text-xs text-neutral-500">
                Avisos da coordenação e dos professores — marque "Ciente" após a leitura
              </p>
            </div>
          </div>

          {/* Filtros Rápidos */}
          <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800/80 p-1.5 rounded-2xl overflow-x-auto no-scrollbar">
            {[
              { id: 'todos', label: 'Todos' },
              { id: 'urgente', label: 'Importantes' },
              { id: 'reuniao', label: 'Reuniões' },
              { id: 'turma', label: 'Minha Turma' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setAnnouncementFilter(tab.id as any)}
                className={`min-h-[36px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
                  announcementFilter === tab.id
                    ? 'bg-white dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredAnnouncements.length === 0 ? (
          <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl sm:rounded-3xl border border-neutral-200/70 dark:border-neutral-800 text-center space-y-1">
            <p className="text-sm font-black text-neutral-700 dark:text-neutral-200">
              Nenhum comunicado nesta categoria no momento.
            </p>
            <p className="text-xs text-neutral-500">
              Toque em &ldquo;Todos&rdquo; para ver os avisos anteriores da escola.
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAnnouncements.map((ann) => {
            const badge = getCategoryBadge(ann.category);
            const isAck = acknowledgedIds.includes(ann.id);

            return (
              <div
                key={ann.id}
                className={`bg-white dark:bg-neutral-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border transition-all flex flex-col justify-between space-y-4 ${
                  isAck
                    ? 'border-neutral-200/50 dark:border-neutral-800/60 opacity-85'
                    : 'border-indigo-200/80 dark:border-indigo-800/50 shadow-sm hover:shadow-md'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${badge.bg}`}
                    >
                      {badge.icon}
                      {badge.label}
                    </span>

                    <span className="text-[11px] font-semibold text-neutral-400 flex items-center gap-1">
                      <Clock size={12} />
                      {new Date(ann.publish_date).toLocaleDateString('pt-BR')}
                    </span>
                  </div>

                  <h4 className="font-black text-base text-neutral-900 dark:text-white leading-tight">
                    {ann.title}
                  </h4>

                  <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-2 leading-relaxed">
                    {ann.content}
                  </p>
                </div>

                <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-[11px]">
                  <div className="text-neutral-500 font-semibold truncate">
                    <span>Por: <strong>{ann.author_name}</strong></span>
                    {ann.target_class && (
                      <span className="ml-2 text-indigo-600 dark:text-indigo-400 font-bold">
                        • {ann.target_class}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleAcknowledge(ann.id)}
                    className={`w-full sm:w-auto justify-center min-h-[42px] px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 active:scale-[0.98] ${
                      isAck
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                    }`}
                  >
                    <Check size={13} strokeWidth={3} />
                    <span>{isAck ? 'Ciente Confirmado' : 'Confirmar Ciência'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>

      {/* Modal: Visualizador e Impressão do Boletim Oficial Qualitativo */}
      {isBoletimModalOpen && reportCard && (
        <BoletimEscolarPDF
          reportCard={reportCard}
          onClose={() => setIsBoletimModalOpen(false)}
        />
      )}

      {/* Modal: QR Code para os pais baixarem o App Família & Escola */}
      <FamilyAppQrModal
        isOpen={isFamilyQrModalOpen}
        onClose={() => setIsFamilyQrModalOpen(false)}
        institutionName={reportCard?.enrollment?.school_name || 'Rede Municipal de Ensino'}
      />
    </div>
  );
};

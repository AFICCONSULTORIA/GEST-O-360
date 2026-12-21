import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  GraduationCap, BookOpen, Brain, Star, Award, 
  ArrowRight, ChevronLeft, ChevronRight, PlayCircle, 
  FileText, CheckCircle2, User, Users, BookMarked, MonitorPlay,
  School, Lock, Loader2, Sparkles, Baby, Key, Eye, EyeOff, AlertCircle, Shield,
  Zap
} from 'lucide-react';
import { StudentPortal } from './StudentPortal';
import { TeacherDashboard } from './TeacherDashboard';
import { TeddyLoginCharacter } from './components/TeddyLoginCharacter';
import { loginStudentViaServer } from '../../lib/api/studentPortalAuth';
import { supabase } from '../../lib/supabase';
import { formatCPF, validateCPF } from '../../lib/masks';
import { bestEffort } from '../../lib/logger';
import { staffService } from './services/staffService';

interface PublicEducacaoPortalProps {
  darkMode: boolean;
  currentInstitution: any;
}

// Síntese procedural de som elétrico suave e trovão usando Web Audio API nativo
function playPortalLightningSound(isDischarge = false) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    // 1. Estalo elétrico de alta voltagem
    const bufferSize = ctx.sampleRate * (isDischarge ? 0.45 : 0.22);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isDischarge ? 2600 : 3200, ctx.currentTime);
    filter.Q.setValueAtTime(3, ctx.currentTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(isDischarge ? 0.5 : 0.25, ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + (isDischarge ? 0.4 : 0.18));

    whiteNoise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    whiteNoise.start();

    // 2. Ressonância grave (trovão / zumbido de plasma elétrico)
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = isDischarge ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isDischarge ? 100 : 75, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(25, ctx.currentTime + (isDischarge ? 1.1 : 0.4));

    oscGain.gain.setValueAtTime(isDischarge ? 0.35 : 0.15, ctx.currentTime + 0.04);
    oscGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isDischarge ? 1.1 : 0.4));

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(ctx.currentTime + 0.04);
    osc.stop(ctx.currentTime + (isDischarge ? 1.15 : 0.45));
  } catch (e) {
    // Falha silenciosa caso o navegador não permita reprodução automática de áudio
  }
}

export const PublicEducacaoPortal = ({ darkMode, currentInstitution }: PublicEducacaoPortalProps) => {
  const [activeTab, setActiveTab] = useState<'home' | 'student' | 'teacher' | 'student-login' | 'teacher-login'>('home');
  
  // Student Login State & Teddy Interactivity
  const [studentCpf, setStudentCpf] = useState('');
  const [studentBirthDate, setStudentBirthDate] = useState('');
  const [studentLoginError, setStudentLoginError] = useState<string | null>(null);
  const [isStudentLoggingIn, setIsStudentLoggingIn] = useState(false);

  // Estados de foco e reação interativa do Teddy Bear
  const [isUsernameFocused, setIsUsernameFocused] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [isLoginSuccess, setIsLoginSuccess] = useState(false);
  const [isLoginFail, setIsLoginFail] = useState(false);

  // Teacher Login State (Acesso restrito cadastrado pela coordenação)
  const [isTeacherLoggingIn, setIsTeacherLoggingIn] = useState(false);
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [teacherLoginError, setTeacherLoginError] = useState<string | null>(null);
  const [teacherResetInfo, setTeacherResetInfo] = useState<string | null>(null);
  const [isSendingReset, setIsSendingReset] = useState(false);

  // Student Dashboard State
  const [authenticatedStudent, setAuthenticatedStudent] = useState<{
    id: string;
    name: string;
    enrollment_code: string;
    class_name?: string;
    level?: number;
    title?: string;
    xp?: number;
    coins?: number;
    streak?: number;
  } | null>(null);
  const [studentGrade, setStudentGrade] = useState<number | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  // Restaura sessão ativa do Supabase Auth ao recarregar a página (F5)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const user = data?.session?.user;
        if (!user || !active) return;

        if (String(user.user_metadata?.role || '').toLowerCase() === 'student') {
          const { data: st } = await supabase
            .from('education_students')
            .select('id, name, enrollment_code, class_name, level, title, xp, coins, streak_count')
            .eq('user_id', user.id)
            .maybeSingle();
          if (st && active) {
            setAuthenticatedStudent({
              id: String(st.id),
              name: String(st.name || 'Estudante'),
              enrollment_code: String(st.enrollment_code || ''),
              class_name: String(st.class_name || ''),
              level: Number(st.level || 1),
              title: String(st.title || 'Explorador Aprendiz'),
              xp: Number(st.xp || 0),
              coins: Number(st.coins || 0),
              streak: Number(st.streak_count || 0)
            });
            setActiveTab('student');
          }
          return;
        }

        const { data: staff } = await supabase
          .from('edu_staff')
          .select('id, name, email, role, subject, school, avatar, status')
          .eq('user_id', user.id)
          .maybeSingle();
        if (staff && staff.status !== 'inactive' && active) {
          try {
            localStorage.setItem('gestao360_teacher_id', String(staff.id));
            localStorage.setItem('gestao360_teacher_name', String(staff.name || 'Educador(a)'));
            localStorage.setItem('gestao360_teacher_email', String(staff.email || ''));
            localStorage.setItem('gestao360_teacher_role', String(staff.role || 'teacher'));
            localStorage.setItem('gestao360_teacher_subject', String(staff.subject || 'Ensino Fundamental'));
            localStorage.setItem('gestao360_teacher_school', String(staff.school || 'Rede Municipal'));
            if (staff.avatar) localStorage.setItem('gestao360_teacher_photo', String(staff.avatar));
          } catch (caughtErr) { bestEffort('PublicPortal:restoreSession localStorage', caughtErr); }
          setActiveTab('teacher');
        }
      } catch (caughtErr) { bestEffort('PublicPortal:restoreSession', caughtErr); }
    })();
    return () => { active = false; };
  }, []);

  const handlePortalLogout = async () => {
    try { await supabase.auth.signOut(); } catch (caughtErr) { bestEffort('PublicPortal:signOut', caughtErr); }
    try {
      ['edu_student_id', 'edu_student_name', 'edu_student_code', 'edu_student_class', 'gestao360_teacher_id', 'gestao360_teacher_name', 'gestao360_teacher_email', 'gestao360_teacher_role'].forEach((k) => localStorage.removeItem(k));
    } catch (caughtErr) { bestEffort('PublicPortal:clearLocalStorage', caughtErr); }
    setAuthenticatedStudent(null);
    setActiveTab('home');
  };

  const handleTeacherPasswordReset = async () => {
    const cleanEmail = teacherEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setTeacherLoginError('Digite seu e-mail profissional acima para receber o link de redefinição de senha.');
      setTeacherResetInfo(null);
      return;
    }
    setIsSendingReset(true);
    setTeacherLoginError(null);
    setTeacherResetInfo(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/educacao`
      });
      if (error) {
        setTeacherLoginError('Não foi possível enviar o e-mail de redefinição. Procure a Coordenação Pedagógica.');
      } else {
        setTeacherResetInfo(
          'Se o e-mail estiver cadastrado, enviamos um link de redefinição de senha para sua caixa de entrada.'
        );
      }
    } finally {
      setIsSendingReset(false);
    }
  };

  const formatBirthDateInput = (raw: string): string => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isStudentLoggingIn) return;
    if (!validateCPF(studentCpf)) {
      setStudentLoginError('Informe um CPF válido do aluno (11 dígitos).');
      return;
    }
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(studentBirthDate.trim())) {
      setStudentLoginError('Informe a data de nascimento completa (DD/MM/AAAA).');
      return;
    }

    setStudentLoginError(null);
    setIsLoginFail(false);
    setIsStudentLoggingIn(true);

    const result = await loginStudentViaServer(
      studentCpf,
      studentBirthDate,
      currentInstitution?.id
    );
    if (!result.success || !result.student) {
      setIsStudentLoggingIn(false);
      setIsLoginFail(true);
      setTimeout(() => setIsLoginFail(false), 2200);
      setStudentLoginError(
        result.error || 'Aluno não encontrado. Confira o CPF e a data de nascimento.'
      );
      return;
    }

    const student = result.student;
    setAuthenticatedStudent({
      id: student.id,
      name: student.name,
      enrollment_code: student.enrollment_code,
      class_name: student.class_name,
      level: student.level,
      title: student.title,
      xp: student.xp,
      coins: student.coins,
      streak: student.streak
    });
    try {
      localStorage.setItem('edu_student_id', student.id);
      localStorage.setItem('edu_student_name', student.name);
      localStorage.setItem('edu_student_code', student.enrollment_code);
      if (student.class_name) {
        localStorage.setItem('edu_student_class', student.class_name);
      }
    } catch (caughtErr) {
      bestEffort('PublicPortal:localStorage aluno cheio', caughtErr);
    }

    setIsLoginSuccess(true);

    setTimeout(() => {
      setIsStudentLoggingIn(false);
      setIsLoginSuccess(false);
      setActiveTab('student');
    }, 1100);
  };

  const handleTeacherLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherEmail.trim()) return;
    
    setTeacherLoginError(null);
    setIsTeacherLoggingIn(true);

    const result = await staffService.authenticateStaff(teacherEmail, teacherPassword);

    setIsTeacherLoggingIn(false);
    if (!result.success || !result.staff) {
      if (result.error === 'INVALID_PASSWORD') {
        setTeacherLoginError('Senha incorreta! Verifique os dados e tente novamente.');
      } else if (result.error === 'INACTIVE') {
        setTeacherLoginError('Este cadastro está inativo. Procure a Secretaria de Educação.');
      } else {
        setTeacherLoginError('Educador não encontrado! Verifique o e-mail ou solicite o cadastro à Coordenação Pedagógica.');
      }
      return;
    }

    const staff = result.staff;
    try {
      localStorage.setItem('gestao360_teacher_id', staff.id);
      localStorage.setItem('gestao360_teacher_name', staff.name);
      localStorage.setItem('gestao360_teacher_email', staff.email);
      localStorage.setItem('gestao360_teacher_role', staff.role);
      localStorage.setItem('gestao360_teacher_subject', staff.subject);
      localStorage.setItem('gestao360_teacher_school', staff.school);
      if (staff.avatar) {
        localStorage.setItem('gestao360_teacher_photo', staff.avatar);
      }
    } catch (caughtErr) {
      bestEffort('PublicPortal:localStorage professor cheio', caughtErr);
    }

    window.dispatchEvent(new CustomEvent('teacher-updated', {
      detail: {
        name: staff.name,
        email: staff.email,
        subject: staff.subject,
        role: staff.role,
        school: staff.school,
        photo: staff.avatar || ''
      }
    }));

    setActiveTab('teacher');
  };

  const resetQuiz = () => {
    setStudentGrade(null);
    setCurrentQuestion(0);
    setQuizScore(0);
    setQuizFinished(false);
  };

  const renderHome = () => (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="max-w-6xl mx-auto space-y-12 relative"
    >
      {/* Decorative background elements */}
      <div className="absolute -top-20 left-0 w-64 h-64 bg-sky-400/20 rounded-full blur-3xl mix-blend-multiply dark:mix-blend-screen animate-pulse" />
      <div className="absolute top-40 right-0 w-72 h-72 bg-amber-400/20 rounded-full blur-3xl mix-blend-multiply dark:mix-blend-screen animate-pulse" style={{ animationDelay: '1s' }} />

      <div className="text-center space-y-6 relative z-10">
        <motion.div 
          initial={{ scale: 0.8, rotate: -10 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", bounce: 0.5 }}
          className="w-24 h-24 bg-gradient-to-br from-sky-400 to-indigo-500 text-white rounded-[2rem] shadow-xl shadow-sky-500/30 flex items-center justify-center mx-auto mb-6 transform rotate-3 hover:rotate-6 transition-transform cursor-default"
        >
          <GraduationCap size={48} />
        </motion.div>
        
        <h2 className="text-5xl sm:text-6xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-600 dark:from-sky-400 dark:via-indigo-400 dark:to-purple-400 drop-shadow-sm">
          Portal da Educação
        </h2>
        
        <p className="text-xl text-neutral-600 dark:text-neutral-300 max-w-2xl mx-auto font-medium">
          Um universo de aprendizado e diversão espera por você! 🚀
          <br/>Escolha quem você é para começar a aventura:
        </p>
      </div>

      <div className="max-w-xl mx-auto px-4 relative z-10 mb-8">
        <a 
          href="/cmei"
          className="group flex items-center justify-between p-5 bg-gradient-to-r from-pink-500 to-rose-500 rounded-[2rem] shadow-xl shadow-pink-500/20 hover:shadow-pink-500/40 hover:-translate-y-1 transition-all duration-300 text-left"
        >
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center text-white shrink-0 group-hover:scale-110 transition-transform">
              <Baby size={28} />
            </div>
            <div>
              <h3 className="text-xl font-black text-white">Vagas no CMEI</h3>
              <p className="text-pink-100 text-xs sm:text-sm font-medium">Fila única e critérios de seleção.</p>
            </div>
          </div>
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-white shrink-0 group-hover:bg-white group-hover:text-pink-600 transition-colors">
            <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
          </div>
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 px-4 relative z-10">
        {/* Student Card - Highly playful */}
        <motion.button 
          whileHover={{ scale: 1.02, y: -5 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setActiveTab('student-login')}
          className="group text-left p-1.5 rounded-[2.5rem] bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 shadow-2xl shadow-orange-500/30 hover:shadow-orange-500/50 transition-all duration-300 relative overflow-hidden"
        >
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCI+PGNpcmNsZSBjeD0iMjAiIGN5PSIyMCIgcj0iMSIgZmlsbD0icmdiYSgyNTUsMjU1LDI1NSwwLjUpIi8+PC9zdmc+')] opacity-50 animate-[spin_60s_linear_infinite]" />
          
          <div className="bg-white/95 dark:bg-neutral-900/95 backdrop-blur-xl p-8 sm:p-10 rounded-[2.3rem] h-full relative z-10 border border-white/20">
            <div className="absolute top-6 right-6">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
              >
                <Sparkles size={40} className="text-amber-400 opacity-30" />
              </motion.div>
            </div>

            <div className="space-y-6">
              <motion.div 
                whileHover={{ rotate: 15, scale: 1.1 }}
                className="w-20 h-20 bg-gradient-to-br from-amber-300 to-orange-500 text-white rounded-3xl flex items-center justify-center shadow-lg shadow-amber-500/30"
              >
                <Star size={40} className="fill-current" />
              </motion.div>
              
              <div>
                <h3 className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-orange-600 mb-3">
                  Área do Aluno
                </h3>
                <div className="inline-flex px-4 py-1.5 bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 text-sm font-bold rounded-full mb-4">
                  1º ao 5º ano 👦👧
                </div>
                <p className="text-neutral-600 dark:text-neutral-400 text-base leading-relaxed font-medium">
                  Venha brincar, jogar e aprender! Ganhe medalhas, faça desafios incríveis e mostre que você é um super aluno! 🎮✨
                </p>
              </div>

              <div className="pt-4 flex items-center gap-3">
                <div className="h-12 px-6 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-black text-lg rounded-xl flex items-center gap-2 group-hover:pr-4 transition-all">
                  ENTRAR AGORA
                  <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </div>
          </div>
        </motion.button>

        {/* Teacher Card - Clean but vibrant */}
        <motion.button 
          whileHover={{ scale: 1.02, y: -5 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setActiveTab('teacher-login')}
          className="group text-left p-1.5 rounded-[2.5rem] bg-gradient-to-br from-indigo-400 via-blue-500 to-cyan-500 shadow-2xl shadow-blue-500/30 hover:shadow-blue-500/50 transition-all duration-300 relative overflow-hidden"
        >
          <div className="bg-white/95 dark:bg-neutral-900/95 backdrop-blur-xl p-8 sm:p-10 rounded-[2.3rem] h-full relative z-10 border border-white/20">
            <div className="absolute top-6 right-6">
              <BookOpen size={80} className="text-indigo-500 opacity-10 -rotate-12 group-hover:rotate-0 transition-transform duration-500" />
            </div>

            <div className="space-y-6">
              <motion.div 
                whileHover={{ rotate: -15, scale: 1.1 }}
                className="w-20 h-20 bg-gradient-to-br from-indigo-400 to-blue-600 text-white rounded-3xl flex items-center justify-center shadow-lg shadow-indigo-500/30"
              >
                <Brain size={40} />
              </motion.div>
              
              <div>
                <h3 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-blue-600 dark:from-indigo-400 dark:to-blue-400 mb-3">
                  Área do Professor
                </h3>
                <div className="inline-flex px-4 py-1.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-sm font-bold rounded-full mb-4">
                  Educadores 📚
                </div>
                <p className="text-neutral-600 dark:text-neutral-400 text-base leading-relaxed font-medium">
                  Acesse suas turmas, acompanhe o desenvolvimento dos alunos, baixe materiais e participe de formações exclusivas.
                </p>
              </div>

              <div className="pt-4 flex items-center gap-3">
                <div className="h-12 px-6 bg-gradient-to-r from-indigo-500 to-blue-500 text-white font-bold text-lg rounded-xl flex items-center gap-2 group-hover:pr-4 transition-all">
                  Acessar Painel
                  <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </div>
          </div>
        </motion.button>
      </div>
    </motion.div>
  );

  const renderStudentLogin = () => (
    <motion.div 
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="min-h-[100dvh] md:min-h-[calc(100vh-100px)] flex items-center justify-center p-3 sm:p-6 relative overflow-hidden"
    >
      {/* Background sutil e limpo */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-100/40 via-transparent to-transparent dark:from-amber-950/20" />
      </div>

      <div className="w-full max-w-md sm:max-w-lg relative z-10">
        <div className="bg-white/95 dark:bg-neutral-900/95 backdrop-blur-2xl p-5 sm:p-8 rounded-[2rem] sm:rounded-[2.5rem] shadow-xl shadow-amber-900/5 dark:shadow-black/50 border border-neutral-200/80 dark:border-neutral-800 relative">
          
          {/* Barra Superior Limpa */}
          <div className="flex items-center justify-between mb-1">
            <button 
              type="button"
              onClick={() => setActiveTab('home')}
              className="inline-flex items-center gap-1 text-xs font-bold text-neutral-500 hover:text-amber-600 dark:text-neutral-400 dark:hover:text-amber-400 p-1.5 -ml-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer"
            >
              <ChevronLeft size={18} />
              <span>Voltar</span>
            </button>
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-0.5 rounded-full border border-amber-200/60 dark:border-amber-800/60">
              Área do Aluno ⚡
            </span>
          </div>

          {/* Destaque Principal do Teddy Bear */}
          <div className="text-center mb-4 sm:mb-5">
            <TeddyLoginCharacter
              isUsernameFocused={isUsernameFocused}
              usernameLength={studentCpf.length}
              isPasswordFocused={isPasswordFocused}
              isPasswordVisible={true}
              isSuccess={isLoginSuccess}
              isFail={isLoginFail}
              className="mb-1"
            />
            <h2 className="text-2xl sm:text-3xl font-black text-neutral-900 dark:text-white tracking-tight">
              Portal do Aluno
            </h2>
            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 font-medium mt-1">
              Informe o CPF e a data de nascimento do aluno para acessar suas trilhas
            </p>
          </div>

          <form onSubmit={handleStudentLogin} className="space-y-4">
            {studentLoginError && (
              <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs font-bold animate-in fade-in slide-in-from-top-2">
                <AlertCircle size={16} className="shrink-0 text-rose-500 mt-0.5" />
                <span>{studentLoginError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300 ml-1">
                CPF do Aluno
              </label>
              <div className="relative group">
                <User size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-amber-500 transition-colors" />
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={14}
                  value={studentCpf}
                  onFocus={() => {
                    setIsUsernameFocused(true);
                    setIsPasswordFocused(false);
                  }}
                  onBlur={() => setIsUsernameFocused(false)}
                  onChange={(e) => {
                    setStudentCpf(formatCPF(e.target.value));
                    if (studentLoginError) setStudentLoginError(null);
                  }}
                  placeholder="000.000.000-00"
                  className="w-full pl-11 pr-4 py-3 sm:py-3.5 bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:border-amber-400 focus:bg-white dark:focus:bg-neutral-900 focus:ring-4 focus:ring-amber-400/10 outline-none transition-all font-semibold text-neutral-900 dark:text-white text-sm sm:text-base placeholder:text-neutral-400 shadow-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300 ml-1">
                Data de Nascimento
              </label>
              <div className="relative group">
                <Key size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-amber-500 transition-colors" />
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={studentBirthDate}
                  onFocus={() => {
                    setIsPasswordFocused(true);
                    setIsUsernameFocused(false);
                  }}
                  onBlur={() => setIsPasswordFocused(false)}
                  onChange={(e) => {
                    setStudentBirthDate(formatBirthDateInput(e.target.value));
                    if (studentLoginError) setStudentLoginError(null);
                  }}
                  placeholder="DD/MM/AAAA"
                  className="w-full pl-11 pr-4 py-3 sm:py-3.5 bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:border-amber-400 focus:bg-white dark:focus:bg-neutral-900 focus:ring-4 focus:ring-amber-400/10 outline-none transition-all font-semibold text-neutral-900 dark:text-white text-sm sm:text-base placeholder:text-neutral-400 shadow-sm"
                />
              </div>
            </div>

            <button 
              type="submit"
              disabled={isStudentLoggingIn}
              className="w-full mt-2 py-3.5 sm:py-4 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-white rounded-2xl font-black text-base shadow-lg shadow-amber-500/25 hover:shadow-amber-500/40 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-all flex justify-center items-center gap-2 cursor-pointer disabled:opacity-80 disabled:pointer-events-none"
            >
              <Zap size={20} className="text-yellow-200 fill-yellow-300 animate-pulse" />
              <span>{isStudentLoggingIn ? 'Entrando no Portal... 🚀' : 'Entrar no Portal'}</span>
              <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
            </button>
          </form>
        </div>
      </div>
    </motion.div>
  );

  const renderTeacherLogin = () => (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="min-h-[calc(100vh-100px)] flex items-center justify-center p-4 relative"
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-indigo-100/50 via-transparent to-transparent dark:from-indigo-900/20" />
        <div className="absolute bottom-0 right-0 w-full h-full bg-[radial-gradient(ellipse_at_bottom_right,_var(--tw-gradient-stops))] from-blue-100/50 via-transparent to-transparent dark:from-blue-900/20" />
      </div>

      <div className="w-full max-w-lg relative z-10">
        <div className="bg-white/95 dark:bg-neutral-900/95 backdrop-blur-3xl p-8 rounded-[2.5rem] shadow-2xl border border-white/50 dark:border-neutral-800/50">
          
          <button 
            onClick={() => setActiveTab('home')}
            className="w-10 h-10 rounded-full bg-white dark:bg-neutral-800 flex items-center justify-center text-neutral-500 hover:text-indigo-600 dark:hover:text-indigo-400 shadow-sm border border-neutral-100 dark:border-neutral-700 transition-colors mb-4 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>

          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-3xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-indigo-500/20">
              <Brain size={32} className="text-white" />
            </div>
            <h2 className="text-2xl md:text-3xl font-black text-neutral-900 dark:text-white">
              Acesso do Educador
            </h2>
            <p className="text-neutral-500 dark:text-neutral-400 mt-1 text-sm font-medium">
              Professores e Coordenadores da Rede Municipal
            </p>
          </div>

          {/* Mensagem de Erro */}
          {teacherLoginError && (
            <div className="mb-4 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 rounded-2xl flex items-center gap-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 animate-in fade-in duration-200">
              <AlertCircle size={16} className="shrink-0" />
              <span>{teacherLoginError}</span>
            </div>
          )}

          {/* Formulário de Login Direto */}
          <form onSubmit={handleTeacherLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-neutral-500 dark:text-neutral-400 uppercase tracking-widest pl-4">E-mail Profissional</label>
              <div className="relative">
                <FileText size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input 
                  type="email" 
                  required
                  value={teacherEmail}
                  onChange={(e) => setTeacherEmail(e.target.value)}
                  placeholder="seu.email@escola.gov.br"
                  className="w-full pl-12 pr-4 py-3.5 bg-neutral-50 dark:bg-neutral-950 border-2 border-neutral-100 dark:border-neutral-800 rounded-2xl focus:border-indigo-500 focus:bg-white dark:focus:bg-neutral-900 outline-none transition-colors font-semibold text-neutral-900 dark:text-white placeholder:text-neutral-400 placeholder:font-normal text-sm shadow-inner"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-neutral-500 dark:text-neutral-400 uppercase tracking-widest pl-4">Senha</label>
              <div className="relative">
                <Lock size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input 
                  type="password" 
                  required
                  value={teacherPassword}
                  onChange={(e) => setTeacherPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-12 pr-4 py-3.5 bg-neutral-50 dark:bg-neutral-950 border-2 border-neutral-100 dark:border-neutral-800 rounded-2xl focus:border-indigo-500 focus:bg-white dark:focus:bg-neutral-900 outline-none transition-colors font-semibold text-neutral-900 dark:text-white placeholder:text-neutral-400 placeholder:font-normal text-sm shadow-inner"
                />
              </div>
            </div>

            {/* Aviso Informativo Obrigatório para o Corpo Docente */}
            <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs text-amber-900 dark:text-amber-200 space-y-1 flex items-start gap-3">
              <Shield size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-black text-amber-800 dark:text-amber-300">Acesso Restrito ao Corpo Docente</p>
                <p className="text-[11px] leading-relaxed mt-0.5 opacity-90">
                  Acesso exclusivo para professores cadastrados pela Coordenação Pedagógica. Em caso de dúvidas, contate a Secretaria da sua escola.
                </p>
              </div>
            </div>

            {teacherResetInfo && (
              <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 rounded-2xl text-xs font-bold text-emerald-700 dark:text-emerald-300">
                {teacherResetInfo}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={isSendingReset}
                onClick={() => void handleTeacherPasswordReset()}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
              >
                {isSendingReset ? 'Enviando link...' : 'Esqueci minha senha'}
              </button>
            </div>

            <button 
              type="submit"
              disabled={isTeacherLoggingIn}
              className="w-full mt-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white py-4 rounded-2xl font-black text-base shadow-xl shadow-indigo-500/20 hover:shadow-indigo-500/40 hover:-translate-y-0.5 active:scale-95 transition-all flex justify-center items-center gap-2 cursor-pointer"
            >
              {isTeacherLoggingIn ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  <span>Autenticando...</span>
                </>
              ) : (
                <>
                  <span>Entrar no Painel</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

        </div>
      </div>
    </motion.div>
  );

  return (
    <div className={`min-h-[100dvh] transition-colors relative ${darkMode ? 'dark' : ''} ${(activeTab === 'home' || activeTab === 'student-login' || activeTab === 'teacher-login') ? 'pt-24 pb-20 px-4 md:px-8 bg-[#F4F4F2] dark:bg-neutral-950' : 'bg-edu-background'}`}>
      
      {['home', 'student-login', 'teacher-login'].includes(activeTab) && (
        <div className="absolute top-10 left-6 sm:left-10 z-50">
          <button 
            onClick={() => {
              if (activeTab === 'home') {
                window.location.href = '/';
              } else {
                setActiveTab('home');
              }
            }}
            className="flex items-center gap-2 p-3 bg-white dark:bg-neutral-900 rounded-2xl shadow-xl border border-neutral-100 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 hover:scale-105 hover:text-sky-600 dark:hover:text-sky-400 transition-all group"
          >
            <ChevronLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
            <span className="font-bold text-sm hidden sm:block">
              {activeTab === 'home' ? 'Voltar ao Início' : 'Voltar'}
            </span>
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {activeTab === 'home' && renderHome()}
        {activeTab === 'student-login' && renderStudentLogin()}
        {activeTab === 'teacher-login' && renderTeacherLogin()}
        {activeTab === 'student' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <StudentPortal
              initialStudent={authenticatedStudent || undefined}
              onBack={() => void handlePortalLogout()}
            />
          </motion.div>
        )}
        {activeTab === 'teacher' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <TeacherDashboard
              institutionId={currentInstitution?.id}
              onBack={() => void handlePortalLogout()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

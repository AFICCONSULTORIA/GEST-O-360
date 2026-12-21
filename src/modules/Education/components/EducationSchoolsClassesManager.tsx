import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Clock,
  Edit3,
  GraduationCap,
  Layers,
  Plus,
  School,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  EDUCATION_SHIFTS,
  EDUCATION_STAGES,
  EduClassRecord,
  EduSchoolRecord,
  schoolStructureService
} from '../services/schoolStructureService';
import { showToast } from '../../../components/ui/Toast';

interface EducationSchoolsClassesManagerProps {
  institutionId: string;
  institutionName?: string;
}

const STANDARD_FUNDAMENTAL_CLASSES = [
  '1º Ano A',
  '2º Ano A',
  '3º Ano A',
  '4º Ano A',
  '5º Ano A'
];

export const EducationSchoolsClassesManager: React.FC<EducationSchoolsClassesManagerProps> = ({
  institutionId,
  institutionName = 'Rede Municipal de Ensino'
}) => {
  const currentYear = new Date().getFullYear();
  const [schools, setSchools] = useState<EduSchoolRecord[]>([]);
  const [classes, setClasses] = useState<EduClassRecord[]>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [isLoading, setIsLoading] = useState(true);

  // Modal Escola
  const [isSchoolModalOpen, setIsSchoolModalOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<EduSchoolRecord | null>(null);
  const [schoolForm, setSchoolForm] = useState({
    name: '',
    principal_name: '',
    inep_code: '',
    phone: '',
    address: ''
  });

  // Modal Turma
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<EduClassRecord | null>(null);
  const [classForm, setClassForm] = useState<{
    name: string;
    stage: string;
    shift: EduClassRecord['shift'];
    academic_year: number;
    capacity: string;
    inep_code: string;
  }>({
    name: '',
    stage: EDUCATION_STAGES[2],
    shift: 'Matutino',
    academic_year: currentYear,
    capacity: '30',
    inep_code: ''
  });

  const loadAll = async () => {
    setIsLoading(true);
    const [schoolList, classList] = await Promise.all([
      schoolStructureService.listSchools(institutionId),
      schoolStructureService.listClasses(institutionId, { academicYear: selectedYear })
    ]);
    setSchools(schoolList);
    setClasses(classList);
    setSelectedSchoolId((prev) => {
      if (prev && schoolList.some((s) => s.id === prev)) return prev;
      return schoolList[0]?.id || '';
    });
    setIsLoading(false);
  };

  useEffect(() => {
    void loadAll();
  }, [institutionId, selectedYear]);

  const selectedSchool = useMemo(
    () => schools.find((s) => s.id === selectedSchoolId) || null,
    [schools, selectedSchoolId]
  );

  const schoolClasses = useMemo(
    () => classes.filter((c) => c.school_id === selectedSchoolId),
    [classes, selectedSchoolId]
  );

  const openNewSchool = () => {
    setEditingSchool(null);
    setSchoolForm({ name: '', principal_name: '', inep_code: '', phone: '', address: '' });
    setIsSchoolModalOpen(true);
  };

  const openEditSchool = (school: EduSchoolRecord) => {
    setEditingSchool(school);
    setSchoolForm({
      name: school.name,
      principal_name: school.principal_name || '',
      inep_code: school.inep_code || '',
      phone: school.phone || '',
      address: school.address || ''
    });
    setIsSchoolModalOpen(true);
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await schoolStructureService.upsertSchool(institutionId, {
      id: editingSchool?.id,
      ...schoolForm
    });
    if (res.error || !res.data) {
      showToast(res.error || 'Erro ao salvar escola.', 'error');
      return;
    }
    showToast(editingSchool ? 'Escola atualizada!' : 'Escola cadastrada com sucesso!', 'success');
    setIsSchoolModalOpen(false);
    setSelectedSchoolId(res.data.id);
    await loadAll();
  };

  const handleDeleteSchool = async (school: EduSchoolRecord) => {
    if (!window.confirm(`Remover a escola "${school.name}" e todas as suas turmas?`)) return;
    const res = await schoolStructureService.deleteSchool(institutionId, school.id);
    if (!res.ok) {
      showToast(res.error || 'Erro ao remover escola.', 'error');
      return;
    }
    showToast('Escola removida.', 'info');
    await loadAll();
  };

  const openNewClass = () => {
    if (!selectedSchoolId) {
      showToast('Cadastre ou selecione uma escola primeiro.', 'warning');
      return;
    }
    setEditingClass(null);
    setClassForm({
      name: '',
      stage: EDUCATION_STAGES[2],
      shift: 'Matutino',
      academic_year: selectedYear,
      capacity: '30',
      inep_code: ''
    });
    setIsClassModalOpen(true);
  };

  const openEditClass = (cls: EduClassRecord) => {
    setEditingClass(cls);
    setClassForm({
      name: cls.name,
      stage: cls.stage,
      shift: cls.shift,
      academic_year: cls.academic_year,
      capacity: cls.capacity ? String(cls.capacity) : '',
      inep_code: cls.inep_code || ''
    });
    setIsClassModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchoolId) return;
    const res = await schoolStructureService.upsertClass(institutionId, {
      id: editingClass?.id,
      school_id: selectedSchoolId,
      name: classForm.name,
      stage: classForm.stage,
      shift: classForm.shift,
      academic_year: classForm.academic_year,
      capacity: classForm.capacity ? Number(classForm.capacity) : null,
      inep_code: classForm.inep_code
    });
    if (res.error || !res.data) {
      showToast(res.error || 'Erro ao salvar turma.', 'error');
      return;
    }
    showToast(editingClass ? 'Turma atualizada!' : 'Turma criada com sucesso!', 'success');
    setIsClassModalOpen(false);
    await loadAll();
  };

  const handleSeedStandardClasses = async () => {
    if (!selectedSchoolId) return;
    let created = 0;
    for (const name of STANDARD_FUNDAMENTAL_CLASSES) {
      if (schoolClasses.some((c) => c.name.toLowerCase() === name.toLowerCase())) continue;
      const res = await schoolStructureService.upsertClass(institutionId, {
        school_id: selectedSchoolId,
        name,
        stage: EDUCATION_STAGES[2],
        shift: 'Matutino',
        academic_year: selectedYear,
        capacity: 30
      });
      if (res.data) created += 1;
    }
    if (created > 0) {
      showToast(`${created} turma(s) padrão criada(s) para ${selectedSchool?.name}!`, 'success');
      await loadAll();
    } else {
      showToast('As turmas padrão de 1º ao 5º Ano já existem nesta escola.', 'info');
    }
  };

  const handleDeleteClass = async (cls: EduClassRecord) => {
    if (!window.confirm(`Remover a turma "${cls.name}" (${cls.academic_year})?`)) return;
    const res = await schoolStructureService.deleteClass(institutionId, cls.id);
    if (!res.ok) {
      showToast(res.error || 'Erro ao remover turma.', 'error');
      return;
    }
    showToast('Turma removida.', 'info');
    await loadAll();
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <School size={24} />
          </div>
          <div>
            <h3 className="text-xl font-black text-neutral-900 dark:text-white">
              Estrutura da Rede: Escolas &amp; Turmas
            </h3>
            <p className="text-xs sm:text-sm text-neutral-500 mt-0.5">
              {institutionName} — Organize as unidades escolares e suas turmas por ano letivo (isolamento total por município e escola).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold">
            <Calendar size={14} className="text-neutral-500" />
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent outline-none font-black text-neutral-800 dark:text-neutral-100"
            >
              {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                <option key={yr} value={yr}>
                  Ano Letivo {yr}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={openNewSchool}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus size={15} />
            <span>Nova Escola</span>
          </button>
        </div>
      </div>

      {/* Grade 2 colunas: Escolas (esquerda) + Turmas da Escola (direita) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Lista de Escolas */}
        <div className="lg:col-span-5 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
              <Building2 size={14} />
              <span>Unidades Escolares ({schools.length})</span>
            </h4>
          </div>

          {isLoading ? (
            <div className="py-10 text-center text-xs text-neutral-400">Carregando escolas...</div>
          ) : schools.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-xs text-neutral-500">
              <School size={28} className="mx-auto text-neutral-300" />
              <p>Nenhuma escola cadastrada neste município ainda.</p>
              <button
                type="button"
                onClick={openNewSchool}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-black text-xs cursor-pointer"
              >
                Cadastrar Primeira Escola
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {schools.map((school) => {
                const count = classes.filter((c) => c.school_id === school.id).length;
                const isSelected = school.id === selectedSchoolId;
                return (
                  <div
                    key={school.id}
                    onClick={() => setSelectedSchoolId(school.id)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/80 dark:bg-indigo-500/10 border-indigo-400 dark:border-indigo-500/50 shadow-xs'
                        : 'bg-neutral-50/60 dark:bg-neutral-800/40 border-neutral-200/70 dark:border-neutral-800 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-black text-sm text-neutral-900 dark:text-white truncate">
                          {school.name}
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-0.5 truncate">
                          {school.principal_name ? `Direção: ${school.principal_name}` : 'Direção não informada'}
                          {school.inep_code ? ` · INEP ${school.inep_code}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[10px] font-black text-indigo-600 dark:text-indigo-400">
                          {count} turma{count === 1 ? '' : 's'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditSchool(school)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-indigo-600 hover:bg-white dark:hover:bg-neutral-800 cursor-pointer"
                          title="Editar escola"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSchool(school)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-white dark:hover:bg-neutral-800 cursor-pointer"
                          title="Remover escola"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Turmas da Escola Selecionada */}
        <div className="lg:col-span-7 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-black text-neutral-900 dark:text-white flex items-center gap-2">
                <Layers size={16} className="text-indigo-500" />
                <span>
                  {selectedSchool ? `Turmas — ${selectedSchool.name}` : 'Selecione uma escola'}
                </span>
              </h4>
              <p className="text-[11px] text-neutral-500">
                Ano letivo {selectedYear} · Cada turma pertence exclusivamente à sua escola.
              </p>
            </div>

            {selectedSchool && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSeedStandardClasses()}
                  className="px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-500/20"
                >
                  <Sparkles size={13} />
                  <span>+ 1º ao 5º Ano</span>
                </button>
                <button
                  type="button"
                  onClick={openNewClass}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Nova Turma</span>
                </button>
              </div>
            )}
          </div>

          {!selectedSchool ? (
            <div className="py-14 text-center text-xs text-neutral-400">
              Selecione uma unidade escolar à esquerda para gerenciar suas turmas.
            </div>
          ) : schoolClasses.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-xs text-neutral-500 border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
              <GraduationCap size={28} className="mx-auto text-neutral-300" />
              <p className="font-bold">Nenhuma turma cadastrada em {selectedSchool.name} para {selectedYear}.</p>
              <p className="text-[11px] text-neutral-400">
                Clique em <strong>Nova Turma</strong> ou use o atalho <strong>+ 1º ao 5º Ano</strong>.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {schoolClasses.map((cls) => (
                <div
                  key={cls.id}
                  className="p-4 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-800/30 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-black text-sm text-neutral-900 dark:text-white flex items-center gap-2">
                      <span>{cls.name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300">
                        {cls.shift}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-500 mt-1 truncate">{cls.stage}</div>
                    <div className="text-[10px] text-neutral-400 mt-1 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} />
                        {cls.academic_year}
                      </span>
                      {cls.capacity ? <span>· Vagas: {cls.capacity}</span> : null}
                      {cls.inep_code ? <span>· INEP {cls.inep_code}</span> : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditClass(cls)}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-indigo-600 hover:bg-white dark:hover:bg-neutral-800 cursor-pointer"
                      title="Editar turma"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteClass(cls)}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-white dark:hover:bg-neutral-800 cursor-pointer"
                      title="Remover turma"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal: Escola */}
      {isSchoolModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSchool}
            className="w-full max-w-lg bg-white dark:bg-neutral-900 rounded-3xl p-6 border border-neutral-200 dark:border-neutral-800 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black text-neutral-900 dark:text-white">
                {editingSchool ? 'Editar Escola' : 'Cadastrar Nova Escola'}
              </h4>
              <button type="button" onClick={() => setIsSchoolModalOpen(false)}>
                <X size={18} className="text-neutral-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Nome da Unidade Escolar *
                </label>
                <input
                  required
                  value={schoolForm.name}
                  onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
                  placeholder="Ex: E.M. São José, CMEI Pequeno Príncipe..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Diretor(a)
                </label>
                <input
                  value={schoolForm.principal_name}
                  onChange={(e) => setSchoolForm({ ...schoolForm, principal_name: e.target.value })}
                  placeholder="Nome do(a) diretor(a)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Código INEP (8 dígitos)
                </label>
                <input
                  value={schoolForm.inep_code}
                  onChange={(e) => setSchoolForm({ ...schoolForm, inep_code: e.target.value })}
                  placeholder="Ex: 51042100"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Telefone
                </label>
                <input
                  value={schoolForm.phone}
                  onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })}
                  placeholder="(66) 3400-0000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Endereço
                </label>
                <input
                  value={schoolForm.address}
                  onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
                  placeholder="Rua, bairro..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              {editingSchool ? 'Salvar Escola' : 'Cadastrar Escola'}
            </button>
          </form>
        </div>
      )}

      {/* Modal: Turma */}
      {isClassModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveClass}
            className="w-full max-w-lg bg-white dark:bg-neutral-900 rounded-3xl p-6 border border-neutral-200 dark:border-neutral-800 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black text-neutral-900 dark:text-white">
                {editingClass ? 'Editar Turma' : `Nova Turma — ${selectedSchool?.name || ''}`}
              </h4>
              <button type="button" onClick={() => setIsClassModalOpen(false)}>
                <X size={18} className="text-neutral-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Nome da Turma *
                </label>
                <input
                  required
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                  placeholder="Ex: 3º Ano A, Pré II B..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Turno *
                </label>
                <select
                  value={classForm.shift}
                  onChange={(e) =>
                    setClassForm({ ...classForm, shift: e.target.value as EduClassRecord['shift'] })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                >
                  {EDUCATION_SHIFTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Etapa de Ensino
                </label>
                <select
                  value={classForm.stage}
                  onChange={(e) => setClassForm({ ...classForm, stage: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                >
                  {EDUCATION_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Capacidade de Alunos
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={classForm.capacity}
                  onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Código INEP da Turma
                </label>
                <input
                  value={classForm.inep_code}
                  onChange={(e) => setClassForm({ ...classForm, inep_code: e.target.value })}
                  placeholder="Opcional"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              {editingClass ? 'Salvar Turma' : 'Criar Turma'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

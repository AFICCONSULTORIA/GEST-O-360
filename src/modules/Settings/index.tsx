import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Edit2, Trash2, X, Shield, KeyRound, Search } from 'lucide-react';
import { supabase, signUpNewUser } from '../../lib/supabase';
import { showToast } from '../../components/ui/Toast';
import { AdminUser, Institution, View, Department } from '../../types';
import { isDemoEnvironment } from '../../lib/demoManager';
import { GranularPermissionsModal } from './components/GranularPermissionsModal';
import {
  ALL_PERMISSIONS_LIST,
  countActivePermissions,
  normalizeSearchText
} from './components/permissionsCatalog';
import { dispatchDepartmentsUpdated } from '../../lib/api/departments';


export const SettingsModule = ({ 
  users, 
  setUsers, 
  institutions, 
  setInstitutions,
  departments,
  setDepartments,
  currentUser
}: { 
  users: AdminUser[], 
  setUsers: (u: AdminUser[]) => void, 
  institutions: Institution[], 
  setInstitutions: (i: Institution[]) => void,
  departments: Department[],
  setDepartments: (d: Department[]) => void,
  currentUser?: AdminUser | null
}) => {
  const [activeTab, setActiveTab] = React.useState<'users' | 'institutions' | 'departments'>('users');
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<AdminUser | null>(null);
  const [managingPermissionsUser, setManagingPermissionsUser] = React.useState<AdminUser | null>(null);
  const [userSearch, setUserSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<string>('all');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');

  const filteredUsers = React.useMemo(() => {
    const query = normalizeSearchText(userSearch);
    return users.filter(u => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!query) return true;
      const deptName = departments.find(d => d.id === u.department_id)?.name ?? '';
      const instName = institutions.find(i => i.id === u.institution_id)?.name ?? '';
      const haystack = normalizeSearchText(`${u.name} ${u.email} ${u.role} ${deptName} ${instName}`);
      return haystack.includes(query);
    });
  }, [users, userSearch, roleFilter, statusFilter, departments, institutions]);
  
  const [formData, setFormData] = React.useState({
    name: '',
    email: '',
    role: 'Visualizador' as AdminUser['role'],
    status: 'Ativo' as AdminUser['status'],
    password: '',
    permissions: [] as View[],
    institution_id: '',
    department_id: '',
    subject: '',
    classes: [] as string[]
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingUser) {
      const updatedUser = { ...editingUser, ...formData };
      setUsers(users.map(u => u.id === editingUser.id ? updatedUser : u));
      
      const { error } = await supabase.from('admin_users').update({
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        status: updatedUser.status,
        permissions: updatedUser.permissions,
        institution_id: updatedUser.institution_id || null,
        department_id: updatedUser.department_id || null
        // TODO: Migrar banco para adicionar subject e classes
        // subject: updatedUser.subject || null,
        // classes: updatedUser.classes || null
      }).eq('id', updatedUser.id);
      
      if (error) {
        showToast('Erro ao salvar nível de acesso no banco de dados: ' + error.message, 'error');
        console.error("Update error:", error);
      }
    } else {
      let finalUserId: string = crypto.randomUUID ? crypto.randomUUID() : crypto.randomUUID();
      
      try {
        const { data, error } = await signUpNewUser(formData.email, formData.password);
        if (error) {
          if (error.status === 422 || error.message.toLowerCase().includes('already registered')) {
            showToast('Usuário já registrado no Auth. Vinculando...', 'info');
            // Mantém o finalUserId gerado para a tabela admin_users
          } else {
            showToast('Erro ao criar usuário no Supabase: ' + error.message, 'error');
            return;
          }
        } else if (data?.user) {
          finalUserId = data.user.id;
        }
      } catch (err) {
        console.error("Erro no signUp:", err);
      }

      const newUser: AdminUser = {
        ...formData,
        id: finalUserId,
        lastLogin: 'Nunca'
      };
      setUsers([...users, newUser]);
      
      await supabase.from('admin_users').insert({
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        status: newUser.status,
        last_login: newUser.lastLogin,
        permissions: newUser.permissions,
        institution_id: newUser.institution_id || null,
        department_id: newUser.department_id || null
        // TODO: Migrar banco para adicionar subject e classes
        // subject: newUser.subject || null,
        // classes: newUser.classes || null
      });
    }
    setIsModalOpen(false);
    setEditingUser(null);
  };

  const handleEdit = (u: AdminUser) => {
    setEditingUser(u);
    setFormData({ 
      name: u.name, 
      email: u.email, 
      role: u.role, 
      status: u.status, 
      password: '', 
      permissions: u.permissions || [], 
      institution_id: u.institution_id || '',
      department_id: u.department_id || '',
      subject: u.subject || '',
      classes: u.classes || []
    });
    setIsModalOpen(true);
  };

  const handleResetPassword = async (user: AdminUser) => {
    if (!confirm(`Gerar uma nova senha temporária aleatória para ${user.name}? O usuário deverá alterá-la no próximo login.`)) {
      return;
    }

    const isUUID = (str: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

    if (!isUUID(user.id) || isDemoEnvironment()) {
      showToast('Redefinição administrativa disponível apenas para contas autenticadas em produção.', 'info');
      return;
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        showToast('Sessão expirada. Faça login novamente para redefinir senhas.', 'error');
        return;
      }

      const resp = await fetch('/api/admin-reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ targetUserId: user.id }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        temporaryPassword?: string;
        error?: string;
      };

      if (!resp.ok || !payload.ok || !payload.temporaryPassword) {
        showToast(payload.error || 'Não foi possível redefinir a senha do usuário.', 'error');
        return;
      }

      setUsers(users.map(u => (u.id === user.id ? { ...u, lastLogin: 'Nunca' } : u)));

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload.temporaryPassword).catch(() => undefined);
      }

      window.prompt(
        `Senha temporária única gerada para ${user.name} (já copiada para a área de transferência). Entregue por canal seguro; a troca será exigida no próximo login:`,
        payload.temporaryPassword,
      );
      showToast('Senha temporária gerada com sucesso! Troca obrigatória ativada no próximo login.', 'success');
    } catch (err: unknown) {
      console.error('Erro inesperado ao redefinir senha:', err);
      showToast('Erro de comunicação ao solicitar redefinição de senha.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja remover este usuário permanentemente?')) {
      setUsers(users.filter(u => u.id !== id));
      await supabase.from('admin_users').delete().eq('id', id);
    }
  };

  const [isDeptModalOpen, setIsDeptModalOpen] = React.useState(false);
  const [editingDept, setEditingDept] = React.useState<Department | null>(null);
  const [deptFormData, setDeptFormData] = React.useState({ name: '', institution_id: '' });

  const handleDeptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingDept) {
      const updated = { ...editingDept, ...deptFormData };
      setDepartments(departments.map(d => d.id === editingDept.id ? updated : d));
      await supabase.from('departments').update({ name: updated.name, institution_id: updated.institution_id }).eq('id', updated.id).then(({ error }) => {
        if (error) console.error(error);
        else dispatchDepartmentsUpdated(updated.institution_id);
      });
    } else {
      const newDept: Department = {
        ...deptFormData,
        id: crypto.randomUUID()
      };
      setDepartments([...departments, newDept]);
      await supabase.from('departments').insert({ id: newDept.id, name: newDept.name, institution_id: newDept.institution_id }).then(({ error }) => {
        if (error) console.error(error);
        else dispatchDepartmentsUpdated(newDept.institution_id);
      });
    }
    setIsDeptModalOpen(false);
    setEditingDept(null);
  };

  const handleDeptDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja remover esta secretaria? Todos os servidores lotados nela ficarão sem lotação.')) {
      const { error } = await supabase.from('departments').delete().eq('id', id);
      if (error) {
        showToast(`Erro ao excluir secretaria: ${error.message}`, 'error');
        console.error(error);
      } else {
        setDepartments(departments.filter(d => d.id !== id));
        dispatchDepartmentsUpdated(currentUser?.institution_id);
        showToast('Secretaria removida com sucesso!', 'success');
      }
    }
  };

  const [isInstModalOpen, setIsInstModalOpen] = React.useState(false);
  const [editingInstitution, setEditingInstitution] = React.useState<Institution | null>(null);
  const [instFormData, setInstFormData] = React.useState({ name: '', subdomain: '' });

  const handleInstSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingInstitution) {
      const updated = { ...editingInstitution, ...instFormData };
      setInstitutions(institutions.map(i => i.id === editingInstitution.id ? updated : i));
      await supabase.from('institutions').update({ name: updated.name, subdomain: updated.subdomain }).eq('id', updated.id).then(({ error }) => { if (error) console.error(error) });
    } else {
      const newInst: Institution = {
        ...instFormData,
        id: crypto.randomUUID()
      };
      setInstitutions([...institutions, newInst]);
      await supabase.from('institutions').insert({ id: newInst.id, name: newInst.name, subdomain: newInst.subdomain }).then(({ error }) => { if (error) console.error(error) });
    }
    setIsInstModalOpen(false);
    setEditingInstitution(null);
  };

  const handleInstDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja remover esta instituição?')) {
      const { error } = await supabase.from('institutions').delete().eq('id', id);
      if (error) {
        showToast(`Erro ao excluir instituição: ${error.message}`, 'error');
        console.error(error);
      } else {
        setInstitutions(institutions.filter(i => i.id !== id));
        showToast('Instituição removida com sucesso!', 'success');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-4 justify-between items-center">
        <div>
          <h2 className="text-2xl font-black text-neutral-900 dark:text-neutral-100">Configurações</h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">Gerencie os usuários, instituições e permissões.</p>
        </div>
        <div className="flex flex-wrap bg-neutral-100 dark:bg-neutral-800 p-1 rounded-2xl">
          <button 
            onClick={() => setActiveTab('users')}
            className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'users' ? 'bg-white dark:bg-neutral-900 shadow-sm text-neutral-900 dark:text-white' : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'}`}
          >
            Usuários
          </button>
          <button 
            onClick={() => setActiveTab('departments')}
            className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'departments' ? 'bg-white dark:bg-neutral-900 shadow-sm text-neutral-900 dark:text-white' : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'}`}
          >
            Secretarias
          </button>
          {currentUser?.role === 'Super Admin' && (
            <button 
              onClick={() => setActiveTab('institutions')}
              className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'institutions' ? 'bg-white dark:bg-neutral-900 shadow-sm text-neutral-900 dark:text-white' : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'}`}
            >
              Instituições
            </button>
          )}
        </div>
        <button 
          onClick={() => {
            if (activeTab === 'users') {
              setEditingUser(null);
              setFormData({ name: '', email: '', role: 'Visualizador', status: 'Ativo', password: '', permissions: [], institution_id: currentUser?.institution_id || '', department_id: '', subject: '', classes: [] });
              setIsModalOpen(true);
            } else if (activeTab === 'departments') {
              setEditingDept(null);
              setDeptFormData({ name: '', institution_id: currentUser?.institution_id || (institutions.length > 0 ? institutions[0].id : '') });
              setIsDeptModalOpen(true);
            } else {
              setEditingInstitution(null);
              setInstFormData({ name: '', subdomain: '' });
              setIsInstModalOpen(true);
            }
          }}
          className="bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 px-6 py-3 rounded-2xl font-bold text-xs uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-neutral-900/20"
        >
          <span className="flex items-center gap-2">
            <Plus size={16} /> 
            {activeTab === 'users' ? 'Novo Usuário' : activeTab === 'departments' ? 'Nova Secretaria' : 'Nova Instituição'}
          </span>
        </button>
      </div>

      {activeTab === 'users' && (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl overflow-hidden shadow-sm">
        {/* Barra de Busca e Filtros de Usuários */}
        <div className="p-4 sm:p-5 border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/60 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              placeholder="Buscar por nome, e-mail ou secretaria..."
              className="w-full pl-9 pr-8 py-2 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {userSearch && (
              <button
                type="button"
                onClick={() => setUserSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 cursor-pointer"
                title="Limpar busca"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
              className="bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold text-neutral-700 dark:text-neutral-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Perfil: Todos</option>
              <option value="Super Admin">Super Admin</option>
              <option value="Admin">Admin</option>
              <option value="Prefeito">Prefeito</option>
              <option value="Editor">Editor</option>
              <option value="Visualizador">Visualizador</option>
              <option value="Professor">Professor</option>
            </select>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold text-neutral-700 dark:text-neutral-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Status: Todos</option>
              <option value="Ativo">Ativo</option>
              <option value="Inativo">Inativo</option>
            </select>

            {(userSearch || roleFilter !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setUserSearch('');
                  setRoleFilter('all');
                  setStatusFilter('all');
                }}
                className="px-3 py-2 rounded-xl text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
              >
                Limpar
              </button>
            )}

            <span className="text-[11px] font-bold text-neutral-400 px-1">
              {filteredUsers.length} de {users.length}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="bg-neutral-50/50 dark:bg-neutral-800/50 border-b border-neutral-100 dark:border-neutral-800">
                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Usuário</th>
                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Lotação / Prefeitura</th>
                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Nível & Módulos</th>
                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Status</th>
                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Último Acesso</th>
                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    Nenhum usuário encontrado com os filtros atuais.
                  </td>
                </tr>
              ) : filteredUsers.map(u => {
                const userInst = institutions.find(i => i.id === u.institution_id);
                const userDept = departments.find(d => d.id === u.department_id);
                const activeModulesCount = countActivePermissions(
                  u.permissions as unknown as string[] | undefined,
                  u.role
                );
                
                return (
                  <tr key={u.id} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-800/50 transition-colors">
                    <td className="p-5">
                      <div className="flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-500 dark:text-neutral-400 font-black shrink-0">
                          {(u.name || u.email).charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-sm text-neutral-900 dark:text-neutral-100">{u.name}</p>
                          <p className="text-xs text-neutral-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-5">
                      <div>
                        <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                          {userInst ? userInst.name.replace('Prefeitura Municipal de ', 'Prefeitura de ') : 'Global'}
                        </p>
                        <p className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400 mt-0.5">
                          {userDept ? userDept.name : 'Sem Secretaria'}
                        </p>
                      </div>
                    </td>
                    <td className="p-5">
                      <div className="flex flex-col items-start gap-1.5">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                          u.role === 'Super Admin' ? 'bg-purple-50 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400' :
                          u.role === 'Admin' ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400' :
                          u.role === 'Editor' ? 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400' :
                          'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400'
                        }`}>
                          {u.role}
                        </span>
                        <button
                          type="button"
                          onClick={() => setManagingPermissionsUser(u)}
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          title="Clique para gerenciar as permissões deste usuário"
                        >
                          {u.role === 'Super Admin'
                            ? 'Acesso Total'
                            : `${activeModulesCount} / ${ALL_PERMISSIONS_LIST.length} módulos`}
                        </button>
                      </div>
                    </td>
                    <td className="p-5">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center w-max gap-1.5 ${
                        u.status === 'Ativo' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'
                      }`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${u.status === 'Ativo' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {u.status}
                      </span>
                    </td>
                    <td className="p-5">
                      <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{u.lastLogin}</p>
                    </td>
                  <td className="p-5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button 
                        type="button"
                        onClick={() => setManagingPermissionsUser(u)} 
                        className="px-3 py-1.5 text-indigo-600 dark:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200/60 dark:border-indigo-800/60 rounded-xl transition-all flex items-center gap-1.5 text-[11px] font-black cursor-pointer"
                        title="Gerenciar Permissões por Módulo"
                      >
                        <Shield size={14} />
                        <span>Permissões</span>
                      </button>
                      {(currentUser?.role === 'Super Admin' || currentUser?.role === 'Admin') && (
                        <button 
                          type="button"
                          onClick={() => handleResetPassword(u)} 
                          className="p-2 text-neutral-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/10 rounded-xl transition-all cursor-pointer"
                          title="Restaurar Senha Padrão"
                        >
                          <KeyRound size={16} />
                        </button>
                      )}
                      <button type="button" onClick={() => handleEdit(u)} className="p-2 text-neutral-400 hover:text-sky-500 hover:bg-sky-50 dark:hover:bg-sky-500/10 rounded-xl transition-all cursor-pointer" title="Editar Usuário">
                        <Edit2 size={16} />
                      </button>
                      <button type="button" onClick={() => handleDelete(u.id)} className="p-2 text-neutral-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-all cursor-pointer" title="Excluir Usuário">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {activeTab === 'institutions' && (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50/50 dark:bg-neutral-800/50 border-b border-neutral-100 dark:border-neutral-800">
                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Instituição</th>
                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Subdomínio</th>
                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {institutions.map(inst => (
                <tr key={inst.id} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-800/50 transition-colors">
                  <td className="p-6">
                    <p className="font-bold text-sm text-neutral-900 dark:text-neutral-100">{inst.name}</p>
                  </td>
                  <td className="p-6">
                    <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400">{inst.subdomain || '-'}</p>
                  </td>
                  <td className="p-6 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button onClick={() => { setEditingInstitution(inst); setInstFormData({ name: inst.name, subdomain: inst.subdomain || '' }); setIsInstModalOpen(true); }} className="p-2 text-neutral-400 hover:text-sky-500 hover:bg-sky-50 dark:hover:bg-sky-500/10 rounded-xl transition-all">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => handleInstDelete(inst.id)} className="p-2 text-neutral-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-all">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {activeTab === 'departments' && (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50/50 dark:bg-neutral-800/50 border-b border-neutral-100 dark:border-neutral-800">
                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Secretaria</th>
                {currentUser?.role === 'Super Admin' && (
                  <th className="p-6 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Instituição</th>
                )}
                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {departments
                .filter(dept => currentUser?.role === 'Super Admin' ? true : dept.institution_id === currentUser?.institution_id)
                .map(dept => {
                  const inst = institutions.find(i => i.id === dept.institution_id);
                  return (
                    <tr key={dept.id} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-800/50 transition-colors">
                      <td className="p-6">
                        <p className="font-bold text-sm text-neutral-900 dark:text-neutral-100">{dept.name}</p>
                      </td>
                      {currentUser?.role === 'Super Admin' && (
                        <td className="p-6">
                          <p className="text-xs text-neutral-500">{inst ? inst.name : 'Nenhum'}</p>
                        </td>
                      )}
                      <td className="p-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button 
                            onClick={() => { 
                              setEditingDept(dept); 
                              setDeptFormData({ name: dept.name, institution_id: dept.institution_id }); 
                              setIsDeptModalOpen(true); 
                            }} 
                            className="p-2 text-neutral-400 hover:text-sky-500 hover:bg-sky-50 dark:hover:bg-sky-500/10 rounded-xl transition-all"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button onClick={() => handleDeptDelete(dept.id)} className="p-2 text-neutral-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-all">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      <AnimatePresence>
        {isInstModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-neutral-900 w-full max-w-lg rounded-[40px] p-10 shadow-2xl space-y-8"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-2xl font-black text-neutral-900 dark:text-neutral-100">{editingInstitution ? 'Editar Instituição' : 'Nova Instituição'}</h3>
                  <p className="text-sm text-neutral-500 mt-1">Preencha o nome da instituição.</p>
                </div>
                <button onClick={() => setIsInstModalOpen(false)} className="p-2 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-all">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleInstSubmit} className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Nome da Instituição</label>
                    <input 
                      required
                      type="text" 
                      value={instFormData.name}
                      onChange={e => setInstFormData({ ...instFormData, name: e.target.value })}
                      className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Subdomínio (ex: torixoreu)</label>
                    <input 
                      required
                      type="text" 
                      placeholder="Apenas letras minúsculas"
                      value={instFormData.subdomain}
                      onChange={e => setInstFormData({ ...instFormData, subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                      className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm font-mono outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                    />
                  </div>
                </div>
                <div className="pt-4 flex gap-3">
                  <button type="button" onClick={() => setIsInstModalOpen(false)} className="flex-1 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-all">Cancelar</button>
                  <button type="submit" className="flex-1 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-xl shadow-neutral-900/20 hover:scale-105 transition-all">Salvar Instituição</button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {isDeptModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-neutral-900 w-full max-w-lg rounded-[40px] p-10 shadow-2xl space-y-8"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-2xl font-black text-neutral-900 dark:text-neutral-100">{editingDept ? 'Editar Secretaria' : 'Nova Secretaria'}</h3>
                  <p className="text-sm text-neutral-500 mt-1">Preencha os dados da secretaria.</p>
                </div>
                <button onClick={() => setIsDeptModalOpen(false)} className="p-2 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-all">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleDeptSubmit} className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Nome da Secretaria</label>
                    <input 
                      required
                      type="text" 
                      placeholder="Ex: Secretaria Municipal de Educação"
                      value={deptFormData.name}
                      onChange={e => setDeptFormData({ ...deptFormData, name: e.target.value })}
                      className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                    />
                  </div>
                  {currentUser?.role === 'Super Admin' && (
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Instituição</label>
                      <select 
                        required
                        value={deptFormData.institution_id}
                        onChange={e => setDeptFormData({ ...deptFormData, institution_id: e.target.value })}
                        className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                      >
                        <option value="">Selecione uma instituição</option>
                        {institutions.map(inst => (
                          <option key={inst.id} value={inst.id}>{inst.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <div className="pt-4 flex gap-3">
                  <button type="button" onClick={() => setIsDeptModalOpen(false)} className="flex-1 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-all">Cancelar</button>
                  <button type="submit" className="flex-1 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-xl shadow-neutral-900/20 hover:scale-105 transition-all">Salvar Secretaria</button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-neutral-900 w-full max-w-lg rounded-[40px] p-10 shadow-2xl space-y-8"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-2xl font-black text-neutral-900 dark:text-neutral-100">{editingUser ? 'Editar Usuário' : 'Novo Usuário'}</h3>
                  <p className="text-sm text-neutral-500 mt-1">Preencha os dados do usuário.</p>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="p-2 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-all">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Nome Completo</label>
                    <input 
                      required
                      type="text" 
                      value={formData.name}
                      onChange={e => setFormData({...formData, name: e.target.value})}
                      className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Email (Login)</label>
                    <input 
                      required
                      type="email" 
                      value={formData.email}
                      onChange={e => setFormData({...formData, email: e.target.value})}
                      className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Instituição</label>
                    <select 
                      value={formData.institution_id}
                      onChange={e => setFormData({...formData, institution_id: e.target.value, department_id: ''})}
                      className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                    >
                      <option value="">Sem Instituição</option>
                      {institutions.map(inst => (
                        <option key={inst.id} value={inst.id}>{inst.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Secretaria (Lotação)</label>
                    <select 
                      value={formData.department_id}
                      disabled={!formData.institution_id}
                      onChange={e => setFormData({...formData, department_id: e.target.value})}
                      className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white disabled:opacity-50"
                    >
                      <option value="">Sem Secretaria / Lotação</option>
                      {departments
                        .filter(dept => dept.institution_id === formData.institution_id)
                        .map(dept => (
                          <option key={dept.id} value={dept.id}>{dept.name}</option>
                        ))
                      }
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Nível de Acesso</label>
                      <select 
                        value={formData.role}
                        onChange={e => setFormData({...formData, role: e.target.value as AdminUser['role']})}
                        className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                      >
                        <option value="Super Admin">Super Admin (Global)</option>
                        <option value="Admin">Admin</option>
                        <option value="Prefeito">Prefeito</option>
                        <option value="Editor">Editor</option>
                        <option value="Visualizador">Visualizador</option>
                        <option value="Professor">Professor</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Status</label>
                      <select 
                        value={formData.status}
                        onChange={e => setFormData({...formData, status: e.target.value as AdminUser['status']})}
                        className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                      >
                        <option value="Ativo">Ativo</option>
                        <option value="Inativo">Inativo</option>
                      </select>
                    </div>
                  </div>
                  
                  {formData.role === 'Professor' && (
                    <div className="grid grid-cols-2 gap-4 border-t border-neutral-100 dark:border-neutral-800 pt-4 mt-2">
                      <div>
                        <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Disciplina</label>
                        <input 
                          type="text" 
                          placeholder="Ex: Matemática"
                          value={formData.subject}
                          onChange={e => setFormData({...formData, subject: e.target.value})}
                          className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 ml-1">Turmas (separadas por vírgula)</label>
                        <input 
                          type="text" 
                          placeholder="Ex: 4A, 5B"
                          value={formData.classes.join(', ')}
                          onChange={e => setFormData({...formData, classes: e.target.value.split(',').map(s => s.trim()).filter(Boolean)})}
                          className="w-full mt-1 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 px-5 py-3.5 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-neutral-900/5 dark:focus:ring-white/5 dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 flex gap-3">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-all">Cancelar</button>
                  <button type="submit" className="flex-1 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-xl shadow-neutral-900/20 hover:scale-105 transition-all">Salvar Usuário</button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {managingPermissionsUser && (
        <GranularPermissionsModal
          user={managingPermissionsUser}
          allUsers={users}
          departmentName={departments.find(d => d.id === managingPermissionsUser.department_id)?.name}
          isOpen={!!managingPermissionsUser}
          onClose={() => setManagingPermissionsUser(null)}
          onSave={async (newPermissions) => {
            const updatedUser = { ...managingPermissionsUser, permissions: newPermissions as unknown as View[] };
            setUsers(users.map(u => u.id === managingPermissionsUser.id ? updatedUser : u));
            const { error } = await supabase
              .from('admin_users')
              .update({ permissions: newPermissions })
              .eq('id', managingPermissionsUser.id);
            if (error) {
              showToast('Erro ao salvar permissões no banco de dados: ' + error.message, 'error');
              console.error("Update permissions error:", error);
            } else {
              showToast('Permissões granulares salvas com sucesso!', 'success');
            }
          }}
        />
      )}
    </div>
  );
};




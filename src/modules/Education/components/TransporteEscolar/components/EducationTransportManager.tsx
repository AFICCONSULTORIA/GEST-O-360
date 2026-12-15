import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bus,
  ClipboardList,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Gauge,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  Route as RouteIcon,
  Search,
  Smartphone,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { showToast } from '../../../../../components/ui/Toast';
import { transportService } from '../services/transportService';
import type {
  SchoolAttendanceRecord,
  SchoolBus,
  SchoolRoute,
  SchoolStop,
  SchoolTransportStudent,
  SchoolTrip,
  TransportShift,
} from '../types';
import { LiveBusMap } from './LiveBusMap';
import { MonitorBusApp } from './MonitorBusApp';
import { TransportAttendanceDiary } from './TransportAttendanceDiary';

interface EducationTransportManagerProps {
  institutionId?: string;
  currentUserName?: string;
}

type TransportSubTab = 'realtime' | 'monitor' | 'diary' | 'routes' | 'fleet' | 'students';

export const EducationTransportManager: React.FC<EducationTransportManagerProps> = ({
  institutionId = 'inst_1',
  currentUserName,
}) => {
  const [subTab, setSubTab] = useState<TransportSubTab>('realtime');
  const [loading, setLoading] = useState(true);
  const [buses, setBuses] = useState<SchoolBus[]>([]);
  const [routes, setRoutes] = useState<SchoolRoute[]>([]);
  const [stops, setStops] = useState<SchoolStop[]>([]);
  const [students, setStudents] = useState<SchoolTransportStudent[]>([]);
  const [trips, setTrips] = useState<SchoolTrip[]>([]);
  const [attendance, setAttendance] = useState<SchoolAttendanceRecord[]>([]);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [autoRefreshLive, setAutoRefreshLive] = useState(true);
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [fleetFilter, setFleetFilter] = useState<'all' | 'online' | 'trip'>('all');
  const [fleetSearch, setFleetSearch] = useState<string>('');

  // Forms state
  const [showBusForm, setShowBusForm] = useState(false);
  const [editingBusId, setEditingBusId] = useState<string | null>(null);
  const [busForm, setBusForm] = useState({
    prefix: '',
    plate: '',
    model: '',
    capacity: 44,
    driver_name: '',
    driver_phone: '',
    monitor_name: '',
    monitor_phone: '',
    tracker_device_id: '',
  });

  const [showRouteForm, setShowRouteForm] = useState(false);
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [routeForm, setRouteForm] = useState({
    name: '',
    code: '',
    shift: 'manha' as TransportShift,
    school_name: '',
    bus_id: '',
    departure_time: '06:30',
    arrival_time: '07:20',
  });

  const [selectedRouteForStops, setSelectedRouteForStops] = useState<string>('');
  const [stopForm, setStopForm] = useState({
    name: '',
    reference_note: '',
    estimated_time: '06:40',
    is_rural: true,
    lat: '',
    lng: '',
  });

  const [showStudentForm, setShowStudentForm] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentRouteFilter, setStudentRouteFilter] = useState('');
  const [studentForm, setStudentForm] = useState({
    student_name: '',
    student_cpf: '',
    guardian_name: '',
    guardian_cpf: '',
    guardian_phone: '',
    birth_date: '',
    school_name: '',
    route_id: '',
    stop_id: '',
    shift: 'manha' as TransportShift,
    uses_outbound: true,
    uses_inbound: true,
  });

  const refreshData = useCallback(async () => {
    const data = await transportService.loadAll(institutionId);
    setBuses(data.buses);
    setRoutes(data.routes);
    setStops(data.stops);
    setStudents(data.students);
    setTrips(data.trips);
    setAttendance(data.attendance);
    if (!selectedRouteForStops && data.routes[0]?.id) {
      setSelectedRouteForStops(data.routes[0].id);
    }
    setLastSyncTime(new Date().toLocaleTimeString('pt-BR'));
    setLoading(false);
  }, [institutionId, selectedRouteForStops]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Atualização automática a cada 5s na aba Tempo Real para acompanhar GPS do celular/rastreadores ao vivo
  useEffect(() => {
    if (subTab !== 'realtime' || !autoRefreshLive || simulating) return;
    const interval = setInterval(() => {
      refreshData();
    }, 5000);
    return () => clearInterval(interval);
  }, [subTab, autoRefreshLive, simulating, refreshData]);

  // Simulador de rastreador GPS para testes antes da compra dos aparelhos
  useEffect(() => {
    if (!simulating) return;
    const onlineBus = buses.find((b) => b.tracker_device_id) || buses[0];
    if (!onlineBus || !onlineBus.tracker_device_id) return;

    const interval = setInterval(async () => {
      const baseLat = onlineBus.last_lat ?? -16.1994;
      const baseLng = onlineBus.last_lng ?? -52.5556;
      const deltaLat = (Math.random() - 0.45) * 0.0018;
      const deltaLng = (Math.random() - 0.45) * 0.0018;
      const speed = Math.round(28 + Math.random() * 24);
      await transportService.ingestTrackerTelemetry(
        institutionId,
        onlineBus.tracker_device_id!,
        Number((baseLat + deltaLat).toFixed(6)),
        Number((baseLng + deltaLng).toFixed(6)),
        speed,
        true
      );
      await refreshData();
    }, 3500);

    return () => clearInterval(interval);
  }, [simulating, buses, institutionId, refreshData]);

  const activeTrips = useMemo(() => trips.filter((t) => t.status === 'em_andamento'), [trips]);
  const totalOnboard = useMemo(
    () =>
      attendance.filter(
        (a) => a.status === 'embarcou' && activeTrips.some((t) => t.id === a.trip_id)
      ).length,
    [attendance, activeTrips]
  );
  const onlineTrackers = useMemo(
    () => buses.filter((b) => b.tracker_status === 'online' || b.tracker_status === 'simulado').length,
    [buses]
  );

  const selectedBus = buses.find((b) => b.id === selectedBusId) || buses[0] || null;
  const selectedBusRoute = routes.find((r) => r.bus_id === selectedBus?.id);
  const selectedBusStops = useMemo(
    () =>
      stops
        .filter((s) => s.route_id === selectedBusRoute?.id)
        .sort((a, b) => a.order_index - b.order_index),
    [stops, selectedBusRoute?.id]
  );
  const selectedBusTrip = useMemo(
    () => trips.find((t) => t.bus_id === selectedBus?.id && t.status === 'em_andamento') || null,
    [trips, selectedBus?.id]
  );

  const filteredRealtimeBuses = useMemo(() => {
    const q = fleetSearch.trim().toLowerCase();
    return buses.filter((bus) => {
      const isOnline = bus.tracker_status === 'online' || bus.tracker_status === 'simulado';
      const hasTrip = trips.some((t) => t.bus_id === bus.id && t.status === 'em_andamento');
      if (fleetFilter === 'online' && !isOnline) return false;
      if (fleetFilter === 'trip' && !hasTrip) return false;
      if (q) {
        const route = routes.find((r) => r.bus_id === bus.id);
        const match =
          bus.prefix.toLowerCase().includes(q) ||
          bus.plate.toLowerCase().includes(q) ||
          (bus.driver_name || '').toLowerCase().includes(q) ||
          (route?.name || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [buses, trips, routes, fleetFilter, fleetSearch]);

  const formatSignalAge = (iso?: string | null): string => {
    if (!iso) return 'Sem sinal';
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 10) return 'agora';
    if (diffSec < 60) return `há ${diffSec}s`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `há ${diffMin} min`;
    return `há ${Math.floor(diffMin / 60)}h`;
  };

  const resetBusForm = () => {
    setEditingBusId(null);
    setBusForm({
      prefix: '',
      plate: '',
      model: '',
      capacity: 44,
      driver_name: '',
      driver_phone: '',
      monitor_name: '',
      monitor_phone: '',
      tracker_device_id: '',
    });
  };

  const handleEditBus = (bus: SchoolBus) => {
    setEditingBusId(bus.id);
    setBusForm({
      prefix: bus.prefix || '',
      plate: bus.plate || '',
      model: bus.model || '',
      capacity: bus.capacity || 44,
      driver_name: bus.driver_name || '',
      driver_phone: bus.driver_phone || '',
      monitor_name: bus.monitor_name || '',
      monitor_phone: bus.monitor_phone || '',
      tracker_device_id: bus.tracker_device_id || '',
    });
    setShowBusForm(true);
  };

  const handleDeleteBus = async (bus: SchoolBus) => {
    if (!window.confirm(`Excluir o veículo ${bus.prefix} (${bus.plate})?`)) return;
    await transportService.deleteBus(institutionId, bus.id);
    showToast(`Veículo ${bus.prefix} removido.`, 'success');
    await refreshData();
  };

  const handleSaveBus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!busForm.prefix || !busForm.plate || !busForm.driver_name) return;
    const existing = editingBusId ? buses.find((b) => b.id === editingBusId) : null;
    await transportService.saveBus(institutionId, {
      ...(existing || {}),
      ...busForm,
      id: editingBusId || undefined,
      tracker_status: existing?.tracker_status || 'offline',
      status: existing?.status || 'ativo',
    });
    resetBusForm();
    setShowBusForm(false);
    showToast(editingBusId ? 'Veículo e motorista atualizados!' : 'Veículo cadastrado na frota escolar!', 'success');
    await refreshData();
  };

  const resetRouteForm = () => {
    setEditingRouteId(null);
    setRouteForm({
      name: '',
      code: '',
      shift: 'manha',
      school_name: '',
      bus_id: '',
      departure_time: '06:30',
      arrival_time: '07:20',
    });
  };

  const handleEditRoute = (route: SchoolRoute) => {
    setEditingRouteId(route.id);
    setRouteForm({
      name: route.name,
      code: route.code,
      shift: route.shift,
      school_name: route.school_name,
      bus_id: route.bus_id || '',
      departure_time: route.departure_time || '06:30',
      arrival_time: route.arrival_time || '07:20',
    });
    setShowRouteForm(true);
  };

  const handleDeleteRoute = async (route: SchoolRoute) => {
    if (!window.confirm(`Excluir a linha ${route.code} — ${route.name} e seus pontos?`)) return;
    await transportService.deleteRoute(institutionId, route.id);
    if (selectedRouteForStops === route.id) setSelectedRouteForStops('');
    showToast(`Linha ${route.code} removida.`, 'success');
    await refreshData();
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routeForm.name || !routeForm.code || !routeForm.school_name) return;
    const saved = await transportService.saveRoute(institutionId, {
      ...routeForm,
      id: editingRouteId || undefined,
      direction: 'ida_volta',
      bus_id: routeForm.bus_id || null,
      status: 'ativa',
    });
    setSelectedRouteForStops(saved.id);
    resetRouteForm();
    setShowRouteForm(false);
    showToast(editingRouteId ? 'Linha escolar atualizada!' : 'Linha escolar criada!', 'success');
    await refreshData();
  };

  const handleAddStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRouteForStops || !stopForm.name) return;
    const existingStops = stops.filter((s) => s.route_id === selectedRouteForStops);
    const maxOrder = existingStops.reduce((acc, s) => Math.max(acc, s.order_index), 0);
    await transportService.saveStop(institutionId, {
      route_id: selectedRouteForStops,
      name: stopForm.name,
      reference_note: stopForm.reference_note,
      order_index: maxOrder + 1,
      estimated_time: stopForm.estimated_time,
      is_rural: stopForm.is_rural,
      lat: stopForm.lat ? Number(stopForm.lat) : null,
      lng: stopForm.lng ? Number(stopForm.lng) : null,
    });
    setStopForm({ name: '', reference_note: '', estimated_time: '06:40', is_rural: true, lat: '', lng: '' });
    showToast('Ponto de parada adicionado à rota GPS!', 'success');
    await refreshData();
  };

  const handleDeleteStop = async (stop: SchoolStop) => {
    await transportService.deleteStop(institutionId, stop.id);
    showToast(`Ponto "${stop.name}" removido.`, 'success');
    await refreshData();
  };

  const resetStudentForm = () => {
    setEditingStudentId(null);
    setStudentForm({
      student_name: '',
      student_cpf: '',
      guardian_name: '',
      guardian_cpf: '',
      guardian_phone: '',
      birth_date: '',
      school_name: '',
      route_id: '',
      stop_id: '',
      shift: 'manha',
      uses_outbound: true,
      uses_inbound: true,
    });
  };

  const handleEditStudent = (s: SchoolTransportStudent) => {
    setEditingStudentId(s.id);
    setStudentForm({
      student_name: s.student_name,
      student_cpf: s.student_cpf || '',
      guardian_name: s.guardian_name || '',
      guardian_cpf: s.guardian_cpf || '',
      guardian_phone: s.guardian_phone || '',
      birth_date: s.birth_date || '',
      school_name: s.school_name || '',
      route_id: s.route_id || '',
      stop_id: s.stop_id || '',
      shift: s.shift || 'manha',
      uses_outbound: s.uses_outbound,
      uses_inbound: s.uses_inbound,
    });
    setShowStudentForm(true);
  };

  const handleDeleteStudent = async (s: SchoolTransportStudent) => {
    if (!window.confirm(`Remover "${s.student_name}" do transporte escolar?`)) return;
    await transportService.deleteStudent(institutionId, s.id);
    showToast('Aluno removido do transporte.', 'success');
    await refreshData();
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentForm.student_name || !studentForm.birth_date || !studentForm.route_id) return;
    await transportService.saveStudent(institutionId, {
      ...studentForm,
      id: editingStudentId || undefined,
      stop_id: studentForm.stop_id || null,
      active: true,
    });
    resetStudentForm();
    setShowStudentForm(false);
    showToast(editingStudentId ? 'Dados do aluno atualizados!' : 'Aluno vinculado ao transporte escolar!', 'success');
    await refreshData();
  };

  const filteredStudents = students.filter((s) => {
    if (studentRouteFilter && s.route_id !== studentRouteFilter) return false;
    const q = studentSearch.toLowerCase();
    return (
      !q ||
      s.student_name.toLowerCase().includes(q) ||
      (s.guardian_name || '').toLowerCase().includes(q) ||
      s.school_name.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="bg-white dark:bg-neutral-900 rounded-3xl p-10 border border-neutral-100 dark:border-neutral-800 flex items-center justify-center gap-3 text-neutral-500">
        <RefreshCw className="animate-spin" size={20} />
        <span className="text-sm font-bold">Carregando central de Transporte Escolar...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Barra Superior de Ações e Sub-navegação */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 p-6 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'realtime', label: 'Mapa & Tempo Real', icon: Radio },
              { id: 'monitor', label: 'Chamada do Motorista', icon: Smartphone },
              { id: 'diary', label: 'Diário da Secretaria', icon: ClipboardList },
              { id: 'routes', label: 'Linhas & Rotas GPS', icon: RouteIcon },
              { id: 'fleet', label: 'Veículos & Motoristas', icon: Bus },
              { id: 'students', label: 'Alunos Vinculados', icon: Users },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer ${
                subTab === item.id
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
              }`}
            >
              <item.icon size={15} />
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('monitor')}
            className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 border cursor-pointer transition-all ${
              subTab === 'monitor'
                ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-300'
                : 'bg-white dark:bg-neutral-800 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/10'
            }`}
            title="Usar o GPS do seu celular como rastreador para testar o mapa ao vivo"
          >
            <Smartphone size={14} />
            GPS pelo Celular
          </button>

          <button
            type="button"
            onClick={() => setSimulating((s) => !s)}
            className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 border cursor-pointer transition-all ${
              simulating
                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300'
                : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
            }`}
            title="Simula pacotes GPS do rastreador para testar o mapa ao vivo"
          >
            <Navigation size={14} className={simulating ? 'animate-pulse text-emerald-600' : ''} />
            {simulating ? 'Simulador GPS Ativo' : 'Simular Rastreador GPS'}
          </button>

          <a
            href="/transporte"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-2xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-black flex items-center gap-2 hover:opacity-90"
          >
            <ExternalLink size={14} />
            Portal dos Pais (/transporte)
          </a>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-neutral-900 p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm">
          <p className="text-[11px] font-black uppercase tracking-wider text-neutral-400">Viagens Ativas</p>
          <p className="text-3xl font-black text-neutral-900 dark:text-white mt-1">{activeTrips.length}</p>
          <p className="text-xs text-emerald-600 font-bold mt-1 flex items-center gap-1">
            <Activity size={13} /> Em circulação agora
          </p>
        </div>
        <div className="bg-white dark:bg-neutral-900 p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm">
          <p className="text-[11px] font-black uppercase tracking-wider text-neutral-400">Alunos a Bordo</p>
          <p className="text-3xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{totalOnboard}</p>
          <p className="text-xs text-neutral-500 mt-1">De {students.length} cadastrados</p>
        </div>
        <div className="bg-white dark:bg-neutral-900 p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm">
          <p className="text-[11px] font-black uppercase tracking-wider text-neutral-400">Rastreadores GPS</p>
          <p className="text-3xl font-black text-neutral-900 dark:text-white mt-1">
            {onlineTrackers}/{buses.length}
          </p>
          <p className="text-xs text-neutral-500 mt-1">Frota 100% própria</p>
        </div>
        <div className="bg-white dark:bg-neutral-900 p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm">
          <p className="text-[11px] font-black uppercase tracking-wider text-neutral-400">Rotas & Pontos</p>
          <p className="text-3xl font-black text-neutral-900 dark:text-white mt-1">{routes.length}</p>
          <p className="text-xs text-neutral-500 mt-1">{stops.length} pontos de referência</p>
        </div>
      </div>

      {/* SUB-ABA 1: TEMPO REAL & MAPA */}
      {subTab === 'realtime' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Mapa Principal (8 colunas) */}
          <div className="xl:col-span-8 bg-white dark:bg-neutral-900 p-4 sm:p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-neutral-900 dark:text-white">
                    Central de Monitoramento GPS em Tempo Real
                  </h3>
                  {lastSyncTime && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-[10px] font-bold text-neutral-500">
                      <Clock size={10} /> {lastSyncTime}
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-500">
                  Acompanhe posição, velocidade e rastro ao vivo dos ônibus escolares em Torixoréu.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoRefreshLive((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 border cursor-pointer transition-all ${
                    autoRefreshLive
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 border-neutral-200 dark:border-neutral-700'
                  }`}
                  title="Atualiza o mapa automaticamente a cada 5 segundos para acompanhar o GPS do celular ou rastreadores"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      autoRefreshLive ? 'bg-emerald-500 animate-ping' : 'bg-neutral-400'
                    }`}
                  />
                  {autoRefreshLive ? 'Ao vivo (5s)' : 'Pausado'}
                </button>
                <button
                  type="button"
                  onClick={refreshData}
                  className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                  title="Atualizar posições agora"
                >
                  <RefreshCw size={15} />
                </button>
              </div>
            </div>

            <LiveBusMap
              buses={buses}
              stops={selectedBusStops}
              selectedBusId={selectedBus?.id}
              onSelectBus={(id) => setSelectedBusId(id)}
              heightClass="h-[520px] xl:h-[600px]"
            />
          </div>

          {/* Painel Lateral de Frota + Telemetria Detalhada (4 colunas) */}
          <div className="xl:col-span-4 space-y-4">
            {/* Lista de Veículos com Busca e Filtros */}
            <div className="bg-white dark:bg-neutral-900 p-4 sm:p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-neutral-900 dark:text-white flex items-center gap-2">
                  <Bus size={16} className="text-indigo-600" />
                  Frota Monitorada ({filteredRealtimeBuses.length})
                </h3>
                <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800 p-0.5 rounded-xl text-[10px] font-black">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'online', label: 'Online' },
                      { id: 'trip', label: 'Em Viagem' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFleetFilter(f.id)}
                      className={`px-2 py-1 rounded-lg cursor-pointer transition-all ${
                        fleetFilter === f.id
                          ? 'bg-white dark:bg-neutral-700 text-indigo-600 dark:text-white shadow-xs'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={fleetSearch}
                  onChange={(e) => setFleetSearch(e.target.value)}
                  placeholder="Filtrar por prefixo, placa ou motorista..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
                {filteredRealtimeBuses.length === 0 ? (
                  <p className="text-xs text-neutral-400 text-center py-6">
                    Nenhum ônibus encontrado para este filtro.
                  </p>
                ) : (
                  filteredRealtimeBuses.map((bus) => {
                    const route = routes.find((r) => r.bus_id === bus.id);
                    const trip = trips.find((t) => t.bus_id === bus.id && t.status === 'em_andamento');
                    const onboard = trip
                      ? attendance.filter((a) => a.trip_id === trip.id && a.status === 'embarcou').length
                      : 0;
                    const isSelected = selectedBus?.id === bus.id;
                    const isOnline = bus.tracker_status === 'online' || bus.tracker_status === 'simulado';

                    return (
                      <button
                        key={bus.id}
                        type="button"
                        onClick={() => setSelectedBusId(bus.id)}
                        className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10 shadow-xs'
                            : 'border-neutral-100 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                              }`}
                            />
                            <span className="text-xs font-black text-neutral-900 dark:text-white truncate">
                              {bus.prefix} • {bus.plate}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                              isOnline
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                            }`}
                          >
                            {isOnline ? `${Math.round(bus.last_speed_kmh || 0)} km/h` : 'Sem Sinal'}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-500 mt-1 truncate">
                          {route ? `${route.code} — ${route.name}` : 'Sem rota vinculada'}
                        </p>
                        <div className="flex items-center justify-between mt-2 text-[10px] font-bold text-neutral-500 dark:text-neutral-400">
                          <span className="truncate max-w-[60%]">{bus.driver_name || '—'}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            {trip && (
                              <span className="text-indigo-600 dark:text-indigo-400">{onboard} a bordo</span>
                            )}
                            <span>{formatSignalAge(bus.last_signal_at)}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Painel de Telemetria & Paradas do Ônibus Selecionado */}
            {selectedBus && (
              <div className="bg-white dark:bg-neutral-900 p-4 sm:p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Telemetria do Veículo
                    </p>
                    <h4 className="text-sm font-black text-neutral-900 dark:text-white">
                      {selectedBus.prefix} • {selectedBus.model || selectedBus.plate}
                    </h4>
                  </div>
                  {selectedBus.last_lat != null && selectedBus.last_lng != null && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${selectedBus.last_lat}, ${selectedBus.last_lng}`);
                        showToast('Coordenadas copiadas!', 'success');
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-[10px] font-black text-neutral-700 dark:text-neutral-200 flex items-center gap-1 cursor-pointer"
                      title="Copiar latitude e longitude"
                    >
                      <Copy size={11} /> Coords
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-100 dark:border-neutral-800">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase flex items-center gap-1">
                      <Gauge size={10} /> Veloc.
                    </p>
                    <p className="text-sm font-black text-neutral-900 dark:text-white mt-0.5">
                      {Math.round(selectedBus.last_speed_kmh || 0)} km/h
                    </p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-100 dark:border-neutral-800">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase flex items-center gap-1">
                      <Radio size={10} /> Sinal
                    </p>
                    <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {formatSignalAge(selectedBus.last_signal_at)}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-100 dark:border-neutral-800">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase">Status</p>
                    <p className="text-xs font-black text-indigo-600 dark:text-indigo-400 mt-1 truncate">
                      {selectedBusTrip ? 'Em Rota' : (selectedBus.last_speed_kmh || 0) > 2 ? 'Movendo' : 'Parado'}
                    </p>
                  </div>
                </div>

                {selectedBus.last_lat != null && selectedBus.last_lng != null && (
                  <p className="text-[11px] font-mono text-neutral-500 bg-neutral-50 dark:bg-neutral-800/60 px-3 py-1.5 rounded-xl flex items-center justify-between">
                    <span>
                      {selectedBus.last_lat.toFixed(6)}, {selectedBus.last_lng.toFixed(6)}
                    </span>
                    <a
                      href={`https://www.google.com/maps?q=${selectedBus.last_lat},${selectedBus.last_lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-600 dark:text-indigo-400 font-sans font-bold hover:underline"
                    >
                      Maps ↗
                    </a>
                  </p>
                )}

                {selectedBusStops.length > 0 && (
                  <div className="pt-1 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
                      Paradas da Rota ({selectedBusStops.length})
                    </p>
                    <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-1">
                      {selectedBusStops.map((stop) => (
                        <div
                          key={stop.id}
                          className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                              {stop.order_index}
                            </span>
                            <span className="font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                              {stop.name}
                            </span>
                          </div>
                          {stop.estimated_time && (
                            <span className="text-[10px] font-bold text-neutral-400 shrink-0">
                              {stop.estimated_time}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-ABA 2: CHAMADA DO MOTORISTA */}
      {subTab === 'monitor' && (
        <MonitorBusApp
          institutionId={institutionId}
          routes={routes}
          buses={buses}
          stops={stops}
          students={students}
          trips={trips}
          attendance={attendance}
          monitorDefaultName={currentUserName}
          onRefresh={refreshData}
        />
      )}

      {/* SUB-ABA 2B: DIÁRIO DE FREQUÊNCIA DA SECRETARIA */}
      {subTab === 'diary' && (
        <TransportAttendanceDiary institutionId={institutionId} routes={routes} />
      )}

      {/* SUB-ABA 3: LINHAS & ROTAS GPS */}
      {subTab === 'routes' && (() => {
        const activeRouteObj = routes.find((r) => r.id === selectedRouteForStops) || routes[0] || null;
        const activeRouteStops = stops
          .filter((s) => s.route_id === (activeRouteObj?.id || selectedRouteForStops))
          .sort((a, b) => a.order_index - b.order_index);

        return (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Coluna Esquerda: Cadastro e Lista de Linhas (5 cols) */}
            <div className="xl:col-span-5 bg-white dark:bg-neutral-900 p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-black text-neutral-900 dark:text-white flex items-center gap-2">
                    <RouteIcon size={17} className="text-indigo-600" />
                    Linhas Escolares ({routes.length})
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Selecione uma linha para desenhar o trajeto GPS e os pontos de parada.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (showRouteForm) {
                      resetRouteForm();
                      setShowRouteForm(false);
                    } else {
                      resetRouteForm();
                      setShowRouteForm(true);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {showRouteForm ? <X size={14} /> : <Plus size={14} />}
                  {showRouteForm ? 'Fechar' : 'Nova Linha'}
                </button>
              </div>

              {showRouteForm && (
                <form
                  onSubmit={handleSaveRoute}
                  className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-800 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      {editingRouteId ? 'Editar Linha Escolar' : 'Cadastrar Nova Linha'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Código *</label>
                      <input
                        required
                        placeholder="Ex: L-01"
                        value={routeForm.code}
                        onChange={(e) => setRouteForm({ ...routeForm, code: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Nome da Linha / Região *</label>
                      <input
                        required
                        placeholder="Ex: Linha Fazenda Boa Vista"
                        value={routeForm.name}
                        onChange={(e) => setRouteForm({ ...routeForm, name: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Escola de Destino *</label>
                      <input
                        required
                        placeholder="Ex: E.M. Monteiro Lobato"
                        value={routeForm.school_name}
                        onChange={(e) => setRouteForm({ ...routeForm, school_name: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Veículo & Motorista</label>
                      <select
                        value={routeForm.bus_id}
                        onChange={(e) => setRouteForm({ ...routeForm, bus_id: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                      >
                        <option value="">Sem veículo vinculado</option>
                        {buses.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.prefix} ({b.plate}) — {b.driver_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Turno</label>
                      <select
                        value={routeForm.shift}
                        onChange={(e) => setRouteForm({ ...routeForm, shift: e.target.value as TransportShift })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                      >
                        <option value="manha">Manhã</option>
                        <option value="tarde">Tarde</option>
                        <option value="noite">Noite</option>
                        <option value="integral">Integral</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Saída</label>
                      <input
                        type="time"
                        value={routeForm.departure_time}
                        onChange={(e) => setRouteForm({ ...routeForm, departure_time: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Chegada</label>
                      <input
                        type="time"
                        value={routeForm.arrival_time}
                        onChange={(e) => setRouteForm({ ...routeForm, arrival_time: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        resetRouteForm();
                        setShowRouteForm(false);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-600 dark:text-neutral-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                    >
                      {editingRouteId ? 'Salvar Alterações' : 'Cadastrar Linha'}
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
                {routes.map((route) => {
                  const bus = buses.find((b) => b.id === route.bus_id);
                  const stopCount = stops.filter((s) => s.route_id === route.id).length;
                  const studentCount = students.filter((s) => s.route_id === route.id).length;
                  const isSelected = (activeRouteObj?.id || selectedRouteForStops) === route.id;

                  return (
                    <div
                      key={route.id}
                      onClick={() => setSelectedRouteForStops(route.id)}
                      className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10 shadow-xs'
                          : 'border-neutral-100 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-lg bg-indigo-600 text-white text-[10px] font-black">
                              {route.code}
                            </span>
                            <span className="text-sm font-black text-neutral-900 dark:text-white truncate">
                              {route.name}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-500 mt-1">
                            {route.school_name} • {route.departure_time} → {route.arrival_time}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleEditRoute(route)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                            title="Editar linha"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRoute(route)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                            title="Excluir linha"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                        <span className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 uppercase text-[10px]">
                          {route.shift}
                        </span>
                        <span className="flex items-center gap-1">
                          <Bus size={11} className="text-indigo-500" />
                          {bus ? `${bus.prefix} (${bus.driver_name})` : 'Sem veículo'}
                        </span>
                        <span className="ml-auto text-neutral-500">
                          {stopCount} paradas • {studentCount} alunos
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Coluna Direita: Traçado GPS Curvado + Pontos da Linha (7 cols) */}
            <div className="xl:col-span-7 bg-white dark:bg-neutral-900 p-5 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Traçado GPS por Ruas e Estradas
                  </p>
                  <h3 className="text-base font-black text-neutral-900 dark:text-white">
                    {activeRouteObj ? `${activeRouteObj.code} — ${activeRouteObj.name}` : 'Selecione uma linha'}
                  </h3>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[11px] font-black">
                  {activeRouteStops.length} ponto(s) no trajeto
                </span>
              </div>

              <LiveBusMap
                buses={buses.filter((b) => b.id === activeRouteObj?.bus_id)}
                stops={activeRouteStops}
                pickedCoordinate={
                  stopForm.lat && stopForm.lng
                    ? { lat: Number(stopForm.lat), lng: Number(stopForm.lng) }
                    : null
                }
                onPickCoordinate={(lat, lng) =>
                  setStopForm((prev) => ({
                    ...prev,
                    lat: String(lat),
                    lng: String(lng),
                  }))
                }
                heightClass="h-[340px]"
                initialZoom={14}
              />

              {/* Formulário de Novo Ponto */}
              <form
                onSubmit={handleAddStop}
                className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200/70 dark:border-neutral-700 space-y-3"
              >
                <p className="text-xs font-black text-neutral-800 dark:text-neutral-100 flex items-center gap-1.5">
                  <MapPin size={14} className="text-indigo-600" />
                  Adicionar Ponto de Parada (clique no mapa acima para marcar o local exato)
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Nome do Ponto *</label>
                    <input
                      required
                      placeholder="Ex: Porteira Fazenda Santa Maria / Praça Central"
                      value={stopForm.name}
                      onChange={(e) => setStopForm({ ...stopForm, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Horário Previsto</label>
                    <input
                      type="time"
                      value={stopForm.estimated_time}
                      onChange={(e) => setStopForm({ ...stopForm, estimated_time: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Referência Visual</label>
                    <input
                      placeholder="Ex: Próximo à caixa d'água"
                      value={stopForm.reference_note}
                      onChange={(e) => setStopForm({ ...stopForm, reference_note: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="Clique no mapa"
                      value={stopForm.lat}
                      onChange={(e) => setStopForm({ ...stopForm, lat: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="Clique no mapa"
                      value={stopForm.lng}
                      onChange={(e) => setStopForm({ ...stopForm, lng: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stopForm.is_rural}
                      onChange={(e) => setStopForm({ ...stopForm, is_rural: e.target.checked })}
                    />
                    Zona Rural (permite captura GPS em campo)
                  </label>
                  <button
                    type="submit"
                    disabled={!activeRouteObj}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={14} /> Adicionar Ponto na Rota
                  </button>
                </div>
              </form>

              {/* Sequência de Paradas */}
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {activeRouteStops.length === 0 ? (
                  <p className="text-xs text-neutral-400 text-center py-6">
                    Nenhum ponto cadastrado nesta linha. Clique no mapa acima para adicionar o primeiro ponto.
                  </p>
                ) : (
                  activeRouteStops.map((stop) => (
                    <div
                      key={stop.id}
                      className="p-3 rounded-2xl border border-neutral-100 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                          {stop.order_index}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-neutral-900 dark:text-white truncate">{stop.name}</p>
                          <p className="text-[11px] text-neutral-500 truncate">
                            {stop.estimated_time || '--:--'} {stop.reference_note ? `• ${stop.reference_note}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold text-neutral-400">
                          <MapPin size={11} />
                          {stop.lat != null ? `${stop.lat.toFixed(4)}, ${stop.lng?.toFixed(4)}` : 'Sem GPS'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteStop(stop)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                          title="Remover ponto"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* SUB-ABA 4: VEÍCULOS, MOTORISTAS & RASTREADORES */}
      {subTab === 'fleet' && (
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-neutral-900 dark:text-white flex items-center gap-2">
                <Bus size={18} className="text-indigo-600" />
                Cadastro de Veículos, Motoristas & Rastreadores ({buses.length})
              </h3>
              <p className="text-xs text-neutral-500">
                Gerencie cada ônibus escolar, seu motorista titular, monitor e equipamento GPS.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (showBusForm) {
                  resetBusForm();
                  setShowBusForm(false);
                } else {
                  resetBusForm();
                  setShowBusForm(true);
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              {showBusForm ? <X size={14} /> : <Plus size={14} />}
              {showBusForm ? 'Fechar Formulário' : 'Cadastrar Veículo & Motorista'}
            </button>
          </div>

          {showBusForm && (
            <form
              onSubmit={handleSaveBus}
              className="p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-700 pb-2.5">
                <span className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {editingBusId ? 'Editando Veículo e Motorista' : 'Novo Cadastro de Veículo e Motorista'}
                </span>
              </div>

              {/* Bloco 1: Veículo */}
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-neutral-500 mb-2">
                  1. Dados do Veículo
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Prefixo *</label>
                    <input
                      required
                      placeholder="Ex: ONB-01"
                      value={busForm.prefix}
                      onChange={(e) => setBusForm({ ...busForm, prefix: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Placa *</label>
                    <input
                      required
                      placeholder="Ex: ABC-1D23"
                      value={busForm.plate}
                      onChange={(e) => setBusForm({ ...busForm, plate: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Modelo / Marca *</label>
                    <input
                      required
                      placeholder="Ex: Marcopolo Volare V8L"
                      value={busForm.model}
                      onChange={(e) => setBusForm({ ...busForm, model: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Capacidade (Lugares)</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={busForm.capacity}
                      onChange={(e) => setBusForm({ ...busForm, capacity: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Bloco 2: Motorista & Monitor */}
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-neutral-500 mb-2">
                  2. Motorista & Monitor Escolar
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Nome do Motorista *</label>
                    <input
                      required
                      placeholder="Nome completo"
                      value={busForm.driver_name}
                      onChange={(e) => setBusForm({ ...busForm, driver_name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Telefone / WhatsApp Motorista</label>
                    <input
                      placeholder="(66) 99999-0000"
                      value={busForm.driver_phone}
                      onChange={(e) => setBusForm({ ...busForm, driver_phone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Nome do Monitor</label>
                    <input
                      placeholder="Monitor(a) da linha"
                      value={busForm.monitor_name}
                      onChange={(e) => setBusForm({ ...busForm, monitor_name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Telefone Monitor</label>
                    <input
                      placeholder="(66) 99999-0000"
                      value={busForm.monitor_phone}
                      onChange={(e) => setBusForm({ ...busForm, monitor_phone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Bloco 3: Rastreador */}
              <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                <div className="flex-1 min-w-[240px] max-w-md">
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">
                    3. ID do Rastreador GPS (IMEI / Serial / Celular)
                  </label>
                  <input
                    placeholder="Ex: TRK-ONB01 ou CEL-01"
                    value={busForm.tracker_device_id}
                    onChange={(e) => setBusForm({ ...busForm, tracker_device_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetBusForm();
                      setShowBusForm(false);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-600 dark:text-neutral-300 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                  >
                    {editingBusId ? 'Salvar Alterações' : 'Salvar Veículo'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {buses.map((bus) => {
              const linkedRoutes = routes.filter((r) => r.bus_id === bus.id);
              const isOnline = bus.tracker_status === 'online' || bus.tracker_status === 'simulado';

              return (
                <div
                  key={bus.id}
                  className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all flex flex-col justify-between gap-4 bg-white dark:bg-neutral-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 ${
                          isOnline ? 'bg-emerald-600' : 'bg-indigo-600'
                        }`}
                      >
                        <Bus size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-neutral-900 dark:text-white">
                            {bus.prefix}
                          </h4>
                          <span className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-[10px] font-mono font-black text-neutral-700 dark:text-neutral-200">
                            {bus.plate}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 truncate mt-0.5">
                          {bus.model} • {bus.capacity} lugares
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditBus(bus)}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                        title="Editar veículo e motorista"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBus(bus)}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                        title="Excluir veículo"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Motorista & Monitor */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-xs">
                    <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60">
                      <p className="text-[10px] font-black uppercase text-neutral-400 flex items-center gap-1">
                        <User size={10} /> Motorista
                      </p>
                      <p className="font-bold text-neutral-900 dark:text-white truncate mt-0.5">
                        {bus.driver_name || 'Não definido'}
                      </p>
                      {bus.driver_phone && (
                        <p className="text-[10px] text-neutral-500 flex items-center gap-1 mt-0.5">
                          <Phone size={9} /> {bus.driver_phone}
                        </p>
                      )}
                    </div>
                    <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60">
                      <p className="text-[10px] font-black uppercase text-neutral-400 flex items-center gap-1">
                        <User size={10} /> Monitor
                      </p>
                      <p className="font-bold text-neutral-900 dark:text-white truncate mt-0.5">
                        {bus.monitor_name || 'Não definido'}
                      </p>
                      {bus.monitor_phone && (
                        <p className="text-[10px] text-neutral-500 flex items-center gap-1 mt-0.5">
                          <Phone size={9} /> {bus.monitor_phone}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Rodapé: Linhas Vinculadas + Rastreador */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-[11px]">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 truncate max-w-[55%]">
                      {linkedRoutes.length > 0
                        ? linkedRoutes.map((r) => r.code).join(', ')
                        : 'Sem linha vinculada'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg font-mono text-[10px] font-bold ${
                        isOnline
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500'
                      }`}
                    >
                      {bus.tracker_device_id || 'Sem GPS'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-ABA 5: ALUNOS VINCULADOS */}
      {subTab === 'students' && (
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Buscar aluno, responsável ou escola..."
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
                />
              </div>
              <select
                value={studentRouteFilter}
                onChange={(e) => setStudentRouteFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
              >
                <option value="">Todas as Linhas ({students.length})</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (showStudentForm) {
                  resetStudentForm();
                  setShowStudentForm(false);
                } else {
                  resetStudentForm();
                  setShowStudentForm(true);
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              {showStudentForm ? <X size={14} /> : <Plus size={14} />}
              {showStudentForm ? 'Fechar' : 'Vincular Aluno'}
            </button>
          </div>

          {showStudentForm && (
            <form
              onSubmit={handleSaveStudent}
              className="p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 space-y-3"
            >
              <span className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {editingStudentId ? 'Editar Vínculo do Aluno' : 'Vincular Aluno ao Transporte'}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Nome do Aluno *</label>
                  <input
                    required
                    placeholder="Nome completo"
                    value={studentForm.student_name}
                    onChange={(e) => setStudentForm({ ...studentForm, student_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Data de Nascimento *</label>
                  <input
                    required
                    type="date"
                    value={studentForm.birth_date}
                    onChange={(e) => setStudentForm({ ...studentForm, birth_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">CPF do Aluno</label>
                  <input
                    placeholder="Opcional"
                    value={studentForm.student_cpf}
                    onChange={(e) => setStudentForm({ ...studentForm, student_cpf: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Nome do Responsável</label>
                  <input
                    placeholder="Mãe / Pai / Responsável"
                    value={studentForm.guardian_name}
                    onChange={(e) => setStudentForm({ ...studentForm, guardian_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">CPF do Responsável (Portal Pais)</label>
                  <input
                    placeholder="Usado no /transporte"
                    value={studentForm.guardian_cpf}
                    onChange={(e) => setStudentForm({ ...studentForm, guardian_cpf: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Escola *</label>
                  <input
                    required
                    placeholder="Nome da escola"
                    value={studentForm.school_name}
                    onChange={(e) => setStudentForm({ ...studentForm, school_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Linha / Rota *</label>
                  <select
                    required
                    value={studentForm.route_id}
                    onChange={(e) => setStudentForm({ ...studentForm, route_id: e.target.value, stop_id: '' })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  >
                    <option value="">Selecione a Linha...</option>
                    {routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} — {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Ponto de Embarque</label>
                  <select
                    value={studentForm.stop_id}
                    onChange={(e) => setStudentForm({ ...studentForm, stop_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  >
                    <option value="">Selecione o Ponto...</option>
                    {stops
                      .filter((s) => s.route_id === studentForm.route_id)
                      .sort((a, b) => a.order_index - b.order_index)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.order_index}. {s.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                  >
                    {editingStudentId ? 'Salvar Alterações' : 'Salvar Aluno'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-100 dark:border-neutral-800 text-neutral-400 uppercase font-black">
                  <th className="py-3 pr-4">Aluno</th>
                  <th className="py-3 pr-4">Responsável / CPF</th>
                  <th className="py-3 pr-4">Linha & Ponto de Embarque</th>
                  <th className="py-3 pr-4">Escola</th>
                  <th className="py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {filteredStudents.map((s) => {
                  const route = routes.find((r) => r.id === s.route_id);
                  const stop = stops.find((st) => st.id === s.stop_id);
                  return (
                    <tr key={s.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30">
                      <td className="py-3 pr-4">
                        <p className="font-bold text-neutral-900 dark:text-white">{s.student_name}</p>
                        <p className="text-[11px] text-neutral-400">Nasc.: {s.birth_date}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-neutral-700 dark:text-neutral-300">
                          {s.guardian_name || '—'}
                        </p>
                        <p className="text-[11px] text-neutral-400 font-mono">
                          {s.guardian_cpf || s.student_cpf || 'Sem CPF'}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {route ? `${route.code} — ${route.name}` : '—'}
                        </p>
                        <p className="text-[11px] text-neutral-500">{stop?.name || 'Ponto não definido'}</p>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-neutral-700 dark:text-neutral-300">
                        {s.school_name}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditStudent(s)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                            title="Editar aluno"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStudent(s)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                            title="Remover aluno"
                          >
                            <Trash2 size={13} />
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
    </div>
  );
};

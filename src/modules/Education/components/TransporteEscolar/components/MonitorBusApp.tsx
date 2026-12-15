import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudOff,
  MapPin,
  Navigation,
  Play,
  Radio,
  Search,
  Send,
  Smartphone,
  Square,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { showToast } from '../../../../../components/ui/Toast';
import { transportService } from '../services/transportService';
import type {
  AttendanceStatus,
  SchoolAttendanceRecord,
  SchoolBus,
  SchoolRoute,
  SchoolStop,
  SchoolTransportStudent,
  SchoolTrip,
  TripDirection,
} from '../types';

interface MonitorBusAppProps {
  institutionId: string;
  routes: SchoolRoute[];
  buses: SchoolBus[];
  stops: SchoolStop[];
  students: SchoolTransportStudent[];
  trips: SchoolTrip[];
  attendance: SchoolAttendanceRecord[];
  monitorDefaultName?: string;
  onRefresh: () => Promise<void>;
}

export const MonitorBusApp: React.FC<MonitorBusAppProps> = ({
  institutionId,
  routes,
  buses,
  stops,
  students,
  trips,
  attendance,
  monitorDefaultName = 'Monitor Escolar',
  onRefresh,
}) => {
  const activeTrip = useMemo(
    () => trips.find((t) => t.status === 'em_andamento') || null,
    [trips]
  );

  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    activeTrip?.route_id || routes[0]?.id || ''
  );
  const [direction, setDirection] = useState<TripDirection>(activeTrip?.direction || 'ida');
  const [busy, setBusy] = useState(false);
  const [showIncidentBox, setShowIncidentBox] = useState(false);
  const [delayMinutes, setDelayMinutes] = useState(15);
  const [incidentNote, setIncidentNote] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [showGpsPanel, setShowGpsPanel] = useState(false);

  // GPS ao vivo do celular
  const [selectedGpsBusId, setSelectedGpsBusId] = useState<string>('');
  const [phoneGpsActive, setPhoneGpsActive] = useState(false);
  const [phoneGpsError, setPhoneGpsError] = useState<string | null>(null);
  const [phoneGpsStats, setPhoneGpsStats] = useState<{
    lat: number;
    lng: number;
    speedKmh: number;
    accuracyM: number | null;
    sentCount: number;
    lastSentAt: string;
    synced: boolean;
    isDemoBus: boolean;
  } | null>(null);
  const [creatingServerBus, setCreatingServerBus] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const lastSendTsRef = useRef<number>(0);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const currentRoute = routes.find((r) => r.id === (activeTrip?.route_id || selectedRouteId));
  const currentBus = buses.find((b) => b.id === (activeTrip?.bus_id || currentRoute?.bus_id));
  const gpsTargetBus =
    buses.find((b) => b.id === selectedGpsBusId) || currentBus || buses[0] || null;
  const gpsTargetBusRef = useRef<SchoolBus | null>(gpsTargetBus);
  gpsTargetBusRef.current = gpsTargetBus;

  const stopPhoneGps = (silent = false) => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    setPhoneGpsActive(false);
    if (!silent) {
      showToast('Transmissão de GPS do celular encerrada.', 'info');
    }
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, []);

  const startPhoneGps = async () => {
    if (!navigator.geolocation) {
      setPhoneGpsError('Este navegador/aparelho não suporta GPS (Geolocation).');
      showToast('GPS não disponível neste navegador.', 'error');
      return;
    }
    if (!gpsTargetBusRef.current) {
      showToast('Selecione ou cadastre um ônibus antes de ativar o GPS.', 'warning');
      return;
    }

    setPhoneGpsError(null);
    setPhoneGpsActive(true);
    lastSendTsRef.current = 0;

    // Tenta manter a tela ligada durante o teste de GPS (Screen Wake Lock API)
    try {
      const navWithWakeLock = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (navWithWakeLock.wakeLock) {
        wakeLockRef.current = await navWithWakeLock.wakeLock.request('screen');
      }
    } catch {
      // ignora se o aparelho não permitir wake lock
    }

    showToast('GPS do celular ativado! Aguardando sinal de satélite...', 'success');

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        // Envia no máximo a cada 4 segundos para não sobrecarregar o banco
        if (now - lastSendTsRef.current < 4000) return;
        lastSendTsRef.current = now;

        const targetBus = gpsTargetBusRef.current;
        if (!targetBus) return;

        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const speedKmh =
          pos.coords.speed != null && !Number.isNaN(pos.coords.speed) && pos.coords.speed >= 0
            ? Math.round(pos.coords.speed * 3.6)
            : 0;
        const accuracyM =
          pos.coords.accuracy != null && !Number.isNaN(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null;

        const res = await transportService.updateBusLiveGps(
          institutionId,
          targetBus,
          lat,
          lng,
          speedKmh,
          true
        );

        setPhoneGpsError(res.error || null);
        setPhoneGpsStats((prev) => ({
          lat,
          lng,
          speedKmh,
          accuracyM,
          sentCount: (prev?.sentCount || 0) + 1,
          lastSentAt: new Date().toLocaleTimeString('pt-BR'),
          synced: res.synced,
          isDemoBus: res.isDemoBus,
        }));
      },
      (err) => {
        let msg = 'Não foi possível ler o GPS do celular.';
        if (err.code === 1) {
          msg = 'Permissão de localização negada. Libere a localização do navegador nas configurações do celular.';
        } else if (err.code === 2) {
          msg = 'Sinal de GPS indisponível. Vá para uma área aberta e ative a localização do aparelho.';
        } else if (err.code === 3) {
          msg = 'Tempo esgotado buscando satélite GPS. Tentando novamente...';
        }
        setPhoneGpsError(msg);
        if (err.code === 1) {
          stopPhoneGps(true);
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000,
      }
    );
  };

  const handleCreateServerTestBus = async () => {
    setCreatingServerBus(true);
    try {
      const saved = await transportService.saveBus(institutionId, {
        prefix: 'ONB-CEL-01',
        plate: 'TST-0001',
        model: 'Ônibus Teste GPS Celular',
        capacity: 40,
        driver_name: monitorDefaultName || 'Motorista Teste',
        monitor_name: monitorDefaultName || 'Monitor Escolar',
        tracker_device_id: `CEL-${Date.now().toString().slice(-6)}`,
        tracker_status: 'online',
        last_lat: -16.1994,
        last_lng: -52.5556,
        last_speed_kmh: 0,
        last_ignition: true,
        last_signal_at: new Date().toISOString(),
        status: 'ativo',
      });
      setSelectedGpsBusId(saved.id);
      await onRefresh();
      showToast(`Ônibus "${saved.prefix}" salvo no servidor! Agora o PC verá seu GPS ao vivo.`, 'success');
    } finally {
      setCreatingServerBus(false);
    }
  };
  const routeStops = useMemo(
    () =>
      stops
        .filter((s) => s.route_id === currentRoute?.id)
        .sort((a, b) => a.order_index - b.order_index),
    [stops, currentRoute?.id]
  );

  const routeStudents = useMemo(() => {
    if (!currentRoute) return [];
    const dir = activeTrip?.direction || direction;
    return students.filter(
      (s) =>
        s.route_id === currentRoute.id &&
        s.active &&
        (dir === 'ida' ? s.uses_outbound : s.uses_inbound)
    );
  }, [students, currentRoute, activeTrip?.direction, direction]);

  const getStudentStatus = (studentId: string): AttendanceStatus => {
    if (!activeTrip) return 'aguardando';
    const rec = attendance.find((a) => a.trip_id === activeTrip.id && a.student_id === studentId);
    return rec?.status || 'aguardando';
  };

  const onboardCount = routeStudents.filter((s) => getStudentStatus(s.id) === 'embarcou').length;
  const disembarkedCount = routeStudents.filter((s) => getStudentStatus(s.id) === 'desembarcou').length;
  const absentCount = routeStudents.filter((s) => getStudentStatus(s.id) === 'faltou').length;
  const offlinePending = transportService.getOfflinePendingCount();

  const handleStartTrip = async () => {
    if (!currentRoute) return;
    setBusy(true);
    try {
      await transportService.startTrip(
        institutionId,
        currentRoute,
        currentBus,
        direction,
        currentBus?.monitor_name || monitorDefaultName
      );
      showToast('Viagem iniciada! Chamada liberada para o monitor.', 'success');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleEndTrip = async () => {
    if (!activeTrip) return;
    setBusy(true);
    try {
      // Ao concluir a chamada, desembarca automaticamente os presentes e envia tudo ao Diário da Secretaria
      if (onboardCount > 0) {
        await transportService.disembarkAllOnboard(
          institutionId,
          activeTrip.id,
          currentBus?.driver_name || currentBus?.monitor_name || monitorDefaultName
        );
      }
      const res = await transportService.endTrip(institutionId, activeTrip.id);
      if (!res.ok) {
        showToast(res.error || 'Não foi possível concluir a chamada.', 'error');
        return;
      }
      showToast('Chamada concluída e enviada ao Diário da Secretaria!', 'success');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleMarkAttendance = async (
    student: SchoolTransportStudent,
    status: AttendanceStatus
  ) => {
    let tripToUse = activeTrip;
    if (!tripToUse) {
      if (!currentRoute) {
        showToast('Selecione uma linha escolar primeiro.', 'warning');
        return;
      }
      setBusy(true);
      try {
        tripToUse = await transportService.startTrip(
          institutionId,
          currentRoute,
          currentBus,
          direction,
          currentBus?.driver_name || currentBus?.monitor_name || monitorDefaultName
        );
      } finally {
        setBusy(false);
      }
    }

    let coords: { lat: number; lng: number } | null = null;
    if (currentBus?.last_lat != null && currentBus?.last_lng != null) {
      coords = { lat: currentBus.last_lat, lng: currentBus.last_lng };
    }

    const res = await transportService.recordAttendance(
      institutionId,
      tripToUse.id,
      student.id,
      student.stop_id,
      status,
      currentBus?.driver_name || currentBus?.monitor_name || monitorDefaultName,
      coords
    );

    if (!res.synced) {
      showToast('Sem internet: chamada salva no aparelho para sincronizar depois.', 'warning');
    }
    await onRefresh();
  };

  const handleSaveIncident = async () => {
    if (!activeTrip || !incidentNote.trim()) return;
    await transportService.reportTripIncident(institutionId, activeTrip.id, delayMinutes, incidentNote.trim());
    setShowIncidentBox(false);
    setIncidentNote('');
    showToast('Ocorrência registrada e enviada aos pais da rota.', 'success');
    await onRefresh();
  };

  const handleSyncOffline = async () => {
    const count = await transportService.syncOfflineAttendance();
    showToast(
      count > 0 ? `${count} registro(s) offline sincronizado(s)!` : 'Nenhuma pendência offline.',
      'success'
    );
    await onRefresh();
  };

  const presentCount = onboardCount + disembarkedCount;
  const pendingCount = Math.max(0, routeStudents.length - presentCount - absentCount);

  const visibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const list = q
      ? routeStudents.filter((s) => s.student_name.toLowerCase().includes(q))
      : routeStudents;
    return [...list].sort((a, b) => a.student_name.localeCompare(b.student_name, 'pt-BR'));
  }, [routeStudents, studentSearch]);

  const stopNameById = useMemo(
    () => new Map(routeStops.map((st) => [st.id, st.name])),
    [routeStops]
  );

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Cabeçalho Simples e Amigável do Motorista */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Bus size={22} />
            </div>
            <div>
              <h3 className="text-lg font-black text-neutral-900 dark:text-white leading-tight">
                Chamada do Motorista
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {currentBus
                  ? `${currentBus.prefix} (${currentBus.plate}) • ${currentBus.driver_name || monitorDefaultName}`
                  : 'Toque em ✓ (Presente) ou ✕ (Faltou) em cada aluno'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {offlinePending > 0 && (
              <button
                type="button"
                onClick={handleSyncOffline}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700 text-xs font-bold cursor-pointer"
              >
                <CloudOff size={14} />
                {offlinePending} offline
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGpsPanel((v) => !v)}
              className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer transition-all ${
                phoneGpsActive
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                  : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
              }`}
            >
              {phoneGpsActive ? (
                <Radio size={14} className="animate-pulse text-emerald-600" />
              ) : (
                <Smartphone size={14} />
              )}
              {phoneGpsActive ? 'GPS Ativo' : 'GPS Celular'}
              {showGpsPanel ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>
        </div>

        {/* Painel Recolhível de GPS do Celular */}
        {(showGpsPanel || phoneGpsActive) && (
          <div
            className={`rounded-2xl border p-3.5 space-y-3 transition-all ${
              phoneGpsActive
                ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-700'
                : 'bg-indigo-50/50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <p className="font-black text-neutral-900 dark:text-white">
                  Rastreador GPS deste Celular
                </p>
                <p className="text-[11px] text-neutral-500">
                  {phoneGpsActive
                    ? 'Enviando posição ao vivo para o mapa da Secretaria.'
                    : 'Ative para acompanhar este ônibus no mapa em tempo real.'}
                </p>
              </div>
              <button
                type="button"
                onClick={phoneGpsActive ? () => stopPhoneGps(false) : startPhoneGps}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer ${
                  phoneGpsActive
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                }`}
              >
                {phoneGpsActive ? <Square size={12} /> : <Navigation size={13} />}
                {phoneGpsActive ? 'Parar GPS' : 'Ativar GPS'}
              </button>
            </div>

            {showGpsPanel && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                <select
                  value={gpsTargetBus?.id || ''}
                  disabled={phoneGpsActive}
                  onChange={(e) => setSelectedGpsBusId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                >
                  {buses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.prefix} ({b.plate}) {b.id.startsWith('bus-demo-') ? '• Local' : '• Online'}
                    </option>
                  ))}
                </select>

                {gpsTargetBus?.id.startsWith('bus-demo-') && (
                  <button
                    type="button"
                    disabled={creatingServerBus || phoneGpsActive}
                    onClick={handleCreateServerTestBus}
                    className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Wifi size={13} />
                    {creatingServerBus ? 'Salvando...' : 'Salvar ônibus no servidor'}
                  </button>
                )}
              </div>
            )}

            {phoneGpsError && (
              <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-100/80 dark:bg-rose-500/20 rounded-xl px-3 py-2">
                {phoneGpsError}
              </p>
            )}

            {phoneGpsStats && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold bg-white/80 dark:bg-neutral-900/70 rounded-xl px-3 py-2">
                <span>
                  {phoneGpsStats.speedKmh} km/h • Envio #{phoneGpsStats.sentCount} ({phoneGpsStats.lastSentAt})
                </span>
                <span
                  className={`flex items-center gap-1 ${
                    phoneGpsStats.synced ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {phoneGpsStats.synced ? <Wifi size={12} /> : <WifiOff size={12} />}
                  {phoneGpsStats.synced ? 'Online no PC' : 'Local'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Seleção de Linha + Sentido (Ida / Volta) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-neutral-100 dark:border-neutral-800">
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-black uppercase tracking-wider text-neutral-400 mb-1">
              Linha Escolar
            </label>
            <select
              disabled={Boolean(activeTrip)}
              value={activeTrip?.route_id || selectedRouteId}
              onChange={(e) => setSelectedRouteId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm font-bold text-neutral-900 dark:text-white disabled:opacity-75"
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-neutral-400 mb-1">
              Viagem
            </label>
            <div className="grid grid-cols-2 gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
              {(['ida', 'volta'] as const).map((dir) => {
                const currentDir = activeTrip?.direction || direction;
                return (
                  <button
                    key={dir}
                    type="button"
                    disabled={Boolean(activeTrip)}
                    onClick={() => setDirection(dir)}
                    className={`py-2 rounded-lg text-xs font-black uppercase cursor-pointer transition-all disabled:cursor-default ${
                      currentDir === dir
                        ? 'bg-white dark:bg-neutral-700 text-indigo-600 dark:text-white shadow-sm'
                        : 'text-neutral-500'
                    }`}
                  >
                    {dir === 'ida' ? 'Ida' : 'Volta'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Contadores Grandes e Claros */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-800">
            <p className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300">
              Presentes (✓)
            </p>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-0.5">
              {presentCount}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-800">
            <p className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-300">
              Faltas (✕)
            </p>
            <p className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-0.5">
              {absentCount}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/70 dark:border-neutral-700">
            <p className="text-[10px] font-black uppercase text-neutral-500">
              Faltam Marcar
            </p>
            <p className="text-2xl font-black text-neutral-800 dark:text-white mt-0.5">
              {pendingCount}
            </p>
          </div>
        </div>

        {/* Barra de Ações Rápidas (Atraso / Iniciar) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Procurar nome do aluno..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm font-semibold"
            />
          </div>

          {activeTrip ? (
            <button
              type="button"
              onClick={() => setShowIncidentBox((v) => !v)}
              className="px-3.5 py-2.5 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle size={14} />
              Aviso / Atraso
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !currentRoute}
              onClick={handleStartTrip}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Play size={14} />
              Iniciar Viagem
            </button>
          )}
        </div>

        {/* Caixa opcional de Ocorrência / Atraso */}
        {showIncidentBox && activeTrip && (
          <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase text-amber-800 dark:text-amber-300">
                Avisar Atraso aos Pais
              </span>
              <input
                type="number"
                min={0}
                max={180}
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(Number(e.target.value))}
                className="w-24 px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-amber-300 text-xs font-bold"
                placeholder="Min"
              />
            </div>
            <input
              type="text"
              value={incidentNote}
              onChange={(e) => setIncidentNote(e.target.value)}
              placeholder="Ex: Estrada com barro, previsão +15 min..."
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-amber-200 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowIncidentBox(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-neutral-500 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveIncident}
                className="px-4 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-black cursor-pointer"
              >
                Enviar Aviso
              </button>
            </div>
          </div>
        )}
      </div>

      {/* LISTA SIMPLES DE CHAMADA: NOME GRANDE + ✓ GIGANTE + ✕ GIGANTE */}
      <div className="space-y-2.5">
        {visibleStudents.length === 0 ? (
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-8 text-center">
            <p className="text-sm font-bold text-neutral-500">
              Nenhum aluno encontrado nesta linha.
            </p>
            <p className="text-xs text-neutral-400 mt-1">
              Cadastre alunos na aba "Alunos Vinculados" para eles aparecerem aqui.
            </p>
          </div>
        ) : (
          visibleStudents.map((student) => {
            const status = getStudentStatus(student.id);
            const isPresent = status === 'embarcou' || status === 'desembarcou';
            const isAbsent = status === 'faltou';
            const stopName = student.stop_id ? stopNameById.get(student.stop_id) : null;

            return (
              <div
                key={student.id}
                className={`rounded-3xl border-2 p-4 flex items-center justify-between gap-3 transition-all shadow-xs ${
                  isPresent
                    ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-400 dark:border-emerald-700'
                    : isAbsent
                      ? 'bg-rose-50/80 dark:bg-rose-500/10 border-rose-400 dark:border-rose-700'
                      : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-base sm:text-lg font-black text-neutral-900 dark:text-white leading-tight truncate">
                      {student.student_name}
                    </p>
                    {isPresent && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                        Presente
                      </span>
                    )}
                    {isAbsent && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase">
                        Faltou
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mt-1 flex items-center gap-1 truncate">
                    <MapPin size={12} className="text-indigo-500 shrink-0" />
                    <span className="truncate">
                      {stopName || student.school_name}
                    </span>
                  </p>
                </div>

                {/* DOIS BOTÕES GRANDES E AMIGÁVEIS: ✓ (CERTO) E ✕ (FALTOU) */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleMarkAttendance(student, 'embarcou')}
                    aria-label={`Marcar presença de ${student.student_name}`}
                    title="Presente"
                    className={`w-14 h-14 sm:w-16 sm:h-14 rounded-2xl flex items-center justify-center cursor-pointer transition-all active:scale-95 ${
                      isPresent
                        ? 'bg-emerald-600 text-white shadow-lg ring-4 ring-emerald-200 dark:ring-emerald-900'
                        : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-2 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <Check size={30} strokeWidth={3} />
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleMarkAttendance(student, 'faltou')}
                    aria-label={`Marcar falta de ${student.student_name}`}
                    title="Faltou"
                    className={`w-14 h-14 sm:w-16 sm:h-14 rounded-2xl flex items-center justify-center cursor-pointer transition-all active:scale-95 ${
                      isAbsent
                        ? 'bg-rose-600 text-white shadow-lg ring-4 ring-rose-200 dark:ring-rose-900'
                        : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-2 border-rose-200 dark:border-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    <X size={30} strokeWidth={3} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Rodapé: Concluir e Enviar ao Diário da Secretaria */}
      {activeTrip && (
        <div className="sticky bottom-3 z-20 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleEndTrip}
            className="w-full py-4 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-xl cursor-pointer transition-all"
          >
            <Send size={18} />
            Concluir Viagem e Enviar ao Diário da Secretaria
            <CheckCircle2 size={18} />
          </button>
        </div>
      )}
    </div>
  );
};

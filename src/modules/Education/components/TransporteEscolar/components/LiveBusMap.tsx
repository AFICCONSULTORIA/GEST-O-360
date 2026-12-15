import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bus, ExternalLink, KeyRound, Layers, MapPin, RefreshCw, Satellite, X } from 'lucide-react';
import type { SchoolBus, SchoolStop } from '../types';
import {
  getGoogleMapsApiKey,
  loadGoogleMapsScript,
  saveLocalGoogleMapsApiKey,
  type GoogleMapInstance,
  type GoogleMapsLatLng,
  type GoogleMarkerInstance,
  type GooglePolylineInstance,
} from '../utils/googleMapsLoader';
import {
  loadLeaflet,
  type LeafletLayerInstance,
  type LeafletMapInstance,
} from '../utils/leafletLoader';

interface LiveBusMapProps {
  buses: SchoolBus[];
  stops?: SchoolStop[];
  selectedBusId?: string | null;
  onSelectBus?: (busId: string) => void;
  onPickCoordinate?: (lat: number, lng: number) => void;
  pickedCoordinate?: GoogleMapsLatLng | null;
  heightClass?: string;
  centerLat?: number;
  centerLng?: number;
  initialZoom?: number;
}

// Coordenada oficial: Torixoréu - MT (16°11'58"S, 52°33'20"O)
const DEFAULT_MUNICIPALITY_CENTER: GoogleMapsLatLng = { lat: -16.1994, lng: -52.5556 };

export const LiveBusMap: React.FC<LiveBusMapProps> = ({
  buses,
  stops = [],
  selectedBusId,
  onSelectBus,
  onPickCoordinate,
  pickedCoordinate,
  heightClass = 'h-[420px]',
  centerLat,
  centerLng,
  initialZoom = 13,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  // Refs Google Maps
  const gMapInstanceRef = useRef<GoogleMapInstance | null>(null);
  const gBusMarkersRef = useRef<GoogleMarkerInstance[]>([]);
  const gStopMarkersRef = useRef<GoogleMarkerInstance[]>([]);
  const gPickedMarkerRef = useRef<GoogleMarkerInstance | null>(null);
  const gPolylineRef = useRef<GooglePolylineInstance | null>(null);

  // Refs Leaflet (Mapa Interativo Gratuito: Ruas OSM + Satélite Esri)
  const lMapInstanceRef = useRef<LeafletMapInstance | null>(null);
  const lTileLayerRef = useRef<LeafletLayerInstance | null>(null);
  const lOverlaysRef = useRef<LeafletLayerInstance[]>([]);
  const lPickedMarkerRef = useRef<LeafletLayerInstance | null>(null);

  const [apiKey, setApiKey] = useState<string>(() => getGoogleMapsApiKey());
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [keyInput, setKeyInput] = useState<string>('');
  const [tileMode, setTileMode] = useState<'streets' | 'satellite'>(onPickCoordinate ? 'satellite' : 'streets');
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const useGoogleProvider = Boolean(apiKey);

  const defaultCenter = useMemo<GoogleMapsLatLng>(() => {
    if (pickedCoordinate) return pickedCoordinate;
    if (centerLat != null && centerLng != null) {
      return { lat: centerLat, lng: centerLng };
    }
    const busWithPos = buses.find((b) => b.last_lat != null && b.last_lng != null);
    if (busWithPos && busWithPos.last_lat != null && busWithPos.last_lng != null) {
      return { lat: busWithPos.last_lat, lng: busWithPos.last_lng };
    }
    const stopWithPos = stops.find((s) => s.lat != null && s.lng != null);
    if (stopWithPos && stopWithPos.lat != null && stopWithPos.lng != null) {
      return { lat: stopWithPos.lat, lng: stopWithPos.lng };
    }
    return DEFAULT_MUNICIPALITY_CENTER;
  }, [buses, stops, centerLat, centerLng, pickedCoordinate]);

  const googleMapsExternalUrl = useMemo(() => {
    const selectedBus = buses.find((b) => b.id === selectedBusId && b.last_lat != null && b.last_lng != null);
    const lat = pickedCoordinate?.lat ?? selectedBus?.last_lat ?? defaultCenter.lat;
    const lng = pickedCoordinate?.lng ?? selectedBus?.last_lng ?? defaultCenter.lng;
    return `https://www.google.com/maps?q=${lat},${lng}`;
  }, [buses, selectedBusId, pickedCoordinate, defaultCenter]);

  // ============================================================================
  // MODO 1: GOOGLE MAPS JS API (quando houver API Key configurada)
  // ============================================================================
  useEffect(() => {
    if (!useGoogleProvider || !mapContainerRef.current) return;
    let cancelled = false;

    setMapReady(false);
    setMapError(null);
    loadGoogleMapsScript(apiKey)
      .then((g) => {
        if (cancelled || !mapContainerRef.current) return;
        const map = new g.maps.Map(mapContainerRef.current, {
          center: defaultCenter,
          zoom: initialZoom,
          mapTypeId: onPickCoordinate ? 'hybrid' : 'roadmap',
          mapTypeControl: true,
          streetViewControl: false,
          fullscreenControl: true,
        });
        gMapInstanceRef.current = map;
        setMapReady(true);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setMapReady(false);
          setMapError(err.message || 'Erro ao carregar Google Maps.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [useGoogleProvider, apiKey]);

  useEffect(() => {
    const map = gMapInstanceRef.current;
    if (!useGoogleProvider || !mapReady || !map || !onPickCoordinate) return;

    const listener = map.addListener('click', (e) => {
      if (!e.latLng) return;
      onPickCoordinate(Number(e.latLng.lat().toFixed(6)), Number(e.latLng.lng().toFixed(6)));
    });
    return () => listener.remove();
  }, [useGoogleProvider, mapReady, onPickCoordinate]);

  useEffect(() => {
    const g = window.google;
    const map = gMapInstanceRef.current;
    if (!useGoogleProvider || !mapReady || !g || !map) return;

    if (gPickedMarkerRef.current) {
      gPickedMarkerRef.current.setMap(null);
      gPickedMarkerRef.current = null;
    }
    if (pickedCoordinate) {
      gPickedMarkerRef.current = new g.maps.Marker({
        position: pickedCoordinate,
        map,
        title: `Ponto selecionado (${pickedCoordinate.lat}, ${pickedCoordinate.lng})`,
        label: { text: 'NOVO', color: '#ffffff', fontWeight: 'bold', fontSize: '10px' },
      });
      map.panTo(pickedCoordinate);
    }
  }, [useGoogleProvider, mapReady, pickedCoordinate]);

  useEffect(() => {
    const g = window.google;
    const map = gMapInstanceRef.current;
    if (!useGoogleProvider || !mapReady || !g || !map) return;

    gStopMarkersRef.current.forEach((m) => m.setMap(null));
    gStopMarkersRef.current = [];
    if (gPolylineRef.current) {
      gPolylineRef.current.setMap(null);
      gPolylineRef.current = null;
    }

    const validStops = stops
      .filter((s) => s.lat != null && s.lng != null)
      .sort((a, b) => a.order_index - b.order_index);

    validStops.forEach((stop) => {
      const marker = new g.maps.Marker({
        position: { lat: stop.lat!, lng: stop.lng! },
        map,
        title: `${stop.order_index}. ${stop.name}`,
        label: { text: String(stop.order_index), color: '#ffffff', fontWeight: 'bold', fontSize: '11px' },
        icon: {
          path: g.maps.SymbolPath.CIRCLE,
          scale: 11,
          fillColor: '#4f46e5',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
      });
      gStopMarkersRef.current.push(marker);
    });

    if (validStops.length >= 2) {
      gPolylineRef.current = new g.maps.Polyline({
        path: validStops.map((s) => ({ lat: s.lat!, lng: s.lng! })),
        geodesic: true,
        strokeColor: '#4f46e5',
        strokeOpacity: 0.85,
        strokeWeight: 4,
        map,
      });
    }
  }, [useGoogleProvider, mapReady, stops]);

  useEffect(() => {
    const g = window.google;
    const map = gMapInstanceRef.current;
    if (!useGoogleProvider || !mapReady || !g || !map) return;

    gBusMarkersRef.current.forEach((m) => m.setMap(null));
    gBusMarkersRef.current = [];

    buses
      .filter((b) => b.last_lat != null && b.last_lng != null)
      .forEach((bus) => {
        const isOnline = bus.tracker_status === 'online' || bus.tracker_status === 'simulado';
        const isSelected = selectedBusId === bus.id;
        const marker = new g.maps.Marker({
          position: { lat: bus.last_lat!, lng: bus.last_lng! },
          map,
          title: `${bus.prefix} (${bus.plate}) • ${Math.round(bus.last_speed_kmh || 0)} km/h`,
          label: { text: bus.prefix, color: '#ffffff', fontWeight: 'bold', fontSize: '10px' },
          icon: {
            path: g.maps.SymbolPath.CIRCLE,
            scale: isSelected ? 18 : 15,
            fillColor: isOnline ? '#059669' : '#d97706',
            fillOpacity: 1,
            strokeColor: isSelected ? '#4f46e5' : '#ffffff',
            strokeWeight: isSelected ? 3 : 2,
          },
        });

        const info = new g.maps.InfoWindow({
          content: `<div style="font-family:sans-serif;padding:4px;color:#111">
            <strong>${bus.prefix} • ${bus.plate}</strong><br/>
            <span>Motorista: ${bus.driver_name || '—'}</span><br/>
            <span>Velocidade: ${Math.round(bus.last_speed_kmh || 0)} km/h</span>
          </div>`,
        });

        marker.addListener('click', () => {
          onSelectBus?.(bus.id);
          info.open({ anchor: marker, map });
        });

        gBusMarkersRef.current.push(marker);
      });
  }, [useGoogleProvider, mapReady, buses, selectedBusId, onSelectBus]);

  // ============================================================================
  // MODO 2: MAPA INTERATIVO DIRETO (Leaflet + Ruas OSM + Satélite Esri — sem API Key)
  // ============================================================================
  useEffect(() => {
    if (useGoogleProvider || !mapContainerRef.current) return;
    let cancelled = false;

    setMapReady(false);
    setMapError(null);

    loadLeaflet()
      .then((L) => {
        if (cancelled || !mapContainerRef.current) return;
        if (lMapInstanceRef.current) {
          lMapInstanceRef.current.remove();
          lMapInstanceRef.current = null;
        }
        const map = L.map(mapContainerRef.current, { zoomControl: true }).setView(
          [defaultCenter.lat, defaultCenter.lng],
          initialZoom
        );
        lMapInstanceRef.current = map;
        setMapReady(true);
        setTimeout(() => map.invalidateSize(), 150);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setMapReady(false);
          setMapError(err.message || 'Erro ao carregar mapa interativo.');
        }
      });

    return () => {
      cancelled = true;
      if (lMapInstanceRef.current) {
        lMapInstanceRef.current.remove();
        lMapInstanceRef.current = null;
      }
    };
  }, [useGoogleProvider]);

  // Camada de mapa (Ruas vs Satélite)
  useEffect(() => {
    const L = window.L;
    const map = lMapInstanceRef.current;
    if (useGoogleProvider || !mapReady || !L || !map) return;

    if (lTileLayerRef.current) {
      lTileLayerRef.current.remove();
      lTileLayerRef.current = null;
    }

    const tileUrl =
      tileMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const attribution =
      tileMode === 'satellite'
        ? 'Satélite © Esri'
        : '© OpenStreetMap';

    lTileLayerRef.current = L.tileLayer(tileUrl, { attribution, maxZoom: 19 }).addTo(map);
  }, [useGoogleProvider, mapReady, tileMode]);

  // Clique para selecionar coordenada no Leaflet
  useEffect(() => {
    const map = lMapInstanceRef.current;
    if (useGoogleProvider || !mapReady || !map || !onPickCoordinate) return;

    const handler = (e: { latlng: { lat: number; lng: number } }) => {
      onPickCoordinate(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    };
    map.on('click', handler);
    return () => map.off('click', handler);
  }, [useGoogleProvider, mapReady, onPickCoordinate]);

  // Marcador de ponto clicado no Leaflet
  useEffect(() => {
    const L = window.L;
    const map = lMapInstanceRef.current;
    if (useGoogleProvider || !mapReady || !L || !map) return;

    if (lPickedMarkerRef.current) {
      lPickedMarkerRef.current.remove();
      lPickedMarkerRef.current = null;
    }

    if (pickedCoordinate) {
      const icon = L.divIcon({
        className: 'gestao360-picked-pin',
        html: `<div style="background:#e11d48;color:#fff;font-weight:900;font-size:10px;padding:3px 7px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);white-space:nowrap;">NOVO</div>`,
        iconSize: [48, 22],
        iconAnchor: [24, 11],
      });
      lPickedMarkerRef.current = L.marker([pickedCoordinate.lat, pickedCoordinate.lng], { icon }).addTo(map);
      map.panTo([pickedCoordinate.lat, pickedCoordinate.lng]);
    }
  }, [useGoogleProvider, mapReady, pickedCoordinate]);

  // Marcadores de paradas, polilinha e ônibus no Leaflet
  useEffect(() => {
    const L = window.L;
    const map = lMapInstanceRef.current;
    if (useGoogleProvider || !mapReady || !L || !map) return;

    lOverlaysRef.current.forEach((layer) => layer.remove());
    lOverlaysRef.current = [];

    const validStops = stops
      .filter((s) => s.lat != null && s.lng != null)
      .sort((a, b) => a.order_index - b.order_index);

    if (validStops.length >= 2) {
      const poly = L.polyline(
        validStops.map((s) => [s.lat!, s.lng!]),
        { color: '#4f46e5', weight: 4, opacity: 0.85 }
      ).addTo(map);
      lOverlaysRef.current.push(poly);
    }

    validStops.forEach((stop) => {
      const stopIcon = L.divIcon({
        className: 'gestao360-stop-pin',
        html: `<div style="width:24px;height:24px;border-radius:999px;background:#4f46e5;color:#fff;font-weight:900;font-size:11px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.3);">${stop.order_index}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      const m = L.marker([stop.lat!, stop.lng!], { icon: stopIcon }).addTo(map);
      m.bindPopup?.(
        `<div style="font-family:sans-serif;font-size:12px;"><strong>${stop.order_index}. ${stop.name}</strong><br/><a href="https://www.google.com/maps?q=${stop.lat},${stop.lng}" target="_blank" rel="noopener noreferrer" style="color:#4f46e5;font-weight:700;">Abrir no Google Maps ↗</a></div>`
      );
      lOverlaysRef.current.push(m);
    });

    buses
      .filter((b) => b.last_lat != null && b.last_lng != null)
      .forEach((bus) => {
        const isOnline = bus.tracker_status === 'online' || bus.tracker_status === 'simulado';
        const isSelected = selectedBusId === bus.id;
        const bg = isOnline ? '#059669' : '#d97706';
        const border = isSelected ? '#4f46e5' : '#ffffff';
        const busIcon = L.divIcon({
          className: 'gestao360-bus-pin',
          html: `<div style="background:${bg};color:#fff;font-weight:900;font-size:10px;padding:4px 8px;border-radius:999px;border:2.5px solid ${border};box-shadow:0 3px 8px rgba(0,0,0,0.35);white-space:nowrap;">🚌 ${bus.prefix}</div>`,
          iconSize: [64, 26],
          iconAnchor: [32, 13],
        });
        const m = L.marker([bus.last_lat!, bus.last_lng!], { icon: busIcon }).addTo(map);
        m.bindPopup?.(
          `<div style="font-family:sans-serif;font-size:12px;">
            <strong>${bus.prefix} • ${bus.plate}</strong><br/>
            <span>Motorista: ${bus.driver_name || '—'}</span><br/>
            <span>Velocidade: ${Math.round(bus.last_speed_kmh || 0)} km/h</span><br/>
            <a href="https://www.google.com/maps?q=${bus.last_lat},${bus.last_lng}" target="_blank" rel="noopener noreferrer" style="color:#059669;font-weight:700;">Abrir no Google Maps ↗</a>
          </div>`
        );
        m.on?.('click', () => onSelectBus?.(bus.id));
        lOverlaysRef.current.push(m);

        if (isSelected) {
          map.panTo([bus.last_lat!, bus.last_lng!]);
        }
      });
  }, [useGoogleProvider, mapReady, buses, stops, selectedBusId, onSelectBus]);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    saveLocalGoogleMapsApiKey(keyInput.trim());
    setApiKey(keyInput.trim());
    setShowKeyConfig(false);
  };

  const handleRecenterTorixoreu = () => {
    if (useGoogleProvider && gMapInstanceRef.current) {
      gMapInstanceRef.current.panTo(DEFAULT_MUNICIPALITY_CENTER);
      gMapInstanceRef.current.setZoom(14);
    } else if (lMapInstanceRef.current) {
      lMapInstanceRef.current.setView([DEFAULT_MUNICIPALITY_CENTER.lat, DEFAULT_MUNICIPALITY_CENTER.lng], 14);
    }
  };

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900`}>
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Controles flutuantes no canto superior direito */}
      <div className="absolute top-3 right-3 z-[400] flex flex-wrap items-center gap-1.5">
        {!useGoogleProvider && (
          <div className="flex bg-white/95 dark:bg-neutral-900/95 backdrop-blur-sm p-1 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-sm text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setTileMode('streets')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                tileMode === 'streets'
                  ? 'bg-indigo-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <Layers size={12} /> Ruas
            </button>
            <button
              type="button"
              onClick={() => setTileMode('satellite')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                tileMode === 'satellite'
                  ? 'bg-indigo-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <Satellite size={12} /> Satélite
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={handleRecenterTorixoreu}
          className="px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-neutral-900/95 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-neutral-200 dark:border-neutral-700 shadow-sm text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          title="Centralizar mapa em Torixoréu - MT"
        >
          <MapPin size={12} /> Torixoréu
        </button>

        <a
          href={googleMapsExternalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-neutral-900/95 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-neutral-200 dark:border-neutral-700 shadow-sm text-[11px] font-bold flex items-center gap-1"
          title="Abrir esta localização diretamente no Google Maps"
        >
          <ExternalLink size={12} /> Google Maps
        </a>

        <button
          type="button"
          onClick={() => {
            setKeyInput(apiKey);
            setShowKeyConfig((v) => !v);
          }}
          className="p-1.5 rounded-xl bg-white/95 dark:bg-neutral-900/95 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 shadow-sm cursor-pointer"
          title="Configurar chave Google Maps API (opcional)"
        >
          <KeyRound size={14} />
        </button>
      </div>

      {/* Popover opcional para configurar Google Maps API Key */}
      {showKeyConfig && (
        <div className="absolute top-14 right-3 z-[450] w-80 max-w-[90vw] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-2xl p-4 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-neutral-900 dark:text-white flex items-center gap-1.5">
              <KeyRound size={13} className="text-indigo-600" /> Google Maps API (Opcional)
            </span>
            <button type="button" onClick={() => setShowKeyConfig(false)} className="text-neutral-400 hover:text-neutral-600">
              <X size={14} />
            </button>
          </div>
          <p className="text-[11px] text-neutral-500">
            O mapa já funciona gratuitamente com Ruas e Satélite. Se desejar usar sua própria chave Google Maps API, cole abaixo:
          </p>
          <form onSubmit={handleSaveKey} className="flex gap-1.5">
            <input
              type="text"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIza... (vazio = mapa gratuito)"
              className="flex-1 px-2.5 py-1.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono"
            />
            <button type="submit" className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">
              Salvar
            </button>
          </form>
        </div>
      )}

      {!mapReady && !mapError && (
        <div className="absolute inset-0 z-[410] flex items-center justify-center bg-white/80 dark:bg-neutral-900/80 backdrop-blur-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-600 dark:text-neutral-300">
            <RefreshCw size={15} className="animate-spin text-indigo-600" />
            Carregando mapa...
          </div>
        </div>
      )}

      {mapError && (
        <div className="absolute inset-0 z-[410] flex flex-col items-center justify-center bg-rose-50/95 dark:bg-neutral-900/95 p-6 text-center gap-2">
          <p className="text-xs font-black text-rose-700 dark:text-rose-300">{mapError}</p>
          {useGoogleProvider && (
            <button
              type="button"
              onClick={() => {
                saveLocalGoogleMapsApiKey('');
                setApiKey('');
                setMapError(null);
              }}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
            >
              Usar Mapa Interativo Gratuito (Ruas / Satélite)
            </button>
          )}
        </div>
      )}

      {/* Barra de Legenda / Dica de clique */}
      <div className="absolute bottom-3 left-3 z-[400] bg-white/95 dark:bg-neutral-900/95 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-sm flex flex-wrap items-center gap-3 text-[10px] font-bold text-neutral-600 dark:text-neutral-300">
        {onPickCoordinate ? (
          <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
            <MapPin size={12} />
            Clique no mapa (use Satélite para zona rural) para preencher Latitude e Longitude
          </span>
        ) : (
          <>
            <span className="flex items-center gap-1">
              <Bus size={12} className="text-emerald-600" />
              GPS Online
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
              Sem Sinal
            </span>
            <span className="flex items-center gap-1">
              <MapPin size={11} className="text-indigo-600" />
              Pontos da Rota
            </span>
          </>
        )}
      </div>
    </div>
  );
};

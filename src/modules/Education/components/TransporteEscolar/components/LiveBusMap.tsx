import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  Crosshair,
  ExternalLink,
  Gauge,
  KeyRound,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Radio,
  RefreshCw,
  Satellite,
  X,
} from 'lucide-react';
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
import {
  buildStopsCacheKey,
  fetchRoadRouteGeometry,
  type RoadRouteGeometry,
} from '../utils/routeGeometry';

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

function formatSignalAge(iso?: string | null): string {
  if (!iso) return 'Sem sinal';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'agora';
  if (diffSec < 60) return `há ${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  return `há ${diffHr}h`;
}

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

  // Refs Leaflet (Mapa Interativo Gratuito: Ruas Carto/OSM + Satélite Esri)
  const lMapInstanceRef = useRef<LeafletMapInstance | null>(null);
  const lTileLayerRef = useRef<LeafletLayerInstance | null>(null);
  const lLabelsLayerRef = useRef<LeafletLayerInstance | null>(null);
  const lOverlaysRef = useRef<LeafletLayerInstance[]>([]);
  const lPickedMarkerRef = useRef<LeafletLayerInstance | null>(null);

  const [apiKey, setApiKey] = useState<string>(() => getGoogleMapsApiKey());
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [keyInput, setKeyInput] = useState<string>('');
  const [tileMode, setTileMode] = useState<'streets' | 'satellite'>(onPickCoordinate ? 'satellite' : 'streets');
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [followSelected, setFollowSelected] = useState<boolean>(!onPickCoordinate);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [infoCardBusId, setInfoCardBusId] = useState<string | null>(null);
  const [roadRoute, setRoadRoute] = useState<RoadRouteGeometry | null>(null);
  const trailByBusRef = useRef<Record<string, Array<[number, number]>>>({});

  const useGoogleProvider = Boolean(apiKey);

  // Calcula rota real seguindo curvas das ruas/estradas (OSRM) sempre que as paradas mudam
  const orderedValidStops = useMemo(
    () =>
      stops
        .filter((s) => s.lat != null && s.lng != null)
        .sort((a, b) => a.order_index - b.order_index),
    [stops]
  );

  const stopsSignature = useMemo(
    () => buildStopsCacheKey(orderedValidStops.map((s) => ({ lat: s.lat!, lng: s.lng! }))),
    [orderedValidStops]
  );

  useEffect(() => {
    if (orderedValidStops.length < 2) {
      setRoadRoute(null);
      return;
    }
    let cancelled = false;
    fetchRoadRouteGeometry(orderedValidStops.map((s) => ({ lat: s.lat!, lng: s.lng! }))).then(
      (geom) => {
        if (!cancelled) {
          setRoadRoute(geom);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [stopsSignature]);

  const selectedBusObj = useMemo(
    () => buses.find((b) => b.id === selectedBusId) || buses[0] || null,
    [buses, selectedBusId]
  );

  const infoCardBus = useMemo(
    () => (infoCardBusId ? buses.find((b) => b.id === infoCardBusId) || null : null),
    [buses, infoCardBusId]
  );

  // Acumula rastro recente (breadcrumb) em memória para visualizar o trajeto ao vivo
  useEffect(() => {
    buses.forEach((b) => {
      if (b.last_lat == null || b.last_lng == null) return;
      const list = trailByBusRef.current[b.id] || [];
      const last = list[list.length - 1];
      if (!last || Math.abs(last[0] - b.last_lat) > 0.00003 || Math.abs(last[1] - b.last_lng) > 0.00003) {
        trailByBusRef.current[b.id] = [...list.slice(-59), [b.last_lat, b.last_lng]];
      }
    });
  }, [buses]);

  // Redimensiona Leaflet quando alterna modo expandido (tela cheia)
  useEffect(() => {
    if (lMapInstanceRef.current) {
      const timer = setTimeout(() => lMapInstanceRef.current?.invalidateSize(), 180);
      return () => clearTimeout(timer);
    }
  }, [isExpanded]);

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
      const pathCoords =
        roadRoute && roadRoute.coordinates.length >= 2
          ? roadRoute.coordinates.map(([lat, lng]) => ({ lat, lng }))
          : validStops.map((s) => ({ lat: s.lat!, lng: s.lng! }));

      gPolylineRef.current = new g.maps.Polyline({
        path: pathCoords,
        geodesic: true,
        strokeColor: '#2563eb',
        strokeOpacity: 0.92,
        strokeWeight: 5,
        map,
      });
    }
  }, [useGoogleProvider, mapReady, stops, roadRoute]);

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
        // Garante que o mapa calcule corretamente o tamanho após animações/layout
        requestAnimationFrame(() => map.invalidateSize());
        setTimeout(() => map.invalidateSize(), 200);
        setTimeout(() => map.invalidateSize(), 600);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setMapReady(false);
          setMapError(err.message || 'Erro ao carregar mapa interativo.');
        }
      });

    // ResizeObserver evita cortes/espaços cinzas quando a barra lateral ou layout muda
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        lMapInstanceRef.current?.invalidateSize();
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (lMapInstanceRef.current) {
        lMapInstanceRef.current.remove();
        lMapInstanceRef.current = null;
      }
    };
  }, [useGoogleProvider]);

  // Camada de mapa (Ruas Carto Voyager vs Satélite Esri Híbrido)
  useEffect(() => {
    const L = window.L;
    const map = lMapInstanceRef.current;
    if (useGoogleProvider || !mapReady || !L || !map) return;

    if (lTileLayerRef.current) {
      lTileLayerRef.current.remove();
      lTileLayerRef.current = null;
    }
    if (lLabelsLayerRef.current) {
      lLabelsLayerRef.current.remove();
      lLabelsLayerRef.current = null;
    }

    if (tileMode === 'satellite') {
      lTileLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Satélite © Esri', maxZoom: 19, keepBuffer: 4 }
      ).addTo(map);
      lLabelsLayerRef.current = L.tileLayer(
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, opacity: 0.9 }
      ).addTo(map);
    } else {
      lTileLayerRef.current = L.tileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution: '© OpenStreetMap',
          maxZoom: 19,
          keepBuffer: 4,
        }
      ).addTo(map);
    }

    setTimeout(() => map.invalidateSize(), 100);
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
      const routeCoords: Array<[number, number]> =
        roadRoute && roadRoute.coordinates.length >= 2
          ? roadRoute.coordinates
          : validStops.map((s) => [s.lat!, s.lng!]);

      // Traçado estilo GPS (contorno azul-escuro + linha azul-brilhante seguindo curvas reais)
      const casing = L.polyline(routeCoords, {
        color: '#1e3a8a',
        weight: 8,
        opacity: 0.75,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);
      const inner = L.polyline(routeCoords, {
        color: '#3b82f6',
        weight: 4.5,
        opacity: 0.98,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);
      lOverlaysRef.current.push(casing, inner);
    }

    validStops.forEach((stop) => {
      const stopIcon = L.divIcon({
        className: 'gestao360-stop-pin',
        html: `<div style="width:20px;height:20px;border-radius:999px;background:#4f46e5;color:#fff;font-weight:900;font-size:10px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.3);">${stop.order_index}</div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      const m = L.marker([stop.lat!, stop.lng!], { icon: stopIcon, zIndexOffset: 200 }).addTo(map);
      m.bindPopup?.(
        `<div style="font-family:sans-serif;font-size:12px;"><strong>${stop.order_index}. ${stop.name}</strong><br/><a href="https://www.google.com/maps?q=${stop.lat},${stop.lng}" target="_blank" rel="noopener noreferrer" style="color:#4f46e5;font-weight:700;">Abrir no Google Maps ↗</a></div>`
      );
      lOverlaysRef.current.push(m);
    });

    // Rastro ao vivo do ônibus selecionado
    if (selectedBusId) {
      const trail = trailByBusRef.current[selectedBusId];
      if (trail && trail.length >= 2) {
        const trailPoly = L.polyline(trail, {
          color: '#10b981',
          weight: 5,
          opacity: 0.85,
          dashArray: '8 6',
        }).addTo(map);
        lOverlaysRef.current.push(trailPoly);
      }
    }

    const busesWithCoords = buses.filter((b) => b.last_lat != null && b.last_lng != null);
    const coordUsageCount: Record<string, number> = {};

    busesWithCoords.forEach((bus) => {
        const isOnline = bus.tracker_status === 'online' || bus.tracker_status === 'simulado';
        const isSelected = selectedBusId === bus.id;
        const bg = isOnline ? '#059669' : '#d97706';
        const ringColor = isSelected ? '#4f46e5' : '#ffffff';
        const size = isSelected ? 40 : 34;

        // Evita sobreposição exata quando 2+ ônibus estão estacionados na mesma coordenada
        const coordKey = `${bus.last_lat!.toFixed(4)}_${bus.last_lng!.toFixed(4)}`;
        const dupIdx = coordUsageCount[coordKey] || 0;
        coordUsageCount[coordKey] = dupIdx + 1;
        let renderLat = bus.last_lat!;
        let renderLng = bus.last_lng!;
        if (dupIdx > 0) {
          const angle = (dupIdx * 2 * Math.PI) / 6;
          const radius = 0.00022 * Math.ceil(dupIdx / 6);
          renderLat += Math.sin(angle) * radius;
          renderLng += Math.cos(angle) * radius;
        }

        const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${isSelected ? 19 : 16}" height="${isSelected ? 19 : 16}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>`;
        const halo = isOnline
          ? `<span style="position:absolute;inset:-5px;border-radius:999px;background:rgba(16,185,129,0.28);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>`
          : '';
        const statusDot = `<span style="position:absolute;top:-2px;right:-2px;width:10px;height:10px;border-radius:999px;background:${isOnline ? '#34d399' : '#fbbf24'};border:2px solid #ffffff;"></span>`;
        const busIcon = L.divIcon({
          className: 'gestao360-bus-pin',
          html: `<div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;cursor:pointer;" title="${bus.prefix} • ${bus.plate}">
            ${halo}
            <div style="position:relative;width:${size}px;height:${size}px;border-radius:999px;background:${bg};border:3px solid ${ringColor};box-shadow:0 4px 14px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
              ${iconSvg}
              ${statusDot}
            </div>
          </div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });

        const m = L.marker([renderLat, renderLng], {
          icon: busIcon,
          zIndexOffset: isSelected ? 1500 : 1000,
        }).addTo(map);
        m.on?.('click', () => {
          onSelectBus?.(bus.id);
          setInfoCardBusId(bus.id);
        });
        lOverlaysRef.current.push(m);

        if (isSelected && followSelected) {
          map.panTo([bus.last_lat!, bus.last_lng!]);
        }
      });
  }, [useGoogleProvider, mapReady, buses, stops, selectedBusId, onSelectBus, followSelected, roadRoute]);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    saveLocalGoogleMapsApiKey(keyInput.trim());
    setApiKey(keyInput.trim());
    setShowKeyConfig(false);
  };

  const handleRecenterTorixoreu = () => {
    setFollowSelected(false);
    if (useGoogleProvider && gMapInstanceRef.current) {
      gMapInstanceRef.current.panTo(DEFAULT_MUNICIPALITY_CENTER);
      gMapInstanceRef.current.setZoom(14);
    } else if (lMapInstanceRef.current) {
      lMapInstanceRef.current.setView([DEFAULT_MUNICIPALITY_CENTER.lat, DEFAULT_MUNICIPALITY_CENTER.lng], 14);
    }
  };

  const handleFocusSelectedBus = () => {
    if (!selectedBusObj || selectedBusObj.last_lat == null || selectedBusObj.last_lng == null) return;
    setFollowSelected(true);
    if (useGoogleProvider && gMapInstanceRef.current) {
      gMapInstanceRef.current.panTo({ lat: selectedBusObj.last_lat, lng: selectedBusObj.last_lng });
      gMapInstanceRef.current.setZoom(16);
    } else if (lMapInstanceRef.current) {
      lMapInstanceRef.current.setView([selectedBusObj.last_lat, selectedBusObj.last_lng], 16);
    }
  };

  const selectedBusIsOnline =
    selectedBusObj?.tracker_status === 'online' || selectedBusObj?.tracker_status === 'simulado';

  return (
    <div
      className={
        isExpanded
          ? 'fixed inset-4 z-[900] rounded-3xl overflow-hidden border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 shadow-2xl'
          : `relative w-full ${heightClass} rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900`
      }
    >
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Controles flutuantes no canto superior direito */}
      <div className="absolute top-3 right-3 z-[400] flex flex-wrap items-center justify-end gap-1.5 max-w-[92%]">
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

        {!onPickCoordinate && selectedBusObj && (
          <button
            type="button"
            onClick={() => {
              if (!followSelected) {
                handleFocusSelectedBus();
              } else {
                setFollowSelected(false);
              }
            }}
            className={`px-2.5 py-1.5 rounded-xl border shadow-sm text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              followSelected
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white/95 dark:bg-neutral-900/95 text-neutral-700 dark:text-neutral-200 border-neutral-200 dark:border-neutral-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/60'
            }`}
            title="Mantém a câmera centralizada automaticamente no ônibus selecionado"
          >
            <Crosshair size={12} /> {followSelected ? 'Seguindo' : 'Seguir'}
          </button>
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
          onClick={() => setIsExpanded((v) => !v)}
          className="p-1.5 rounded-xl bg-white/95 dark:bg-neutral-900/95 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 shadow-sm cursor-pointer"
          title={isExpanded ? 'Sair da tela expandida' : 'Expandir mapa em tela cheia'}
        >
          {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>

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

      {/* Card de Detalhes do Ônibus ao clicar no ícone (atualiza ao vivo sem fechar) */}
      {infoCardBus && !onPickCoordinate && (
        <div className="absolute top-16 left-3 z-[420] w-72 max-w-[calc(100%-24px)] bg-white/98 dark:bg-neutral-900/98 backdrop-blur-md rounded-2xl border border-neutral-200 dark:border-neutral-700 shadow-xl p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 ${
                  infoCardBus.tracker_status === 'online' || infoCardBus.tracker_status === 'simulado'
                    ? 'bg-emerald-600'
                    : 'bg-amber-600'
                }`}
              >
                <Bus size={18} />
              </div>
              <div>
                <h4 className="text-sm font-black text-neutral-900 dark:text-white leading-tight">
                  {infoCardBus.prefix}
                </h4>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-black uppercase ${
                    infoCardBus.tracker_status === 'online' || infoCardBus.tracker_status === 'simulado'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      infoCardBus.tracker_status === 'online' || infoCardBus.tracker_status === 'simulado'
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-amber-500'
                    }`}
                  />
                  {infoCardBus.tracker_status === 'online' || infoCardBus.tracker_status === 'simulado'
                    ? 'GPS Online'
                    : 'Sem Sinal'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInfoCardBusId(null)}
              className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              title="Fechar detalhes"
            >
              <X size={15} />
            </button>
          </div>

          <div className="border-t border-neutral-100 dark:border-neutral-800 pt-2.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-500 font-semibold">Placa</span>
              <span className="font-black text-neutral-900 dark:text-white font-mono">
                {infoCardBus.plate || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-500 font-semibold">Motorista</span>
              <span className="font-bold text-neutral-800 dark:text-neutral-100 text-right truncate max-w-[165px]">
                {infoCardBus.driver_name || 'Não informado'}
              </span>
            </div>
            {infoCardBus.monitor_name && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500 font-semibold">Monitor</span>
                <span className="font-bold text-neutral-800 dark:text-neutral-100 text-right truncate max-w-[165px]">
                  {infoCardBus.monitor_name}
                </span>
              </div>
            )}
            {infoCardBus.model && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500 font-semibold">Veículo</span>
                <span className="font-semibold text-neutral-700 dark:text-neutral-300 text-right truncate max-w-[165px]">
                  {infoCardBus.model}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-500 font-semibold">Velocidade</span>
              <span className="font-black text-indigo-600 dark:text-indigo-400">
                {Math.round(infoCardBus.last_speed_kmh || 0)} km/h • {formatSignalAge(infoCardBus.last_signal_at)}
              </span>
            </div>
          </div>

          {infoCardBus.last_lat != null && infoCardBus.last_lng != null && (
            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono text-neutral-400">
                {infoCardBus.last_lat.toFixed(5)}, {infoCardBus.last_lng.toFixed(5)}
              </span>
              <a
                href={`https://www.google.com/maps?q=${infoCardBus.last_lat},${infoCardBus.last_lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-black text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
              >
                Google Maps <ExternalLink size={11} />
              </a>
            </div>
          )}
        </div>
      )}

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

      {/* Badge de Distância e Tempo Real da Rota GPS (OSRM) */}
      {roadRoute?.isRoadSnapped && roadRoute.distanceKm != null && (
        <div className="absolute bottom-3 right-3 z-[400] bg-blue-600/95 text-white backdrop-blur-sm px-3 py-1.5 rounded-xl shadow-md flex items-center gap-2 text-[11px] font-black">
          <span>🛣️ Rota GPS:</span>
          <span>{roadRoute.distanceKm.toFixed(1).replace('.', ',')} km</span>
          {roadRoute.durationMin != null && <span>• ~{roadRoute.durationMin} min</span>}
        </div>
      )}

      {/* HUD de Telemetria ao Vivo / Barra de Legenda */}
      {onPickCoordinate ? (
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 dark:bg-neutral-900/95 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-sm flex items-center gap-2 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
          <MapPin size={13} />
          Clique no mapa (use Satélite para zona rural) para preencher Latitude e Longitude
        </div>
      ) : selectedBusObj ? (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto z-[400] bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md px-3.5 py-2.5 rounded-2xl border border-neutral-200 dark:border-neutral-700 shadow-lg flex flex-wrap items-center gap-x-4 gap-y-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                selectedBusIsOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
              }`}
            />
            <div>
              <p className="text-xs font-black text-neutral-900 dark:text-white leading-tight">
                {selectedBusObj.prefix} • {selectedBusObj.plate}
              </p>
              <p className="text-[10px] font-semibold text-neutral-500 dark:text-neutral-400 leading-tight">
                {selectedBusObj.driver_name || 'Motorista não informado'}
              </p>
            </div>
          </div>

          <div className="h-6 w-px bg-neutral-200 dark:bg-neutral-700 hidden sm:block" />

          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="flex items-center gap-1 text-neutral-800 dark:text-neutral-100">
              <Gauge size={13} className="text-indigo-600" />
              {Math.round(selectedBusObj.last_speed_kmh || 0)} km/h
            </span>
            <span
              className={`flex items-center gap-1 ${
                selectedBusIsOnline
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              <Radio size={12} />
              {formatSignalAge(selectedBusObj.last_signal_at)}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 ml-auto text-[10px] font-bold text-neutral-500">
            <span className="flex items-center gap-1">
              <Bus size={11} className="text-emerald-600" /> Online
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-600" /> Offline
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-0.5 bg-emerald-500 inline-block" /> Rastro
            </span>
          </div>
        </div>
      ) : (
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 dark:bg-neutral-900/95 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-sm flex flex-wrap items-center gap-3 text-[10px] font-bold text-neutral-600 dark:text-neutral-300">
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
        </div>
      )}
    </div>
  );
};

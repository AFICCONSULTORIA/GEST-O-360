// Carregador leve sob demanda do Leaflet (Ruas OSM + Satélite Esri) para funcionar sem chave de API

export interface LeafletLatLng {
  lat: number;
  lng: number;
}

export interface LeafletMapInstance {
  setView: (center: [number, number], zoom: number) => LeafletMapInstance;
  panTo: (center: [number, number]) => LeafletMapInstance;
  on: (event: string, handler: (e: { latlng: LeafletLatLng }) => void) => void;
  off: (event: string, handler?: (e: { latlng: LeafletLatLng }) => void) => void;
  remove: () => void;
  invalidateSize: () => void;
}

export interface LeafletLayerInstance {
  addTo: (map: LeafletMapInstance) => LeafletLayerInstance;
  remove: () => void;
  bindPopup?: (html: string) => LeafletLayerInstance;
  on?: (event: string, handler: () => void) => LeafletLayerInstance;
}

export interface LeafletNamespace {
  map: (el: HTMLElement, opts?: Record<string, unknown>) => LeafletMapInstance;
  tileLayer: (url: string, opts?: Record<string, unknown>) => LeafletLayerInstance;
  marker: (latlng: [number, number], opts?: Record<string, unknown>) => LeafletLayerInstance;
  circleMarker: (latlng: [number, number], opts?: Record<string, unknown>) => LeafletLayerInstance;
  polyline: (latlngs: Array<[number, number]>, opts?: Record<string, unknown>) => LeafletLayerInstance;
  divIcon: (opts: Record<string, unknown>) => unknown;
}

declare global {
  interface Window {
    L?: LeafletNamespace;
  }
}

let leafletPromise: Promise<LeafletNamespace> | null = null;

export function loadLeaflet(): Promise<LeafletNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Mapa disponível apenas no navegador.'));
  }
  if (window.L) {
    return Promise.resolve(window.L);
  }
  if (leafletPromise) {
    return leafletPromise;
  }

  leafletPromise = new Promise((resolve, reject) => {
    const injectTailwindFix = () => {
      if (!document.querySelector('style[data-gestao360-leaflet-fix="true"]')) {
        const style = document.createElement('style');
        style.dataset.gestao360LeafletFix = 'true';
        style.textContent = `
          .leaflet-container { font-family: inherit; z-index: 0; background: #e5e7eb; overflow: hidden; position: relative; }
          .leaflet-pane, .leaflet-tile, .leaflet-marker-icon, .leaflet-marker-shadow,
          .leaflet-tile-container, .leaflet-pane > svg, .leaflet-pane > canvas,
          .leaflet-zoom-box, .leaflet-image-layer, .leaflet-layer {
            position: absolute;
            left: 0;
            top: 0;
          }
          .leaflet-container img,
          .leaflet-container img.leaflet-tile {
            max-width: none !important;
            max-height: none !important;
            padding: 0 !important;
            margin: 0 !important;
            border: 0 !important;
          }
          .leaflet-tile-pane img.leaflet-tile {
            display: block !important;
          }
          .gestao360-bus-pin, .gestao360-stop-pin, .gestao360-picked-pin {
            background: transparent !important;
            border: none !important;
          }
        `;
        document.head.appendChild(style);
      }
    };

    const ensureCssLoaded = (): Promise<void> =>
      new Promise((resCss) => {
        const existingLink = document.querySelector<HTMLLinkElement>(
          'link[data-gestao360-leaflet-css="true"]'
        );
        if (existingLink) {
          injectTailwindFix();
          resCss();
          return;
        }
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        link.dataset.gestao360LeafletCss = 'true';
        const done = () => {
          injectTailwindFix();
          resCss();
        };
        link.onload = done;
        link.onerror = done;
        document.head.appendChild(link);
        // Fallback caso o navegador não dispare onload
        setTimeout(done, 1500);
      });

    const loadJs = () => {
      const existingScript = document.querySelector('script[data-gestao360-leaflet-js="true"]');
      if (existingScript) existingScript.remove();

      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.async = true;
      script.dataset.gestao360LeafletJs = 'true';

      script.onload = () => {
        if (window.L) {
          resolve(window.L);
        } else {
          leafletPromise = null;
          reject(new Error('Falha ao inicializar a biblioteca de mapas.'));
        }
      };

      script.onerror = () => {
        leafletPromise = null;
        reject(new Error('Não foi possível carregar o mapa. Verifique sua conexão com a internet.'));
      };

      document.head.appendChild(script);
    };

    ensureCssLoaded().then(loadJs);
  });

  return leafletPromise;
}

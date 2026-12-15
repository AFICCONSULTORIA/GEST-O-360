// Roteamento GPS real por ruas e estradas (OSRM / OpenStreetMap) com cache em memória

export interface RoadRouteGeometry {
  coordinates: Array<[number, number]>; // [lat, lng]
  distanceKm: number | null;
  durationMin: number | null;
  isRoadSnapped: boolean;
}

const routeCache = new Map<string, RoadRouteGeometry>();
const inFlight = new Map<string, Promise<RoadRouteGeometry>>();

export function buildStopsCacheKey(points: Array<{ lat: number; lng: number }>): string {
  return points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');
}

export async function fetchRoadRouteGeometry(
  points: Array<{ lat: number; lng: number }>
): Promise<RoadRouteGeometry> {
  const fallback: RoadRouteGeometry = {
    coordinates: points.map((p) => [p.lat, p.lng]),
    distanceKm: null,
    durationMin: null,
    isRoadSnapped: false,
  };

  if (points.length < 2) {
    return fallback;
  }

  const cacheKey = buildStopsCacheKey(points);
  const cached = routeCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const pending = inFlight.get(cacheKey);
  if (pending) {
    return pending;
  }

  const coordsParam = points.map((p) => `${p.lng},${p.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsParam}?overview=full&geometries=geojson&steps=false`;

  const promise = (async (): Promise<RoadRouteGeometry> => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) {
        routeCache.set(cacheKey, fallback);
        return fallback;
      }

      const data = (await res.json()) as {
        code?: string;
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };

      const best = data.routes?.[0];
      const rawCoords = best?.geometry?.coordinates;
      if (data.code === 'Ok' && rawCoords && rawCoords.length >= 2) {
        const result: RoadRouteGeometry = {
          // GeoJSON usa [lng, lat]; Leaflet/Google usam [lat, lng]
          coordinates: rawCoords.map(([lng, lat]) => [lat, lng]),
          distanceKm: best?.distance != null ? Number((best.distance / 1000).toFixed(1)) : null,
          durationMin: best?.duration != null ? Math.max(1, Math.round(best.duration / 60)) : null,
          isRoadSnapped: true,
        };
        routeCache.set(cacheKey, result);
        return result;
      }

      routeCache.set(cacheKey, fallback);
      return fallback;
    } catch {
      return fallback;
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, promise);
  return promise;
}

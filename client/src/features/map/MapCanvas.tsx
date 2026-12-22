import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useEffectEvent, useRef } from 'react';
import type { Camera, MapAreas, MapFeatures } from './map-data';

// Built and hashed with the app. By itself the library looks for a file that a build does not have.
maplibregl.setWorkerUrl(workerUrl);

const SOMALIA = { center: [46.2, 5.8] as [number, number], zoom: 5 };
// The map stays light in both themes, so its own text does too.
const AREA_COLOR = '#8a1c5b';
const CITY_ZOOM = 12.5;
const SOURCE = 'listings';
const AREAS = 'districts';
const LAYER = 'listing-points';

// OpenStreetMap data, free and without a key. The credit line on the map is required. The same
// detailed style serves both themes, because the dark one hides street and place names.
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export interface MapCanvasProps {
  features: MapFeatures;
  /** Names of districts. */
  areas: MapAreas;
  /** Listing codes to draw as selected. */
  selected: string[];
  /** The map flies here when it changes. */
  center: [number, number] | undefined;
  national: boolean;
  label: string;
  /** Names for the buttons of the map, in the language of the page. */
  buttons: Record<
    'zoomIn' | 'zoomOut' | 'north' | 'locate' | 'fullscreen' | 'closeFullscreen',
    string
  >;
  onMove: (camera: Camera) => void;
  onSelect: (codes: string[]) => void;
  onUnavailable: () => void;
}

/** The only file that knows the map library. Everything else speaks in listings and cameras. */
export default function MapCanvas(props: MapCanvasProps) {
  const { features, areas, selected, center, national, label, buttons } = props;
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map>(null);

  const reportMove = useEffectEvent((map: maplibregl.Map) => {
    const bounds = map.getBounds();
    props.onMove({
      bounds: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
      zoom: map.getZoom(),
    });
  });
  const select = useEffectEvent((codes: string[]) => props.onSelect(codes));
  const fail = useEffectEvent(() => props.onUnavailable());

  const draw = useEffectEvent((map: maplibregl.Map) => {
    const colors = getComputedStyle(document.documentElement);
    const color = (name: string) => colors.getPropertyValue(name).trim();
    map.addSource(SOURCE, { type: 'geojson', data: features });
    const isSelected: maplibregl.ExpressionSpecification = [
      'in',
      ['get', 'code'],
      ['literal', selected],
    ];
    map.addLayer({
      id: LAYER,
      type: 'circle',
      source: SOURCE,
      paint: {
        'circle-radius': ['case', ['has', 'count'], 20, 9],
        'circle-color': ['case', isSelected, color('--pin-selected'), color('--pin')],
        'circle-stroke-color': color('--on-pin'),
        'circle-stroke-width': 2,
      },
    });
    map.addLayer({
      id: 'listing-labels',
      type: 'symbol',
      source: SOURCE,
      layout: {
        'text-field': ['get', 'label'],
        'text-size': 14,
        'text-offset': ['case', ['has', 'count'], ['literal', [0, 0]], ['literal', [0, 1.4]]],
        'text-font': ['Noto Sans Bold'],
      },
      paint: {
        'text-color': color('--on-pin'),
        'text-halo-color': color('--pin'),
        'text-halo-width': 2,
      },
    });
    map.addSource(AREAS, { type: 'geojson', data: areas });
    map.addLayer({
      id: AREAS,
      type: 'symbol',
      source: AREAS,
      minzoom: 11,
      maxzoom: 16,
      layout: {
        'text-field': ['get', 'label'],
        'text-size': 16,
        'text-font': ['Noto Sans Bold'],
      },
      paint: {
        'text-color': AREA_COLOR,
        'text-halo-color': '#ffffff',
        'text-halo-width': 2.5,
      },
    });
  });

  useEffect(() => {
    if (!container.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: STYLE,
        locale: {
          'NavigationControl.ZoomIn': buttons.zoomIn,
          'NavigationControl.ZoomOut': buttons.zoomOut,
          'NavigationControl.ResetBearing': buttons.north,
          'FullscreenControl.Enter': buttons.fullscreen,
          'FullscreenControl.Exit': buttons.closeFullscreen,
          'GeolocateControl.FindMyLocation': buttons.locate,
          'GeolocateControl.LocationNotAvailable': buttons.locate,
        },
        ...(center ? { center, zoom: CITY_ZOOM } : SOMALIA),
      });
    } catch {
      // The browser has no WebGL.
      fail();
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
    map.addControl(new maplibregl.FullscreenControl(), 'top-right');
    // Asks for the position only after a press, and keeps it inside the browser.
    map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: false }), 'top-right');

    // The library names this button only after it has asked the browser for support.
    container.current
      .querySelector('.maplibregl-ctrl-geolocate')
      ?.setAttribute('aria-label', buttons.locate);

    let ready = false;
    map.on('style.load', () => {
      ready = true;
      draw(map);
    });
    map.on('load', () => reportMove(map));
    map.on('moveend', () => reportMove(map));
    // Without a style there is no map at all. A lost tile later does not matter.
    map.on('error', () => {
      if (!ready) fail();
    });
    map.on('click', (event) => {
      if (!map.getLayer(LAYER)) return;
      const hits = map.queryRenderedFeatures(event.point, { layers: [LAYER] });
      const cluster = hits.find((hit) => hit.properties.count);
      if (cluster) {
        map.easeTo({ center: event.lngLat, zoom: map.getZoom() + 2 });
        return;
      }
      select([...new Set(hits.map((hit) => String(hit.properties.code)))]);
    });
    map.on('mousemove', (event) => {
      const over =
        map.getLayer(LAYER) &&
        map.queryRenderedFeatures(event.point, { layers: [LAYER] }).length > 0;
      map.getCanvas().style.cursor = over ? 'pointer' : '';
    });
    return () => {
      mapRef.current = null;
      map.remove();
    };
    // The place has its own effect, so the map is built once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void mapRef.current?.getSource<maplibregl.GeoJSONSource>(SOURCE)?.setData(features);
  }, [features]);

  useEffect(() => {
    void mapRef.current?.getSource<maplibregl.GeoJSONSource>(AREAS)?.setData(areas);
  }, [areas]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getLayer(LAYER)) return;
    const colors = getComputedStyle(document.documentElement);
    map.setPaintProperty(LAYER, 'circle-color', [
      'case',
      ['in', ['get', 'code'], ['literal', selected]],
      colors.getPropertyValue('--pin-selected').trim(),
      colors.getPropertyValue('--pin').trim(),
    ]);
  }, [selected]);

  const [longitude, latitude] = center ?? [];
  const placed = useRef(false);
  useEffect(() => {
    const target = national
      ? SOMALIA
      : longitude !== undefined && latitude !== undefined
        ? { center: [longitude, latitude] as [number, number], zoom: CITY_ZOOM }
        : undefined;
    if (!target) return;
    // The first place appears at once, because a press during a flight would stop it halfway.
    if (placed.current) mapRef.current?.flyTo(target);
    else mapRef.current?.jumpTo(target);
    placed.current = true;
  }, [longitude, latitude, national]);

  return <div ref={container} role="region" aria-label={label} className="size-full" />;
}

import mapboxgl, { type GeoJSONSource } from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useEffect, useEffectEvent, useRef } from 'react';
import type { Camera, MapFeatures } from './map-data';

const SOMALIA: [number, number] = [46.2, 5.8];
const SOURCE = 'listings';
const LAYER = 'listing-points';

const STYLES = {
  light: 'mapbox://styles/mapbox/streets-v12',
  dark: 'mapbox://styles/mapbox/dark-v11',
  satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
};

export interface MapCanvasProps {
  token: string;
  look: keyof typeof STYLES;
  features: MapFeatures;
  /** Listing codes to draw as selected. */
  selected: string[];
  /** The map flies here when it changes. */
  center: [number, number] | undefined;
  label: string;
  onMove: (camera: Camera) => void;
  onSelect: (codes: string[]) => void;
  onUnavailable: () => void;
}

/** The only file that knows Mapbox. Everything else speaks in listings and cameras. */
export default function MapCanvas(props: MapCanvasProps) {
  const { token, look, features, selected, center, label } = props;
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map>(null);

  const reportMove = useEffectEvent((map: mapboxgl.Map) => {
    const bounds = map.getBounds();
    props.onMove({
      bounds: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
      zoom: map.getZoom(),
    });
  });
  const select = useEffectEvent((codes: string[]) => props.onSelect(codes));
  const fail = useEffectEvent(() => props.onUnavailable());

  /** A new style drops every layer, so this also runs after each style change. */
  const draw = useEffectEvent((map: mapboxgl.Map) => {
    const colors = getComputedStyle(document.documentElement);
    const color = (name: string) => colors.getPropertyValue(name).trim();
    if (!map.getSource(SOURCE)) {
      map.addSource(SOURCE, { type: 'geojson', data: features });
      const isSelected: mapboxgl.ExpressionSpecification = [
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
          'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
        },
        paint: {
          'text-color': color('--on-pin'),
          'text-halo-color': color('--pin'),
          'text-halo-width': 2,
        },
      });
    }
  });

  useEffect(() => {
    if (!container.current) return;
    if (!mapboxgl.supported()) {
      fail();
      return;
    }
    const map = new mapboxgl.Map({
      accessToken: token,
      container: container.current,
      style: STYLES[look],
      center: center ?? SOMALIA,
      zoom: center ? 11 : 5,
      // Mapbox usage events are not needed to show listings.
      performanceMetricsCollection: false,
    });
    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: false }), 'top-right');
    map.addControl(new mapboxgl.FullscreenControl(), 'top-right');
    // Asks for the position only after a press, and keeps it inside the browser.
    map.addControl(new mapboxgl.GeolocateControl({ trackUserLocation: false }), 'top-right');

    let ready = false;
    map.on('style.load', () => {
      ready = true;
      draw(map);
    });
    map.on('load', () => reportMove(map));
    map.on('moveend', () => reportMove(map));
    // A refused token or a blocked network means no map at all; a lost tile later does not.
    map.on('error', () => {
      if (!ready) fail();
    });
    map.on('click', (event) => {
      if (!map.getLayer(LAYER)) return;
      const hits = map.queryRenderedFeatures(event.point, { layers: [LAYER] });
      const cluster = hits.find((hit) => hit.properties?.count);
      if (cluster) {
        map.easeTo({ center: event.lngLat, zoom: map.getZoom() + 2 });
        return;
      }
      select([...new Set(hits.map((hit) => String(hit.properties?.code)))]);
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
    // The look and the center have their own effects, so the map is built once for a token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const drawnLook = useRef(look);
  useEffect(() => {
    if (drawnLook.current === look) return;
    drawnLook.current = look;
    mapRef.current?.setStyle(STYLES[look]);
  }, [look]);

  useEffect(() => {
    mapRef.current?.getSource<GeoJSONSource>(SOURCE)?.setData(features);
  }, [features]);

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
  useEffect(() => {
    if (longitude === undefined || latitude === undefined) return;
    mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 11 });
  }, [longitude, latitude]);

  return <div ref={container} role="region" aria-label={label} className="size-full" />;
}

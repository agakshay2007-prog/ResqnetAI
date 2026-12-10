import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, CheckCircle2, AlertTriangle } from 'lucide-react';
import { isValidLatLng, formatLocationSourceLabel } from '../utils/geo';

export default function LocationPickerMap({
  latitude,
  longitude,
  locationSource = 'MANUAL',
  locationAccuracy = null,
  confirmed = false,
  onChange,
  onConfirm,
  heightClass = 'h-60'
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const [tileError, setTileError] = useState(false);

  const validLat = isValidLatLng(latitude, longitude) ? Number(latitude) : 12.8452;
  const validLng = isValidLatLng(latitude, longitude) ? Number(longitude) : 77.6602;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [validLat, validLng],
      zoom: 13,
      zoomControl: true
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    });

    tileLayer.on('tileerror', () => {
      setTileError(true);
    });
    tileLayer.on('tileload', () => {
      setTileError(false);
    });
    tileLayer.addTo(map);

    const marker = L.circleMarker([validLat, validLng], {
      radius: 9,
      color: '#ffffff',
      fillColor: '#06b6d4',
      fillOpacity: 0.95,
      weight: 2
    }).addTo(map);

    map.on('click', (e) => {
      const clickedLat = Number(e.latlng.lat.toFixed(6));
      const clickedLng = Number(e.latlng.lng.toFixed(6));
      onChange?.({
        latitude: clickedLat,
        longitude: clickedLng,
        locationSource: 'MAP_SELECTION',
        locationAccuracy: null
      });
    });

    markerRef.current = marker;
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !isValidLatLng(latitude, longitude)) return;

    const lat = Number(latitude);
    const lng = Number(longitude);
    marker.setLatLng([lat, lng]);
    marker.setStyle({
      fillColor: locationSource === 'GPS' ? '#10b981' : '#06b6d4'
    });
    map.panTo([lat, lng], { animate: true });

    if (circleRef.current) {
      map.removeLayer(circleRef.current);
      circleRef.current = null;
    }

    if (locationSource === 'GPS' && locationAccuracy && Number(locationAccuracy) > 0) {
      circleRef.current = L.circle([lat, lng], {
        radius: Math.min(Number(locationAccuracy), 2000),
        color: '#10b981',
        fillColor: '#10b981',
        fillOpacity: 0.12,
        weight: 1
      }).addTo(map);
    }
  }, [latitude, longitude, locationSource, locationAccuracy]);

  const handleManualInput = (field, raw) => {
    const nextLat = field === 'lat' ? raw : latitude;
    const nextLng = field === 'lng' ? raw : longitude;
    onChange?.({
      latitude: nextLat,
      longitude: nextLng,
      locationSource: 'MANUAL',
      locationAccuracy: null
    });
  };

  const coordsValid = isValidLatLng(latitude, longitude);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden space-y-0">
      <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-200 font-medium">
          <MapPin className="w-3.5 h-3.5 text-cyan-400" />
          <span>Click map to pin location</span>
        </div>
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
            locationSource === 'GPS'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
          }`}
        >
          {formatLocationSourceLabel(locationSource)}
          {locationSource === 'GPS' && locationAccuracy ? ` (±${Math.round(locationAccuracy)}m)` : ''}
        </span>
      </div>

      {tileError && (
        <div className="px-3.5 py-2 bg-orange-950/50 border-b border-orange-500/30 text-[11px] text-orange-200 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          <span>
            Map tiles could not load (offline/restricted network). Use manual Latitude &amp; Longitude inputs below.
          </span>
        </div>
      )}

      <div ref={containerRef} className={`w-full ${heightClass}`} />

      <div className="p-3 bg-slate-950/60 border-t border-slate-800 grid sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-4">
          <label className="block text-[10px] text-slate-400 mb-1">Latitude (-90 to 90)</label>
          <input
            type="number"
            step="any"
            min={-90}
            max={90}
            value={latitude ?? ''}
            onChange={(e) => handleManualInput('lat', e.target.value)}
            className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs font-mono text-white"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-[10px] text-slate-400 mb-1">Longitude (-180 to 180)</label>
          <input
            type="number"
            step="any"
            min={-180}
            max={180}
            value={longitude ?? ''}
            onChange={(e) => handleManualInput('lng', e.target.value)}
            className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs font-mono text-white"
          />
        </div>
        <div className="sm:col-span-4 flex items-center justify-end">
          {onConfirm && (
            <button
              type="button"
              disabled={!coordsValid}
              onClick={onConfirm}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border transition-colors ${
                confirmed
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white disabled:opacity-40'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {confirmed ? 'Location Confirmed' : 'Confirm Location'}
            </button>
          )}
        </div>
        {!coordsValid && (
          <div className="sm:col-span-12 text-[11px] text-red-400">
            Invalid coordinates. Latitude must be -90..90 and Longitude must be -180..180.
          </div>
        )}
      </div>
    </div>
  );
}

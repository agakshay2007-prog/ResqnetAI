import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Maximize2, AlertTriangle } from 'lucide-react';
import { SimulatedTag } from './StatusBadges';
import { formatLocationSourceLabel, isValidLatLng } from '../utils/geo';

const BENGALURU_CENTER = [12.915, 77.66];

export default function BengaluruMap({
  emergencies = [],
  warehouses = [],
  vehicles = [],
  deliveries = [],
  selectedEmergencyId = null,
  onSelectEmergency = null,
  focusTrigger = 0,
  heightClass = 'h-[400px]'
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const emergencyMarkersRef = useRef(new Map());
  const [tileError, setTileError] = useState(false);

  const [layers, setLayers] = useState({
    emergencies: true,
    warehouses: true,
    vehicles: true,
    routes: true
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: BENGALURU_CENTER,
      zoom: 11,
      zoomControl: true
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors | Operational & Simulated Overlays',
      maxZoom: 19
    });
    tileLayer.on('tileerror', () => setTileError(true));
    tileLayer.on('tileload', () => setTileError(false));
    tileLayer.addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      emergencyMarkersRef.current.clear();
    };
  }, []);

  const fitAllBounds = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts = [];
    emergencies.forEach((e) => {
      const lat = e.latitude ?? e.coordinates?.lat;
      const lng = e.longitude ?? e.coordinates?.lng;
      if (isValidLatLng(lat, lng)) pts.push([Number(lat), Number(lng)]);
    });
    warehouses.forEach((w) => {
      if (isValidLatLng(w.coordinates?.lat, w.coordinates?.lng)) {
        pts.push([Number(w.coordinates.lat), Number(w.coordinates.lng)]);
      }
    });
    vehicles.forEach((v) => {
      if (isValidLatLng(v.coordinates?.lat, v.coordinates?.lng)) {
        pts.push([Number(v.coordinates.lat), Number(v.coordinates.lng)]);
      }
    });
    if (pts.length >= 2) {
      map.fitBounds(pts, { padding: [32, 32], maxZoom: 13 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 13);
    } else {
      map.setView(BENGALURU_CENTER, 11);
    }
  };

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();
    emergencyMarkersRef.current.clear();

    if (layers.routes) {
      deliveries
        .filter((d) => d.routeSummary?.waypoints?.length >= 2 && d.status !== 'DELIVERED')
        .forEach((d) => {
          const latLngs = d.routeSummary.waypoints.map((w) => [w.lat, w.lng]);
          L.polyline(latLngs, {
            color: d.routeSummary.roadCondition === 'MODERATE' ? '#f97316' : '#06b6d4',
            weight: 3,
            dashArray: '6 6',
            opacity: 0.85
          })
            .bindPopup(
              `<div class="text-xs space-y-1">
                <div class="font-semibold text-cyan-300">${d.orderNumber} (${d.status})</div>
                <div>Route: ${d.routeSummary.routeName}</div>
                <div>Road (Simulated): ${d.routeSummary.roadCondition} | ETA: ~${d.estimatedMinutes} min</div>
              </div>`
            )
            .addTo(group);
        });
    }

    if (layers.warehouses) {
      warehouses.forEach((wh) => {
        if (!isValidLatLng(wh.coordinates?.lat, wh.coordinates?.lng)) return;
        const sourceLabel = formatLocationSourceLabel(wh.locationSource || (wh.isSimulated ? 'SEEDED' : 'MANUAL'));
        L.circleMarker([Number(wh.coordinates.lat), Number(wh.coordinates.lng)], {
          radius: 8,
          color: '#3b82f6',
          fillColor: '#2563eb',
          fillOpacity: 0.9,
          weight: 2
        })
          .bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-semibold text-blue-300">${wh.name} (${wh.code})</div>
              <div>Location: ${wh.locationName}</div>
              <div class="font-mono text-[10px]">${Number(wh.coordinates.lat).toFixed(4)}, ${Number(wh.coordinates.lng).toFixed(4)} (${sourceLabel})</div>
              <div>Status: ${wh.status} | Stock: ${wh.inventorySummary?.totalUnits ?? 'N/A'} units</div>
            </div>`
          )
          .addTo(group);
      });
    }

    if (layers.emergencies) {
      emergencies.forEach((em) => {
        const lat = em.latitude ?? em.coordinates?.lat;
        const lng = em.longitude ?? em.coordinates?.lng;
        if (!isValidLatLng(lat, lng)) return;

        const isSelected = selectedEmergencyId && String(selectedEmergencyId) === String(em._id);
        const colorMap = {
          CRITICAL: '#ef4444',
          HIGH: '#f97316',
          MEDIUM: '#06b6d4',
          LOW: '#94a3b8'
        };
        const col = colorMap[em.priority] || '#f97316';
        const isRealCoord = em.locationSource === 'GPS' || em.locationSource === 'MAP_SELECTION';
        const sourceLabel = formatLocationSourceLabel(em.locationSource || (em.isSimulated ? 'SEEDED' : 'MANUAL'));

        if (isSelected) {
          L.circleMarker([Number(lat), Number(lng)], {
            radius: 16,
            color: '#22d3ee',
            fillColor: '#22d3ee',
            fillOpacity: 0.18,
            weight: 2
          }).addTo(group);
        }

        const marker = L.circleMarker([Number(lat), Number(lng)], {
          radius: isSelected ? 11 : em.priority === 'CRITICAL' ? 10 : 8,
          color: isSelected ? '#22d3ee' : '#ffffff',
          fillColor: col,
          fillOpacity: 0.92,
          weight: isSelected ? 3 : 1.5
        })
          .bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-semibold text-white">${em.title}</div>
              <div>Category: ${em.category} | Priority: <b>${em.priority}</b></div>
              <div>Zone: ${em.locationName} | Affected: ${em.affectedPeople}</div>
              <div>Status: ${em.status}</div>
              <div class="font-mono text-[10px] ${isRealCoord ? 'text-emerald-300' : 'text-slate-400'}">
                ${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)} · ${sourceLabel}
              </div>
            </div>`
          )
          .addTo(group);

        marker.on('click', () => {
          onSelectEmergency?.(em);
        });

        if (em._id) {
          emergencyMarkersRef.current.set(String(em._id), {
            marker,
            lat: Number(lat),
            lng: Number(lng)
          });
        }
      });
    }

    if (layers.vehicles) {
      vehicles.forEach((v) => {
        if (!isValidLatLng(v.coordinates?.lat, v.coordinates?.lng)) return;
        L.circleMarker([Number(v.coordinates.lat), Number(v.coordinates.lng)], {
          radius: 5,
          color: v.isAvailable ? '#10b981' : '#f59e0b',
          fillColor: v.isAvailable ? '#10b981' : '#f59e0b',
          fillOpacity: 0.95,
          weight: 1.5
        })
          .bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-semibold text-emerald-300">${v.vehicleId} — ${v.type}</div>
              <div>Status: ${v.assignmentStatus} | Cap: ${v.capacityUnits}</div>
              <div>Base/Last Zone (Simulated): ${v.currentLocationName}</div>
            </div>`
          )
          .addTo(group);
      });
    }
  }, [emergencies, warehouses, vehicles, deliveries, layers, selectedEmergencyId, onSelectEmergency]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedEmergencyId) return;
    const entry = emergencyMarkersRef.current.get(String(selectedEmergencyId));
    if (entry) {
      map.flyTo([entry.lat, entry.lng], 14, { duration: 0.6 });
      entry.marker.openPopup();
    }
  }, [selectedEmergencyId, focusTrigger]);

  const toggleLayer = (key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="relative z-0 isolate rounded-xl overflow-hidden border border-slate-800 bg-[#0B1120]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-3 text-xs flex-wrap">
          <span className="font-semibold text-slate-200">Bengaluru Operations Map</span>
          <SimulatedTag label="OSM + REAL / SIMULATED MARKERS" />
        </div>
        <div className="flex items-center gap-2 flex-wrap text-[11px]">
          {[
            { key: 'emergencies', label: 'Emergencies', dot: 'bg-orange-500' },
            { key: 'warehouses', label: 'Warehouses', dot: 'bg-blue-500' },
            { key: 'vehicles', label: 'Vehicles', dot: 'bg-emerald-500' },
            { key: 'routes', label: 'Routes', dot: 'bg-cyan-400' }
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleLayer(item.key)}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border transition-colors ${
                layers[item.key]
                  ? 'bg-slate-800 border-slate-600 text-slate-200'
                  : 'bg-slate-950 border-slate-800 text-slate-500'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${item.dot}`} />
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={fitAllBounds}
            title="Fit map to markers"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300"
          >
            <Maximize2 className="w-3 h-3" /> Fit All
          </button>
        </div>
      </div>

      {tileError && (
        <div className="px-4 py-2 bg-orange-950/50 border-b border-orange-500/30 text-[11px] text-orange-200 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          <span>OpenStreetMap tiles failed to load; marker overlays remain active using stored coordinates.</span>
        </div>
      )}

      <div ref={containerRef} className={`w-full ${heightClass}`} />
    </div>
  );
}

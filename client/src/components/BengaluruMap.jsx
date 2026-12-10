import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Maximize2 } from 'lucide-react';
import { SimulatedTag } from './StatusBadges';

const BENGALURU_CENTER = [12.915, 77.66];

export default function BengaluruMap({
  emergencies = [],
  warehouses = [],
  vehicles = [],
  deliveries = [],
  heightClass = 'h-[400px]'
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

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

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO | Simulated Operational Telemetry',
      maxZoom: 18
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const fitAllBounds = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts = [];
    emergencies.forEach((e) => e.coordinates && pts.push([e.coordinates.lat, e.coordinates.lng]));
    warehouses.forEach((w) => w.coordinates && pts.push([w.coordinates.lat, w.coordinates.lng]));
    vehicles.forEach((v) => v.coordinates && pts.push([v.coordinates.lat, v.coordinates.lng]));
    if (pts.length >= 2) {
      map.fitBounds(pts, { padding: [30, 30], maxZoom: 13 });
    } else {
      map.setView(BENGALURU_CENTER, 11);
    }
  };

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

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
        if (!wh.coordinates) return;
        L.circleMarker([wh.coordinates.lat, wh.coordinates.lng], {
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
              <div>Status: ${wh.status}</div>
              <div>Stock: ${wh.inventorySummary?.totalUnits ?? 'N/A'} units</div>
              <div class="text-[10px] text-slate-400">Simulated warehouse hub</div>
            </div>`
          )
          .addTo(group);
      });
    }

    if (layers.emergencies) {
      emergencies.forEach((em) => {
        if (!em.coordinates) return;
        const colorMap = {
          CRITICAL: '#ef4444',
          HIGH: '#f97316',
          MEDIUM: '#06b6d4',
          LOW: '#94a3b8'
        };
        const col = colorMap[em.priority] || '#f97316';
        L.circleMarker([em.coordinates.lat, em.coordinates.lng], {
          radius: em.priority === 'CRITICAL' ? 10 : 8,
          color: '#ffffff',
          fillColor: col,
          fillOpacity: 0.9,
          weight: 1.5
        })
          .bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-semibold text-white">${em.title}</div>
              <div>Category: ${em.category} | Priority: <b>${em.priority}</b></div>
              <div>Zone: ${em.locationName} | Affected: ${em.affectedPeople}</div>
              <div>Status: ${em.status}</div>
              <div class="text-[10px] text-slate-400">Simulated emergency marker</div>
            </div>`
          )
          .addTo(group);
      });
    }

    if (layers.vehicles) {
      vehicles.forEach((v) => {
        if (!v.coordinates) return;
        L.circleMarker([v.coordinates.lat, v.coordinates.lng], {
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
              <div>Location (Simulated): ${v.currentLocationName}</div>
            </div>`
          )
          .addTo(group);
      });
    }
  }, [emergencies, warehouses, vehicles, deliveries, layers]);

  const toggleLayer = (key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#0B1120]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-3 text-xs flex-wrap">
          <span className="font-semibold text-slate-200">Bengaluru Operations Map</span>
          <SimulatedTag label="OSM BASE + SIMULATED OVERLAYS" />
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
            <Maximize2 className="w-3 h-3" /> Fit
          </button>
        </div>
      </div>
      <div ref={containerRef} className={`w-full ${heightClass}`} />
    </div>
  );
}

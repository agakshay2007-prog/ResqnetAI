import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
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

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: BENGALURU_CENTER,
      zoom: 11,
      zoomControl: true
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO | Simulated Disaster Telemetry',
      maxZoom: 18
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Draw active delivery routes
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

    // 2. Draw Warehouses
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

    // 3. Draw Emergencies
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

    // 4. Draw Vehicles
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
  }, [emergencies, warehouses, vehicles, deliveries]);

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#0B1120]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-slate-200">Bengaluru Operations Map</span>
          <SimulatedTag label="SIMULATED GPS & ROUTES" />
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Critical</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" /> High</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Warehouse</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Vehicle</span>
        </div>
      </div>
      <div ref={containerRef} className={`w-full ${heightClass}`} />
    </div>
  );
}

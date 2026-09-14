import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Map, { Source, Layer, NavigationControl, FullscreenControl, Marker, Popup } from "react-map-gl/maplibre";
import type { MapRef } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import circle from "@turf/circle";
import { point } from "@turf/helpers";

import type { WellItem, NearbyWellItem, NearbyWellsResponse } from "../../types/api";
import { fetchNearbyWells } from "../../services/api";
import { MapPin, Navigation, Compass, Layers, Crosshair, Globe, ShieldAlert, ArrowRight, MapPinOff } from "lucide-react";

// Map Layer Types:
// 1. "dark": OpenStreetMap (from v04) filtered to dark night-mode matching sih2k26 background (NO API KEY / NO WATERMARK)
// 2. "osm": Natural OpenStreetMap (the exact street/area map from v04)
// 3. "ocean": Official Ocean Bathymetry map (marine depth contours & sea floor)
// 4. "satellite": High-resolution satellite imagery (Esri World Imagery)
export type MapLayerType = "dark" | "osm" | "ocean" | "satellite";

const MAP_TILE_CONFIGS: Record<MapLayerType, { name: string; label: string; description: string; style: any }> = {
  dark: {
    name: "Dark (sih2k26)",
    label: "DARK",
    description: "OSM tiles styled for deep dark background",
    style: {
      version: 8,
      sources: {
        "osm-dark-tiles": {
          type: "raster",
          tiles: [
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          ],
          tileSize: 256,
          attribution: "&copy; OpenStreetMap contributors",
        },
      },
      layers: [
        {
          id: "osm-dark-layer",
          type: "raster",
          source: "osm-dark-tiles",
          minzoom: 0,
          maxzoom: 19,
        },
      ],
    },
  },
  osm: {
    name: "OpenStreetMap (v04)",
    label: "OSM",
    description: "Original clean OpenStreetMap from v04",
    style: {
      version: 8,
      sources: {
        "osm-clean-tiles": {
          type: "raster",
          tiles: [
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          ],
          tileSize: 256,
          attribution: "&copy; OpenStreetMap contributors",
        },
      },
      layers: [
        {
          id: "osm-clean-layer",
          type: "raster",
          source: "osm-clean-tiles",
          minzoom: 0,
          maxzoom: 19,
        },
      ],
    },
  },
  ocean: {
    name: "Ocean Bathymetry",
    label: "OCEAN",
    description: "Marine depth contours & offshore seafloor",
    style: {
      version: 8,
      sources: {
        "esri-ocean": {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          attribution: "&copy; Esri &mdash; Ocean Basemap",
        },
      },
      layers: [
        {
          id: "esri-ocean-layer",
          type: "raster",
          source: "esri-ocean",
          minzoom: 0,
          maxzoom: 16,
        },
      ],
    },
  },
  satellite: {
    name: "Satellite",
    label: "SATELLITE",
    description: "High-resolution satellite view",
    style: {
      version: 8,
      sources: {
        "esri-satellite": {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          maxzoom: 12,
          attribution: "&copy; Esri &mdash; World Imagery",
        },
      },
      layers: [
        {
          id: "esri-satellite-layer",
          type: "raster",
          source: "esri-satellite",
          minzoom: 0,
          maxzoom: 12,
        },
      ],
    },
  },
};

// ── Professional GIS marker palette — blue (primary/active) + amber (accent
// /alert) + restrained green/gray, per the site's brand theme. ──────────────
const MARKER = {
  active: "#1d4ed8",     // Active well — BLUE
  offset: "#159a6b",     // Active offset well — GREEN
  alert: "#d97706",      // Alert / offset incident — AMBER (dark)
  suspended: "#94a3b8",  // Suspended / offline — GRAY
};

interface NearbyWellsMapProps {
  wells: WellItem[];
  selectedWell: string;
  onSelectWell: (wellId: string) => void;
  onOpenIntelligence?: (wellId: string) => void;
  proximityMatches?: any[];
}

export const NearbyWellsMap: React.FC<NearbyWellsMapProps> = ({
  wells,
  selectedWell,
  onSelectWell,
  onOpenIntelligence,
  proximityMatches = [],
}) => {
  const mapRef = useRef<MapRef>(null);
  // Default to Satellite view as requested by user
  const [selectedLayer, setSelectedLayer] = useState<MapLayerType>("satellite");
  const [radiusKm, setRadiusKm] = useState<number>(5.0);
  const [nearbyData, setNearbyData] = useState<NearbyWellsResponse | null>(null);
  const [activeWellCoords, setActiveWellCoords] = useState<[number, number] | null>(null);
  const [selectedNearbyWellId, setSelectedNearbyWellId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hoverInfo, setHoverInfo] = useState<any | null>(null);
  const [cursorCoords, setCursorCoords] = useState<[number, number] | null>(null);
  const lastFitWellId = useRef<string | null>(null);

  const activeWellItem = wells.find((w) => w.well_id === selectedWell);

  // Fetch nearby wells whenever active well or search radius changes
  useEffect(() => {
    setIsLoading(true);
    fetchNearbyWells(selectedWell, radiusKm).then((res) => {
      setNearbyData(res);
      setIsLoading(false);

      if (res && res.active_well_metadata?.latitude && res.active_well_metadata?.longitude) {
        setActiveWellCoords([
          res.active_well_metadata.longitude, // MapLibre uses [lng, lat]
          res.active_well_metadata.latitude,
        ]);
      } else if (activeWellItem?.latitude && activeWellItem?.longitude) {
        setActiveWellCoords([activeWellItem.longitude, activeWellItem.latitude]);
      } else {
        setActiveWellCoords([1.88778, 58.44168]); // Default Volve field center
      }
    });
  }, [selectedWell, radiusKm, activeWellItem]);

  // Maintain the user's preferred regional view (showing Scottish coast, Norway coast, and North Sea basin)
  useEffect(() => {
    if (lastFitWellId.current === null) {
      // Preserve user's default regional view frame on initial load
      lastFitWellId.current = selectedWell;
      return;
    }

    if (activeWellCoords && mapRef.current && lastFitWellId.current !== selectedWell) {
      mapRef.current.flyTo({
        center: [2.6, 58.7],
        zoom: 5.85,
        duration: 1200,
      });
      lastFitWellId.current = selectedWell;
    }
  }, [activeWellCoords, selectedWell]);

  const radiusOptions = [0.5, 1.0, 5.0, 10.0, 25.0];

  const formatDistance = (distKm: number, distM: number) => {
    if (distKm < 1.0) {
      return `${distM.toFixed(0)} m`;
    }
    return `${distKm.toFixed(2)} km`;
  };

  // Generate GeoJSON for Nearby Wells (with spider layout for tight platform clusters)
  const nearbyGeoJson = useMemo(() => {
    if (!nearbyData?.nearby_wells) return { type: "FeatureCollection", features: [] };

    const features = nearbyData.nearby_wells.map((nw, index) => {
      let lng = Number(nw.longitude);
      let lat = Number(nw.latitude);

      // If distance is very small (same platform cluster), spread them in a concentric spiral
      if (nw.distance_km < 0.1) {
        const ringSpacing = 0.025; // ~2.5km offset to clearly show individual wells
        const pointsPerRing = 8;
        const ring = Math.floor(index / pointsPerRing) + 1;
        const currentRingPoints = ring * pointsPerRing;

        const angle = index * ((Math.PI * 2) / currentRingPoints);
        const jitterRadius = ring * ringSpacing;

        lng += jitterRadius * Math.cos(angle);
        lat += jitterRadius * Math.sin(angle);
      }

      const matchForWell = proximityMatches.find(
        (pm: any) => pm.offset_well_id.replace("NO ", "") === nw.well_id.replace("NO ", "")
      );
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: {
          id: nw.well_id,
          name: nw.name,
          status: nw.status,
          distance_km: nw.distance_km,
          distance_m: nw.distance_m,
          water_depth_m: nw.water_depth_m,
          slot_name: nw.slot_name,
          has_alert: Boolean(matchForWell),
          is_selected: nw.well_id === selectedNearbyWellId,
          match: matchForWell ? JSON.stringify(matchForWell) : null,
        },
      };
    });

    return { type: "FeatureCollection", features };
  }, [nearbyData, proximityMatches, selectedNearbyWellId]);

  // Generate GeoJSON for the Radius Circle
  const radiusGeoJson = useMemo(() => {
    if (!activeWellCoords) return { type: "FeatureCollection", features: [] };
    const center = point(activeWellCoords);
    const options = { steps: 64, units: "kilometers" as const };
    const circleFeature = circle(center, radiusKm, options);
    return { type: "FeatureCollection", features: [circleFeature] };
  }, [activeWellCoords, radiusKm]);

  const onHover = useCallback((event: any) => {
    if (event.lngLat) {
      setCursorCoords([event.lngLat.lng, event.lngLat.lat]);
    }
  }, []);

  const navigate = useNavigate();

  const handleNavigateToWell = useCallback(
    (wellId: string) => {
      if (onOpenIntelligence) {
        onOpenIntelligence(wellId);
      } else {
        navigate(`/wells/${encodeURIComponent(wellId)}`);
      }
    },
    [onOpenIntelligence, navigate]
  );

  const onClick = useCallback((event: any) => {
    const feature = event.features && event.features[0];
    if (feature && feature.properties?.id) {
      setSelectedNearbyWellId(feature.properties.id);
      handleNavigateToWell(feature.properties.id);
    } else {
      setSelectedNearbyWellId(null);
    }
  }, [handleNavigateToWell]);

  const currentMapStyle = MAP_TILE_CONFIGS[selectedLayer].style;

  return (
    <div className="space-y-5">
      {/* ── Header: title + layer badge + subtitle, controls on the right ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-8 h-8 rounded-lg bg-[var(--blue)]/10 border border-[var(--blue)]/25 flex items-center justify-center">
              <Compass className="w-4 h-4 text-[var(--blue)]" />
            </div>
            <h1 className="font-headline text-[24px] sm:text-[28px] font-bold text-[var(--navy)] tracking-tight">
              Geospatial Intelligence Map
            </h1>
            <span className="text-[10px] px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-300 font-bold tracking-wider uppercase">
              {MAP_TILE_CONFIGS[selectedLayer].label}
            </span>
          </div>
          <p className="text-[13px] text-[var(--text-muted)] mt-1.5">
            High-precision offset mapping for <strong className="font-mono font-semibold text-[var(--navy)]">{selectedWell}</strong>
            <span className="text-[var(--text-faint)]"> · Volve Field Sector</span>
          </p>
        </div>

        {/* Right side controls: Layer Switcher & Search Radius */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Tile Layer Switcher (Dark / OSM / Ocean / Satellite) */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-[var(--border)] shadow-sm">
            <Globe className="w-3.5 h-3.5 text-[var(--blue)] ml-1.5 mr-0.5" />
            {(["dark", "osm", "ocean", "satellite"] as MapLayerType[]).map((layerKey) => (
              <button
                key={layerKey}
                onClick={() => setSelectedLayer(layerKey)}
                title={MAP_TILE_CONFIGS[layerKey].description}
                className={`text-[11.5px] px-2.5 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                  selectedLayer === layerKey
                    ? "bg-[var(--orange)] text-white shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--navy)] hover:bg-[var(--surface-2)]"
                }`}
              >
                {layerKey === "dark"
                  ? "🌙 Dark"
                  : layerKey === "osm"
                  ? "🗺️ OSM"
                  : layerKey === "ocean"
                  ? "🌊 Ocean"
                  : "🛰️ Satellite"}
              </button>
            ))}
          </div>

          {/* Search Radius Controls */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-[var(--border)] shadow-sm">
            <Layers className="w-3.5 h-3.5 text-[var(--blue)] ml-1.5" />
            <span className="text-[11px] text-[var(--text-faint)] font-semibold mr-0.5">Radius:</span>
            {radiusOptions.map((r) => (
              <button
                key={r}
                onClick={() => setRadiusKm(r)}
                className={`text-[11.5px] px-2.5 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                  radiusKm === r
                    ? "bg-[var(--orange)] text-white shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--navy)] hover:bg-[var(--surface-2)]"
                }`}
              >
                {r < 1 ? `${r * 1000}m` : `${r}km`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Main Grid: Map (~70%) + Nearby Wells List (~30%), same height ── */}
      <div className="grid grid-cols-1 lg:grid-cols-10 gap-5 items-stretch">
        {/* Map Container — white card, subtle border, soft shadow */}
        <div
          className={`lg:col-span-7 relative h-[520px] rounded-xl overflow-hidden bg-white border border-[var(--border)] shadow-[0_4px_24px_rgba(16,32,58,0.08)] transition-all duration-300 ${
            selectedLayer === "dark" ? "map-style-dark" : selectedLayer === "ocean" ? "map-style-ocean" : ""
          }`}
        >
          {activeWellCoords ? (
            <Map
              key={selectedLayer}
              ref={mapRef}
              initialViewState={{
                longitude: 2.6,
                latitude: 58.7,
                zoom: 5.85,
              }}
              minZoom={4.0}
              maxZoom={selectedLayer === "satellite" ? 12.5 : 18.0}
              mapStyle={currentMapStyle}
              onMouseMove={onHover}
              onClick={onClick}
            >
              <NavigationControl position="bottom-right" />
              <FullscreenControl position="top-right" />

              {/* Radius Geofence Circle */}
              <Source id="search-radius" type="geojson" data={radiusGeoJson as any}>
                <Layer
                  id="search-radius-fill"
                  type="fill"
                  paint={{
                    "fill-color": "#d6a84f",
                    "fill-opacity": 0.08,
                  }}
                />
                <Layer
                  id="search-radius-line"
                  type="line"
                  paint={{
                    "line-color": "#d97706",
                    "line-width": 1.8,
                    "line-dasharray": [4, 6],
                  }}
                />
              </Source>

              {/* Nearby Wells DOM Markers (Interactive Offset Dots) */}
              {nearbyGeoJson.features.map((feature: any) => {
                const isHovered =
                  hoverInfo &&
                  !hoverInfo.isCluster &&
                  hoverInfo.feature?.properties?.id === feature.properties.id;

                const hasAlert = feature.properties.has_alert;
                const isSelected = feature.properties.is_selected;

                // Professional GIS marker colors — blue/amber brand + restrained green/gray
                let dotBg = MARKER.offset;
                let pulseRing = false;

                if (hasAlert) {
                  dotBg = MARKER.alert;
                  pulseRing = true;
                } else if (isSelected) {
                  dotBg = MARKER.active;
                } else if (feature.properties.status === "Active") {
                  dotBg = MARKER.offset;
                } else if (feature.properties.status === "Suspended") {
                  dotBg = MARKER.suspended;
                }

                return (
                  <Marker
                    key={feature.properties.id}
                    longitude={feature.geometry.coordinates[0]}
                    latitude={feature.geometry.coordinates[1]}
                    anchor="center"
                    onClick={(e) => {
                      e.originalEvent.stopPropagation();
                      onClick({
                        features: [feature],
                        lngLat: {
                          lng: feature.geometry.coordinates[0],
                          lat: feature.geometry.coordinates[1],
                        },
                      } as any);
                    }}
                  >
                    <div className="relative flex items-center justify-center group">
                      {pulseRing && (
                        <div
                          className="absolute w-6 h-6 rounded-full animate-ping pointer-events-none"
                          style={{ background: "rgba(217, 119, 6, 0.35)" }}
                        ></div>
                      )}
                      <div
                        className="w-4 h-4 rounded-full border-2 border-white cursor-pointer transition-transform duration-200 group-hover:scale-150"
                        style={{
                          backgroundColor: dotBg,
                          boxShadow: hasAlert
                            ? "0 0 0 3px rgba(217,119,6,0.25), 0 2px 6px rgba(0,0,0,0.35)"
                            : "0 2px 6px rgba(0,0,0,0.35)",
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleNavigateToWell(feature.properties.id);
                        }}
                        onMouseEnter={() =>
                          setHoverInfo({
                            longitude: feature.geometry.coordinates[0],
                            latitude: feature.geometry.coordinates[1],
                            feature: feature,
                            isCluster: false,
                          })
                        }
                        onMouseLeave={() => setHoverInfo(null)}
                      />

                      {/* Hover intelligence card — clean white GIS card */}
                      {isHovered && (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNavigateToWell(feature.properties.id);
                          }}
                          className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-[100] pointer-events-auto cursor-pointer transition-all duration-150 hover:scale-[1.02]"
                        >
                          <div className="p-3.5 rounded-xl text-xs w-[220px] bg-white border border-[var(--border)] shadow-[0_12px_32px_rgba(16,32,58,0.18)]">
                            <div
                              className={`font-bold border-b border-[var(--border)] pb-1.5 mb-1.5 flex items-center justify-between ${
                                hasAlert ? "text-amber-700" : "text-[var(--navy)]"
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                {hasAlert ? (
                                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                                ) : (
                                  <MapPin className="w-3.5 h-3.5 text-[var(--blue)]" />
                                )}
                                <span className="font-mono">{feature.properties.id}</span>
                              </div>
                              <span className="text-[9px] text-[var(--blue)] uppercase font-bold tracking-wider flex items-center gap-0.5">
                                INTEL <ArrowRight className="w-2.5 h-2.5" />
                              </span>
                            </div>
                            <div className="truncate text-[var(--text)] text-[11px] mb-1 font-semibold">
                              {feature.properties.name}
                            </div>
                            <div className="text-[var(--text-faint)] flex justify-between text-[10px]">
                              <span>Distance:</span>
                              <span className="text-[var(--navy)] font-bold font-mono">
                                {formatDistance(
                                  feature.properties.distance_km,
                                  feature.properties.distance_m
                                )}
                              </span>
                            </div>
                            <div className="text-[var(--text-faint)] flex justify-between text-[10px] mt-0.5">
                              <span>Water Depth:</span>
                              <span className="text-[var(--navy)] font-mono">
                                {feature.properties.water_depth_m
                                  ? `${feature.properties.water_depth_m}m`
                                  : "N/A"}
                              </span>
                            </div>
                            <div className="text-[var(--text-faint)] flex justify-between text-[10px] mt-0.5">
                              <span>Status:</span>
                              <span className={hasAlert ? "text-amber-700 font-bold" : "text-[#159a6b] font-bold"}>
                                {feature.properties.status || "Offset"}
                              </span>
                            </div>

                            {/* Interactive Click Action Button */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleNavigateToWell(feature.properties.id);
                              }}
                              className="mt-2.5 w-full py-1.5 px-2 rounded-md text-[10px] font-bold text-white uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer bg-[var(--blue)] hover:bg-[var(--blue-strong)]"
                            >
                              <span>View Well Intelligence</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-white mx-auto" style={{ filter: "drop-shadow(0 2px 1px rgba(16,32,58,0.1))" }}></div>
                        </div>
                      )}
                    </div>
                  </Marker>
                );
              })}

              {/* Active Drilling Well Marker — BLUE beacon (primary brand color) */}
              <Marker
                longitude={activeWellCoords[0]}
                latitude={activeWellCoords[1]}
                anchor="center"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  handleNavigateToWell(selectedWell);
                }}
              >
                <div
                  onClick={() => handleNavigateToWell(selectedWell)}
                  className="relative flex items-center justify-center cursor-pointer group"
                  title="Click to view Active Well Intelligence"
                >
                  <div className="absolute w-12 h-12 rounded-full bg-[var(--blue)]/25 animate-ping"></div>
                  <div className="w-8 h-8 rounded-full bg-[var(--blue)] border-2 border-white flex items-center justify-center shadow-[0_2px_10px_rgba(29,78,216,0.5)] z-10 relative group-hover:scale-125 transition-transform">
                    <span className="text-white font-bold text-sm">★</span>
                  </div>
                  <div className="absolute top-10 whitespace-nowrap text-[var(--navy)] text-[11px] px-2.5 py-1.5 rounded-lg shadow-md z-20 flex flex-col items-center group-hover:scale-105 transition-transform bg-white border border-[var(--border)]">
                    <span className="text-[9px] text-[var(--blue)] font-bold uppercase tracking-wider">
                      Active Drilling
                    </span>
                    <span className="font-bold font-mono flex items-center gap-1">
                      {selectedWell} <ArrowRight className="w-3 h-3 text-[var(--blue)]" />
                    </span>
                  </div>
                </div>
              </Marker>
            </Map>
          ) : (
            <div className="h-full flex items-center justify-center text-[var(--text-faint)] text-[13px]">
              Loading geospatial coordinates for {selectedWell}...
            </div>
          )}

          {/* Top-Left Active Well + Radius Pill */}
          <div className="absolute top-3 left-3 z-[10] px-3 py-1.5 rounded-full text-[11.5px] shadow-md flex items-center gap-2 pointer-events-none bg-white/95 border border-[var(--border)] backdrop-blur-sm">
            <span className="w-2 h-2 rounded-full bg-[var(--blue)]"></span>
            <span className="text-[var(--text-muted)]">
              Active: <strong className="text-[var(--blue)] font-mono">{selectedWell}</strong>
            </span>
            <span className="text-[var(--border-strong)]">|</span>
            <span className="w-2 h-2 rounded-full bg-[var(--amber)]"></span>
            <span className="text-[var(--text-muted)]">
              Radius: <strong className="text-amber-700 font-mono">{radiusKm} km</strong>
            </span>
          </div>

          {/* Bottom-Right Legend */}
          <div className="absolute bottom-3 right-12 z-[10] p-3 rounded-lg text-[10.5px] text-[var(--text-muted)] shadow-md pointer-events-none flex flex-col gap-1.5 bg-white/95 border border-[var(--border)] backdrop-blur-sm">
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-faint)] mb-0.5">Map Legend</div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: MARKER.active }}></span>
              <span>Active Well</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: MARKER.offset }}></span>
              <span>Active Offset</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: MARKER.alert }}></span>
              <span>Alert / Offset Incident</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: MARKER.suspended }}></span>
              <span>Suspended / Offline</span>
            </div>
          </div>

          {/* Live Coordinates Display */}
          {cursorCoords && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[10] px-3 py-1 rounded-full text-[10.5px] font-mono text-[var(--text-muted)] shadow-md pointer-events-none bg-white/95 border border-[var(--border)] backdrop-blur-sm">
              LAT {cursorCoords[1].toFixed(4)}° N | LON {cursorCoords[0].toFixed(4)}° E
            </div>
          )}

          {/* Bottom-Left Controls: Overview & Focus Active */}
          <div className="absolute bottom-3 left-3 z-[10] flex gap-2">
            <button
              onClick={() => {
                if (mapRef.current) {
                  mapRef.current.flyTo({ center: [2.6, 58.7], zoom: 5.85, duration: 1000 });
                }
              }}
              title="Wide regional view spanning Scotland to Norway"
              className="px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors bg-white/95 text-[var(--navy)] border border-[var(--border)] shadow-md hover:bg-[var(--surface-2)] backdrop-blur-sm"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--blue)]" /> Overview
            </button>
            <button
              onClick={() => {
                if (mapRef.current && activeWellCoords) {
                  mapRef.current.flyTo({ center: activeWellCoords, zoom: 12, duration: 1000 });
                }
              }}
              title="Zoom in to active drilling platform"
              className="px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors bg-[var(--blue)] hover:bg-[var(--blue-strong)] shadow-md"
            >
              <Crosshair className="w-3.5 h-3.5" /> Focus Well
            </button>
          </div>
        </div>

        {/* Nearby Wells Sorted List Panel — white card, same height as map */}
        <div className="lg:col-span-3 rounded-xl p-4 flex flex-col h-[520px] bg-white border border-[var(--border)] shadow-[0_4px_24px_rgba(16,32,58,0.08)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3 mb-3 shrink-0">
            <div className="flex items-center gap-2 text-[12.5px] font-bold text-[var(--navy)] uppercase tracking-wide">
              <span className="w-6 h-6 rounded-md bg-[var(--blue)]/10 grid place-items-center">
                <Navigation className="w-3.5 h-3.5 text-[var(--blue)]" />
              </span>
              Nearby Wells ({nearbyData?.count || 0})
            </div>
            <span className="text-[10px] text-[var(--text-faint)] font-semibold">Sorted by Distance</span>
          </div>

          {/* List Container */}
          {isLoading ? (
            <div className="py-16 text-center text-[12.5px] text-[var(--text-faint)] animate-pulse">
              Calculating offset distances...
            </div>
          ) : nearbyData && nearbyData.nearby_wells.length > 0 ? (
            <div className="space-y-2.5 overflow-y-auto pr-1 flex-1 custom-scrollbar">
              {nearbyData.nearby_wells.map((nw: NearbyWellItem) => {
                const isSelected = selectedNearbyWellId === nw.well_id;
                const matchForWell = proximityMatches.find(
                  (pm: any) =>
                    pm.offset_well_id.replace("NO ", "") === nw.well_id.replace("NO ", "")
                );
                const hasAlert = Boolean(matchForWell);
                return (
                  <div
                    key={nw.well_id}
                    onClick={() => {
                      setSelectedNearbyWellId(nw.well_id);
                      if (mapRef.current) {
                        mapRef.current.flyTo({ center: [nw.longitude, nw.latitude], zoom: 11.5, duration: 1000 });
                      }
                    }}
                    className={`p-3 rounded-lg border transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? "bg-amber-50 border-amber-300 shadow-sm"
                        : hasAlert
                        ? "bg-amber-50/50 border-amber-200 hover:border-amber-300"
                        : "bg-[var(--surface-2)] border-[var(--border)] hover:border-[var(--blue)]/40 hover:bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-bold text-[12.5px] font-mono flex items-center gap-1.5 ${
                          hasAlert ? "text-amber-800" : "text-[var(--navy)]"
                        }`}
                      >
                        <MapPin
                          className={`w-3.5 h-3.5 ${
                            hasAlert ? "text-amber-600" : "text-[var(--blue)]"
                          }`}
                        />
                        {nw.well_id}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold font-mono bg-[var(--blue)]/10 text-[var(--blue)] border border-[var(--blue)]/20">
                        {formatDistance(nw.distance_km, nw.distance_m)}
                      </span>
                    </div>

                    {matchForWell && (
                      <div className="mt-2 mb-1 bg-amber-50 text-amber-800 text-[10px] p-2 rounded-md border border-amber-200 space-y-0.5">
                        <div className="font-bold flex items-center gap-1 uppercase text-[9px]">
                          <span>⚠ {matchForWell.proximity_classification}</span>
                        </div>
                        <div>
                          {matchForWell.event_type} @ {matchForWell.event_md}m
                        </div>
                      </div>
                    )}

                    <div className="text-[11px] text-[var(--text-muted)] mt-1.5 flex items-center justify-between">
                      <span className="truncate pr-2">{nw.name}</span>
                      <span className="font-mono text-[10px] text-[var(--text-faint)] whitespace-nowrap">
                        Slot: {nw.slot_name || "N/A"}
                      </span>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-[var(--border)] flex items-center justify-between text-[10.5px]">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectWell(nw.well_id);
                        }}
                        className="text-[var(--text-muted)] hover:text-[var(--blue)] transition-colors font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        Set Active ➔
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onOpenIntelligence) {
                            onOpenIntelligence(nw.well_id);
                          } else {
                            onSelectWell(nw.well_id);
                          }
                        }}
                        className="font-bold px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer text-[var(--blue)] bg-[var(--blue)]/10 border-[var(--blue)]/25 hover:bg-[var(--blue)] hover:text-white"
                      >
                        Intelligence ➔
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
              <div className="w-11 h-11 rounded-full bg-[var(--blue)]/8 border border-[var(--blue)]/15 grid place-items-center mb-3">
                <MapPinOff className="w-5 h-5 text-[var(--blue)]" strokeWidth={1.75} />
              </div>
              <div className="text-[13.5px] font-bold text-[var(--navy)]">No nearby wells found</div>
              <p className="text-[11.5px] text-[var(--text-muted)] mt-1.5 leading-relaxed max-w-[220px]">
                No offset wells were detected within {radiusKm} km of the selected well.
              </p>
              <p className="text-[11px] text-[var(--text-faint)] mt-1">Try expanding the search radius above.</p>
            </div>
          )}
        </div>
      </div>

      {/* Global styling overrides for the map basemap filters, controls, and scrollbars */}
      <style>{`
        /* Dark night-mode filter for OpenStreetMap (v04) to match sih2k26 background */
        .map-style-dark canvas.maplibregl-canvas {
          filter: invert(100%) hue-rotate(180deg) brightness(76%) contrast(120%) saturate(65%) !important;
        }

        /* Ocean bathymetry subtle contrast boost */
        .map-style-ocean canvas.maplibregl-canvas {
          filter: brightness(85%) contrast(115%) !important;
        }

        /* Zoom / fullscreen controls — white with navy icons, amber on hover */
        .maplibregl-ctrl-group {
          background: #ffffff !important;
          border: 1px solid #e3e8ef !important;
          border-radius: 10px !important;
          overflow: hidden !important;
          box-shadow: 0 2px 10px rgba(16,32,58,0.12) !important;
        }
        .maplibregl-ctrl-group button {
          border-bottom: 1px solid #e3e8ef !important;
        }
        .maplibregl-ctrl-group button:hover {
          background: #fff7ea !important;
        }
        .maplibregl-ctrl-icon {
          filter: invert(14%) sepia(24%) saturate(1900%) hue-rotate(178deg) brightness(94%) contrast(92%) !important;
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #cdd5e0;
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #8a97a8;
        }
      `}</style>
    </div>
  );
};

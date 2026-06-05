import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { FoodNode, SimParams } from '../types';

interface SimulationViewportProps {
  isRunning: boolean;
  stations: FoodNode[];
  updateStations: (updater: FoodNode[] | ((prev: FoodNode[]) => FoodNode[])) => void;
  params: SimParams;
}

const WIDTH = 450;
const HEIGHT = 330;

// Set up custom professional Leaflet markers using DivIcon matching the RouteMaster blue design style
const inactiveStationIcon = L.divIcon({
  className: 'custom-station-icon-inactive',
  html: `<div class="relative flex items-center justify-center w-5 h-5">
           <div class="absolute w-2.5 h-2.5 rounded-full bg-slate-300"></div>
           <div class="w-1.5 h-1.5 rounded-full bg-slate-500 border border-white"></div>
         </div>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

const activeStationIcon = L.divIcon({
  className: 'custom-station-icon-active',
  html: `<div class="relative flex items-center justify-center w-5 h-5">
           <div class="absolute w-4 h-4 rounded-full bg-emerald-500/20 animate-ping"></div>
           <div class="absolute w-3 h-3 rounded-full bg-emerald-500 border-2 border-white shadow-md"></div>
         </div>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

const hubIcon = L.divIcon({
  className: 'custom-hub-icon',
  html: `<div class="relative flex items-center justify-center w-6 h-6">
           <div class="absolute w-5 h-5 rounded-full bg-blue-500/20 animate-pulse"></div>
           <div class="absolute w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-lg"></div>
           <div class="w-1.5 h-1.5 rounded-full bg-white"></div>
         </div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

export default function SimulationViewport({
  isRunning,
  stations,
  updateStations,
  params,
}: SimulationViewportProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // References to keep Leaflet map instance and active layers
  const mapRef = useRef<L.Map | null>(null);
  const leafMarkersRef = useRef<Array<{ lat: number; lng: number; marker: L.Marker; lastActive: boolean }>>([]);

  // Simulation buffers stored as refs for high performance 60fps updates
  const trailMapRef = useRef(new Float32Array(WIDTH * HEIGHT));
  const nextTrailMapRef = useRef(new Float32Array(WIDTH * HEIGHT));
  const maxAgents = 30000;
  const agentXRef = useRef(new Float32Array(maxAgents));
  const agentYRef = useRef(new Float32Array(maxAgents));
  const agentAngleRef = useRef(new Float32Array(maxAgents));

  // Refs for tracking interactive loop state
  const isRunningRef = useRef(isRunning);
  const stationsRef = useRef(stations);
  const paramsRef = useRef(params);
  const stepCountRef = useRef(0);

  // HUD stats refs to allow updating the DOM without React state re-render overhead
  const hudStepRef = useRef<HTMLSpanElement>(null);
  const hudAgentsRef = useRef<HTMLSpanElement>(null);
  const hudNodesRef = useRef<HTMLSpanElement>(null);
  const hudFpsRef = useRef<HTMLSpanElement>(null);

  // Phase text description overlay refs
  const phaseTitleRef = useRef<HTMLHeadingElement>(null);
  const phaseDescRef = useRef<HTMLParagraphElement>(null);

  // FPS calculation references
  const lastTimeRef = useRef(performance.now());
  const frameCounterRef = useRef(0);
  const [currentFps, setCurrentFps] = useState(60);

  // Keep references in sync with props
  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  useEffect(() => {
    stationsRef.current = stations;
  }, [stations]);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  // Color Look Up Table (LUT) Setup for Slime Visuals
  const paletteR = useRef(new Uint8Array(256));
  const paletteG = useRef(new Uint8Array(256));
  const paletteB = useRef(new Uint8Array(256));

  useEffect(() => {
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      paletteR.current[i] = Math.min(255, Math.floor(Math.pow(t, 2) * 190 + Math.pow(t, 4) * 65));
      paletteG.current[i] = Math.min(255, Math.floor(Math.pow(t, 1.2) * 240 + Math.pow(t, 3) * 15));
      paletteB.current[i] = Math.min(255, Math.floor(t * 30 + Math.pow(t, 8) * 225));
    }
  }, []);

  // Projection coordinate helper
  const latLngToSimSpace = (lat: number, lng: number) => {
    const mapObj = mapRef.current;
    if (!mapObj) return { x: 0, y: 0 };

    try {
      const containerPoint = mapObj.latLngToContainerPoint([lat, lng]);
      const mapWidth = mapObj.getSize().x;
      const mapHeight = mapObj.getSize().y;

      const simX = (containerPoint.x / mapWidth) * WIDTH;
      const simY = (containerPoint.y / mapHeight) * HEIGHT;

      return { x: simX, y: simY };
    } catch {
      return { x: 0, y: 0 };
    }
  };

  const readTrailValue = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= WIDTH || iy < 0 || iy >= HEIGHT) return 0;
    return trailMapRef.current[iy * WIDTH + ix];
  };

  const sampleTrailAlongSegment = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    const sampleCount = Math.max(8, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / 8));
    let total = 0;
    let validSamples = 0;

    for (let s = 0; s <= sampleCount; s++) {
      const t = s / sampleCount;
      const x = start.x + (end.x - start.x) * t;
      const y = start.y + (end.y - start.y) * t;

      if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) {
        total += readTrailValue(x, y);
        validSamples++;
      }
    }

    return validSamples > 0 ? total / validSamples : 0;
  };

  // Resets full simulation grid & reposition agents near the prime Hub node
  const resetSimulationField = () => {
    trailMapRef.current.fill(0);
    nextTrailMapRef.current.fill(0);
    stepCountRef.current = 0;

    const currentStations = stationsRef.current;
    if (currentStations.length === 0) return;

    // Seed near Hub or first station
    const seedNode = currentStations.find((n) => n.isHub) || currentStations[0];
    const simHub = latLngToSimSpace(seedNode.lat, seedNode.lng);

    for (let i = 0; i < maxAgents; i++) {
      const radius = Math.random() * 8.0;
      const angle = Math.random() * Math.PI * 2;
      agentXRef.current[i] = simHub.x + Math.cos(angle) * radius;
      agentYRef.current[i] = simHub.y + Math.sin(angle) * radius;
      agentAngleRef.current[i] = Math.random() * Math.PI * 2;
    }
  };

  // Diminish trail trails upon panning so we preserve continuity
  const softenSimulationField = () => {
    for (let i = 0; i < trailMapRef.current.length; i++) {
      trailMapRef.current[i] *= 0.35;
      nextTrailMapRef.current[i] = 0;
    }

    const currentStations = stationsRef.current;
    if (currentStations.length === 0) return;
    const seedNode = currentStations.find((n) => n.isHub) || currentStations[0];
    const simHub = latLngToSimSpace(seedNode.lat, seedNode.lng);

    for (let i = 0; i < maxAgents; i++) {
      const radius = Math.random() * 8.0;
      const angle = Math.random() * Math.PI * 2;
      agentXRef.current[i] = simHub.x + Math.cos(angle) * radius;
      agentYRef.current[i] = simHub.y + Math.sin(angle) * radius;
      agentAngleRef.current[i] = Math.random() * Math.PI * 2;
    }
  };

  // Create & mount the Leaflet physical map once
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Kakkanad, Kochi center coordinates
    const kochiCenter: L.LatLngTuple = [10.0159, 76.3419];

    const mapInstance = L.map(mapContainerRef.current, {
      center: kochiCenter,
      zoom: 13,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(mapInstance);

    mapRef.current = mapInstance;

    // Configure simulation field bounds
    resetSimulationField();

    // Map Event Listeners
    mapInstance.on('zoomstart movestart', () => {
      const canvasEl = canvasRef.current;
      if (canvasEl) {
        const ctx = canvasEl.getContext('2d');
        ctx?.clearRect(0, 0, canvasEl.clientWidth, canvasEl.clientHeight);
      }
    });

    mapInstance.on('zoomend', () => {
      resetSimulationField();
    });

    mapInstance.on('moveend', () => {
      softenSimulationField();
    });

    // Handle maps dynamic node placements on click
    mapInstance.on('click', (e) => {
      const clickedLatLng = e.latlng;
      const removeThresholdMeters = 300;
      let foundIndex = -1;

      const currentStations = stationsRef.current;
      for (let i = 0; i < currentStations.length; i++) {
        const node = currentStations[i];
        const distanceMeters = mapInstance.distance(
          clickedLatLng,
          L.latLng(node.lat, node.lng)
        );
        if (distanceMeters < removeThresholdMeters) {
          foundIndex = i;
          break;
        }
      }

      if (foundIndex > -1) {
        // Drop station
        updateStations((prev) => {
          const updated = [...prev];
          updated.splice(foundIndex, 1);
          return updated;
        });
      } else {
        // Append custom station
        const hasHub = currentStations.some((n) => n.isHub);
        const newStation: FoodNode = {
          name: `Custom Station ${currentStations.length + 1}`,
          lat: clickedLatLng.lat,
          lng: clickedLatLng.lng,
          isHub: !hasHub,
          active: false,
        };
        updateStations((prev) => [...prev, newStation]);
      }
    });

    // Cleanup Leaflet on unmount
    return () => {
      mapInstance.remove();
      mapRef.current = null;
    };
  }, []);

  // Synchronize Leaflet view markers with stations list
  useEffect(() => {
    const mapInstance = mapRef.current;
    if (!mapInstance) return;

    // Prune existing markers
    leafMarkersRef.current.forEach((item) => {
      mapInstance.removeLayer(item.marker);
    });
    leafMarkersRef.current = [];

    // Append current stations as markers
    stations.forEach((node) => {
      const marker = L.marker([node.lat, node.lng], {
        icon: node.isHub
          ? hubIcon
          : node.active
          ? activeStationIcon
          : inactiveStationIcon,
      })
        .bindTooltip(node.name, {
          direction: 'top',
          permanent: false,
          sticky: true,
        })
        .addTo(mapInstance);

      leafMarkersRef.current.push({
        lat: node.lat,
        lng: node.lng,
        marker,
        lastActive: node.active,
      });
    });

    // Re-seed agents
    resetSimulationField();
  }, [stations]);

  // Adjust canvas drawing size per screen resize
  useEffect(() => {
    const adjustCanvasSize = () => {
      const canvasEl = canvasRef.current;
      if (!canvasEl) return;
      const dpr = window.devicePixelRatio || 1;
      const displayWidth = canvasEl.clientWidth;
      const displayHeight = canvasEl.clientHeight;

      canvasEl.width = Math.max(1, Math.round(displayWidth * dpr));
      canvasEl.height = Math.max(1, Math.round(displayHeight * dpr));
      const ctx = canvasEl.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    window.addEventListener('resize', adjustCanvasSize);
    adjustCanvasSize();

    return () => {
      window.removeEventListener('resize', adjustCanvasSize);
    };
  }, []);

  // Biological Physarum update frame-loop logic
  useEffect(() => {
    let animationFrameId: number;

    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = WIDTH;
    offscreenCanvas.height = HEIGHT;
    const offscreenCtx = offscreenCanvas.getContext('2d')!;
    const simImageData = offscreenCtx.createImageData(WIDTH, HEIGHT);

    const updateStageText = (activeCount: number, total: number) => {
      const pct = total > 0 ? activeCount / total : 0;
      const step = stepCountRef.current;

      const titleEl = phaseTitleRef.current;
      const descEl = phaseDescRef.current;

      if (!titleEl || !descEl) return;

      if (step < 120 && pct < 0.25) {
        titleEl.textContent = 'Phase 1: Exploration';
        descEl.textContent =
          'Slime mold agents disperse from the central civil station, tracking physical contours across Kochi to seek resources.';
      } else if (pct < 0.8) {
        titleEl.textContent = 'Phase 2: Network Consolidation';
        descEl.textContent = `Connecting stations (${activeCount}/${total} connected). Frequently traveled geographic lanes brighten and solidify, while redundant trails weaken.`;
      } else {
        titleEl.textContent = 'Phase 3: Optimization & Stabilization';
        descEl.textContent =
          'Redundant paths evaporated. The slime mold stabilizes a resilient transport system resembling modernized planning grids.';
      }
    };

    const updateHUD = () => {
      if (hudStepRef.current) hudStepRef.current.textContent = stepCountRef.current.toString();
      if (hudAgentsRef.current)
        hudAgentsRef.current.textContent = Number(paramsRef.current.agents).toLocaleString();

      const activeCount = stationsRef.current.filter((n) => n.active).length;
      if (hudNodesRef.current)
        hudNodesRef.current.textContent = `${activeCount}/${stationsRef.current.length}`;
    };

    // Main animation frame processing loop
    const tick = () => {
      const mapObj = mapRef.current;
      const canvasEl = canvasRef.current;
      if (!mapObj || !canvasEl) {
        animationFrameId = requestAnimationFrame(tick);
        return;
      }

      const ctx = canvasEl.getContext('2d');
      if (!ctx) {
        animationFrameId = requestAnimationFrame(tick);
        return;
      }

      const p = paramsRef.current;

      if (isRunningRef.current) {
        const SA = p.sensorAngle;
        const SO = p.sensorDist;
        const RA = p.rotationAngle;
        const activeCount = p.agents;

        const xt = agentXRef.current;
        const yt = agentYRef.current;
        const at = agentAngleRef.current;
        const tMap = trailMapRef.current;

        // 1. Slime steering & movement simulation bounds
        for (let i = 0; i < activeCount; i++) {
          const currentAngle = at[i];
          const x = xt[i];
          const y = yt[i];

          const sFAngle = currentAngle;
          const sLAngle = currentAngle - SA;
          const sRAngle = currentAngle + SA;

          const valF = readTrailValue(x + Math.cos(sFAngle) * SO, y + Math.sin(sFAngle) * SO);
          const valL = readTrailValue(x + Math.cos(sLAngle) * SO, y + Math.sin(sLAngle) * SO);
          const valR = readTrailValue(x + Math.cos(sRAngle) * SO, y + Math.sin(sRAngle) * SO);

          if (valF > valL && valF > valR) {
            // keep forward trajectory
          } else if (valF < valL && valF < valR) {
            at[i] += (Math.random() < 0.5 ? -1 : 1) * RA;
          } else if (valL < valR) {
            at[i] += RA;
          } else if (valR < valL) {
            at[i] -= RA;
          } else {
            at[i] += (Math.random() - 0.5) * 0.25;
          }

          let nextX = x + Math.cos(at[i]) * 1.0;
          let nextY = y + Math.sin(at[i]) * 1.0;

          if (nextX < 1 || nextX >= WIDTH - 1 || nextY < 1 || nextY >= HEIGHT - 1) {
            at[i] = Math.random() * Math.PI * 2;
            nextX = Math.max(1, Math.min(WIDTH - 2, nextX));
            nextY = Math.max(1, Math.min(HEIGHT - 2, nextY));
          }

          xt[i] = nextX;
          yt[i] = nextY;

          const index = Math.floor(nextY) * WIDTH + Math.floor(nextX);
          tMap[index] = Math.min(10.0, tMap[index] + p.trailDeposit);
        }

        // 2. Continuous food node source signal feed
        const currentStations = stationsRef.current;
        for (let n = 0; n < currentStations.length; n++) {
          const node = currentStations[n];
          const simPos = latLngToSimSpace(node.lat, node.lng);

          if (simPos.x >= 0 && simPos.x < WIDTH && simPos.y >= 0 && simPos.y < HEIGHT) {
            const centerIdx = Math.floor(simPos.y) * WIDTH + Math.floor(simPos.x);
            tMap[centerIdx] = 10.0;

            for (let dy = -2; dy <= 2; dy++) {
              for (let dx = -2; dx <= 2; dx++) {
                const px = Math.floor(simPos.x) + dx;
                const py = Math.floor(simPos.y) + dy;
                if (px >= 0 && px < WIDTH && py >= 0 && py < HEIGHT) {
                  tMap[py * WIDTH + px] = Math.max(tMap[py * WIDTH + px], 8.0);
                }
              }
            }
          }
        }

        // 3. Diffusion and Evaporation Decay Pass
        const decay = p.evaporation;
        const nextMap = nextTrailMapRef.current;

        for (let y = 1; y < HEIGHT - 1; y++) {
          for (let x = 1; x < WIDTH - 1; x++) {
            const idx = y * WIDTH + x;
            const blurredVal =
              (tMap[idx] * 4.0 +
                tMap[idx - 1] +
                tMap[idx + 1] +
                tMap[idx - WIDTH] +
                tMap[idx + WIDTH]) /
              8.0;

            nextMap[idx] = blurredVal * decay;
          }
        }

        // Swap trail maps
        trailMapRef.current = nextMap;
        nextTrailMapRef.current = tMap;

        // 4. Update food node connection activations
        let activeNodesCount = 0;
        currentStations.forEach((node) => {
          const simPos = latLngToSimSpace(node.lat, node.lng);
          const val = readTrailValue(simPos.x, simPos.y);
          const isActivated = val > 0.8;
          node.active = isActivated;
          if (isActivated) {
            activeNodesCount++;
          }
        });

        stepCountRef.current++;

        if (stepCountRef.current % 10 === 0) {
          updateStageText(activeNodesCount, currentStations.length);
          updateHUD();

          // Smoothly tick Leaflet layer element icon states without fully clearing them
          leafMarkersRef.current.forEach((item) => {
            const match = currentStations.find((s) => s.lat === item.lat && s.lng === item.lng);
            if (match && match.active !== item.lastActive) {
              item.marker.setIcon(
                match.isHub
                  ? hubIcon
                  : match.active
                  ? activeStationIcon
                  : inactiveStationIcon
              );
              item.lastActive = match.active;
            }
          });
        }
      }

      // Render trails onto Canvas Overlay
      ctx.clearRect(0, 0, canvasEl.clientWidth, canvasEl.clientHeight);

      const rPalette = paletteR.current;
      const gPalette = paletteG.current;
      const bPalette = paletteB.current;
      const tMap = trailMapRef.current;

      for (let i = 0; i < tMap.length; i++) {
        const normVal = Math.min(255, Math.floor(tMap[i] * 40));
        const pixelIdx = i * 4;

        simImageData.data[pixelIdx] = rPalette[normVal];
        simImageData.data[pixelIdx + 1] = gPalette[normVal];
        simImageData.data[pixelIdx + 2] = bPalette[normVal];
        simImageData.data[pixelIdx + 3] = Math.min(255, normVal * 2.5);
      }
      offscreenCtx.putImageData(simImageData, 0, 0);
      ctx.drawImage(offscreenCanvas, 0, 0, canvasEl.clientWidth, canvasEl.clientHeight);

      // Rendering physical connector transit lines over active pathways
      if (p.drawTransitLinks) {
        ctx.lineWidth = 1.75;
        // Bright emerald green connections represent highly optimized pipelines
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';

        const currentStations = stationsRef.current;
        for (let i = 0; i < currentStations.length; i++) {
          for (let j = i + 1; j < currentStations.length; j++) {
            const nodeA = currentStations[i];
            const nodeB = currentStations[j];

            if (!nodeA.active || !nodeB.active) continue;

            const ptA = mapObj.latLngToContainerPoint([nodeA.lat, nodeA.lng]);
            const ptB = mapObj.latLngToContainerPoint([nodeB.lat, nodeB.lng]);

            const dist = Math.hypot(ptA.x - ptB.x, ptA.y - ptB.y);

            // Connect sub-regional nodes that fall within maximum optimization bounds
            if (dist < 130) {
              const simPosA = latLngToSimSpace(nodeA.lat, nodeA.lng);
              const simPosB = latLngToSimSpace(nodeB.lat, nodeB.lng);
              const connectivityScore = sampleTrailAlongSegment(simPosA, simPosB);

              if (connectivityScore > 1.15) {
                // Convert simulation matrix scaling back to responsive overlay client sizing
                const canvasAx = (simPosA.x / WIDTH) * canvasEl.clientWidth;
                const canvasAy = (simPosA.y / HEIGHT) * canvasEl.clientHeight;
                const canvasBx = (simPosB.x / WIDTH) * canvasEl.clientWidth;
                const canvasBy = (simPosB.y / HEIGHT) * canvasEl.clientHeight;

                ctx.beginPath();
                ctx.moveTo(canvasAx, canvasAy);
                ctx.lineTo(canvasBx, canvasBy);
                ctx.stroke();
              }
            }
          }
        }
      }

      // Throttled frame counter to compute FPS cleanly
      frameCounterRef.current++;
      const now = performance.now();
      if (now - lastTimeRef.current >= 1000) {
        const calculatedFps = frameCounterRef.current;
        setCurrentFps(calculatedFps);
        frameCounterRef.current = 0;
        lastTimeRef.current = now;
        if (hudFpsRef.current) {
          hudFpsRef.current.textContent = calculatedFps.toString();
        }
      }

      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="flex-1 relative w-full h-full bg-[#f1f5f9]">
      {/* Leaflet instance map layout backplate */}
      <div id="map" ref={mapContainerRef} className="w-full h-full relative z-[1]" />

      {/* Transparent Overlay canvas matching map container sizes */}
      <canvas
        id="simCanvas"
        ref={canvasRef}
        className="absolute top-0 left-0 w-full h-full z-[2] pointer-events-none"
      />

      {/* Floating HUD status counters - High contrast polished look */}
      <div
        id="hud"
        className="absolute top-5 left-5 bg-white/95 border border-slate-200 p-4 rounded-xl text-xs pointer-events-none backdrop-blur-md z-[5] text-slate-700 flex flex-col gap-2 shadow-[0_10px_30px_rgba(0,0,0,0.06)] min-w-[150px]"
      >
        <div className="font-bold text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-150 pb-1.5 mb-0.5 flex items-center justify-between">
          <span>Active Telemetry</span>
          <span className="h-1.5 w-1.5 bg-blue-600 rounded-full animate-ping"></span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400">Step:</span>
          <span ref={hudStepRef} className="font-mono font-bold text-slate-805">
            0
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400">Agents:</span>
          <span ref={hudAgentsRef} className="font-mono font-bold text-slate-805">
            0
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400">Connected:</span>
          <span ref={hudNodesRef} className="font-mono font-bold text-slate-805">
            0
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400">FPS:</span>
          <span ref={hudFpsRef} className="font-mono font-bold text-slate-805">
            {currentFps}
          </span>
        </div>
      </div>

      <div className="absolute top-5 right-5 bg-white/95 border border-slate-200 text-slate-500 px-3 py-2 rounded-xl text-[10px] pointer-events-none z-[5] font-bold shadow-[0_4px_15px_rgba(0,0,0,0.03)] backdrop-blur-sm hidden sm:block">
        Click map to configure transit network
      </div>

      {/* Dynamic phase progression explanation panel */}
      <div
        id="state-overlay"
        className="absolute bottom-5 left-5 right-5 md:right-5 bg-white/95 border border-slate-200 p-5 rounded-2xl backdrop-blur-md pointer-events-none z-[5] max-w-xl transition-all duration-300 shadow-[0_12px_36px_rgba(0,0,0,0.08)] flex gap-4 items-start"
      >
        <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
          <svg className="w-5 h-5 text-emerald-600 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        </div>
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h3 ref={phaseTitleRef} className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Phase 1: Exploration
            </h3>
            <span className="px-2 py-0.5 bg-blue-55 text-blue-700 text-[9px] font-bold rounded-full bg-blue-50">Active Stream</span>
          </div>
          <p ref={phaseDescRef} className="text-xs text-slate-500 leading-relaxed">
            Slime mold agents disperse from the central civil station, tracking physical contours across Kochi to seek resources.
          </p>
        </div>
      </div>
    </div>
  );
}

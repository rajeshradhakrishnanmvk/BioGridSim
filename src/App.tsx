import { useState, useEffect } from 'react';
import { Compass, Bell, Search } from 'lucide-react';
import Sidebar from './components/Sidebar';
import SimulationViewport from './components/SimulationViewport';
import { FoodNode, SimParams, PresetType } from './types';

const KOCHI_PRESETS: FoodNode[] = [
  { name: 'Kakkanad Civil Station (Hub)', lat: 10.0159, lng: 76.3419, isHub: true, active: true },
  { name: 'Infopark Campus', lat: 10.0031, lng: 76.3631, isHub: false, active: false },
  { name: 'Edappally (Lulu)', lat: 10.0261, lng: 76.3080, isHub: false, active: false },
  { name: 'Vytila Mobility Hub', lat: 9.9698, lng: 76.3214, isHub: false, active: false },
  { name: 'Aluva Station', lat: 10.1094, lng: 76.3496, isHub: false, active: false },
  { name: 'CUSAT Campus', lat: 10.0433, lng: 76.3225, isHub: false, active: false },
  { name: 'Kalamassery Metro', lat: 10.0531, lng: 76.3208, isHub: false, active: false },
  { name: 'CSEZ Sector', lat: 10.0102, lng: 76.3485, isHub: false, active: false },
  { name: 'Palarivattom', lat: 10.0021, lng: 76.3061, isHub: false, active: false },
  { name: 'Tripunithura Station', lat: 9.9478, lng: 76.3489, isHub: false, active: false },
  { name: 'Kakkanad Ferry Terminal', lat: 9.9950, lng: 76.3508, isHub: false, active: false },
  { name: 'Kadavanthra', lat: 9.9675, lng: 76.2995, isHub: false, active: false },
];

export default function App() {
  const [isRunning, setIsRunning] = useState(true);
  const [preset, setPreset] = useState<PresetType>('kochi');
  const [stations, setStations] = useState<FoodNode[]>([]);

  const [params, setParams] = useState<SimParams>({
    sensorDist: 8,
    sensorAngle: 45 * (Math.PI / 180),
    rotationAngle: 45 * (Math.PI / 180),
    evaporation: 0.93,
    trailDeposit: 5.5,
    drawTransitLinks: true,
    agents: 15000,
  });

  // Handle preset modifications
  useEffect(() => {
    if (preset === 'kochi') {
      const copiedPresets = KOCHI_PRESETS.map((p) => ({ ...p, active: p.isHub }));
      setStations(copiedPresets);
    } else {
      // Start with only the Civil Station root Hub so agents can spawn safely
      const rootHubOnly = KOCHI_PRESETS.filter((p) => p.isHub).map((p) => ({
        ...p,
        name: 'Central Seed Station (Hub)',
        active: true,
      }));
      setStations(rootHubOnly);
    }
  }, [preset]);

  const handleReset = () => {
    // Reset state activation values
    setStations((prev) =>
      prev.map((s) => ({
        ...s,
        active: s.isHub,
      }))
    );
  };

  const handleClearCustomNodes = () => {
    // Clean list back to central root seed hub
    const primeHub = KOCHI_PRESETS.filter((p) => p.isHub).map((p) => ({
      ...p,
      active: true,
    }));
    setStations(primeHub);
    setPreset('empty');
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-50 overflow-hidden font-sans text-slate-800">
      {/* Top Professional Navigation Bar */}
      <nav className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between z-10 shrink-0 shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-blue-600 rounded-lg flex items-center justify-center shadow-sm shadow-blue-200">
              <Compass className="w-5 h-5 text-white animate-spin-slow" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-slate-900 block leading-tight">RouteMaster</span>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Physarum Bio-Engine</span>
            </div>
          </div>
          
          {/* Mock Interactive Search input */}
          <div className="relative hidden md:block">
            <input
              type="text"
              placeholder="Search Kochi landmarks, coordinates, or presets..."
              className="w-100 pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:border-blue-500 hover:bg-slate-100/70 transition outline-none text-slate-600 placeholder-slate-400"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-3.5" />
          </div>
        </div>

        {/* Right Nav Options */}
        <div className="flex items-center gap-4">
          <div className="flex gap-1.5 items-center">
            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-lg border border-emerald-100 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Simulation Active
            </span>
            <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-[10px] font-bold rounded-lg border border-blue-100">
              v2.1
            </span>
          </div>

          <button className="p-2 hover:bg-slate-50 rounded-lg transition text-slate-500 border border-slate-100 bg-white shadow-sm">
            <Bell className="w-4 h-4" />
          </button>
          
          {/* User Profile placeholder */}
          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200/80 flex items-center justify-center text-[10px] font-bold text-slate-500 shadow-sm">
            CO
          </div>
        </div>
      </nav>

      {/* Main Core View Area with left side sidebar alignment */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        {/* Settings control sidebar (Left side alignment) */}
        <Sidebar
          isRunning={isRunning}
          setIsRunning={setIsRunning}
          preset={preset}
          setPreset={setPreset}
          params={params}
          setParams={setParams}
          onReset={handleReset}
          onClearCustomNodes={handleClearCustomNodes}
        />

        {/* Interactive Map view space and Canvas trail overlays (Right side alignment) */}
        <section id="viewport-container" className="flex-1 relative h-[50vh] md:h-full w-full">
          <SimulationViewport
            isRunning={isRunning}
            stations={stations}
            updateStations={setStations}
            params={params}
          />
        </section>
      </div>

      {/* Bottom Technical Status Bar */}
      <footer className="h-8 bg-white border-t border-slate-200 px-6 flex items-center justify-between text-[10px] text-slate-400 font-bold tracking-wide uppercase shrink-0">
        <div className="flex gap-4">
          <span>Focus: Kochi Region Center (Kakkanad)</span>
          <span className="hidden sm:inline text-slate-300">|</span>
          <span>Lat: 10.0159° N</span>
          <span>Long: 76.3419° E</span>
          <span className="hidden sm:inline text-slate-300">|</span>
          <span>Alt: 12m</span>
        </div>
        <div className="flex gap-4 items-center">
          <span className="flex items-center gap-1 text-slate-500">
            <span className="w-2 h-2 bg-emerald-500 rounded-full"></span>
            Biomimetic Model Synchronized
          </span>
          <span className="hidden md:inline">© 2026 OpenStreetMap Simulation Data</span>
        </div>
      </footer>
    </div>
  );
}

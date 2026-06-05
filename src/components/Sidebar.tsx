import { Play, Pause, RotateCcw, Trash2, Network } from 'lucide-react';
import { SimParams, PresetType } from '../types';

interface SidebarProps {
  isRunning: boolean;
  setIsRunning: (running: boolean) => void;
  preset: PresetType;
  setPreset: (preset: PresetType) => void;
  params: SimParams;
  setParams: (updater: (prev: SimParams) => SimParams) => void;
  onReset: () => void;
  onClearCustomNodes: () => void;
}

export default function Sidebar({
  isRunning,
  setIsRunning,
  preset,
  setPreset,
  params,
  setParams,
  onReset,
  onClearCustomNodes,
}: SidebarProps) {
  const handleParamChange = (key: keyof SimParams, val: number | boolean) => {
    setParams((prev) => ({
      ...prev,
      [key]: val,
    }));
  };

  const sensorAngleDeg = Math.round(params.sensorAngle * (180 / Math.PI));

  return (
    <div
      id="sidebar"
      className="w-full md:w-[360px] bg-white border-t md:border-t-0 md:border-l border-slate-200 flex flex-col z-10 shadow-[-4px_0_20px_rgba(0,0,0,0.03)] text-slate-700 overflow-y-auto h-full"
    >
      {/* Title Header */}
      <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/50">
        <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100 shadow-sm">
          <Network className="w-5 h-5 text-blue-600 animate-pulse" />
        </div>
        <div>
          <h1 className="text-sm font-bold text-slate-850 tracking-wide uppercase">
            Physarum Optimizer
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
            Geographical transit path simulation based on slime mold kinetics.
          </p>
        </div>
      </div>

      <div id="sidebar-scroll" className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {/* Playback Controls & Presets */}
        <div className="p-5 bg-white">
          <h2 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-3 block">
            Simulation Controls
          </h2>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <button
              id="btn-play"
              onClick={() => setIsRunning(!isRunning)}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-bold text-xs transition duration-150 cursor-pointer shadow-sm ${
                isRunning
                  ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100 shadow-[0_4px_10px_rgba(37,99,235,0.15)]'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              {isRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-blue-600" /> Resume
                </>
              )}
            </button>
            <button
              id="btn-reset"
              onClick={onReset}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200 font-bold text-xs transition duration-150 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" /> Re-seed Slime
            </button>
          </div>

          <button
            id="btn-clear-food"
            onClick={onClearCustomNodes}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 border border-red-200/50 font-bold text-xs transition duration-150 cursor-pointer mb-5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Custom Stations
          </button>

          <div className="space-y-4">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1.5 font-bold uppercase tracking-wider">
                Map Geo-Preset
              </label>
              <select
                id="preset-select"
                value={preset}
                onChange={(e) => setPreset(e.target.value as PresetType)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs px-3 py-2.5 rounded-lg outline-none cursor-pointer focus:border-blue-500/50 transition font-medium"
              >
                <option value="kochi">Kochi-Kakkanad Regional Hubs</option>
                <option value="empty">Empty Map (Custom Placements)</option>
              </select>
            </div>

            <div className="flex items-center gap-2.5 bg-blue-50/50 p-3 rounded-xl border border-blue-100/50">
              <input
                type="checkbox"
                id="param-draw-links"
                checked={params.drawTransitLinks}
                onChange={(e) => handleParamChange('drawTransitLinks', e.target.checked)}
                className="w-4 h-4 rounded bg-white border-slate-300 text-blue-600 accent-blue-600 cursor-pointer"
              />
              <label
                htmlFor="param-draw-links"
                className="text-xs text-slate-700 font-bold cursor-pointer"
              >
                Draw Custom Transit Paths
              </label>
            </div>
          </div>
        </div>

        {/* Slime Parameters */}
        <div className="p-5 space-y-4 bg-white">
          <h2 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            Model Parameters
          </h2>

          <div className="space-y-3.5">
            {/* Sensor Distance */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-500 font-medium">Sensor Distance</span>
                <span className="font-mono font-bold text-blue-600">{params.sensorDist} px</span>
              </div>
              <input
                type="range"
                min="2"
                max="25"
                step="1"
                value={params.sensorDist}
                onChange={(e) => handleParamChange('sensorDist', parseInt(e.target.value, 10))}
                className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>

            {/* Sensor Angle */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-500 font-medium">Sensor Angle</span>
                <span className="font-mono font-bold text-blue-600">{sensorAngleDeg}°</span>
              </div>
              <input
                type="range"
                min="5"
                max="90"
                step="1"
                value={sensorAngleDeg}
                onChange={(e) => {
                  const deg = parseInt(e.target.value, 10);
                  const rad = deg * (Math.PI / 180);
                  setParams((prev) => ({
                    ...prev,
                    sensorAngle: rad,
                    rotationAngle: rad,
                  }));
                }}
                className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>

            {/* Evaporation Rate */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-500 font-medium">Evaporation Rate</span>
                <span className="font-mono font-bold text-blue-600">{params.evaporation.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.85"
                max="0.99"
                step="0.01"
                value={params.evaporation}
                onChange={(e) => handleParamChange('evaporation', parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>

            {/* Trail Deposit intensity */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-500 font-medium">Trail Deposit Strength</span>
                <span className="font-mono font-bold text-blue-600">{params.trailDeposit.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min="1.0"
                max="10.0"
                step="0.5"
                value={params.trailDeposit}
                onChange={(e) => handleParamChange('trailDeposit', parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>

            {/* Agent Population */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-500 font-medium">Agent Population</span>
                <span className="font-mono font-bold text-blue-600">
                  {params.agents.toLocaleString()}
                </span>
              </div>
              <input
                type="range"
                min="1000"
                max="30000"
                step="1000"
                value={params.agents}
                onChange={(e) => handleParamChange('agents', parseInt(e.target.value, 10))}
                className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Helpful instructions / info block */}
        <div className="p-5 text-xs text-slate-500 leading-relaxed bg-slate-50/50">
          <h3 className="font-bold text-slate-750 mb-2 uppercase text-[10px] tracking-wider">
            Interactive Map Guide
          </h3>
          <ul className="list-disc pl-4 space-y-1.5">
            <li>Click directly on the map to add new transit stations dynamically!</li>
            <li>Click near an existing station to eliminate it from the network.</li>
            <li>Zooming or resizing automatically re-calibrates node dimensions.</li>
            <li>Panning applies minor physical drift on the current slime trails.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
export { default as Sidebar } from './Sidebar';

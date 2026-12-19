import { useState } from 'react';
import { Copy, Check, Download, Play, PlugZap, RefreshCw, Terminal, Trash2 } from 'lucide-react';
import { BridgeConfig, BridgeLogEntry } from '../types/unreal';
import { UE5_LOCAL_SETUP_COMMANDS, UE5_LEVEL_BATCH_SCRIPTS } from '../lib/ue5Scripts';
import { UE5_LIVE_AGENT_BRIDGE_PY, UE5LiveContext } from '../lib/ue5LiveBridge';

interface RemoteBridgePanelProps {
  bridge: BridgeConfig;
  onChangeBridge: (next: BridgeConfig) => void;
  logs: BridgeLogEntry[];
  onClearLogs: () => void;
  onExecutePython: (python: string, label: string) => Promise<void>;
  onPingEditor: () => Promise<void>;
  onRefreshAssets: () => Promise<void>;
  isBusy: boolean;
  connectionState: 'idle' | 'connected' | 'unreachable';
  activeAssetPython: string;
  activeClassName: string;
  ue5Context: UE5LiveContext | null;
}

function downloadFile(name: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function RemoteBridgePanel({
  bridge,
  onChangeBridge,
  logs,
  onClearLogs,
  onExecutePython,
  onPingEditor,
  onRefreshAssets,
  isBusy,
  connectionState,
  activeAssetPython,
  activeClassName,
  ue5Context,
}: RemoteBridgePanelProps) {
  const [customPython, setCustomPython] = useState(
    `import unreal\nsub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)\nprint(f"Level actors: {len(sub.get_all_level_actors())}")`
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const stateLabel =
    connectionState === 'connected'
      ? `Connected (${ue5Context?.projectName || 'UE5.5'})`
      : connectionState === 'unreachable'
        ? 'Not connected yet'
        : 'Not tested';

  return (
    <div className="h-full overflow-auto bg-[#0B0E14] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Step 1: Full-Access Python Bridge Setup */}
        <section className="rounded-lg border border-slate-800 bg-[#111620] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Full-Access UE5.5.4 Live Agent Bridge
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Download <span className="font-mono text-slate-200">ue5_live_agent_bridge.py</span> and run it once inside UE5.5.4 (<span className="font-mono text-slate-200">Tools -&gt; Execute Python Script</span>). It opens a local CORS-enabled server on <span className="font-mono text-slate-200">{bridge.host}:{bridge.port}</span> so the AI Coder can read your level, build assets, and write files into <span className="font-mono text-slate-200">Source/</span>.
              </p>
            </div>
            <div className="text-xs font-medium text-slate-300 shrink-0">
              Status:{' '}
              <span
                className={
                  connectionState === 'connected'
                    ? 'text-emerald-400'
                    : connectionState === 'unreachable'
                      ? 'text-amber-400'
                      : 'text-slate-400'
                }
              >
                {stateLabel}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => downloadFile('ue5_live_agent_bridge.py', UE5_LIVE_AGENT_BRIDGE_PY)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download ue5_live_agent_bridge.py
            </button>
            <button
              type="button"
              onClick={() => copyText('live_bridge', UE5_LIVE_AGENT_BRIDGE_PY)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-700 text-slate-200 text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              {copiedId === 'live_bridge' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedId === 'live_bridge' ? 'Copied' : 'Copy Bridge Script'}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={onPingEditor}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <PlugZap className="w-3.5 h-3.5" />
              {isBusy ? 'Connecting...' : 'Connect to UE5.5'}
            </button>
            <button
              type="button"
              disabled={isBusy || connectionState !== 'connected'}
              onClick={onRefreshAssets}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-700 text-slate-200 text-xs font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync Project Assets
            </button>
          </div>

          {/* Live project context snapshot */}
          {ue5Context && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-800 text-xs">
              <div>
                <div className="text-slate-500">Project</div>
                <div className="font-mono text-slate-200 truncate">{ue5Context.projectName || '—'}</div>
              </div>
              <div>
                <div className="text-slate-500">Engine</div>
                <div className="font-mono text-slate-200 truncate">{ue5Context.engineVersion || '—'}</div>
              </div>
              <div>
                <div className="text-slate-500">Level</div>
                <div className="font-mono text-slate-200 truncate">{ue5Context.levelName || '—'}</div>
              </div>
              <div>
                <div className="text-slate-500">Indexed Assets</div>
                <div className="font-mono text-slate-200">{ue5Context.assets?.length ?? 0}</div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-800">
            <label className="md:col-span-7 flex flex-col gap-1 text-xs">
              <span className="text-slate-400">Host</span>
              <input
                type="text"
                value={bridge.host}
                onChange={(e) => onChangeBridge({ ...bridge, host: e.target.value.trim() || '127.0.0.1' })}
                className="h-9 px-3 rounded-md bg-[#0B0E14] border border-slate-700 font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="md:col-span-5 flex flex-col gap-1 text-xs">
              <span className="text-slate-400">Bridge Port (matches Python script)</span>
              <input
                type="number"
                value={bridge.port}
                onChange={(e) =>
                  onChangeBridge({ ...bridge, port: Number(e.target.value) || 30015 })
                }
                className="h-9 px-3 rounded-md bg-[#0B0E14] border border-slate-700 font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>
          </div>
        </section>

        {/* One-click UE5 asset builders */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">One-Click UE5.5 Asset Builders</h3>
            <button
              type="button"
              disabled={isBusy || !activeAssetPython.trim()}
              onClick={() => onExecutePython(activeAssetPython, `Build ${activeClassName}`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3 h-3" />
              Run Current Module ({activeClassName})
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {UE5_LEVEL_BATCH_SCRIPTS.map((script) => (
              <div
                key={script.id}
                className="rounded-lg border border-slate-800 bg-[#111620] p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <h4 className="text-sm font-medium text-white">{script.label}</h4>
                  <p className="text-xs text-slate-400 mt-1">{script.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onExecutePython(script.python, script.label)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    Run in UE5.5
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(script.id, script.python)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedId === script.id ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedId === script.id ? 'Copied' : 'Copy .py'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile(`${script.id}.py`, script.python)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                    title="Download Python script"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Custom Python Runner + Log */}
        <section className="rounded-lg border border-slate-800 bg-[#111620] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Terminal className="w-4 h-4 text-slate-400" />
              Direct Python Console
            </div>
            <button
              type="button"
              disabled={isBusy || !customPython.trim()}
              onClick={() => onExecutePython(customPython, 'Custom Python')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3 h-3" />
              Execute in UE5.5
            </button>
          </div>
          <textarea
            value={customPython}
            onChange={(e) => setCustomPython(e.target.value)}
            rows={4}
            spellCheck={false}
            className="w-full p-3 rounded-md bg-[#080B10] border border-slate-800 font-mono text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          />

          {logs.length > 0 && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Bridge Activity ({logs.length})</span>
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              </div>
              <div className="max-h-44 overflow-auto space-y-1 font-mono text-[11.5px]">
                {logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start gap-2 px-2.5 py-1.5 rounded bg-[#080B10] border border-slate-800/80"
                  >
                    <span className="text-slate-500 shrink-0">{entry.timestamp}</span>
                    <span
                      className={
                        entry.status === 'ok'
                          ? 'text-emerald-400 shrink-0'
                          : entry.status === 'error'
                            ? 'text-amber-400 shrink-0'
                            : 'text-blue-400 shrink-0'
                      }
                    >
                      {entry.status.toUpperCase()}
                    </span>
                    <span className="text-slate-200 flex-1 break-words whitespace-pre-wrap">
                      {entry.action}: {entry.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Run Locally on Your PC */}
        <section className="rounded-lg border border-slate-800 bg-[#111620] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-white">
                Run Locally on Your PC (No Tunnel Needed)
              </span>
              <p className="text-[11.5px] text-slate-400 mt-0.5">
                Running the app at <span className="font-mono text-slate-200">http://localhost:3000</span> talks directly to UE5 on <span className="font-mono text-slate-200">http://{bridge.host}:{bridge.port}</span>. After running the Python script in UE5.5.4, open <span className="font-mono text-slate-200">http://{bridge.host}:{bridge.port}/status</span> in a blank browser tab to verify it returns JSON.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => copyText('local_setup', UE5_LOCAL_SETUP_COMMANDS)}
                className="text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                {copiedId === 'local_setup' ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadFile('run_local.txt', UE5_LOCAL_SETUP_COMMANDS)}
                className="text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                Download
              </button>
            </div>
          </div>
          <pre className="text-[11px] font-mono text-slate-300 bg-[#080B10] border border-slate-800 rounded p-3 overflow-auto max-h-44">
            {UE5_LOCAL_SETUP_COMMANDS}
          </pre>
        </section>
      </div>
    </div>
  );
}

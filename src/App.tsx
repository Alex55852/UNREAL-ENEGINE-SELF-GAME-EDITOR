import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Loader2,
  Search,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  AssetKind,
  BridgeConfig,
  BridgeLogEntry,
  COLOR_HEX,
  GeneratedPackage,
  UnrealSettings,
  VoicePreferences,
  WorkspaceTab,
} from './types/unreal';
import { BUILTIN_PRESETS } from './data/presets';
import { UE5LiveContext } from './lib/ue5LiveBridge';
import AiAgentChat, { ChatMessage } from './components/AiAgentChat';
import CodeStudioPanel from './components/CodeStudioPanel';
import RemoteBridgePanel from './components/RemoteBridgePanel';
import ErrorFixerPanel from './components/ErrorFixerPanel';

const STORAGE_LIBRARY_KEY = 'ue5_asset_forge_library_v2';
const STORAGE_BRIDGE_KEY = 'ue5_asset_forge_bridge_v4';
const STORAGE_SETTINGS_KEY = 'ue5_asset_forge_settings_v2';
const STORAGE_CHAT_KEY = 'ue5_asset_forge_chat_v1';
const STORAGE_VOICE_KEY = 'ue5_asset_forge_voice_v1';

const DEFAULT_SETTINGS: UnrealSettings = {
  ueVersion: '5.5.4',
  moduleApi: 'MYGAME_API',
  targetFolder: '/Game/ColorOrDie/Blueprints',
  assetKind: 'actor',
  replication: 'listenServer',
  inputSystem: 'enhanced',
  rawCodeOnly: false,
  mode: 'generate',
  thinkingLevel: 'high',
  presetContext: 'colorOrDie',
  useRealEngineMeshesOnly: true,
};

const DEFAULT_BRIDGE: BridgeConfig = {
  host: '127.0.0.1',
  port: 30015,
};

const DEFAULT_VOICE_PREFS: VoicePreferences = {
  autoSpeak: false,
  voice: 'Kore',
};

function safeLoad<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [railOpen, setRailOpen] = useState(true);

  const [settings, setSettings] = useState<UnrealSettings>(() =>
    safeLoad(STORAGE_SETTINGS_KEY, DEFAULT_SETTINGS)
  );
  const [bridge, setBridge] = useState<BridgeConfig>(() => {
    const loaded = safeLoad<Partial<BridgeConfig>>(STORAGE_BRIDGE_KEY, DEFAULT_BRIDGE);
    return {
      host: typeof loaded.host === 'string' && loaded.host.trim() ? loaded.host.trim() : '127.0.0.1',
      port: typeof loaded.port === 'number' && Number.isFinite(loaded.port) && loaded.port > 0 ? loaded.port : 30015,
    };
  });
  const [voicePrefs, setVoicePrefs] = useState<VoicePreferences>(() =>
    safeLoad(STORAGE_VOICE_KEY, DEFAULT_VOICE_PREFS)
  );
  const [savedItems, setSavedItems] = useState<GeneratedPackage[]>(() =>
    safeLoad(STORAGE_LIBRARY_KEY, [])
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    safeLoad(STORAGE_CHAT_KEY, [])
  );
  const [activePkg, setActivePkg] = useState<GeneratedPackage>(BUILTIN_PRESETS[0]);

  const [prompt, setPrompt] = useState('');
  const [existingCode, setExistingCode] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [bridgeBusy, setBridgeBusy] = useState(false);
  const [bridgeState, setBridgeState] = useState<'idle' | 'connected' | 'unreachable'>('idle');
  const [bridgeLogs, setBridgeLogs] = useState<BridgeLogEntry[]>([]);
  const [ue5Context, setUe5Context] = useState<UE5LiveContext | null>(null);
  const [autoRunPython, setAutoRunPython] = useState(false);

  const [libraryQuery, setLibraryQuery] = useState('');
  const [fixerSeed, setFixerSeed] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LIBRARY_KEY, JSON.stringify(savedItems.slice(0, 40)));
    } catch {
      // ignore
    }
  }, [savedItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHAT_KEY, JSON.stringify(chatMessages.slice(-40)));
    } catch {
      // ignore
    }
  }, [chatMessages]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BRIDGE_KEY, JSON.stringify(bridge));
    } catch {
      // ignore
    }
  }, [bridge]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VOICE_KEY, JSON.stringify(voicePrefs));
    } catch {
      // ignore
    }
  }, [voicePrefs]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const appendLog = (action: string, status: BridgeLogEntry['status'], message: string) => {
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setBridgeLogs((prev) => [
      { id: `${Date.now()}_${Math.random()}`, timestamp, action, status, message },
      ...prev.slice(0, 29),
    ]);
  };

  const allLibrary = useMemo(() => {
    const combined = [...savedItems, ...BUILTIN_PRESETS];
    const q = libraryQuery.trim().toLowerCase();
    if (!q) return combined;
    return combined.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.className.toLowerCase().includes(q) ||
        item.prompt.toLowerCase().includes(q)
    );
  }, [savedItems, libraryQuery]);

  const handleGeneratePackage = async () => {
    const text = prompt.trim();
    if (!text) {
      setGenError('Describe the UE5.5.4 class, Blueprint, or .uasset to generate.');
      return;
    }

    setGenError(null);
    setIsGenerating(true);

    try {
      const res = await fetch('/api/unreal/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          settings,
          existingCode: settings.mode === 'edit' ? existingCode : '',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status}).`);

      const pkg = data as GeneratedPackage;
      setActivePkg(pkg);
      setSavedItems((prev) => [pkg, ...prev]);
      setActiveTab('studio');
      showToast(`Built ${pkg.className} (${pkg.replication})`);
    } catch (err: unknown) {
      setGenError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const bridgeBaseUrl = `http://${bridge.host}:${bridge.port}`;

  const handlePingEditor = async () => {
    setBridgeBusy(true);
    const statusUrl = `${bridgeBaseUrl}/status`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(statusUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const info = await res.json();
        setBridgeState('connected');
        setUe5Context((prev) => ({
          ...prev,
          projectName: info.projectName,
          projectDir: info.projectDir,
          engineVersion: info.engineVersion,
          levelName: info.levelName,
          selectedActors: info.selectedActors,
        }));
        appendLog(
          'Connect UE5.5',
          'ok',
          `Live Agent Bridge connected at ${bridgeBaseUrl}: ${info.projectName} (${info.engineVersion}) · Level: ${info.levelName}`
        );
        showToast(`Connected to ${info.projectName || 'UE5.5.4'}!`);
      } else {
        setBridgeState('unreachable');
        appendLog('Connect UE5.5', 'error', `Bridge at ${statusUrl} returned HTTP ${res.status}`);
        showToast('UE5.5 bridge returned an error.');
      }
    } catch {
      setBridgeState('unreachable');
      appendLog(
        'Connect UE5.5',
        'error',
        `Cannot reach ${statusUrl}. Run ue5_live_agent_bridge.py inside UE5.5.4, then test ${statusUrl} in a blank tab.`
      );
      showToast(`UE5.5 bridge not reachable on port ${bridge.port}.`);
    } finally {
      setBridgeBusy(false);
    }
  };

  const handleRefreshAssets = async () => {
    setBridgeBusy(true);
    try {
      const res = await fetch(`${bridgeBaseUrl}/assets?path=/Game`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.assets)) {
        setUe5Context((prev) => ({ ...prev, assets: data.assets }));
        appendLog('Sync Assets', 'ok', `Indexed ${data.assets.length} UE5 assets for AI context.`);
        showToast(`Synced ${data.assets.length} assets from UE5.5.`);
      } else {
        appendLog('Sync Assets', 'error', data.error || 'Could not list /Game assets.');
      }
    } catch {
      appendLog(
        'Sync Assets',
        'error',
        `Live Agent Bridge (${bridgeBaseUrl}) is required to list assets.`
      );
    } finally {
      setBridgeBusy(false);
    }
  };

  const handleExecutePython = async (python: string, label: string) => {
    setBridgeBusy(true);
    const execUrl = `${bridgeBaseUrl}/exec`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(execUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ code: python, label }),
      });
      clearTimeout(timeout);
      const data = await res.json();
      if (res.ok && data.ok) {
        setBridgeState('connected');
        const out = [data.stdout, data.stderr].filter(Boolean).join('\n').trim();
        appendLog(label, 'ok', out || 'Executed on UE5.5 main thread.');
        showToast(`Ran "${label}" in UE5.5!`);
      } else {
        appendLog(label, 'error', data?.error || `HTTP ${res.status}`);
        showToast('UE5.5 Python error — check Bridge log.');
      }
    } catch {
      setBridgeState('unreachable');
      appendLog(
        label,
        'error',
        `UE5.5 bridge offline at ${bridgeBaseUrl}. Run ue5_live_agent_bridge.py in UE5.5.4, then click Connect.`
      );
      setActiveTab('bridge');
      showToast('Connect UE5.5 Bridge first to execute directly.');
    } finally {
      setBridgeBusy(false);
    }
  };

  const handleWriteSource = async (filename: string, code: string) => {
    setBridgeBusy(true);
    const modFolder = settings.moduleApi.replace(/_API$/i, '') || 'MyGame';
    const relativePath = `${modFolder}/${filename}`;
    try {
      const res = await fetch(`${bridgeBaseUrl}/write-source`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath, content: code }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setBridgeState('connected');
        appendLog(`Write ${filename}`, 'ok', `Saved to ${data.path}`);
        showToast(`Wrote ${filename} to UE5 Source/`);
      } else {
        appendLog(`Write ${filename}`, 'error', data?.error || `HTTP ${res.status}`);
        showToast('Failed to write source file.');
      }
    } catch {
      setBridgeState('unreachable');
      appendLog(
        `Write ${filename}`,
        'error',
        `Run ue5_live_agent_bridge.py in UE5.5.4 (${bridgeBaseUrl}) to write files directly to Source/.`
      );
      setActiveTab('bridge');
      showToast('Start UE5.5 Bridge first to write directly to Source/.');
    } finally {
      setBridgeBusy(false);
    }
  };

  const handleDeleteSaved = (id: string) => {
    setSavedItems((prev) => prev.filter((item) => item.id !== id));
    if (activePkg.id === id) setActivePkg(BUILTIN_PRESETS[0]);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0E14] text-slate-100 overflow-hidden">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-8 px-6 border-b border-slate-800 bg-[#0E131D]">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('chat');
          }}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          UE5.5 AI Coder
        </a>

        <nav className="flex items-center gap-6 text-sm font-medium text-slate-400 overflow-x-auto">
          {(
            [
              { id: 'chat', label: 'AI Coder' },
              { id: 'studio', label: 'Code & Assets' },
              { id: 'fixer', label: 'Error Fixer' },
              { id: 'bridge', label: 'UE5 Bridge' },
              { id: 'library', label: 'Library' },
            ] as const
          ).map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'hover:text-slate-200'
                }`}
              >
                {nav.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-blue-500" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => {
              if (activeTab === 'chat') {
                setActiveTab('bridge');
              } else if (prompt.trim()) {
                handleGeneratePackage();
              } else {
                setActiveTab('chat');
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            {activeTab === 'chat'
              ? bridgeState === 'connected'
                ? 'UE5 Connected'
                : 'Connect UE5'
              : isGenerating
                ? 'Building...'
                : 'Build Asset'}
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Left Project Settings & Quick Builder Rail */}
        <aside
          className={`shrink-0 border-r border-slate-800 bg-[#10151F] flex flex-col transition-all duration-200 ${
            railOpen ? 'w-[290px]' : 'w-0 overflow-hidden border-r-0'
          }`}
        >
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            <div className="space-y-3 text-xs">
              <div className="font-semibold text-slate-200">UE5.5 Target Settings</div>

              <label className="block space-y-1">
                <span className="text-slate-400">Networking Mode</span>
                <select
                  value={settings.replication}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      replication: e.target.value as UnrealSettings['replication'],
                    }))
                  }
                  className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-slate-700 text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="listenServer">Listen Server Multiplayer</option>
                  <option value="dedicated">Dedicated Server Multiplayer</option>
                  <option value="single">Single Player</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-400">UE Version</span>
                  <select
                    value={settings.ueVersion}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        ueVersion: e.target.value as UnrealSettings['ueVersion'],
                      }))
                    }
                    className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-slate-700 text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    <option value="5.5.4">5.5.4</option>
                    <option value="5.4.4">5.4.4</option>
                    <option value="5.3.2">5.3.2</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">API Macro</span>
                  <input
                    type="text"
                    value={settings.moduleApi}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, moduleApi: e.target.value.toUpperCase() }))
                    }
                    className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-slate-700 font-mono text-[11px] text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-400">Content Folder</span>
                <input
                  type="text"
                  value={settings.targetFolder}
                  onChange={(e) => setSettings((s) => ({ ...s, targetFolder: e.target.value }))}
                  className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-slate-700 font-mono text-[11px] text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-400">Game Context</span>
                  <select
                    value={settings.presetContext}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        presetContext: e.target.value as UnrealSettings['presetContext'],
                      }))
                    }
                    className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-slate-700 text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    <option value="colorOrDie">Color or Die</option>
                    <option value="rainbowFriends">Rainbow Friends</option>
                    <option value="generalUE5">General UE5</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">Asset Kind</span>
                  <select
                    value={settings.assetKind}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, assetKind: e.target.value as AssetKind }))
                    }
                    className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-slate-700 text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    <option value="actor">Actor</option>
                    <option value="character">Character</option>
                    <option value="aiController">AI Controller</option>
                    <option value="component">Component</option>
                    <option value="doorPuzzle">Door / Puzzle</option>
                    <option value="gameMode">GameMode</option>
                    <option value="materialScript">Material</option>
                    <option value="fullSystem">Full System</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center justify-between pt-1 cursor-pointer select-none">
                <span className="text-slate-300">Raw Code Only</span>
                <input
                  type="checkbox"
                  checked={settings.rawCodeOnly}
                  onChange={(e) => setSettings((s) => ({ ...s, rawCodeOnly: e.target.checked }))}
                  className="accent-blue-500 w-4 h-4 rounded cursor-pointer"
                />
              </label>
            </div>

            {/* Structured Full-Package Generator (saves straight to Studio + Library) */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">Quick Asset Package</span>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      mode: s.mode === 'generate' ? 'edit' : 'generate',
                    }))
                  }
                  className="text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  {settings.mode === 'edit' ? 'Edit Mode' : 'New Mode'}
                </button>
              </div>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Generates full .h, .cpp, Build.cs, Blueprint graph & .py builder..."
                className="w-full p-2 rounded bg-[#0B0E14] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 resize-y"
              />
              {settings.mode === 'edit' && (
                <textarea
                  rows={3}
                  value={existingCode}
                  onChange={(e) => setExistingCode(e.target.value)}
                  placeholder="Paste code to edit..."
                  className="w-full p-2 rounded bg-[#080B10] border border-slate-700 font-mono text-[11px] text-slate-200 focus:outline-none focus:border-blue-500 resize-y"
                />
              )}
              {genError && <div className="text-[11px] text-amber-300">{genError}</div>}
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGeneratePackage}
                className="w-full h-8 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? 'Building Package...' : 'Generate Full Package'}
              </button>
            </div>

            {/* Multiplayer Starters */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-200">Multiplayer Starters</div>
              <div className="space-y-1">
                {BUILTIN_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setActivePkg(preset);
                      setActiveTab('studio');
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                      activePkg.id === preset.id && activeTab === 'studio'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="font-medium truncate">{preset.title}</div>
                    <div className="text-[10.5px] font-mono text-slate-500 truncate">
                      {preset.className}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <button
          type="button"
          onClick={() => setRailOpen((v) => !v)}
          title={railOpen ? 'Collapse panel' : 'Expand panel'}
          className="absolute top-4 z-30 h-8 w-5 flex items-center justify-center rounded-r border border-l-0 border-slate-700 bg-[#111620] text-slate-400 hover:text-white transition-all cursor-pointer"
          style={{ left: railOpen ? '290px' : '0px' }}
        >
          {railOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {/* Main View */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {activeTab === 'chat' && (
            <AiAgentChat
              settings={settings}
              messages={chatMessages}
              onChangeMessages={setChatMessages}
              bridgeConnected={bridgeState === 'connected'}
              ue5Context={ue5Context}
              autoRunPython={autoRunPython}
              onToggleAutoRun={setAutoRunPython}
              voicePrefs={voicePrefs}
              onChangeVoicePrefs={setVoicePrefs}
              onRunPython={handleExecutePython}
              onWriteSource={handleWriteSource}
              onOpenBridge={() => setActiveTab('bridge')}
            />
          )}

          {activeTab === 'studio' && (
            <CodeStudioPanel
              pkg={activePkg}
              rawCodeOnly={settings.rawCodeOnly}
              onRunPythonInBridge={(py, label) => handleExecutePython(py, label)}
              onSendErrorsToFixer={(summary) => {
                setFixerSeed(summary);
                setActiveTab('fixer');
              }}
            />
          )}

          {activeTab === 'fixer' && (
            <ErrorFixerPanel
              settings={settings}
              defaultCode={`${activePkg.cppHeader}\n\n${activePkg.cppSource}`}
              initialErrorLog={fixerSeed}
            />
          )}

          {activeTab === 'bridge' && (
            <RemoteBridgePanel
              bridge={bridge}
              onChangeBridge={setBridge}
              logs={bridgeLogs}
              onClearLogs={() => setBridgeLogs([])}
              onExecutePython={handleExecutePython}
              onPingEditor={handlePingEditor}
              onRefreshAssets={handleRefreshAssets}
              isBusy={bridgeBusy}
              connectionState={bridgeState}
              activeAssetPython={activePkg.pythonScript}
              activeClassName={activePkg.className}
              ue5Context={ue5Context}
            />
          )}

          {activeTab === 'library' && (
            <div className="h-full overflow-auto bg-[#0B0E14] p-6">
              <div className="max-w-5xl mx-auto space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-white">UE5.5 Asset Library</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {savedItems.length} generated <span className="mx-1 text-slate-600">·</span>
                      {BUILTIN_PRESETS.length} built-in multiplayer modules
                    </p>
                  </div>
                  <div className="relative w-64">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={libraryQuery}
                      onChange={(e) => setLibraryQuery(e.target.value)}
                      placeholder="Filter classes or titles..."
                      className="w-full h-9 pl-8 pr-3 rounded-md bg-[#111620] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {allLibrary.length === 0 ? (
                  <div className="rounded-lg border border-slate-800 bg-[#111620] p-10 text-center space-y-3">
                    <p className="text-sm text-slate-300">No modules match your search.</p>
                    <button
                      type="button"
                      onClick={() => setLibraryQuery('')}
                      className="px-3 py-1.5 text-xs font-medium rounded bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                    >
                      Clear Filter
                    </button>
                  </div>
                ) : (
                  <div className="border border-slate-800 rounded-lg overflow-hidden divide-y divide-slate-800 bg-[#111620]">
                    {allLibrary.map((item) => {
                      const isCustom = !item.id.startsWith('preset_');
                      return (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 hover:bg-slate-800/40 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-sm font-medium text-white">
                              <span
                                className="inline-block w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: COLOR_HEX[item.accentColor] }}
                              />
                              <span className="truncate">{item.title}</span>
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5 truncate">
                              <span className="font-mono text-slate-300">{item.className}</span>
                              <span className="mx-1.5 text-slate-600">·</span>
                              UE {item.ueVersion}
                              <span className="mx-1.5 text-slate-600">·</span>
                              {item.replication}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setActivePkg(item);
                                setActiveTab('studio');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                              Open
                            </button>
                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSaved(item.id)}
                                title="Delete"
                                className="p-1.5 rounded border border-slate-700 text-slate-400 hover:text-amber-300 hover:border-amber-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-[#171E2B] border border-slate-700 text-xs font-medium text-slate-100 shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

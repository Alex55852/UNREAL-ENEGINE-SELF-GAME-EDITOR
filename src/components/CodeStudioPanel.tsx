import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Send,
  XCircle,
  Wrench,
} from 'lucide-react';
import { CodeTab, GeneratedPackage } from '../types/unreal';
import { validateUE5Package } from '../lib/ue5Validator';
import BlueprintCanvas from './BlueprintCanvas';

interface CodeStudioPanelProps {
  pkg: GeneratedPackage;
  rawCodeOnly: boolean;
  onRunPythonInBridge: (python: string, label: string) => void;
  onSendErrorsToFixer: (errorSummary: string) => void;
}

const CODE_TABS: Array<{ id: CodeTab; label: string }> = [
  { id: 'cppHeader', label: 'Header (.h)' },
  { id: 'cppSource', label: 'Source (.cpp)' },
  { id: 'buildCs', label: 'Build.cs' },
  { id: 'pythonScript', label: 'UE5 Asset Builder (.py)' },
  { id: 'blueprintGraph', label: 'Blueprint Graph' },
  { id: 'blueprintText', label: 'Node Chain' },
  { id: 'blueprintClipboard', label: 'UE5 Clipboard' },
  { id: 'validator', label: 'Build Check' },
];

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CodeStudioPanel({
  pkg,
  rawCodeOnly,
  onRunPythonInBridge,
  onSendErrorsToFixer,
}: CodeStudioPanelProps) {
  const [activeTab, setActiveTab] = useState<CodeTab>('cppHeader');
  const [copied, setCopied] = useState(false);

  const issues = useMemo(() => validateUE5Package(pkg), [pkg]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warning').length;

  const baseName = pkg.className.replace(/^[AUFE]/, '') || 'ForgeActor';

  const getActiveContent = (): string => {
    switch (activeTab) {
      case 'cppHeader':
        return pkg.cppHeader;
      case 'cppSource':
        return pkg.cppSource;
      case 'buildCs':
        return pkg.buildCsSnippet;
      case 'pythonScript':
        return pkg.pythonScript;
      case 'blueprintText':
        return pkg.blueprintText;
      case 'blueprintClipboard':
        return pkg.blueprintClipboard;
      default:
        return pkg.cppHeader;
    }
  };

  const getFileName = (): string => {
    switch (activeTab) {
      case 'cppHeader':
        return `${baseName}.h`;
      case 'cppSource':
        return `${baseName}.cpp`;
      case 'buildCs':
        return `${baseName}.Build.cs.txt`;
      case 'pythonScript':
        return `build_${baseName.toLowerCase()}.py`;
      case 'blueprintText':
        return `${baseName}_blueprint.txt`;
      case 'blueprintClipboard':
        return `${baseName}_ue5_nodes.txt`;
      default:
        return `${baseName}.txt`;
    }
  };

  const content = getActiveContent();
  const lines = content.split('\n');

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadAll = () => {
    const files: Array<[string, string]> = [
      [`${baseName}.h`, pkg.cppHeader],
      [`${baseName}.cpp`, pkg.cppSource],
      [`build_${baseName.toLowerCase()}.py`, pkg.pythonScript],
      [`${baseName}_build_cs.txt`, pkg.buildCsSnippet],
    ];
    files.forEach(([name, data], idx) => {
      if (!data.trim()) return;
      setTimeout(() => downloadTextFile(name, data), idx * 140);
    });
  };

  const repLabel =
    pkg.replication === 'listenServer'
      ? 'Listen Server MP'
      : pkg.replication === 'dedicated'
        ? 'Dedicated Server MP'
        : 'Single Player';

  return (
    <div className="flex flex-col h-full bg-[#0B0E14]">
      {!rawCodeOnly && (
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-[#0E131D]">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white truncate">{pkg.title}</h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              <span className="font-mono text-slate-300">{pkg.className}</span>
              <span className="mx-1.5 text-slate-600">·</span>
              UE {pkg.ueVersion}
              <span className="mx-1.5 text-slate-600">·</span>
              {repLabel}
              <span className="mx-1.5 text-slate-600">·</span>
              {pkg.targetFolder}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Bundle
            </button>
            <button
              type="button"
              onClick={() => onRunPythonInBridge(pkg.pythonScript, `Build ${pkg.className} in UE5`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Build Asset in UE5
            </button>
          </div>
        </div>
      )}

      {/* Tabs + inline actions */}
      <div className="flex items-center justify-between gap-4 px-4 py-2 border-b border-slate-800 bg-[#111620] overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {CODE_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-700/85 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {tab.label}
                {tab.id === 'validator' && (errorCount > 0 || warnCount > 0) && (
                  <span
                    className={`ml-1.5 font-mono text-[10px] ${
                      errorCount > 0 ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeTab !== 'blueprintGraph' && activeTab !== 'validator' && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono text-slate-500">{lines.length} lines</span>
            <button
              type="button"
              onClick={() => downloadTextFile(getFileName(), content)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {getFileName()}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Raw'}
            </button>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'blueprintGraph' ? (
          <BlueprintCanvas
            nodes={pkg.blueprintNodes}
            connections={pkg.blueprintConnections}
            clipboardText={pkg.blueprintClipboard}
          />
        ) : activeTab === 'validator' ? (
          <div className="h-full overflow-auto bg-[#0B0E14] p-6">
            <div className="max-w-4xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    UE5.5.4 Compile & Multiplayer Verification
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Static checks for UHT header ordering, Net/UnrealNetwork.h, DOREPLIFETIME, RPC validation, Build.cs modules, and UE5-only asset references.
                  </p>
                </div>
                {(errorCount > 0 || warnCount > 0) && (
                  <button
                    type="button"
                    onClick={() =>
                      onSendErrorsToFixer(
                        issues
                          .filter((i) => i.severity !== 'pass')
                          .map((i) => `[${i.severity.toUpperCase()}] ${i.file}: ${i.message}`)
                          .join('\n')
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-500 cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    Send to Error Fixer
                  </button>
                )}
              </div>

              <div className="border border-slate-800 rounded-lg divide-y divide-slate-800 bg-[#111620]">
                {issues.map((issue, idx) => (
                  <div key={idx} className="flex items-start gap-3 px-4 py-3 text-xs">
                    {issue.severity === 'pass' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : issue.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-300">{issue.rule}</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-[11px] text-slate-500">{issue.file}</span>
                      </div>
                      <p className="text-slate-200 mt-0.5">{issue.message}</p>
                    </div>
                  </div>
                ))}
              </div>

              {pkg.ue5AssetPaths.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-200">
                    UE5 Native Asset Paths Used
                  </h4>
                  <div className="rounded-lg border border-slate-800 bg-[#080B10] p-3 font-mono text-xs text-slate-300 space-y-1">
                    {pkg.ue5AssetPaths.map((p, i) => (
                      <div key={i}>{p}</div>
                    ))}
                  </div>
                </div>
              )}

              {pkg.multiplayerNotes.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-200">Multiplayer Safety Notes</h4>
                  <ul className="space-y-1 text-xs text-slate-400 list-disc pl-5">
                    {pkg.multiplayerNotes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="h-full overflow-auto bg-[#080B10] p-4">
            <pre className="text-[12.5px] leading-6 font-mono text-slate-200 select-text">
              {lines.map((line, i) => (
                <div key={i} className="flex hover:bg-slate-800/30 rounded-sm">
                  <span className="w-10 shrink-0 pr-3 text-right text-slate-600 select-none">
                    {i + 1}
                  </span>
                  <code className="whitespace-pre flex-1">{line || ' '}</code>
                </div>
              ))}
            </pre>
          </div>
        )}
      </div>

      {/* Bottom quick status bar strictly showing real static checks */}
      <div className="px-4 py-2 border-t border-slate-800 bg-[#0E131D] flex flex-wrap items-center justify-between gap-3 text-[11.5px] text-slate-400">
        <div className="flex items-center gap-3">
          <span>
            Build Check:{' '}
            <button
              type="button"
              onClick={() => setActiveTab('validator')}
              className={`font-medium underline-offset-2 hover:underline cursor-pointer ${
                errorCount > 0
                  ? 'text-rose-400'
                  : warnCount > 0
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {errorCount > 0
                ? `${errorCount} error${errorCount > 1 ? 's' : ''}`
                : warnCount > 0
                  ? `${warnCount} warning${warnCount > 1 ? 's' : ''}`
                  : 'All checks passed'}
            </button>
          </span>
          <span className="text-slate-700">|</span>
          <span>Assets: UE5 Content Browser only</span>
        </div>
        <span className="font-mono text-slate-500">
          {pkg.buildCsModules.join(', ')}
        </span>
      </div>
    </div>
  );
}

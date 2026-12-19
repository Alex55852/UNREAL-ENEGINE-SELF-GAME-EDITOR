import { useState } from 'react';
import { Copy, Check, Wrench, Loader2 } from 'lucide-react';
import { UnrealSettings } from '../types/unreal';

interface FixResult {
  rootCause: string;
  changedHeader: string;
  changedSource: string;
  buildCsFix: string;
  blueprintFix: string;
}

interface ErrorFixerPanelProps {
  settings: UnrealSettings;
  defaultCode: string;
  initialErrorLog?: string;
}

export default function ErrorFixerPanel({
  settings,
  defaultCode,
  initialErrorLog = '',
}: ErrorFixerPanelProps) {
  const [errorLog, setErrorLog] = useState(initialErrorLog);
  const [code, setCode] = useState(defaultCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FixResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleFix = async () => {
    if (!errorLog.trim()) {
      setError('Paste your Unreal Engine / MSVC / UHT / Blueprint compile error first.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/unreal/fix-errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          errorLog,
          code,
          ueVersion: settings.ueVersion,
          replication: settings.replication,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to analyze error log.');
      setResult(data as FixResult);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error fixer failed.');
    } finally {
      setLoading(false);
    }
  };

  const copyBlock = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const blocks = result
    ? ([
        { key: 'h', label: 'Changed Header (.h)', value: result.changedHeader },
        { key: 'cpp', label: 'Changed Source (.cpp)', value: result.changedSource },
        { key: 'cs', label: 'Build.cs Fix', value: result.buildCsFix },
        { key: 'bp', label: 'Blueprint Fix', value: result.blueprintFix },
      ].filter((b) => b.value && b.value.trim()))
    : [];

  return (
    <div className="h-full overflow-auto bg-[#0B0E14] p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              UE {settings.ueVersion} Compile & Multiplayer Error Fixer
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Paste UHT, MSVC, linker (LNK2019), or Blueprint compile errors to get only the exact changed lines.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleFix}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 disabled:opacity-55 transition-colors cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
            {loading ? 'Analyzing...' : 'Fix Errors'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-300">Error Output Log</span>
            <textarea
              rows={9}
              value={errorLog}
              onChange={(e) => setErrorLog(e.target.value)}
              spellCheck={false}
              placeholder="Paste exact compiler error lines (e.g. error C2065, LNK2019, missing _Validate, .generated.h order...)"
              className="w-full p-3 rounded-md bg-[#080B10] border border-slate-700 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-300">Affected Code (Optional)</span>
            <textarea
              rows={9}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              placeholder="Paste your .h / .cpp snippet or Ctrl+C Blueprint nodes..."
              className="w-full p-3 rounded-md bg-[#080B10] border border-slate-700 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
            />
          </label>
        </div>

        {error && (
          <div className="rounded-md border border-amber-800/70 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-4 pt-2 border-t border-slate-800">
            <div className="rounded-md border border-slate-800 bg-[#111620] px-4 py-3 text-xs text-slate-200">
              <span className="font-semibold text-white">Root Cause: </span>
              {result.rootCause}
            </div>

            {blocks.map((block) => (
              <div
                key={block.key}
                className="rounded-lg border border-slate-800 bg-[#111620] overflow-hidden"
              >
                <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-[#0E131D]">
                  <span className="text-xs font-semibold text-slate-200">{block.label}</span>
                  <button
                    type="button"
                    onClick={() => copyBlock(block.key, block.value)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === block.key ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedKey === block.key ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="p-4 overflow-auto bg-[#080B10] font-mono text-xs text-slate-200 whitespace-pre">
                  {block.value}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

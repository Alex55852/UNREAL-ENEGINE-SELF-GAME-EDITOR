import { useMemo, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { BlueprintConnection, BlueprintNode, BlueprintPinType } from '../types/unreal';

interface BlueprintCanvasProps {
  nodes: BlueprintNode[];
  connections: BlueprintConnection[];
  clipboardText: string;
}

const NODE_WIDTH = 228;
const HEADER_HEIGHT = 38;
const PIN_ROW_HEIGHT = 26;

const HEADER_COLORS: Record<BlueprintNode['kind'], string> = {
  event: '#991b1b',
  branch: '#334155',
  function: '#1d4ed8',
  variable: '#166534',
  cast: '#0e7490',
  macro: '#475569',
};

const PIN_COLORS: Record<BlueprintPinType, string> = {
  exec: '#f8fafc',
  bool: '#dc2626',
  enum: '#0d9488',
  object: '#38bdf8',
  vector: '#eab308',
  float: '#22c55e',
  string: '#ec4899',
  color: '#f59e0b',
};

export default function BlueprintCanvas({
  nodes,
  connections,
  clipboardText,
}: BlueprintCanvasProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(nodes[0]?.id ?? null);
  const [copied, setCopied] = useState(false);

  const layout = useMemo(() => {
    const map = new Map<
      string,
      {
        node: BlueprintNode;
        height: number;
        inPins: BlueprintNode['pins'];
        outPins: BlueprintNode['pins'];
        pinCoords: Map<string, { x: number; y: number }>;
      }
    >();

    let maxX = 1120;
    let maxY = 440;

    nodes.forEach((node) => {
      const inPins = node.pins.filter((p) => p.direction === 'in');
      const outPins = node.pins.filter((p) => p.direction === 'out');
      const rows = Math.max(inPins.length, outPins.length, 1);
      const height = HEADER_HEIGHT + rows * PIN_ROW_HEIGHT + 16;
      const pinCoords = new Map<string, { x: number; y: number }>();

      inPins.forEach((p, idx) => {
        pinCoords.set(`in:${p.name}`, {
          x: node.x,
          y: node.y + HEADER_HEIGHT + 14 + idx * PIN_ROW_HEIGHT,
        });
      });
      outPins.forEach((p, idx) => {
        pinCoords.set(`out:${p.name}`, {
          x: node.x + NODE_WIDTH,
          y: node.y + HEADER_HEIGHT + 14 + idx * PIN_ROW_HEIGHT,
        });
      });

      maxX = Math.max(maxX, node.x + NODE_WIDTH + 80);
      maxY = Math.max(maxY, node.y + height + 60);
      map.set(node.id, { node, height, inPins, outPins, pinCoords });
    });

    return { map, width: maxX, height: maxY };
  }, [nodes]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;

  const handleCopyClipboard = async () => {
    await navigator.clipboard.writeText(clipboardText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  if (nodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-[360px] text-sm text-slate-400">
        No Blueprint nodes generated for this entry yet.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-800 bg-[#0E131D]">
        <div className="text-xs text-slate-400">
          {nodes.length} nodes <span className="mx-1.5 text-slate-600">·</span>
          {connections.length} wires <span className="mx-1.5 text-slate-600">·</span>
          Click any node to inspect pins
        </div>
        <button
          type="button"
          onClick={handleCopyClipboard}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied UE5 Nodes' : 'Copy for UE5 Ctrl+V'}
        </button>
      </div>

      <div className="flex-1 overflow-auto studio-grid-bg bg-[#090C12] p-4">
        <div
          className="relative"
          style={{ width: layout.width, height: layout.height }}
        >
          {/* SVG Wires */}
          <svg
            width={layout.width}
            height={layout.height}
            className="absolute inset-0 pointer-events-none"
          >
            {connections.map((conn, idx) => {
              const fromEntry = layout.map.get(conn.fromNode);
              const toEntry = layout.map.get(conn.toNode);
              if (!fromEntry || !toEntry) return null;

              const p1 = fromEntry.pinCoords.get(`out:${conn.fromPin}`);
              const p2 = toEntry.pinCoords.get(`in:${conn.toPin}`);
              if (!p1 || !p2) return null;

              const dx = Math.max(Math.abs(p2.x - p1.x) * 0.45, 48);
              const d = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;

              const pinDef = fromEntry.outPins.find((p) => p.name === conn.fromPin);
              const stroke =
                conn.kind === 'exec'
                  ? '#f1f5f9'
                  : PIN_COLORS[pinDef?.pinType ?? 'object'];

              return (
                <path
                  key={idx}
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={conn.kind === 'exec' ? 2.5 : 1.75}
                  strokeOpacity={conn.kind === 'exec' ? 0.92 : 0.85}
                />
              );
            })}
          </svg>

          {/* Blueprint Nodes */}
          {nodes.map((node) => {
            const entry = layout.map.get(node.id);
            if (!entry) return null;
            const rows = Math.max(entry.inPins.length, entry.outPins.length, 1);
            const selected = node.id === selectedNodeId;

            return (
              <div
                key={node.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedNodeId(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelectedNodeId(node.id);
                }}
                style={{ left: node.x, top: node.y, width: NODE_WIDTH }}
                className={`absolute rounded-md overflow-hidden bg-[#131922] border shadow-lg text-left transition-colors cursor-pointer ${
                  selected
                    ? 'border-blue-400 ring-1 ring-blue-400/60'
                    : 'border-slate-700/90 hover:border-slate-500'
                }`}
              >
                <div
                  className="px-3 py-1.5 flex items-center justify-between gap-2"
                  style={{ backgroundColor: HEADER_COLORS[node.kind] }}
                >
                  <span className="text-xs font-semibold text-white truncate">
                    {node.title}
                  </span>
                  <span className="text-[10px] text-white/75 shrink-0">{node.category}</span>
                </div>

                <div className="px-2.5 py-2 space-y-1.5">
                  {Array.from({ length: rows }).map((_, rowIdx) => {
                    const inPin = entry.inPins[rowIdx];
                    const outPin = entry.outPins[rowIdx];
                    return (
                      <div
                        key={rowIdx}
                        className="flex items-center justify-between gap-2 h-[20px] text-[11px]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {inPin && (
                            <>
                              <span
                                className={`inline-block shrink-0 ${
                                  inPin.pinType === 'exec'
                                    ? 'w-2.5 h-2.5 rotate-45 border border-white bg-white/80'
                                    : 'w-2.5 h-2.5 rounded-full border border-black/40'
                                }`}
                                style={
                                  inPin.pinType === 'exec'
                                    ? undefined
                                    : { backgroundColor: PIN_COLORS[inPin.pinType] }
                                }
                              />
                              <span className="text-slate-200 truncate">{inPin.name}</span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          {outPin && (
                            <>
                              <span className="text-slate-200 truncate">{outPin.name}</span>
                              <span
                                className={`inline-block shrink-0 ${
                                  outPin.pinType === 'exec'
                                    ? 'w-2.5 h-2.5 rotate-45 border border-white bg-white/80'
                                    : 'w-2.5 h-2.5 rounded-full border border-black/40'
                                }`}
                                style={
                                  outPin.pinType === 'exec'
                                    ? undefined
                                    : { backgroundColor: PIN_COLORS[outPin.pinType] }
                                }
                              />
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {selectedNode && (
        <div className="px-4 py-2.5 border-t border-slate-800 bg-[#0E131D] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-slate-300">
            <span className="font-semibold text-white">{selectedNode.title}</span>
            <span className="mx-2 text-slate-600">/</span>
            <span className="text-slate-400">
              {selectedNode.detail || `${selectedNode.category} (${selectedNode.kind})`}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
            {selectedNode.pins
              .filter((p) => p.defaultValue)
              .map((p) => (
                <span key={`${p.direction}-${p.name}`}>
                  {p.name} = <span className="text-slate-200">{p.defaultValue}</span>
                </span>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FilePlus2,
  Loader2,
  Play,
  PlugZap,
  RotateCcw,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import { UnrealSettings, VoiceName, VoicePreferences } from '../types/unreal';
import { UE5LiveContext } from '../lib/ue5LiveBridge';

export interface ChatCodeBlock {
  id: string;
  kind:
    | 'cpp_header'
    | 'cpp_source'
    | 'build_cs'
    | 'python'
    | 'blueprint_chain'
    | 'blueprint_clipboard'
    | 'ini';
  title: string;
  filename: string;
  code: string;
  runnableInUe5: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  blocks?: ChatCodeBlock[];
  suggestedActions?: string[];
  timestamp: string;
}

interface AiAgentChatProps {
  settings: UnrealSettings;
  messages: ChatMessage[];
  onChangeMessages: (next: ChatMessage[]) => void;
  bridgeConnected: boolean;
  ue5Context: UE5LiveContext | null;
  autoRunPython: boolean;
  onToggleAutoRun: (next: boolean) => void;
  voicePrefs: VoicePreferences;
  onChangeVoicePrefs: (next: VoicePreferences) => void;
  onRunPython: (code: string, label: string) => Promise<void>;
  onWriteSource: (filename: string, code: string) => Promise<void>;
  onOpenBridge: () => void;
}

const VOICE_OPTIONS: VoiceName[] = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];

const STARTER_PROMPTS = [
  'How should my monster tell if a player hid inside a colored wall before it walked into the room?',
  'Explain Listen Server vs Dedicated Server for my stealth horror game in plain English',
  'Build a multiplayer Red/Blue/Green Paint Bucket + ColorPlayerCharacter system for UE5.5.4',
  'Create a UE5 Python script that builds 7 paint Material Instances using only /Engine/BasicShapes',
];

const KIND_LABELS: Record<ChatCodeBlock['kind'], string> = {
  cpp_header: 'C++ Header (.h)',
  cpp_source: 'C++ Source (.cpp)',
  build_cs: 'Build.cs',
  python: 'UE5 Python (.py)',
  blueprint_chain: 'Blueprint Chain',
  blueprint_clipboard: 'UE5 Ctrl+V Nodes',
  ini: 'DefaultEngine.ini',
};

function downloadFile(name: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AiAgentChat({
  settings,
  messages,
  onChangeMessages,
  bridgeConnected,
  ue5Context,
  autoRunPython,
  onToggleAutoRun,
  voicePrefs,
  onChangeVoicePrefs,
  onRunPython,
  onWriteSource,
  onOpenBridge,
}: AiAgentChatProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingSpeechId, setLoadingSpeechId] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const stopSpeech = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    setSpeakingId(null);
    setLoadingSpeechId(null);
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSpeak = async (msgId: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;

    if (speakingId === msgId || loadingSpeechId === msgId) {
      stopSpeech();
      return;
    }

    stopSpeech();
    setSpeechError(null);
    setLoadingSpeechId(msgId);

    try {
      const res = await fetch('/api/unreal/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, voice: voicePrefs.voice }),
      });
      const data = await res.json();
      if (!res.ok || !data?.audioBase64) {
        throw new Error(data?.error || `Voice request failed (${res.status}).`);
      }

      const mime = data.mimeType || 'audio/wav';
      const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
      audioRef.current = audio;

      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setSpeakingId(null);
        }
      };
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setSpeakingId(null);
          setSpeechError('Could not play generated voice audio.');
        }
      };

      setLoadingSpeechId(null);
      setSpeakingId(msgId);
      await audio.play();
    } catch (err: unknown) {
      setLoadingSpeechId(null);
      setSpeakingId(null);
      setSpeechError(err instanceof Error ? err.message : 'Voice playback failed.');
    }
  };

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    setError(null);
    setInput('');

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const nextHistory = [...messages, userMsg];
    onChangeMessages(nextHistory);
    setSending(true);

    try {
      const res = await fetch('/api/unreal/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({
            role: m.role,
            text:
              m.role === 'assistant' && m.blocks?.length
                ? `${m.text}\n\nGenerated files: ${m.blocks.map((b) => b.filename).join(', ')}`
                : m.text,
          })),
          settings,
          ue5Context,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status}).`);
      }

      const blocks: ChatCodeBlock[] = Array.isArray(data.blocks) ? data.blocks : [];
      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Done.',
        blocks,
        suggestedActions: Array.isArray(data.suggestedActions) ? data.suggestedActions : [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      onChangeMessages([...nextHistory, assistantMsg]);

      if (voicePrefs.autoSpeak && assistantMsg.text.trim()) {
        void handleSpeak(assistantMsg.id, assistantMsg.text);
      }

      if (autoRunPython && bridgeConnected) {
        for (const blk of blocks) {
          if (blk.runnableInUe5 && blk.kind === 'python' && blk.code.trim()) {
            await onRunPython(blk.code, blk.title);
          }
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reach AI coder.');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (id: string, code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleRun = async (blk: ChatCodeBlock) => {
    setRunningId(blk.id);
    try {
      await onRunPython(blk.code, blk.title);
    } finally {
      setRunningId(null);
    }
  };

  const handleWrite = async (blk: ChatCodeBlock) => {
    setRunningId(blk.id);
    try {
      await onWriteSource(blk.filename, blk.code);
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0B0E14]">
      {/* Live UE5 connection strip */}
      <div className="px-5 py-2.5 border-b border-slate-800 bg-[#0E131D] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 text-slate-400">
          <span>
            UE5.5 Bridge:{' '}
            <span className={bridgeConnected ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
              {bridgeConnected
                ? `Connected (${ue5Context?.projectName || 'UE5.5'})`
                : 'Not Connected'}
            </span>
          </span>
          {bridgeConnected && ue5Context?.levelName && (
            <>
              <span className="text-slate-700">|</span>
              <span className="font-mono text-slate-300">Level: {ue5Context.levelName}</span>
            </>
          )}
          <span className="text-slate-700">|</span>
          <span>
            Mode:{' '}
            <span className="text-slate-200">
              {settings.replication === 'single' ? 'Single Player' : `${settings.replication} MP`}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={voicePrefs.autoSpeak}
              onChange={(e) => {
                if (!e.target.checked) stopSpeech();
                onChangeVoicePrefs({ ...voicePrefs, autoSpeak: e.target.checked });
              }}
              className="accent-blue-500 w-3.5 h-3.5 rounded cursor-pointer"
            />
            Auto-Speak
          </label>
          <select
            aria-label="Voice"
            value={voicePrefs.voice}
            onChange={(e) =>
              onChangeVoicePrefs({ ...voicePrefs, voice: e.target.value as VoiceName })
            }
            className="h-7 px-2 rounded bg-[#0B0E14] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <span className="text-slate-700 hidden sm:inline">|</span>
          <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRunPython}
              onChange={(e) => onToggleAutoRun(e.target.checked)}
              className="accent-blue-500 w-3.5 h-3.5 rounded cursor-pointer"
            />
            Auto-run Python in UE5
          </label>
          <button
            type="button"
            onClick={onOpenBridge}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlugZap className="w-3 h-3" />
            {bridgeConnected ? 'Bridge Settings' : 'Connect UE5.5'}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                onChangeMessages([]);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              New Chat
            </button>
          )}
        </div>
      </div>

      {/* Chat feed */}
      <div className="flex-1 overflow-y-auto px-5 py-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {messages.length === 0 ? (
            <div className="py-10 space-y-6">
              <div className="space-y-2 max-w-2xl">
                <h1 className="text-2xl font-semibold text-white tracking-tight">
                  Talk through ideas or ask for real UE5.5.4 code.
                </h1>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Chat normally about game design, multiplayer architecture, or bugs without forcing code dumps—or ask for C++, Blueprints, and Python builders whenever you are ready. Hit <span className="text-slate-200">Speak</span> on any reply or enable <span className="text-slate-200">Auto-Speak</span> to listen out loud.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {STARTER_PROMPTS.map((starter, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => sendMessage(starter)}
                    className="text-left p-3.5 rounded-lg border border-slate-800 bg-[#111620] hover:border-blue-500/60 hover:bg-[#151c29] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-slate-200 leading-relaxed">
                      {starter}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`space-y-3 ${msg.role === 'user' ? 'flex flex-col items-end' : ''}`}
              >
                <div
                  className={
                    msg.role === 'user'
                      ? 'max-w-[82%] rounded-lg bg-blue-600 text-white px-4 py-2.5 text-sm leading-relaxed'
                      : 'w-full space-y-3'
                  }
                >
                  {msg.role === 'assistant' && (
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-200">UE5.5 AI Coder</span>
                        <span>·</span>
                        <span className="font-mono">{msg.timestamp}</span>
                      </div>
                      {msg.text.trim() && (
                        <button
                          type="button"
                          onClick={() => handleSpeak(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-800 bg-[#111620] text-[11px] text-slate-300 hover:text-white hover:border-slate-600 transition-colors cursor-pointer"
                          title={speakingId === msg.id ? 'Stop speaking' : 'Read reply aloud'}
                        >
                          {loadingSpeechId === msg.id ? (
                            <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
                          ) : speakingId === msg.id ? (
                            <Square className="w-2.5 h-2.5 fill-current text-blue-400" />
                          ) : (
                            <Volume2 className="w-3 h-3" />
                          )}
                          {loadingSpeechId === msg.id
                            ? 'Loading'
                            : speakingId === msg.id
                              ? 'Stop'
                              : 'Speak'}
                        </button>
                      )}
                    </div>
                  )}

                  {msg.text && (
                    <p
                      className={
                        msg.role === 'user'
                          ? 'whitespace-pre-wrap'
                          : 'text-sm text-slate-200 leading-relaxed whitespace-pre-wrap'
                      }
                    >
                      {msg.text}
                    </p>
                  )}

                  {msg.blocks && msg.blocks.length > 0 && (
                    <div className="space-y-3 pt-1">
                      {msg.blocks.map((blk) => {
                        const isCpp = blk.kind === 'cpp_header' || blk.kind === 'cpp_source';
                        const isPy = blk.kind === 'python' && blk.runnableInUe5;
                        return (
                          <div
                            key={blk.id}
                            className="rounded-lg border border-slate-800 bg-[#080B10] overflow-hidden"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-800 bg-[#111620]">
                              <div className="flex items-center gap-2 text-xs min-w-0">
                                <span className="font-semibold text-white truncate">
                                  {blk.filename}
                                </span>
                                <span className="text-slate-600">·</span>
                                <span className="text-slate-400 shrink-0">
                                  {KIND_LABELS[blk.kind] || blk.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {isPy && (
                                  <button
                                    type="button"
                                    disabled={runningId === blk.id}
                                    onClick={() => handleRun(blk)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                                  >
                                    {runningId === blk.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Play className="w-3 h-3" />
                                    )}
                                    Run in UE5.5
                                  </button>
                                )}
                                {isCpp && (
                                  <button
                                    type="button"
                                    disabled={runningId === blk.id}
                                    onClick={() => handleWrite(blk)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    <FilePlus2 className="w-3 h-3" />
                                    Write to Source/
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => downloadFile(blk.filename, blk.code)}
                                  className="p-1.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                                  title="Download file"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(blk.id, blk.code)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 text-[11px] font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                                >
                                  {copiedId === blk.id ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  {copiedId === blk.id ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                            </div>
                            <pre className="p-3.5 overflow-x-auto max-h-[380px] text-[12px] leading-5 font-mono text-slate-200 select-text">
                              {blk.code}
                            </pre>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {msg.suggestedActions.map((act, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => sendMessage(act)}
                          className="px-2.5 py-1 text-xs rounded border border-slate-800 bg-[#111620] text-slate-300 hover:text-white hover:border-slate-600 transition-colors cursor-pointer"
                        >
                          {act}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              Thinking...
            </div>
          )}

          {error && (
            <div className="rounded-md border border-amber-800/70 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-200">
              {error}
            </div>
          )}

          {speechError && (
            <div className="rounded-md border border-amber-800/70 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-200">
              {speechError}
            </div>
          )}

          <div ref={endRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="px-5 py-3.5 border-t border-slate-800 bg-[#0E131D]">
        <div className="max-w-4xl mx-auto flex items-end gap-2.5">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Chat naturally or ask for UE5.5.4 code — e.g. 'Explain how RepNotify works' or 'Write a multiplayer paint bucket'..."
            className="flex-1 p-3 rounded-lg bg-[#080B10] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 resize-none"
          />
          <button
            type="button"
            disabled={sending || !input.trim()}
            onClick={() => sendMessage()}
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-500 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

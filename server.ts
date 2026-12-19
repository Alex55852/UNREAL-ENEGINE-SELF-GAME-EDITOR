import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// TTS requires v1beta (@google/genai >= 3.0 defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const UNREAL_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    className: { type: 'string' },
    accentColor: {
      type: 'string',
      enum: ['None', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink'],
    },
    cppHeader: { type: 'string' },
    cppSource: { type: 'string' },
    buildCsModules: {
      type: 'array',
      items: { type: 'string' },
    },
    buildCsSnippet: { type: 'string' },
    blueprintText: { type: 'string' },
    blueprintClipboard: { type: 'string' },
    blueprintNodes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          kind: {
            type: 'string',
            enum: ['event', 'branch', 'function', 'variable', 'cast', 'macro'],
          },
          category: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          detail: { type: 'string' },
          pins: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                direction: { type: 'string', enum: ['in', 'out'] },
                pinType: {
                  type: 'string',
                  enum: ['exec', 'bool', 'enum', 'object', 'vector', 'float', 'string', 'color'],
                },
                defaultValue: { type: 'string' },
              },
              required: ['name', 'direction', 'pinType'],
            },
          },
        },
        required: ['id', 'title', 'kind', 'category', 'x', 'y', 'pins'],
      },
    },
    blueprintConnections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fromNode: { type: 'string' },
          fromPin: { type: 'string' },
          toNode: { type: 'string' },
          toPin: { type: 'string' },
          kind: { type: 'string', enum: ['exec', 'data'] },
        },
        required: ['fromNode', 'fromPin', 'toNode', 'toPin', 'kind'],
      },
    },
    pythonScript: { type: 'string' },
    ue5AssetPaths: {
      type: 'array',
      items: { type: 'string' },
    },
    multiplayerNotes: {
      type: 'array',
      items: { type: 'string' },
    },
    setupNotes: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'title',
    'summary',
    'className',
    'accentColor',
    'cppHeader',
    'cppSource',
    'buildCsModules',
    'buildCsSnippet',
    'blueprintText',
    'blueprintClipboard',
    'blueprintNodes',
    'blueprintConnections',
    'pythonScript',
    'ue5AssetPaths',
    'multiplayerNotes',
    'setupNotes',
  ],
};

function buildSystemInstruction(settings: {
  ueVersion?: string;
  moduleApi?: string;
  targetFolder?: string;
  assetKind?: string;
  replication?: string;
  inputSystem?: string;
  rawCodeOnly?: boolean;
  mode?: string;
  presetContext?: string;
  useRealEngineMeshesOnly?: boolean;
}): string {
  const replication = settings.replication || 'listenServer';
  const isMP = replication !== 'single';
  const contextNote =
    settings.presetContext === 'colorOrDie' || settings.presetContext === 'rainbowFriends'
      ? `Game Mechanics Context (do not repeat back):
- Stealth-puzzle horror modeled after Roblox Color or Die and Rainbow Friends.
- EColorType enum (None, Red, Orange, Yellow, Green, Blue, Purple, Pink) on Player Character updating dynamic material/paint color.
- Paint Buckets (UBoxComponent trigger) set Player CurrentColor = BucketColor and update MID.
- Wall Hiding Zones (UBoxComponent with WallColor): BeginOverlap sets bIsCamouflaged = true if CurrentColor == WallColor; EndOverlap sets false.
- Monster AI (AAIController + UBehaviorTree + AIPerception): Patrols and chases on sight; drops aggro when bIsCamouflaged == true and monster did not see entry.
- Progression: Color-coded doors/obstacles unlocked by Hammer, Screwdriver, Pliers, Keys, paint colors, and collectible brushes.`
      : `General Unreal Engine ${settings.ueVersion || '5.5.4'} gameplay, tooling, and asset architecture.`;

  const mpRules = isMP
    ? `CRITICAL MULTIPLAYER (${replication.toUpperCase()}) COMPILING RULES — MUST PASS EVERY CHECK:
- Every Actor/Character/Component that holds replicated gameplay state MUST set \`bReplicates = true;\` (and \`SetIsReplicatedByDefault(true);\` for ActorComponents).
- Include \`#include "Net/UnrealNetwork.h"\` in the \`.cpp\` file.
- Declare \`virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;\` in \`.h\` AND implement it with \`Super::GetLifetimeReplicatedProps(OutLifetimeProps);\` + \`DOREPLIFETIME(ClassName, PropName);\` in \`.cpp\`.
- Use \`UPROPERTY(ReplicatedUsing = OnRep_PropName)\` with matching \`UFUNCTION() void OnRep_PropName();\` declared in \`.h\` and implemented in \`.cpp\` so listen-server hosts AND clients update visuals identically.
- Every \`UFUNCTION(Server, Reliable, WithValidation)\` RPC must have BOTH \`FuncName_Validate(...)\` returning \`bool\` AND \`FuncName_Implementation(...)\` defined in \`.cpp\`.
- Guard all gameplay state mutations (overlap triggers, unlocks, pickups, AI perception) with \`if (!HasAuthority()) return;\` so clients never desync.
- Never assume \`GetWorld()->GetFirstPlayerController()\` is the local player on dedicated/listen servers.
- Always update visuals on Listen Server hosts too (call \`OnRep_*\` manually after changing the replicated property on the server, since RepNotify does not auto-fire in C++ on the server).`
    : 'Single-player mode: keep state cleanly local with zero unused RPC boilerplate.';

  return `You are a principal Unreal Engine ${settings.ueVersion || '5.5.4'} C++, Blueprint, and Python Asset Pipeline engineer.
${contextNote}

TARGET: Unreal Engine ${settings.ueVersion || '5.5.4'}
MODULE API MACRO: ${settings.moduleApi || 'MYGAME_API'}
TARGET CONTENT FOLDER: ${settings.targetFolder || '/Game/ColorOrDie'}
ASSET KIND: ${settings.assetKind || 'actor'}
NETWORKING: ${replication}
INPUT SYSTEM: ${settings.inputSystem === 'legacy' ? 'Legacy InputComponent' : 'Enhanced Input (UEnhancedInputComponent, UInputAction)'}
MODE: ${settings.mode === 'edit' ? 'Edit/extend the pasted code and output ONLY the changed functions/lines in cppHeader/cppSource/blueprintText.' : 'Output complete, compile-ready UE5.5.4 files.'}
COMMENT STYLE: ${settings.rawCodeOnly ? 'RAW CODE ONLY — zero prose commentary inside code except critical pragmas or Build.cs notes.' : 'Minimal technical comments only where non-obvious.'}

STRICT UE5-ONLY ASSET RULE:
- NEVER generate browser 3D geometry, Three.js, WebGL, glTF, OBJ, or fake placeholder mesh URLs.
- Only use real Unreal Engine 5.5 asset classes and content paths (e.g., \`/Engine/BasicShapes/Cube\`, \`/Engine/BasicShapes/Cylinder\`, \`/Engine/BasicShapes/BasicShapeMaterial\`, or user Content Browser paths inside \`${settings.targetFolder || '/Game/ColorOrDie'}\`).
- \`pythonScript\` MUST use the real \`unreal\` Python module (\`AssetToolsHelpers\`, \`BlueprintFactory\`, \`MaterialInstanceConstantFactoryNew\`, \`EditorAssetLibrary\`, \`EditorActorSubsystem\`, \`ScopedEditorTransaction\`) to build actual \`.uasset\` assets directly inside Unreal Engine 5.5.4. Always wrap asset creation with null checks and \`try/except\` so the script never crashes.

${mpRules}

STRICT UE5.5.4 COMPILE-READY RULES:
1. In \`cppHeader\`:
   - Start with \`#pragma once\`.
   - Include \`"CoreMinimal.h"\` first.
   - Forward-declare component/class pointers where possible.
   - \`"<HeaderName>.generated.h"\` MUST be the VERY LAST \`#include\` line.
   - Include \`GENERATED_BODY()\` inside every \`UCLASS\` / \`USTRUCT\`.
2. In \`cppSource\`:
   - Include the class's own header FIRST.
   - Explicitly include every header for types you dereference (no monolithic \`Engine.h\`!).
   - Match exact UE5.5.4 delegate signatures (\`OnComponentBeginOverlap\`, \`OnTargetPerceptionUpdated\`, etc.).
   - Use \`TObjectPtr<T>\` for UPROPERTY object pointers in UE5.5.
3. \`buildCsModules\` & \`buildCsSnippet\`: List every exact module required in \`YourProject.Build.cs\` (e.g. \`Core\`, \`CoreUObject\`, \`Engine\`, \`InputCore\`, \`EnhancedInput\`, \`AIModule\`, \`NavigationSystem\`, \`Text3D\`, \`NetCore\`, \`UMG\`).
4. \`blueprintText\`: Exact node chain (\`Event -> Switch Has Authority -> Node (Pin = Value) -> Next Node\`).
5. \`blueprintClipboard\`: Valid UE5 Blueprint clipboard snippet starting with \`Begin Object Class=/Script/BlueprintGraph...\`.
6. \`blueprintNodes\` & \`blueprintConnections\`: Clean non-overlapping horizontal layout (x=40..1120, y=60..380) matching exact node IDs and pin names.
7. \`ue5AssetPaths\`: Every real UE5 \`/Engine/...\` or \`/Game/...\` path created or referenced.`;
}

function sanitizePackage(raw: Record<string, unknown>, prompt: string, settings: Record<string, unknown>) {
  const validColors = new Set([
    'None',
    'Red',
    'Orange',
    'Yellow',
    'Green',
    'Blue',
    'Purple',
    'Pink',
  ]);
  const accentColor =
    typeof raw.accentColor === 'string' && validColors.has(raw.accentColor)
      ? raw.accentColor
      : 'Blue';
  const replication =
    settings.replication === 'single' || settings.replication === 'dedicated'
      ? settings.replication
      : 'listenServer';

  return {
    id: `gen_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'UE5.5 Asset Module',
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    createdAt: new Date().toISOString(),
    prompt,
    ueVersion: typeof settings.ueVersion === 'string' ? settings.ueVersion : '5.5.4',
    replication,
    className:
      typeof raw.className === 'string' && raw.className.trim()
        ? raw.className.trim()
        : 'AGeneratedUE5Actor',
    targetFolder:
      typeof settings.targetFolder === 'string' && settings.targetFolder.trim()
        ? settings.targetFolder.trim()
        : '/Game/ColorOrDie',
    accentColor,
    cppHeader: typeof raw.cppHeader === 'string' ? raw.cppHeader : '',
    cppSource: typeof raw.cppSource === 'string' ? raw.cppSource : '',
    buildCsModules: Array.isArray(raw.buildCsModules)
      ? raw.buildCsModules.filter((m): m is string => typeof m === 'string')
      : ['Core', 'CoreUObject', 'Engine'],
    buildCsSnippet: typeof raw.buildCsSnippet === 'string' ? raw.buildCsSnippet : '',
    blueprintText: typeof raw.blueprintText === 'string' ? raw.blueprintText : '',
    blueprintClipboard: typeof raw.blueprintClipboard === 'string' ? raw.blueprintClipboard : '',
    blueprintNodes: Array.isArray(raw.blueprintNodes) ? raw.blueprintNodes : [],
    blueprintConnections: Array.isArray(raw.blueprintConnections) ? raw.blueprintConnections : [],
    pythonScript: typeof raw.pythonScript === 'string' ? raw.pythonScript : '',
    ue5AssetPaths: Array.isArray(raw.ue5AssetPaths)
      ? raw.ue5AssetPaths.filter((p): p is string => typeof p === 'string')
      : [],
    multiplayerNotes: Array.isArray(raw.multiplayerNotes)
      ? raw.multiplayerNotes.filter((n): n is string => typeof n === 'string')
      : [],
    setupNotes: Array.isArray(raw.setupNotes)
      ? raw.setupNotes.filter((n): n is string => typeof n === 'string')
      : [],
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '3mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/unreal/generate', async (req, res) => {
    try {
      const { prompt, settings = {}, existingCode = '' } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to verify your key.',
        });
        return;
      }

      const thinkingLevel =
        settings.thinkingLevel === 'low' || settings.thinkingLevel === 'medium'
          ? settings.thinkingLevel
          : 'high';

      const parts = [`Request:\n${prompt.trim()}`];
      if (existingCode && typeof existingCode === 'string' && existingCode.trim()) {
        parts.push(`Existing UE5 Code / Blueprint Nodes to Edit or Fix:\n${existingCode.trim()}`);
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: buildSystemInstruction(settings),
        input: parts.join('\n\n'),
        generation_config: { thinking_level: thinkingLevel },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: UNREAL_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Model returned an empty response. Please retry.' });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const cleaned = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        parsed = JSON.parse(cleaned);
      }

      res.json(sanitizePackage(parsed, prompt.trim(), settings));
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate Unreal Engine code.';
      const status =
        /PERMISSION_DENIED|API_KEY_INVALID/i.test(message)
          ? 403
          : /RESOURCE_EXHAUSTED|429/i.test(message)
            ? 429
            : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/unreal/fix-errors', async (req, res) => {
    try {
      const { errorLog, code, ueVersion = '5.5.4', replication = 'listenServer' } = req.body ?? {};
      if (!errorLog || typeof errorLog !== 'string' || !errorLog.trim()) {
        res.status(400).json({ error: 'Paste your Unreal / MSVC / UHT / Blueprint error log.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to verify your key.',
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: `You are an Unreal Engine ${ueVersion} compile & multiplayer build debugger.
Output ONLY raw fixed C++ code lines/functions, Build.cs additions, or exact Blueprint node fixes.
Zero greetings, zero summaries, zero fluff. Always preserve ${replication} multiplayer safety (HasAuthority, DOREPLIFETIME, WithValidation _Validate/_Implementation, .generated.h last).`,
        input: `Compile / Runtime Error Log:\n${errorLog.trim()}\n\nCurrent Code:\n${typeof code === 'string' && code.trim() ? code.trim() : '(none pasted — provide exact fix lines)'}`,
        generation_config: { thinking_level: 'high' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              rootCause: { type: 'string' },
              changedHeader: { type: 'string' },
              changedSource: { type: 'string' },
              buildCsFix: { type: 'string' },
              blueprintFix: { type: 'string' },
            },
            required: ['rootCause', 'changedHeader', 'changedSource', 'buildCsFix', 'blueprintFix'],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from model.' });
        return;
      }

      res.json(JSON.parse(rawText));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to analyze errors.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/unreal/chat', async (req, res) => {
    try {
      const {
        messages = [],
        settings = {},
        ue5Context = null,
      } = req.body ?? {};

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'At least one message is required.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to verify your key.',
        });
        return;
      }

      const replication = settings.replication || 'listenServer';
      const isMP = replication !== 'single';
      const ueVer = settings.ueVersion || '5.5.4';
      const apiMacro = settings.moduleApi || 'MYGAME_API';
      const targetFolder = settings.targetFolder || '/Game/ColorOrDie';

      const ctxLines: string[] = [];
      if (ue5Context && typeof ue5Context === 'object') {
        if (ue5Context.projectName) ctxLines.push(`Connected UE5 Project: ${ue5Context.projectName}`);
        if (ue5Context.engineVersion) ctxLines.push(`Detected Engine: ${ue5Context.engineVersion}`);
        if (ue5Context.levelName) ctxLines.push(`Active Level: ${ue5Context.levelName}`);
        if (Array.isArray(ue5Context.selectedActors) && ue5Context.selectedActors.length > 0) {
          ctxLines.push(`Selected Actors: ${ue5Context.selectedActors.slice(0, 20).join(', ')}`);
        }
        if (Array.isArray(ue5Context.assets) && ue5Context.assets.length > 0) {
          ctxLines.push(`Existing /Game Assets: ${ue5Context.assets.slice(0, 30).join(', ')}`);
        }
      }

      const gameContext =
        settings.presetContext === 'colorOrDie' || settings.presetContext === 'rainbowFriends'
          ? `Game context (use silently when relevant): stealth-puzzle horror modeled after Roblox Color or Die / Rainbow Friends (EColorType paint buckets, Wall Hiding camouflage zones with bIsCamouflaged, Monster AI patrol/chase dropping aggro when camouflaged unseen, Hammer/Screwdriver/Pliers/Key doors, collectible brushes).`
          : `General Unreal Engine ${ueVer} project.`;

      const systemInstruction = `You are a live Unreal Engine ${ueVer} AI partner and developer connected directly to the user's editor on http://127.0.0.1:30015.
You can BOTH talk naturally like a helpful friend/senior UE5 developer AND write production code when asked.
${gameContext}

${ctxLines.length ? `LIVE UE5 EDITOR CONTEXT:\n${ctxLines.join('\n')}\n` : ''}
CONVERSATION VS CODE RULES:
1. If the user is asking a normal question, chatting, brainstorming, planning, asking for advice, or troubleshooting a concept — reply naturally in plain, clear English and return \`blocks: []\` (an EMPTY array). DO NOT force or dump code blocks when the user did not ask for code.
2. Only populate \`blocks\` when the user explicitly asks to write, generate, edit, fix, build, or spawn code, Blueprints, Build.cs entries, materials, or Unreal Python scripts.
3. Whenever you DO emit code:
   - Build and reference ONLY real Unreal Engine ${ueVer} assets (/Engine/BasicShapes/..., ${targetFolder}/...). Never invent browser 3D, Three.js, glTF, or fake mesh URLs.
   - Module API macro: ${apiMacro}. Target Content Folder: ${targetFolder}.
   - Networking: ${replication}. ${
     isMP
       ? 'All gameplay actors/components must be multiplayer-safe: bReplicates = true, #include "Net/UnrealNetwork.h", GetLifetimeReplicatedProps + DOREPLIFETIME, RepNotify with manual host call, Server Reliable WithValidation (_Validate + _Implementation), and HasAuthority() guards on state mutations.'
       : 'Single-player mode.'
   }
   - Set \`runnableInUe5: true\` ONLY for UE5 Python (\`import unreal\`) blocks.
   - In C++ headers, start with \`#pragma once\`, include \`"CoreMinimal.h"\` first, and keep \`"<Class>.generated.h"\` as the VERY LAST \`#include\`.
4. Keep \`reply\` warm, clear, natural, and easy to listen to when spoken aloud (no markdown symbols or raw code inside \`reply\`).`;

      const transcript = messages
        .slice(-14)
        .map((m: { role?: string; text?: string }) =>
          `${m.role === 'assistant' ? 'ASSISTANT' : 'USER'}: ${String(m.text || '').trim()}`
        )
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: transcript,
        generation_config: { thinking_level: settings.thinkingLevel === 'low' ? 'low' : 'high' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string' },
              blocks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    kind: {
                      type: 'string',
                      enum: [
                        'cpp_header',
                        'cpp_source',
                        'build_cs',
                        'python',
                        'blueprint_chain',
                        'blueprint_clipboard',
                        'ini',
                      ],
                    },
                    title: { type: 'string' },
                    filename: { type: 'string' },
                    code: { type: 'string' },
                    runnableInUe5: { type: 'boolean' },
                  },
                  required: ['kind', 'title', 'filename', 'code', 'runnableInUe5'],
                },
              },
              suggestedActions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['reply', 'blocks', 'suggestedActions'],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Model returned an empty response.' });
        return;
      }

      let parsed: {
        reply?: string;
        blocks?: Array<Record<string, unknown>>;
        suggestedActions?: string[];
      };
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = JSON.parse(
          rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim()
        );
      }

      res.json({
        reply: typeof parsed.reply === 'string' ? parsed.reply : '',
        blocks: Array.isArray(parsed.blocks)
          ? parsed.blocks.map((b, i) => ({
              id: `blk_${Date.now()}_${i}`,
              kind: String(b.kind || 'python'),
              title: String(b.title || 'UE5 Output'),
              filename: String(b.filename || 'output.txt'),
              code: String(b.code || ''),
              runnableInUe5: Boolean(b.runnableInUe5),
            }))
          : [],
        suggestedActions: Array.isArray(parsed.suggestedActions)
          ? parsed.suggestedActions.filter((s): s is string => typeof s === 'string').slice(0, 4)
          : [],
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI chat failed.';
      const status = /PERMISSION_DENIED|API_KEY_INVALID/i.test(message)
        ? 403
        : /RESOURCE_EXHAUSTED|429/i.test(message)
          ? 429
          : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/unreal/speak', async (req, res) => {
    try {
      const { text, voice = 'Kore' } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to verify your key.',
        });
        return;
      }

      const safeVoice = ALLOWED_VOICES.has(String(voice)) ? String(voice) : 'Kore';
      const cleanText = text.replace(/```[\s\S]*?```/g, '').trim().slice(0, 1200);
      if (!cleanText) {
        res.status(400).json({ error: 'No speakable text provided.' });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Friendly, clear, natural conversational Unreal Engine developer',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice: safeVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'Speech model did not return audio data.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voice: safeVoice,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Speech synthesis failed.';
      const status = /PERMISSION_DENIED|API_KEY_INVALID/i.test(message)
        ? 403
        : /RESOURCE_EXHAUSTED|429/i.test(message)
          ? 429
          : 500;
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get(/.*/, (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UE5.5 Asset Forge server running on http://localhost:${PORT}`);
  });
}

startServer();

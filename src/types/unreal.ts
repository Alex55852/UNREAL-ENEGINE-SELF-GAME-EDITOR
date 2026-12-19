export type EColorType =
  | 'None'
  | 'Red'
  | 'Orange'
  | 'Yellow'
  | 'Green'
  | 'Blue'
  | 'Purple'
  | 'Pink';

export const COLOR_HEX: Record<EColorType, string> = {
  None: '#94A3B8',
  Red: '#EF4444',
  Orange: '#F97316',
  Yellow: '#EAB308',
  Green: '#22C55E',
  Blue: '#3B82F6',
  Purple: '#A855F7',
  Pink: '#EC4899',
};

export type AssetKind =
  | 'actor'
  | 'character'
  | 'aiController'
  | 'component'
  | 'doorPuzzle'
  | 'gameMode'
  | 'dataAsset'
  | 'materialScript'
  | 'fullSystem';

export interface UnrealSettings {
  ueVersion: '5.5.4' | '5.4.4' | '5.3.2';
  moduleApi: string;
  targetFolder: string;
  assetKind: AssetKind;
  replication: 'listenServer' | 'dedicated' | 'single';
  inputSystem: 'enhanced' | 'legacy';
  rawCodeOnly: boolean;
  mode: 'generate' | 'edit';
  thinkingLevel: 'low' | 'medium' | 'high';
  presetContext: 'colorOrDie' | 'rainbowFriends' | 'generalUE5';
  useRealEngineMeshesOnly: boolean;
}

export type BlueprintNodeKind =
  | 'event'
  | 'branch'
  | 'function'
  | 'variable'
  | 'cast'
  | 'macro';

export type BlueprintPinType =
  | 'exec'
  | 'bool'
  | 'enum'
  | 'object'
  | 'vector'
  | 'float'
  | 'string'
  | 'color';

export interface BlueprintPin {
  name: string;
  direction: 'in' | 'out';
  pinType: BlueprintPinType;
  defaultValue?: string;
}

export interface BlueprintNode {
  id: string;
  title: string;
  kind: BlueprintNodeKind;
  category: string;
  x: number;
  y: number;
  detail?: string;
  pins: BlueprintPin[];
}

export interface BlueprintConnection {
  fromNode: string;
  fromPin: string;
  toNode: string;
  toPin: string;
  kind: 'exec' | 'data';
}

export interface ValidationIssue {
  severity: 'error' | 'warning' | 'pass';
  rule: string;
  message: string;
  file: 'header' | 'source' | 'buildCs' | 'python';
}

export interface GeneratedPackage {
  id: string;
  title: string;
  summary: string;
  createdAt: string;
  prompt: string;
  ueVersion: string;
  replication: UnrealSettings['replication'];
  className: string;
  targetFolder: string;
  accentColor: EColorType;
  cppHeader: string;
  cppSource: string;
  buildCsModules: string[];
  buildCsSnippet: string;
  blueprintText: string;
  blueprintClipboard: string;
  blueprintNodes: BlueprintNode[];
  blueprintConnections: BlueprintConnection[];
  pythonScript: string;
  ue5AssetPaths: string[];
  multiplayerNotes: string[];
  setupNotes: string[];
}

export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface VoicePreferences {
  autoSpeak: boolean;
  voice: VoiceName;
}

export interface BridgeConfig {
  host: string;
  port: number;
}

export interface BridgeLogEntry {
  id: string;
  timestamp: string;
  action: string;
  status: 'ok' | 'error' | 'info';
  message: string;
}

export type WorkspaceTab = 'chat' | 'studio' | 'fixer' | 'bridge' | 'library';

export type CodeTab =
  | 'cppHeader'
  | 'cppSource'
  | 'buildCs'
  | 'pythonScript'
  | 'blueprintGraph'
  | 'blueprintText'
  | 'blueprintClipboard'
  | 'validator';

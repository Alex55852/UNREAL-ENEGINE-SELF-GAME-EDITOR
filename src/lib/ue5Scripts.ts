export const UE5_LOCAL_SETUP_COMMANDS = `# Run the app locally on your PC so http://localhost:3000 talks straight to http://127.0.0.1:30015
# (No HTTPS tunnel, no ngrok, no Cloudflare required.)

# 1. Install dependencies once
npm install

# 2. Set your GEMINI_API_KEY in a local .env file
GEMINI_API_KEY=your_key_here

# 3. Start the app on http://localhost:3000
npm run dev

# 4. In UE5.5.4: Tools -> Execute Python Script -> ue5_live_agent_bridge.py
# 5. Quick check in a blank browser tab: http://127.0.0.1:30015/status
`;

export const UE5_BRIDGE_SETUP_PY = `import unreal

def verify_ue5_project():
    version = unreal.SystemLibrary.get_engine_version()
    unreal.log(f"[UE5.5 AI Coder] Engine: {version}")
    unreal.log("[UE5.5 AI Coder] Bridge port: http://127.0.0.1:30015/status")
    unreal.log("[UE5.5 AI Coder] Required Plugin: Python Editor Script Plugin")

    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    selected = actor_sub.get_selected_level_actors()
    unreal.log(f"[UE5.5 AI Coder] Level actors selected: {len(selected)}")

verify_ue5_project()
`;

export const UE5_LEVEL_BATCH_SCRIPTS: Array<{
  id: string;
  label: string;
  description: string;
  folder: string;
  python: string;
}> = [
  {
    id: 'create_color_materials',
    label: 'Build 7 UE5 Paint Material Instances',
    description:
      'Creates MI_Paint_Red through MI_Paint_Pink inside /Game/ColorOrDie/Materials using BasicShapeMaterial.',
    folder: '/Game/ColorOrDie/Materials',
    python: `import unreal

COLORS = [
    ("Red",    unreal.LinearColor(0.85, 0.06, 0.06, 1.0)),
    ("Orange", unreal.LinearColor(0.95, 0.28, 0.01, 1.0)),
    ("Yellow", unreal.LinearColor(0.82, 0.45, 0.01, 1.0)),
    ("Green",  unreal.LinearColor(0.02, 0.56, 0.12, 1.0)),
    ("Blue",   unreal.LinearColor(0.04, 0.22, 0.90, 1.0)),
    ("Purple", unreal.LinearColor(0.39, 0.09, 0.90, 1.0)),
    ("Pink",   unreal.LinearColor(0.84, 0.07, 0.34, 1.0)),
]

PKG_DIR = "/Game/ColorOrDie/Materials"
BASE_MAT_PATH = "/Engine/BasicShapes/BasicShapeMaterial"

with unreal.ScopedEditorTransaction("Create UE5 Paint Material Instances"):
    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    factory = unreal.MaterialInstanceConstantFactoryNew()
    base_mat = unreal.EditorAssetLibrary.load_asset(BASE_MAT_PATH)

    if not base_mat:
        unreal.log_error(f"Base material not found: {BASE_MAT_PATH}")
    else:
        for name, color in COLORS:
            asset_name = f"MI_Paint_{name}"
            full_path = f"{PKG_DIR}/{asset_name}"
            mat = unreal.EditorAssetLibrary.load_asset(full_path)
            if not mat:
                mat = asset_tools.create_asset(asset_name, PKG_DIR, unreal.MaterialInstanceConstant, factory)
            if mat:
                unreal.MaterialEditingLibrary.set_material_instance_parent(mat, base_mat)
                unreal.MaterialEditingLibrary.set_material_instance_vector_parameter_value(mat, "Color", color)
                unreal.EditorAssetLibrary.save_loaded_asset(mat)
                unreal.log(f"Built {full_path}")
`,
  },
  {
    id: 'create_blueprint_pack',
    label: 'Build Core Multiplayer Blueprint Assets',
    description:
      'Creates BP_ColorPlayer, BP_PaintBucket, BP_CamoWall, BP_ColorDoor, BB_Monster, and BT_Monster .uasset files in UE5.',
    folder: '/Game/ColorOrDie/Blueprints',
    python: `import unreal

BP_DIR = "/Game/ColorOrDie/Blueprints"
AI_DIR = "/Game/ColorOrDie/AI"

with unreal.ScopedEditorTransaction("Build Color or Die Core Assets"):
    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    bp_factory = unreal.BlueprintFactory()

    defs = [
        ("BP_ColorPlayer", BP_DIR, unreal.Character),
        ("BP_PaintBucket", BP_DIR, unreal.Actor),
        ("BP_CamoWall",    BP_DIR, unreal.Actor),
        ("BP_ColorDoor",   BP_DIR, unreal.Actor),
        ("BP_BrushPickup", BP_DIR, unreal.Actor),
    ]

    for name, folder, parent_cls in defs:
        full_path = f"{folder}/{name}"
        if not unreal.EditorAssetLibrary.does_asset_exist(full_path):
            bp_factory.set_editor_property("ParentClass", parent_cls)
            asset = asset_tools.create_asset(name, folder, unreal.Blueprint, bp_factory)
            if asset:
                unreal.EditorAssetLibrary.save_loaded_asset(asset)
                unreal.log(f"Created {full_path}")
        else:
            unreal.log(f"Already exists: {full_path}")

    bb_path = f"{AI_DIR}/BB_Monster"
    bt_path = f"{AI_DIR}/BT_Monster"
    bb = unreal.EditorAssetLibrary.load_asset(bb_path)
    if not bb:
        bb = asset_tools.create_asset("BB_Monster", AI_DIR, unreal.BlackboardData, unreal.BlackboardDataFactory())
    bt = unreal.EditorAssetLibrary.load_asset(bt_path)
    if not bt:
        bt = asset_tools.create_asset("BT_Monster", AI_DIR, unreal.BehaviorTree, unreal.BehaviorTreeFactory())
    if bt and bb:
        bt.set_editor_property("BlackboardAsset", bb)
        unreal.EditorAssetLibrary.save_loaded_asset(bb)
        unreal.EditorAssetLibrary.save_loaded_asset(bt)
        unreal.log(f"Created {bb_path} and {bt_path}")
`,
  },
  {
    id: 'create_enhanced_input',
    label: 'Build Enhanced Input Actions & IMC',
    description:
      'Creates IA_Move, IA_Look, IA_Jump, IA_Interact, and IMC_Player in /Game/ColorOrDie/Input.',
    folder: '/Game/ColorOrDie/Input',
    python: `import unreal

INPUT_DIR = "/Game/ColorOrDie/Input"

with unreal.ScopedEditorTransaction("Create Enhanced Input Assets"):
    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    ia_factory = unreal.InputAction_Factory()

    actions = [
        ("IA_Move",     unreal.InputActionValueType.AXIS2D),
        ("IA_Look",     unreal.InputActionValueType.AXIS2D),
        ("IA_Jump",     unreal.InputActionValueType.BOOLEAN),
        ("IA_Interact", unreal.InputActionValueType.BOOLEAN),
    ]

    for name, val_type in actions:
        path = f"{INPUT_DIR}/{name}"
        asset = unreal.EditorAssetLibrary.load_asset(path)
        if not asset:
            asset = asset_tools.create_asset(name, INPUT_DIR, unreal.InputAction, ia_factory)
        if asset:
            asset.set_editor_property("ValueType", val_type)
            unreal.EditorAssetLibrary.save_loaded_asset(asset)
            unreal.log(f"Built {path}")

    imc_path = f"{INPUT_DIR}/IMC_Player"
    if not unreal.EditorAssetLibrary.does_asset_exist(imc_path):
        imc_factory = unreal.InputMappingContext_Factory()
        imc = asset_tools.create_asset("IMC_Player", INPUT_DIR, unreal.InputMappingContext, imc_factory)
        if imc:
            unreal.EditorAssetLibrary.save_loaded_asset(imc)
            unreal.log(f"Built {imc_path}")
`,
  },
  {
    id: 'create_patrol_waypoints',
    label: 'Place Monster Patrol Waypoints',
    description:
      'Spawns 6 UE5 TargetPoint actors tagged "PatrolWaypoint" for server-authoritative AI patrolling.',
    folder: '/Game/ColorOrDie/Maps',
    python: `import unreal

POINTS = [
    (0.0, 0.0, 100.0),
    (600.0, 180.0, 100.0),
    (1200.0, -180.0, 100.0),
    (1800.0, 140.0, 100.0),
    (1200.0, 260.0, 100.0),
    (400.0, -200.0, 100.0),
]

with unreal.ScopedEditorTransaction("Spawn Monster Patrol Waypoints"):
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for idx, (x, y, z) in enumerate(POINTS):
        wp = actor_sub.spawn_actor_from_class(unreal.TargetPoint, unreal.Vector(x, y, z), unreal.Rotator(0.0, 0.0, 0.0))
        if wp:
            wp.set_actor_label(f"MonsterPatrol_{idx:02d}")
            wp.tags.append(unreal.Name("PatrolWaypoint"))
    unreal.log(f"Spawned {len(POINTS)} patrol waypoints.")
`,
  },
  {
    id: 'save_dirty',
    label: 'Save All Dirty UE5 Assets',
    description:
      'Runs EditorLoadingAndSavingUtils.save_dirty_packages inside Unreal Engine 5.5.4.',
    folder: '/Game',
    python: `import unreal
ok = unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
unreal.log(f"[UE5.5 Asset Forge] save_dirty_packages -> {ok}")
`,
  },
];

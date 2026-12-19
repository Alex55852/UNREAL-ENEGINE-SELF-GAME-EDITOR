import { GeneratedPackage } from '../types/unreal';

export const BUILTIN_PRESETS: GeneratedPackage[] = [
  {
    id: 'preset_color_character_mp',
    title: 'Color & Camouflage Character (Multiplayer)',
    summary:
      'Replicated ACharacter with EColorType, RepNotify dynamic material swap, Server RPC with validation, and HasAuthority stealth state.',
    createdAt: '2026-12-18T15:12:00.000Z',
    prompt:
      'Create multiplayer-ready UE5.5.4 AColorPlayerCharacter with EColorType, replicated paint color, OnRep material update, and bIsCamouflaged.',
    ueVersion: '5.5.4',
    replication: 'listenServer',
    className: 'AColorPlayerCharacter',
    targetFolder: '/Game/ColorOrDie/Blueprints',
    accentColor: 'Blue',
    buildCsModules: ['Core', 'CoreUObject', 'Engine', 'InputCore', 'EnhancedInput', 'NetCore'],
    buildCsSnippet: `PublicDependencyModuleNames.AddRange(new string[] {
    "Core",
    "CoreUObject",
    "Engine",
    "InputCore",
    "EnhancedInput",
    "NetCore"
});`,
    cppHeader: `#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "ColorPlayerCharacter.generated.h"

UENUM(BlueprintType)
enum class EColorType : uint8
{
    None   UMETA(DisplayName = "None"),
    Red    UMETA(DisplayName = "Red"),
    Orange UMETA(DisplayName = "Orange"),
    Yellow UMETA(DisplayName = "Yellow"),
    Green  UMETA(DisplayName = "Green"),
    Blue   UMETA(DisplayName = "Blue"),
    Purple UMETA(DisplayName = "Purple"),
    Pink   UMETA(DisplayName = "Pink")
};

class UMaterialInstanceDynamic;

UCLASS()
class MYGAME_API AColorPlayerCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    AColorPlayerCharacter();

    UPROPERTY(ReplicatedUsing = OnRep_CurrentColor, VisibleAnywhere, BlueprintReadOnly, Category = "Color")
    EColorType CurrentColor = EColorType::None;

    UPROPERTY(ReplicatedUsing = OnRep_CamouflageState, VisibleAnywhere, BlueprintReadOnly, Category = "Stealth")
    bool bIsCamouflaged = false;

    UPROPERTY(Replicated, VisibleAnywhere, BlueprintReadOnly, Category = "Stealth")
    bool bSeenEnteringCamo = false;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Color")
    FName PaintParameterName = TEXT("PaintColor");

    UFUNCTION(BlueprintCallable, Category = "Color")
    void SetPaintColor(EColorType NewColor);

    UFUNCTION(Server, Reliable, WithValidation)
    void ServerSetPaintColor(EColorType NewColor);

    UFUNCTION(BlueprintCallable, Category = "Stealth")
    void SetCamouflaged(bool bNewState, bool bMonsterWitnessed = false);

    UFUNCTION(BlueprintPure, Category = "Color")
    static FLinearColor GetLinearColorForType(EColorType ColorType);

    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

protected:
    virtual void BeginPlay() override;

    UFUNCTION()
    void OnRep_CurrentColor();

    UFUNCTION()
    void OnRep_CamouflageState();

private:
    UPROPERTY(Transient)
    TObjectPtr<UMaterialInstanceDynamic> PaintMID;

    void ApplyPaintVisuals();
};`,
    cppSource: `#include "ColorPlayerCharacter.h"
#include "Components/SkeletalMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Net/UnrealNetwork.h"

AColorPlayerCharacter::AColorPlayerCharacter()
{
    PrimaryActorTick.bCanEverTick = false;
    bReplicates = true;
}

void AColorPlayerCharacter::BeginPlay()
{
    Super::BeginPlay();

    if (USkeletalMeshComponent* MeshComp = GetMesh())
    {
        PaintMID = MeshComp->CreateAndSetMaterialInstanceDynamic(0);
    }

    ApplyPaintVisuals();
}

void AColorPlayerCharacter::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);

    DOREPLIFETIME(AColorPlayerCharacter, CurrentColor);
    DOREPLIFETIME(AColorPlayerCharacter, bIsCamouflaged);
    DOREPLIFETIME(AColorPlayerCharacter, bSeenEnteringCamo);
}

void AColorPlayerCharacter::SetPaintColor(EColorType NewColor)
{
    if (!HasAuthority())
    {
        ServerSetPaintColor(NewColor);
        return;
    }

    if (CurrentColor != NewColor)
    {
        CurrentColor = NewColor;
        OnRep_CurrentColor();
    }
}

bool AColorPlayerCharacter::ServerSetPaintColor_Validate(EColorType NewColor)
{
    return static_cast<uint8>(NewColor) <= static_cast<uint8>(EColorType::Pink);
}

void AColorPlayerCharacter::ServerSetPaintColor_Implementation(EColorType NewColor)
{
    SetPaintColor(NewColor);
}

void AColorPlayerCharacter::SetCamouflaged(bool bNewState, bool bMonsterWitnessed)
{
    if (!HasAuthority()) return;

    bIsCamouflaged = bNewState;
    bSeenEnteringCamo = bNewState ? bMonsterWitnessed : false;
    OnRep_CamouflageState();
}

void AColorPlayerCharacter::OnRep_CurrentColor()
{
    ApplyPaintVisuals();
}

void AColorPlayerCharacter::OnRep_CamouflageState()
{
    // Hook visual crouch/fade/outline effects here on clients & listen server
}

void AColorPlayerCharacter::ApplyPaintVisuals()
{
    if (!PaintMID) return;
    PaintMID->SetVectorParameterValue(PaintParameterName, GetLinearColorForType(CurrentColor));
}

FLinearColor AColorPlayerCharacter::GetLinearColorForType(EColorType ColorType)
{
    switch (ColorType)
    {
    case EColorType::Red:    return FLinearColor(0.85f, 0.06f, 0.06f, 1.f);
    case EColorType::Orange: return FLinearColor(0.95f, 0.28f, 0.01f, 1.f);
    case EColorType::Yellow: return FLinearColor(0.82f, 0.45f, 0.01f, 1.f);
    case EColorType::Green:  return FLinearColor(0.02f, 0.56f, 0.12f, 1.f);
    case EColorType::Blue:   return FLinearColor(0.04f, 0.22f, 0.90f, 1.f);
    case EColorType::Purple: return FLinearColor(0.39f, 0.09f, 0.90f, 1.f);
    case EColorType::Pink:   return FLinearColor(0.84f, 0.07f, 0.34f, 1.f);
    default:                 return FLinearColor(0.36f, 0.40f, 0.46f, 1.f);
    }
}`,
    blueprintText: `Event SetPaintColor (NewColor) -> Switch Has Authority -> Authority: Set CurrentColor (RepNotify) -> OnRep_CurrentColor -> SetVectorParameterValue (PaintMID, "PaintColor", GetLinearColorForType) | Remote: Call ServerSetPaintColor (Run on Server, Reliable)`,
    blueprintClipboard: `Begin Object Class=/Script/BlueprintGraph.K2Node_CustomEvent Name="K2Node_CustomEvent_SetPaint"
   CustomFunctionName="SetPaintColor"
   NodePosX=40
   NodePosY=80
End Object
Begin Object Class=/Script/BlueprintGraph.K2Node_MacroInstance Name="K2Node_MacroInstance_Authority"
   MacroGraphReference=(MacroGraph=EdGraph'"/Engine/EditorBlueprintResources/StandardMacros.StandardMacros:SwitchHasAuthority"')
   NodePosX=300
   NodePosY=80
End Object
Begin Object Class=/Script/BlueprintGraph.K2Node_VariableSet Name="K2Node_VariableSet_Color"
   VariableReference=(MemberName="CurrentColor",bSelfContext=True)
   NodePosX=580
   NodePosY=64
End Object`,
    blueprintNodes: [
      {
        id: 'p1',
        title: 'SetPaintColor',
        kind: 'event',
        category: 'Color',
        x: 40,
        y: 100,
        pins: [
          { name: 'Exec', direction: 'out', pinType: 'exec' },
          { name: 'NewColor', direction: 'out', pinType: 'enum' },
        ],
      },
      {
        id: 'p2',
        title: 'Switch Has Authority',
        kind: 'macro',
        category: 'Networking',
        x: 310,
        y: 100,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'Authority', direction: 'out', pinType: 'exec' },
          { name: 'Remote', direction: 'out', pinType: 'exec' },
        ],
      },
      {
        id: 'p3',
        title: 'Set CurrentColor (RepNotify)',
        kind: 'variable',
        category: 'Server',
        x: 600,
        y: 50,
        detail: 'Updates replicated color and triggers OnRep_CurrentColor',
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'NewColor', direction: 'in', pinType: 'enum' },
          { name: 'Exec', direction: 'out', pinType: 'exec' },
        ],
      },
      {
        id: 'p4',
        title: 'ServerSetPaintColor (RPC)',
        kind: 'function',
        category: 'Run On Server',
        x: 600,
        y: 230,
        detail: 'Reliable Server RPC with _Validate bounds check',
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'NewColor', direction: 'in', pinType: 'enum' },
        ],
      },
      {
        id: 'p5',
        title: 'ApplyPaintVisuals (MID)',
        kind: 'function',
        category: 'Client + Host',
        x: 900,
        y: 50,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'Param', direction: 'in', pinType: 'string', defaultValue: 'PaintColor' },
        ],
      },
    ],
    blueprintConnections: [
      { fromNode: 'p1', fromPin: 'Exec', toNode: 'p2', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'p2', fromPin: 'Authority', toNode: 'p3', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'p2', fromPin: 'Remote', toNode: 'p4', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'p1', fromPin: 'NewColor', toNode: 'p3', toPin: 'NewColor', kind: 'data' },
      { fromNode: 'p1', fromPin: 'NewColor', toNode: 'p4', toPin: 'NewColor', kind: 'data' },
      { fromNode: 'p3', fromPin: 'Exec', toNode: 'p5', toPin: 'Exec', kind: 'exec' },
    ],
    pythonScript: `import unreal

BP_DIR = "/Game/ColorOrDie/Blueprints"
BP_NAME = "BP_ColorPlayer"
FULL_PATH = f"{BP_DIR}/{BP_NAME}"

with unreal.ScopedEditorTransaction("Create BP_ColorPlayer Asset"):
    if unreal.EditorAssetLibrary.does_asset_exist(FULL_PATH):
        unreal.log(f"Asset already exists: {FULL_PATH}")
    else:
        tools = unreal.AssetToolsHelpers.get_asset_tools()
        factory = unreal.BlueprintFactory()
        factory.set_editor_property("ParentClass", unreal.Character)
        bp = tools.create_asset(BP_NAME, BP_DIR, unreal.Blueprint, factory)
        if bp:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
            unreal.log(f"Created {FULL_PATH} — reparent to AColorPlayerCharacter after C++ compile.")
`,
    ue5AssetPaths: [
      '/Game/ColorOrDie/Blueprints/BP_ColorPlayer',
      '/Engine/BasicShapes/BasicShapeMaterial',
    ],
    multiplayerNotes: [
      'CurrentColor replicates with RepNotify so late joiners and clients automatically render matching paint.',
      'ServerSetPaintColor uses Reliable + WithValidation checking enum upper bound.',
      'Listen Server hosts call OnRep_CurrentColor() manually because C++ RepNotify only auto-fires on clients.',
    ],
    setupNotes: [
      'Create a Vector Parameter named "PaintColor" inside your character Master Material.',
      'After compiling C++, reparent BP_ColorPlayer to AColorPlayerCharacter in Class Settings.',
    ],
  },
  {
    id: 'preset_paint_bucket_mp',
    title: 'Paint Bucket Trigger Actor (Server Auth)',
    summary:
      'Replicated APaintBucketActor that only mutates player color on the server via HasAuthority() overlap validation.',
    createdAt: '2026-12-18T15:13:00.000Z',
    prompt:
      'Build multiplayer-safe APaintBucketActor using UE5 BasicShape Cylinder mesh and HasAuthority overlap.',
    ueVersion: '5.5.4',
    replication: 'listenServer',
    className: 'APaintBucketActor',
    targetFolder: '/Game/ColorOrDie/Blueprints',
    accentColor: 'Orange',
    buildCsModules: ['Core', 'CoreUObject', 'Engine', 'NetCore'],
    buildCsSnippet: `PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "NetCore" });`,
    cppHeader: `#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ColorPlayerCharacter.h"
#include "PaintBucketActor.generated.h"

class UBoxComponent;
class UStaticMeshComponent;

UCLASS()
class MYGAME_API APaintBucketActor : public AActor
{
    GENERATED_BODY()

public:
    APaintBucketActor();

    UPROPERTY(ReplicatedUsing = OnRep_BucketColor, EditAnywhere, BlueprintReadWrite, Category = "Paint")
    EColorType BucketColor = EColorType::Orange;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
    TObjectPtr<UBoxComponent> TriggerBox;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
    TObjectPtr<UStaticMeshComponent> BucketMesh;

    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

protected:
    virtual void OnConstruction(const FTransform& Transform) override;
    virtual void BeginPlay() override;

    UFUNCTION()
    void OnRep_BucketColor();

    UFUNCTION()
    void OnBucketOverlap(UPrimitiveComponent* OverlappedComp, AActor* OtherActor,
                         UPrimitiveComponent* OtherComp, int32 OtherBodyIndex,
                         bool bFromSweep, const FHitResult& SweepResult);

private:
    void ApplyBucketColor();
};`,
    cppSource: `#include "PaintBucketActor.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Net/UnrealNetwork.h"

APaintBucketActor::APaintBucketActor()
{
    PrimaryActorTick.bCanEverTick = false;
    bReplicates = true;

    TriggerBox = CreateDefaultSubobject<UBoxComponent>(TEXT("TriggerBox"));
    TriggerBox->SetBoxExtent(FVector(70.f, 70.f, 90.f));
    TriggerBox->SetCollisionProfileName(TEXT("Trigger"));
    RootComponent = TriggerBox;

    BucketMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BucketMesh"));
    BucketMesh->SetupAttachment(RootComponent);
    BucketMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
}

void APaintBucketActor::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(APaintBucketActor, BucketColor);
}

void APaintBucketActor::OnConstruction(const FTransform& Transform)
{
    Super::OnConstruction(Transform);
    ApplyBucketColor();
}

void APaintBucketActor::BeginPlay()
{
    Super::BeginPlay();
    if (HasAuthority())
    {
        TriggerBox->OnComponentBeginOverlap.AddDynamic(this, &APaintBucketActor::OnBucketOverlap);
    }
    ApplyBucketColor();
}

void APaintBucketActor::OnRep_BucketColor()
{
    ApplyBucketColor();
}

void APaintBucketActor::ApplyBucketColor()
{
    if (!BucketMesh || !BucketMesh->GetStaticMesh()) return;
    if (UMaterialInstanceDynamic* MID = BucketMesh->CreateAndSetMaterialInstanceDynamic(0))
    {
        MID->SetVectorParameterValue(TEXT("Color"), AColorPlayerCharacter::GetLinearColorForType(BucketColor));
    }
}

void APaintBucketActor::OnBucketOverlap(UPrimitiveComponent*, AActor* OtherActor, UPrimitiveComponent*, int32, bool, const FHitResult&)
{
    if (!HasAuthority()) return;

    if (AColorPlayerCharacter* Player = Cast<AColorPlayerCharacter>(OtherActor))
    {
        Player->SetPaintColor(BucketColor);
    }
}`,
    blueprintText: `OnComponentBeginOverlap (TriggerBox) -> Switch Has Authority -> Authority: Cast To AColorPlayerCharacter -> SetPaintColor (NewColor = BucketColor)`,
    blueprintClipboard: `Begin Object Class=/Script/BlueprintGraph.K2Node_ComponentBoundEvent Name="K2Node_ComponentBoundEvent_Bucket"
   DelegatePropertyName="OnComponentBeginOverlap"
   ComponentPropertyName="TriggerBox"
   NodePosX=40
   NodePosY=80
End Object`,
    blueprintNodes: [
      {
        id: 'b1',
        title: 'OnBeginOverlap (TriggerBox)',
        kind: 'event',
        category: 'Collision',
        x: 40,
        y: 100,
        pins: [
          { name: 'Exec', direction: 'out', pinType: 'exec' },
          { name: 'OtherActor', direction: 'out', pinType: 'object' },
        ],
      },
      {
        id: 'b2',
        title: 'Switch Has Authority',
        kind: 'macro',
        category: 'Networking',
        x: 320,
        y: 100,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'Authority', direction: 'out', pinType: 'exec' },
        ],
      },
      {
        id: 'b3',
        title: 'Cast To AColorPlayerCharacter',
        kind: 'cast',
        category: 'Casting',
        x: 600,
        y: 100,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'Object', direction: 'in', pinType: 'object' },
          { name: 'Exec', direction: 'out', pinType: 'exec' },
          { name: 'AsPlayer', direction: 'out', pinType: 'object' },
        ],
      },
      {
        id: 'b4',
        title: 'SetPaintColor',
        kind: 'function',
        category: 'Server',
        x: 890,
        y: 100,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'Target', direction: 'in', pinType: 'object' },
          { name: 'NewColor', direction: 'in', pinType: 'enum', defaultValue: 'Orange' },
        ],
      },
    ],
    blueprintConnections: [
      { fromNode: 'b1', fromPin: 'Exec', toNode: 'b2', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'b2', fromPin: 'Authority', toNode: 'b3', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'b1', fromPin: 'OtherActor', toNode: 'b3', toPin: 'Object', kind: 'data' },
      { fromNode: 'b3', fromPin: 'Exec', toNode: 'b4', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'b3', fromPin: 'AsPlayer', toNode: 'b4', toPin: 'Target', kind: 'data' },
    ],
    pythonScript: `import unreal

with unreal.ScopedEditorTransaction("Spawn UE5 Paint Bucket"):
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    cyl = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cylinder")
    actor = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 50), unreal.Rotator(0, 0, 0))
    if actor and cyl:
        actor.set_actor_label("PaintBucket_Orange")
        actor.static_mesh_component.set_static_mesh(cyl)
        actor.set_actor_scale3d(unreal.Vector(0.85, 0.85, 0.95))
        unreal.log("Spawned PaintBucket_Orange using /Engine/BasicShapes/Cylinder")
`,
    ue5AssetPaths: [
      '/Engine/BasicShapes/Cylinder',
      '/Engine/BasicShapes/BasicShapeMaterial',
      '/Game/ColorOrDie/Blueprints/BP_PaintBucket',
    ],
    multiplayerNotes: [
      'Overlap event binds strictly on the server (HasAuthority) preventing client spoofing.',
      'BucketColor replicates via RepNotify so dynamic bucket colors sync across all clients.',
    ],
    setupNotes: [
      'Assign your UE5 bucket Static Mesh in BP_PaintBucket.',
      'Set TriggerBox Collision Preset to "Trigger".',
    ],
  },
  {
    id: 'preset_camo_wall_mp',
    title: 'Wall Hiding Camouflage Zone (Multiplayer)',
    summary:
      'Server-only overlap validation comparing Player CurrentColor == WallColor plus monster line-of-sight witness check.',
    createdAt: '2026-12-18T15:14:00.000Z',
    prompt:
      'Create multiplayer-safe ACamoWallZone checking CurrentColor == WallColor and setting bIsCamouflaged with monster LOS check.',
    ueVersion: '5.5.4',
    replication: 'listenServer',
    className: 'ACamoWallZone',
    targetFolder: '/Game/ColorOrDie/Blueprints',
    accentColor: 'Green',
    buildCsModules: ['Core', 'CoreUObject', 'Engine', 'NetCore'],
    buildCsSnippet: `PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "NetCore" });`,
    cppHeader: `#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ColorPlayerCharacter.h"
#include "CamoWallZone.generated.h"

class UBoxComponent;
class UStaticMeshComponent;

UCLASS()
class MYGAME_API ACamoWallZone : public AActor
{
    GENERATED_BODY()

public:
    ACamoWallZone();

    UPROPERTY(Replicated, EditAnywhere, BlueprintReadWrite, Category = "Camo")
    EColorType WallColor = EColorType::Green;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
    TObjectPtr<UStaticMeshComponent> WallMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
    TObjectPtr<UBoxComponent> HideZone;

    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

protected:
    virtual void BeginPlay() override;

    UFUNCTION()
    void OnZoneBeginOverlap(UPrimitiveComponent*, AActor* OtherActor, UPrimitiveComponent*, int32, bool, const FHitResult&);

    UFUNCTION()
    void OnZoneEndOverlap(UPrimitiveComponent*, AActor* OtherActor, UPrimitiveComponent*, int32);

private:
    bool WasEntryWitnessedByMonster(AColorPlayerCharacter* Player) const;
};`,
    cppSource: `#include "CamoWallZone.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"

ACamoWallZone::ACamoWallZone()
{
    PrimaryActorTick.bCanEverTick = false;
    bReplicates = true;

    WallMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("WallMesh"));
    RootComponent = WallMesh;

    HideZone = CreateDefaultSubobject<UBoxComponent>(TEXT("HideZone"));
    HideZone->SetupAttachment(RootComponent);
    HideZone->SetBoxExtent(FVector(140.f, 70.f, 160.f));
    HideZone->SetRelativeLocation(FVector(0.f, 75.f, 160.f));
    HideZone->SetCollisionProfileName(TEXT("Trigger"));
}

void ACamoWallZone::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(ACamoWallZone, WallColor);
}

void ACamoWallZone::BeginPlay()
{
    Super::BeginPlay();
    if (HasAuthority())
    {
        HideZone->OnComponentBeginOverlap.AddDynamic(this, &ACamoWallZone::OnZoneBeginOverlap);
        HideZone->OnComponentEndOverlap.AddDynamic(this, &ACamoWallZone::OnZoneEndOverlap);
    }
}

void ACamoWallZone::OnZoneBeginOverlap(UPrimitiveComponent*, AActor* OtherActor, UPrimitiveComponent*, int32, bool, const FHitResult&)
{
    if (!HasAuthority()) return;

    AColorPlayerCharacter* Player = Cast<AColorPlayerCharacter>(OtherActor);
    if (!Player) return;

    if (Player->CurrentColor == WallColor)
    {
        const bool bWitnessed = WasEntryWitnessedByMonster(Player);
        Player->SetCamouflaged(true, bWitnessed);
    }
}

void ACamoWallZone::OnZoneEndOverlap(UPrimitiveComponent*, AActor* OtherActor, UPrimitiveComponent*, int32)
{
    if (!HasAuthority()) return;

    if (AColorPlayerCharacter* Player = Cast<AColorPlayerCharacter>(OtherActor))
    {
        Player->SetCamouflaged(false, false);
    }
}

bool ACamoWallZone::WasEntryWitnessedByMonster(AColorPlayerCharacter* Player) const
{
    TArray<AActor*> Monsters;
    UGameplayStatics::GetAllActorsWithTag(GetWorld(), TEXT("Monster"), Monsters);

    FCollisionQueryParams Params(SCENE_QUERY_STAT(CamoLOS), false, Player);
    for (AActor* Monster : Monsters)
    {
        if (!Monster || FVector::DistSquared(Monster->GetActorLocation(), Player->GetActorLocation()) > FMath::Square(1800.f))
        {
            continue;
        }
        FHitResult Hit;
        const bool bHit = GetWorld()->LineTraceSingleByChannel(
            Hit, Monster->GetActorLocation() + FVector(0.f, 0.f, 80.f), Player->GetActorLocation(), ECC_Visibility, Params);
        if (!bHit || Hit.GetActor() == Player)
        {
            return true;
        }
    }
    return false;
}`,
    blueprintText: `OnComponentBeginOverlap (HideZone) -> Switch Has Authority -> Cast To AColorPlayerCharacter -> Branch (CurrentColor == WallColor) -> SetCamouflaged (true, WasEntryWitnessed)`,
    blueprintClipboard: `Begin Object Class=/Script/BlueprintGraph.K2Node_IfThenElse Name="K2Node_IfThenElse_Camo"
   NodePosX=620
   NodePosY=80
End Object`,
    blueprintNodes: [
      {
        id: 'c1',
        title: 'OnBeginOverlap (HideZone)',
        kind: 'event',
        category: 'Collision',
        x: 40,
        y: 90,
        pins: [
          { name: 'Exec', direction: 'out', pinType: 'exec' },
          { name: 'OtherActor', direction: 'out', pinType: 'object' },
        ],
      },
      {
        id: 'c2',
        title: 'Switch Has Authority',
        kind: 'macro',
        category: 'Networking',
        x: 310,
        y: 90,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'Authority', direction: 'out', pinType: 'exec' },
        ],
      },
      {
        id: 'c3',
        title: 'CurrentColor == WallColor',
        kind: 'function',
        category: 'Comparison',
        x: 310,
        y: 260,
        pins: [
          { name: 'A', direction: 'in', pinType: 'enum' },
          { name: 'B', direction: 'in', pinType: 'enum', defaultValue: 'Green' },
          { name: 'ReturnValue', direction: 'out', pinType: 'bool' },
        ],
      },
      {
        id: 'c4',
        title: 'Branch',
        kind: 'branch',
        category: 'Flow',
        x: 610,
        y: 90,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'Condition', direction: 'in', pinType: 'bool' },
          { name: 'True', direction: 'out', pinType: 'exec' },
        ],
      },
      {
        id: 'c5',
        title: 'SetCamouflaged (true)',
        kind: 'function',
        category: 'Server Stealth',
        x: 880,
        y: 90,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'bNewState', direction: 'in', pinType: 'bool', defaultValue: 'true' },
        ],
      },
    ],
    blueprintConnections: [
      { fromNode: 'c1', fromPin: 'Exec', toNode: 'c2', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'c2', fromPin: 'Authority', toNode: 'c4', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'c3', fromPin: 'ReturnValue', toNode: 'c4', toPin: 'Condition', kind: 'data' },
      { fromNode: 'c4', fromPin: 'True', toNode: 'c5', toPin: 'Exec', kind: 'exec' },
    ],
    pythonScript: `import unreal

with unreal.ScopedEditorTransaction("Spawn UE5 CamoWall_Green"):
    sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    cube = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube")
    wall = sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 200, 180), unreal.Rotator(0, 0, 0))
    if wall and cube:
        wall.set_actor_label("CamoWall_Green")
        wall.static_mesh_component.set_static_mesh(cube)
        wall.set_actor_scale3d(unreal.Vector(3.2, 0.3, 3.6))
`,
    ue5AssetPaths: ['/Engine/BasicShapes/Cube', '/Game/ColorOrDie/Blueprints/BP_CamoWall'],
    multiplayerNotes: [
      'Line-of-sight trace runs strictly on the server so clients cannot spoof hiding.',
      'Overlap delegates bind only when HasAuthority() is true.',
    ],
    setupNotes: ['Tag every Monster Pawn actor with "Monster" in Details -> Actor -> Tags.'],
  },
  {
    id: 'preset_monster_ai_mp',
    title: 'Monster Patrol & Chase AI (Server Only)',
    summary:
      'UE5.5.4 AAIController running sight perception on authority only; automatically ignores players who camouflaged unseen.',
    createdAt: '2026-12-18T15:15:00.000Z',
    prompt:
      'Write server-authoritative AMonsterAIController with AIPerception sight and camouflaged aggro drop.',
    ueVersion: '5.5.4',
    replication: 'listenServer',
    className: 'AMonsterAIController',
    targetFolder: '/Game/ColorOrDie/AI',
    accentColor: 'Red',
    buildCsModules: ['Core', 'CoreUObject', 'Engine', 'AIModule', 'NavigationSystem'],
    buildCsSnippet: `PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "AIModule", "NavigationSystem" });`,
    cppHeader: `#pragma once

#include "CoreMinimal.h"
#include "AIController.h"
#include "Perception/AIPerceptionTypes.h"
#include "MonsterAIController.generated.h"

class UAIPerceptionComponent;
class UAISenseConfig_Sight;
class UBehaviorTree;

UCLASS()
class MYGAME_API AMonsterAIController : public AAIController
{
    GENERATED_BODY()

public:
    AMonsterAIController();

    UPROPERTY(EditDefaultsOnly, Category = "AI")
    TObjectPtr<UBehaviorTree> MonsterBT;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "AI")
    TObjectPtr<UAIPerceptionComponent> PerceptionComp;

    UPROPERTY(EditDefaultsOnly, Category = "AI")
    FName TargetKeyName = TEXT("TargetActor");

    UPROPERTY(EditDefaultsOnly, Category = "AI")
    FName ChasingKeyName = TEXT("bIsChasing");

protected:
    virtual void OnPossess(APawn* InPawn) override;

    UFUNCTION()
    void OnTargetPerceptionUpdated(AActor* Actor, FAIStimulus Stimulus);

private:
    UPROPERTY()
    TObjectPtr<UAISenseConfig_Sight> SightConfig;
};`,
    cppSource: `#include "MonsterAIController.h"
#include "BehaviorTree/BlackboardComponent.h"
#include "BehaviorTree/BehaviorTree.h"
#include "Perception/AIPerceptionComponent.h"
#include "Perception/AISenseConfig_Sight.h"
#include "ColorPlayerCharacter.h"

AMonsterAIController::AMonsterAIController()
{
    PerceptionComp = CreateDefaultSubobject<UAIPerceptionComponent>(TEXT("PerceptionComp"));
    SightConfig = CreateDefaultSubobject<UAISenseConfig_Sight>(TEXT("SightConfig"));

    SightConfig->SightRadius = 1500.f;
    SightConfig->LoseSightRadius = 1900.f;
    SightConfig->PeripheralVisionAngleDegrees = 68.f;
    SightConfig->SetMaxAge(4.f);
    SightConfig->DetectionByAffiliation.bDetectEnemies = true;
    SightConfig->DetectionByAffiliation.bDetectNeutrals = true;
    SightConfig->DetectionByAffiliation.bDetectFriendlies = true;

    PerceptionComp->ConfigureSense(*SightConfig);
    PerceptionComp->SetDominantSense(SightConfig->GetSenseImplementation());
    SetPerceptionComponent(*PerceptionComp);
}

void AMonsterAIController::OnPossess(APawn* InPawn)
{
    Super::OnPossess(InPawn);
    if (!HasAuthority()) return;

    if (PerceptionComp)
    {
        PerceptionComp->OnTargetPerceptionUpdated.AddDynamic(this, &AMonsterAIController::OnTargetPerceptionUpdated);
    }

    if (MonsterBT)
    {
        RunBehaviorTree(MonsterBT);
    }
}

void AMonsterAIController::OnTargetPerceptionUpdated(AActor* Actor, FAIStimulus Stimulus)
{
    if (!HasAuthority()) return;

    UBlackboardComponent* BB = GetBlackboardComponent();
    AColorPlayerCharacter* Player = Cast<AColorPlayerCharacter>(Actor);
    if (!BB || !Player) return;

    const bool bHiddenSafely = Player->bIsCamouflaged && !Player->bSeenEnteringCamo;
    if (Stimulus.WasSuccessfullySensed() && !bHiddenSafely)
    {
        BB->SetValueAsObject(TargetKeyName, Player);
        BB->SetValueAsBool(ChasingKeyName, true);
    }
    else
    {
        BB->ClearValue(TargetKeyName);
        BB->SetValueAsBool(ChasingKeyName, false);
    }
}`,
    blueprintText: `OnTargetPerceptionUpdated -> HasAuthority -> Cast To AColorPlayerCharacter -> Branch (Sensed && !(bIsCamouflaged && !bSeenEnteringCamo)) -> True: BB Chase | False: BB Clear Aggro`,
    blueprintClipboard: `Begin Object Class=/Script/BlueprintGraph.K2Node_Event Name="K2Node_Event_Sight"
   EventReference=(MemberName="OnTargetPerceptionUpdated")
   NodePosX=40
   NodePosY=80
End Object`,
    blueprintNodes: [
      {
        id: 'm1',
        title: 'OnTargetPerceptionUpdated',
        kind: 'event',
        category: 'AI Sight',
        x: 40,
        y: 100,
        pins: [
          { name: 'Exec', direction: 'out', pinType: 'exec' },
          { name: 'Actor', direction: 'out', pinType: 'object' },
          { name: 'Sensed', direction: 'out', pinType: 'bool' },
        ],
      },
      {
        id: 'm2',
        title: 'Is Hidden Safely?',
        kind: 'function',
        category: 'Stealth',
        x: 340,
        y: 250,
        detail: 'bIsCamouflaged && !bSeenEnteringCamo',
        pins: [
          { name: 'Player', direction: 'in', pinType: 'object' },
          { name: 'bHidden', direction: 'out', pinType: 'bool' },
        ],
      },
      {
        id: 'm3',
        title: 'Branch (Chase?)',
        kind: 'branch',
        category: 'Flow',
        x: 620,
        y: 100,
        pins: [
          { name: 'Exec', direction: 'in', pinType: 'exec' },
          { name: 'Condition', direction: 'in', pinType: 'bool' },
          { name: 'True', direction: 'out', pinType: 'exec' },
          { name: 'False', direction: 'out', pinType: 'exec' },
        ],
      },
      {
        id: 'm4',
        title: 'BB: Chase Player',
        kind: 'function',
        category: 'Blackboard',
        x: 900,
        y: 50,
        pins: [{ name: 'Exec', direction: 'in', pinType: 'exec' }],
      },
      {
        id: 'm5',
        title: 'BB: Clear Target',
        kind: 'function',
        category: 'Blackboard',
        x: 900,
        y: 200,
        pins: [{ name: 'Exec', direction: 'in', pinType: 'exec' }],
      },
    ],
    blueprintConnections: [
      { fromNode: 'm1', fromPin: 'Exec', toNode: 'm3', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'm1', fromPin: 'Actor', toNode: 'm2', toPin: 'Player', kind: 'data' },
      { fromNode: 'm1', fromPin: 'Sensed', toNode: 'm3', toPin: 'Condition', kind: 'data' },
      { fromNode: 'm3', fromPin: 'True', toNode: 'm4', toPin: 'Exec', kind: 'exec' },
      { fromNode: 'm3', fromPin: 'False', toNode: 'm5', toPin: 'Exec', kind: 'exec' },
    ],
    pythonScript: `import unreal

AI_DIR = "/Game/ColorOrDie/AI"
with unreal.ScopedEditorTransaction("Build Monster AI Assets"):
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    bb = unreal.EditorAssetLibrary.load_asset(f"{AI_DIR}/BB_Monster")
    if not bb:
        bb = tools.create_asset("BB_Monster", AI_DIR, unreal.BlackboardData, unreal.BlackboardDataFactory())
    bt = unreal.EditorAssetLibrary.load_asset(f"{AI_DIR}/BT_Monster")
    if not bt:
        bt = tools.create_asset("BT_Monster", AI_DIR, unreal.BehaviorTree, unreal.BehaviorTreeFactory())
    if bt and bb:
        bt.set_editor_property("BlackboardAsset", bb)
        unreal.EditorAssetLibrary.save_loaded_asset(bb)
        unreal.EditorAssetLibrary.save_loaded_asset(bt)
        unreal.log("Built BB_Monster and BT_Monster inside /Game/ColorOrDie/AI")
`,
    ue5AssetPaths: ['/Game/ColorOrDie/AI/BB_Monster', '/Game/ColorOrDie/AI/BT_Monster'],
    multiplayerNotes: [
      'AAIController only exists on the server; HasAuthority() guards OnPossess and perception callbacks.',
      'Replicate the monster CharacterMovement/Pawn so all clients see smooth AI movement.',
    ],
    setupNotes: [
      'Place a NavMeshBoundsVolume over all hallways and press P in UE5 viewport.',
      'Add Blackboard keys: TargetActor (Object:Actor) and bIsChasing (Bool).',
    ],
  },
];

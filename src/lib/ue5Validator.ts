import { GeneratedPackage, ValidationIssue } from '../types/unreal';

export function validateUE5Package(pkg: GeneratedPackage): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const h = pkg.cppHeader || '';
  const cpp = pkg.cppSource || '';
  const py = pkg.pythonScript || '';
  const isMP = pkg.replication !== 'single';

  // 1. #pragma once in header
  if (h.trim()) {
    if (!/^\s*#pragma\s+once/m.test(h)) {
      issues.push({
        severity: 'error',
        rule: 'PRAGMA_ONCE',
        message: 'Header is missing `#pragma once` at the top.',
        file: 'header',
      });
    } else {
      issues.push({
        severity: 'pass',
        rule: 'PRAGMA_ONCE',
        message: '`#pragma once` present.',
        file: 'header',
      });
    }

    // 2. .generated.h must be the LAST #include
    const includeMatches = [...h.matchAll(/^\s*#include\s+"([^"]+)"/gm)].map((m) => m[1]);
    const genIndex = includeMatches.findIndex((inc) => inc.endsWith('.generated.h'));
    if (genIndex === -1) {
      issues.push({
        severity: 'error',
        rule: 'GENERATED_H_MISSING',
        message: 'Header with UCLASS/UENUM must include `<ClassName>.generated.h`.',
        file: 'header',
      });
    } else if (genIndex !== includeMatches.length - 1) {
      issues.push({
        severity: 'error',
        rule: 'GENERATED_H_ORDER',
        message: `\`${includeMatches[genIndex]}\` is not the final #include in the header (UE5 UHT requires it last).`,
        file: 'header',
      });
    } else {
      issues.push({
        severity: 'pass',
        rule: 'GENERATED_H_ORDER',
        message: `\`${includeMatches[genIndex]}\` is the final #include.`,
        file: 'header',
      });
    }

    // 3. GENERATED_BODY()
    if (/UCLASS\s*\(/.test(h) && !/GENERATED_BODY\s*\(\s*\)/.test(h)) {
      issues.push({
        severity: 'error',
        rule: 'GENERATED_BODY',
        message: 'UCLASS declaration is missing `GENERATED_BODY()`.',
        file: 'header',
      });
    } else if (/UCLASS\s*\(/.test(h)) {
      issues.push({
        severity: 'pass',
        rule: 'GENERATED_BODY',
        message: '`GENERATED_BODY()` macro verified.',
        file: 'header',
      });
    }

    // 4. Legacy deprecated Engine.h check
    if (/#include\s+"Engine\.h"/.test(h) || /#include\s+"Engine\.h"/.test(cpp)) {
      issues.push({
        severity: 'warning',
        rule: 'LEGACY_ENGINE_H',
        message: 'Avoid monolithic `#include "Engine.h"` in UE5.5; use specific headers for faster IWYU builds.',
        file: 'header',
      });
    }
  }

  // 5. Multiplayer replication checks
  if (isMP && (h.trim() || cpp.trim())) {
    const hasReplicatedProp = /Replicated|ReplicatedUsing\s*=/.test(h);
    const hasNetInclude = /#include\s+"Net\/UnrealNetwork\.h"/.test(cpp);
    const hasGetLifetimeDecl = /GetLifetimeReplicatedProps\s*\(/.test(h);
    const hasGetLifetimeImpl = /GetLifetimeReplicatedProps\s*\(/.test(cpp);
    const hasDoRepl = /DOREPLIFETIME\s*\(/.test(cpp);

    if (hasReplicatedProp) {
      if (!hasNetInclude) {
        issues.push({
          severity: 'error',
          rule: 'NET_INCLUDE',
          message: 'Header has Replicated properties but `.cpp` is missing `#include "Net/UnrealNetwork.h"`.',
          file: 'source',
        });
      } else {
        issues.push({
          severity: 'pass',
          rule: 'NET_INCLUDE',
          message: '`#include "Net/UnrealNetwork.h"` included for replication.',
          file: 'source',
        });
      }

      if (!hasGetLifetimeDecl || !hasGetLifetimeImpl || !hasDoRepl) {
        issues.push({
          severity: 'error',
          rule: 'DOREPLIFETIME',
          message:
            'Replicated UPROPERTY detected without full `GetLifetimeReplicatedProps` + `DOREPLIFETIME(...)` implementation.',
          file: 'source',
        });
      } else {
        issues.push({
          severity: 'pass',
          rule: 'DOREPLIFETIME',
          message: '`GetLifetimeReplicatedProps` and `DOREPLIFETIME` are wired.',
          file: 'source',
        });
      }
    }

    // Check bReplicates = true on actors
    if (/:\s*public\s+A(Actor|Character|Pawn)/.test(h) && !/bReplicates\s*=\s*true/.test(cpp)) {
      issues.push({
        severity: 'warning',
        rule: 'ACTOR_REPLICATES',
        message: 'Actor constructor does not explicitly set `bReplicates = true;`.',
        file: 'source',
      });
    } else if (/bReplicates\s*=\s*true/.test(cpp)) {
      issues.push({
        severity: 'pass',
        rule: 'ACTOR_REPLICATES',
        message: '`bReplicates = true;` enabled in constructor.',
        file: 'source',
      });
    }

    // Server RPC WithValidation check
    const serverRpcs = [...h.matchAll(/UFUNCTION\s*\([^)]*Server[^)]*\)\s*(?:[\w:<>*&\s]+?)\s+(\w+)\s*\(/gi)];
    for (const m of serverRpcs) {
      const fnName = m[1];
      const fullAttr = m[0];
      const hasWithValidation = /WithValidation/i.test(fullAttr);
      const hasImpl = new RegExp(`${fnName}_Implementation\\s*\\(`).test(cpp);
      const hasVal = new RegExp(`${fnName}_Validate\\s*\\(`).test(cpp);

      if (!hasImpl) {
        issues.push({
          severity: 'error',
          rule: 'RPC_IMPL',
          message: `Server RPC \`${fnName}\` is missing \`${fnName}_Implementation\` in .cpp.`,
          file: 'source',
        });
      }
      if (hasWithValidation && !hasVal) {
        issues.push({
          severity: 'error',
          rule: 'RPC_VALIDATE',
          message: `Server RPC \`${fnName}\` specifies \`WithValidation\` but is missing \`${fnName}_Validate\` in .cpp.`,
          file: 'source',
        });
      }
      if (hasImpl && (!hasWithValidation || hasVal)) {
        issues.push({
          severity: 'pass',
          rule: 'RPC_VALID',
          message: `Server RPC \`${fnName}\` has matching implementation${hasWithValidation ? ' & validator' : ''}.`,
          file: 'source',
        });
      }
    }

    // Authority check advisory
    if (/OnComponentBeginOverlap|OnComponentEndOverlap/.test(cpp) && !/HasAuthority\s*\(\s*\)/.test(cpp)) {
      issues.push({
        severity: 'warning',
        rule: 'AUTHORITY_GUARD',
        message: 'Overlap handler mutates state without an explicit `HasAuthority()` server guard.',
        file: 'source',
      });
    } else if (/HasAuthority\s*\(\s*\)/.test(cpp)) {
      issues.push({
        severity: 'pass',
        rule: 'AUTHORITY_GUARD',
        message: '`HasAuthority()` server-authoritative guard present.',
        file: 'source',
      });
    }

    // RepNotify declaration check
    const repNotifies = [...h.matchAll(/ReplicatedUsing\s*=\s*(\w+)/g)].map((m) => m[1]);
    for (const rn of repNotifies) {
      if (!new RegExp(`void\\s+${rn}\\s*\\(`).test(h) || !new RegExp(`${rn}\\s*\\(`).test(cpp)) {
        issues.push({
          severity: 'error',
          rule: 'ONREP_MISSING',
          message: `RepNotify function \`${rn}\` must be declared as UFUNCTION() in .h and implemented in .cpp.`,
          file: 'source',
        });
      } else {
        issues.push({
          severity: 'pass',
          rule: 'ONREP_VALID',
          message: `RepNotify \`${rn}\` declared & implemented.`,
          file: 'header',
        });
      }
    }
  }

  // 6. Build.cs module checks
  const modulesJoined = (pkg.buildCsModules || []).join(' ');
  const requiredMap: Array<{ pattern: RegExp; mod: string }> = [
    { pattern: /Text3DComponent\.h/, mod: 'Text3D' },
    { pattern: /EnhancedInputComponent\.h|InputAction\.h/, mod: 'EnhancedInput' },
    { pattern: /AIController\.h|AIPerceptionComponent\.h|BehaviorTree\.h/, mod: 'AIModule' },
    { pattern: /NavigationSystem/, mod: 'NavigationSystem' },
    { pattern: /Blueprint\/UserWidget\.h/, mod: 'UMG' },
  ];

  for (const check of requiredMap) {
    if (check.pattern.test(h) || check.pattern.test(cpp)) {
      if (!modulesJoined.includes(check.mod)) {
        issues.push({
          severity: 'warning',
          rule: 'BUILD_CS_MODULE',
          message: `Code includes ${check.mod} headers — ensure "${check.mod}" is added to Build.cs.`,
          file: 'buildCs',
        });
      } else {
        issues.push({
          severity: 'pass',
          rule: 'BUILD_CS_MODULE',
          message: `Build.cs includes "${check.mod}".`,
          file: 'buildCs',
        });
      }
    }
  }

  // 7. Python asset-builder checks (UE5-only assets)
  if (py.trim()) {
    if (!/import\s+unreal/.test(py)) {
      issues.push({
        severity: 'error',
        rule: 'PY_UNREAL_IMPORT',
        message: 'Asset Builder script must start with `import unreal`.',
        file: 'python',
      });
    } else {
      issues.push({
        severity: 'pass',
        rule: 'PY_UNREAL_IMPORT',
        message: 'UE5 Python `import unreal` verified.',
        file: 'python',
      });
    }
    if (/\.glb|\.gltf|\.obj|\.fbx/i.test(py) && /http/i.test(py)) {
      issues.push({
        severity: 'warning',
        rule: 'PY_EXTERNAL_MESH',
        message: 'Python script references an external mesh URL instead of native UE5 `/Engine/` or `/Game/` assets.',
        file: 'python',
      });
    }
  }

  return issues;
}

# slang-compiler

A Node.js library for compiling Slang shaders and inspecting their target layouts. Requires Node.js 24.15 or later.

```ts
import { readFile } from "node:fs/promises";

import { createSlangCompiler } from "slang-compiler";

const path = "/project/shaders/terrain.slang";
const compiler = await createSlangCompiler();
try {
    const result = compiler.compile({
        source: await readFile(path, "utf8"),
        path,
        target: "WGSL",
    });
    if (result.kind === "shader") {
        console.log(result.code, result.reflection, result.dependencies);
    } else if (result.kind === "error") {
        console.error(result.diagnostics);
    }
} finally {
    compiler.dispose();
}
```

`createSlangCompiler()` loads one WASM instance and creates a global Slang session. Reuse the returned compiler for a batch. Each synchronous `compile` call creates and releases its own session, module, entry points and linked program. The program owns its borrowed reflection layout. Results are ordinary JavaScript data and remain usable after `dispose()`.

Slang discovers entry points declared with a shader-stage attribute and resolves relative `#include` and `import` references through its preprocessor and module loader. The Node adapter supplies files from disk in a fresh virtual filesystem for each call. The dependency list can include missing candidates so a consumer can recover when a file appears. The compiler supports WGSL, source modules and relative filesystem resolution. Native binaries, custom search paths and precompiled Slang modules are outside the current API. A loaded module without entry points returns `kind: "library"`.

## Reflection before code generation

Pass `mode: "link"` to get layout metadata without emitting WGSL. The default `"emit"` emits WGSL before reading the layout so errors during target code generation surface as diagnostics. The bindings expose the last failure, with limited detail on some failures. They do not expose all successful compilation warnings.

Tests compared the full reflection JSON before and after emission for both terrain compute shaders. Resource names, kinds, descriptor slots and workgroup sizes matched. The chunk shader reported `[8, 8, 1]` and the height shader reported `[64, 1, 1]`. Slang omits `space` for group zero. A structured-buffer probe with `uint`, `float3` and `float` fields reported offsets 0, 16 and 28, a size of 32 and alignment of 16. The vector field's `elementStride` was 4, the component stride. The struct's record stride is distinct from that field value. These tests establish behavior for the tested layouts and version. The standalone declaration generator uses the emitting path so it validates the same target program as the Vite loader.

## Distribution and upgrades

The compiler uses the official [Slang v2026.19 WASM release](https://github.com/shader-slang/slang/releases/tag/v2026.19). The vendor directory contains its Emscripten JS glue and WASM binary. Git LFS stores the binary, so fetch LFS assets when setting up a checkout.

- Release file `slang-2026.19-wasm.zip`, SHA-256 `dc10b68275850f08216ac77635d1fae060a9d1d35577ccb9b356bd41a4e86c17`.
- Extracted `slang-wasm.wasm`, SHA-256 `834d30ccf9fc5c01baa33cca361734fbd65a0cdd3985af95bb454ecfff66e5f1`. This matches the binary shipped in vite-slang 0.7.0.
- Extracted `slang-wasm.js`, SHA-256 `60fe8b4234d73d67c69d798d6deddb820c594a7f130b913b673f2d9c66b769ab`.

To upgrade, select a release and verify the WASM archive against GitHub's published release asset digest before extracting it. Replace the vendor directory with the matching JS, WASM and release notices. Include the release tag's repository `LICENSE`. Update the handwritten projection of the generated `interface.d.ts` against the new binding signatures and C++ ownership contracts. Update the versioned imports, archive and file digests, then run compiler, typegen and loader tests. Regenerate and review the game declarations with `pnpm --filter @cosmos-journeyer/game shaders:typegen`.

The compiler adapter derives from [vite-slang 0.7.0 at commit 0142ff5](https://github.com/CodyJasonBennett/vite-slang/tree/0142ff5166cc806843e16878b5ff7942f71540bb), copyright Cody Bennett, MIT. The [Slang compiler](https://github.com/shader-slang/slang/blob/v2026.19/LICENSE) is distributed under Apache-2.0 with the LLVM exception. The vendor directory preserves Slang's license and the release's third-party licenses and notices, including miniz, lz4, cmark and unordered_dense.

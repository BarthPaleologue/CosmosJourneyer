# slang-typegen

Generate TypeScript declarations from Slang WGSL interfaces on Node.js 24.15 or later.

```sh
slang-typegen "src/shaders/**/*.slang" --target WGSL
slang-typegen "src/shaders/**/*.slang" --target WGSL --check
slang-typegen "src/shaders/**/*.slang" --target WGSL --watch
```

Pass explicit file paths or quote glob patterns. The CLI resolves them from the working directory. Compilation is in memory. A Slang module with no attributed entry point is treated as a library. Keep include fragments that require the importing module's declarations or macros outside the discovery scope, for example by using a `.h` extension. A shader error exits with a diagnostic in one-shot modes. Watch mode reports errors and keeps watching for fixes. `--check` reports missing, changed and obsolete declarations without writing files.

Enable TypeScript's `allowArbitraryExtensions` and import the shader by its original extension.

```ts
import code, { reflection, type BindingName, type EntryPointName } from "./terrain.slang";
```

`terrain.d.slang.ts` declares the loader's default export, named `code` and named `reflection`. The latter preserves literal types for the supported interface fields. `BindingName`, `EntryPointName`, `Binding<Name>`, `EntryPoint<Name>` and `BufferElement<Name>` derive from those fields. A buffer element type describes the logical field values. GPU serialization still needs scalar representation, layout, padding and record stride.

## Programmatic API

- `generateDeclaration(reflection)` validates raw reflection and returns declaration text.
- `updateDeclaration(shaderPath, reflection, { check }?)` updates one declaration using existing compiler reflection. Pass `undefined` for a removed shader or a library.
- `generateDeclarations({ cwd, patterns, files, target, check, include, compile })` discovers and compiles shaders, synchronizes sidecars and returns declaration statuses, dependencies and errors. Only `cwd` and `target` are required. Supply `patterns` or `files` to select inputs. A caller that owns a compiler may supply its `compile` function.

Declarations are deterministic. Identical contents retain their timestamps. The generator owns sidecars marked with its generated header and preserves handwritten files. If regeneration fails, the generation pass removes the owned sidecar so TypeScript reports the missing shader module. The writer uses a per-sidecar lock and atomic rename. If a process is interrupted leaving a `.shader.d.slang.ts.lock` directory, remove that directory after verifying the writer has exited.

## Supported reflection

The initial subset covers single structured buffers, constant buffers, 2D textures and samplers with concrete descriptor slots. Value types include supported 16-bit and 32-bit scalars, vectors and flat structs. Entry-point metadata covers compute, vertex and fragment stages, including compute workgroups and supported stage inputs and outputs. Descriptor arrays, nested structs, parameter blocks and other unsupported layouts fail validation. The runtime reflection object also retains compiler metadata outside the declared interface. This package is MIT-licensed.

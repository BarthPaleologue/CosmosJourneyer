# slang-vite-loader

Compile Slang imports with Vite 8 and Node.js 24.15 or later.

```ts
import slang from "slang-vite-loader";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [slang({ target: "WGSL" })],
});
```

`slang(options?)` returns a Vite plugin. WGSL is the default target. A `.slang` module exports its WGSL source as both the default and named `code` exports, plus a named `reflection` export. The compiler runs in the Node.js build process.

The loader discovers shaders at dev-server startup and build start, including shaders whose importers have yet to run. The scan starts at Vite's resolved root and skips dependency, Git and common build output directories. The optional `filter` accepts exact normalized paths, regular expressions, lists or an `{ include, exclude }` object. Set `typegen: false` to disable discovery and declaration writes while retaining shader import support.

Compilation results from discovery are reused when Vite transforms the same shader. In development the plugin uses Vite's watcher for source and shared dependency changes, refreshes affected declarations, and invalidates their Vite modules. File additions and deletions can create or remove the accompanying declarations. Build watch mode also refreshes declarations when watched shaders or shared dependencies change. Compilation and reflection errors surface through Vite and invalidate generated declarations.

Use `allowArbitraryExtensions` in TypeScript. For independent typechecking, run `slang-typegen "src/shaders/**/*.slang" --target WGSL` before `tsc --noEmit`. Projects that version sidecars can run the same command with `--check` in CI.

The loader derives from [vite-slang 0.7.0](https://github.com/CodyJasonBennett/vite-slang/tree/0142ff5166cc806843e16878b5ff7942f71540bb), copyright Cody Bennett, MIT. See the [compiler documentation](../slang-compiler/README.md) for the WASM distribution and license notices.

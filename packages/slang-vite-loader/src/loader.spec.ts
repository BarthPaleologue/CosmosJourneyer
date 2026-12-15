import { spawnSync } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    renameSync,
    rmSync,
    unlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { generateDeclaration } from "slang-typegen";
import ts from "typescript";
import { build, createServer } from "vite";
import type { ViteDevServer } from "vite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import slang from "./index.ts";
import type { SlangLoaderOptions } from "./index.ts";

let root: string;
let server: ViteDevServer | undefined;
const Source = `
    #include "shared.h"
    [vk::binding(1, 2)] RWStructuredBuffer<uint> output;
    [shader("compute")][numthreads(Width, 1, 1)]
    void main(uint3 id : SV_DispatchThreadID) { output[id.x] = id.x; }
`;

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "slang-vite-"));
    writeFileSync(join(root, "main.slang"), Source);
    writeFileSync(join(root, "shared.h"), "#define Width 8");
});
afterEach(async () => {
    await server?.close();
    server = undefined;
    rmSync(root, { force: true, recursive: true });
});

/**
 * Start Vite's Node integration without launching a browser.
 * @param options Loader options and whether to watch the fixture.
 * @returns The configured Vite server.
 */
async function start(
    options?: Readonly<{ loader?: Partial<SlangLoaderOptions>; watch?: boolean }>,
): Promise<ViteDevServer> {
    server = await createServer({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [slang(options?.loader)],
        server: {
            middlewareMode: true,
            ws: false,
            watch: options?.watch === false ? null : { usePolling: true, interval: 25 },
        },
    });
    return server;
}

/**
 * Evaluate a transformed Slang module and read its actual exports.
 * @param dev The active Vite server.
 * @returns The exports of main.slang.
 */
async function shaderModule(dev: ViteDevServer): Promise<{ code: string; default: string; reflection: unknown }> {
    const transformed = await dev.transformRequest("/main.slang");
    if (transformed === null) {
        throw new Error("Vite did not transform main.slang");
    }
    const url = "data:text/javascript;base64," + Buffer.from(transformed.code).toString("base64");
    // Match the exact module shape returned by the browser-facing transform.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-return -- Execute the Vite transform; consumers assert the module exports.
    return import(/* @vite-ignore */ url);
}

test("generates declarations at startup and keeps standalone and runtime interfaces equivalent", async () => {
    const dev = await start({ watch: false, loader: { target: "WGSL" } });
    const declaration = join(root, "main.d.slang.ts");
    expect(readFileSync(declaration, "utf8")).toContain('readonly "threadGroupSize": readonly [8, 1, 1]');
    // With watching disabled, the first transform reuses the successful startup compilation.
    writeFileSync(join(root, "shared.h"), "#error Unexpected recompilation");
    const runtime = await shaderModule(dev);
    writeFileSync(join(root, "shared.h"), "#define Width 8");
    expect(runtime.default).toBe(runtime.code);
    expect(runtime.code).toContain("@workgroup_size(8, 1, 1)");
    expect(runtime.reflection).toMatchObject({
        parameters: [{ name: "output", binding: { index: 1, space: 2 } }],
        entryPoints: [{ name: "main", stage: "compute", threadGroupSize: [8, 1, 1] }],
    });
    const text = readFileSync(declaration, "utf8");
    expect(generateDeclaration(runtime.reflection)).toBe(text);
    unlinkSync(declaration);
    const cli = fileURLToPath(new URL("../../slang-typegen/src/cli.ts", import.meta.url));
    const standalone = spawnSync(process.execPath, [cli, "**/*.slang", "--target", "WGSL"], {
        cwd: root,
        encoding: "utf8",
    });
    if (standalone.error !== undefined) {
        throw standalone.error;
    }
    expect(standalone.stderr).toBe("");
    expect(standalone.status).toBe(0);
    expect(readFileSync(declaration, "utf8")).toBe(text);
});

test("supports disabling declaration generation without changing import semantics", async () => {
    const dev = await start({ loader: { typegen: false, target: "WGSL" } });
    const runtime = await shaderModule(dev);
    expect(runtime.code).toContain("@compute");
    expect(existsSync(join(root, "main.d.slang.ts"))).toBe(false);
});

test("refreshes dependent shader interfaces and runtime code after shared changes and renames", async () => {
    const dev = await start();
    const declaration = join(root, "main.d.slang.ts");
    await shaderModule(dev);
    writeFileSync(join(root, "shared.h"), "#define Width 16");
    await vi.waitFor(
        () => {
            expect(readFileSync(declaration, "utf8")).toContain('readonly "threadGroupSize": readonly [16, 1, 1]');
        },
        { timeout: 5000 },
    );
    expect((await shaderModule(dev)).code).toContain("@workgroup_size(16, 1, 1)");

    writeFileSync(join(root, "other.slang"), Source);
    await vi.waitFor(
        () => {
            expect(existsSync(join(root, "other.d.slang.ts"))).toBe(true);
        },
        { timeout: 5000 },
    );
    renameSync(join(root, "other.slang"), join(root, "renamed.slang"));
    await vi.waitFor(
        () => {
            expect(existsSync(join(root, "other.d.slang.ts"))).toBe(false);
            expect(existsSync(join(root, "renamed.d.slang.ts"))).toBe(true);
        },
        { timeout: 5000 },
    );

    unlinkSync(join(root, "shared.h"));
    await vi.waitFor(
        () => {
            expect(existsSync(declaration)).toBe(false);
            expect(existsSync(join(root, "renamed.d.slang.ts"))).toBe(false);
        },
        { timeout: 5000 },
    );
    await expect(dev.transformRequest("/main.slang")).rejects.toThrow("shared.h");
    writeFileSync(join(root, "shared.h"), "#define Width 2");
    await vi.waitFor(
        () => {
            expect(readFileSync(declaration, "utf8")).toContain('readonly "threadGroupSize": readonly [2, 1, 1]');
        },
        { timeout: 5000 },
    );
}, 20_000);

test("builds a browser module without the compiler and produces declarations for unimported shaders", async () => {
    writeFileSync(join(root, "unused.slang"), Source);
    writeFileSync(join(root, "index.js"), 'export { default, code, reflection } from "./main.slang";');
    await build({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [slang()],
        build: { lib: { entry: join(root, "index.js"), formats: ["es"], fileName: "bundle" } },
    });
    expect(existsSync(join(root, "unused.d.slang.ts"))).toBe(true);
    const files = readdirSync(join(root, "dist"));
    expect(files).toEqual(["bundle.mjs"]);
    const bundle = readFileSync(join(root, "dist", "bundle.mjs"), "utf8");
    expect(bundle).toContain("@workgroup_size(8, 1, 1)");
    expect(bundle).not.toContain("WebAssembly");
    expect(bundle).not.toContain("slang-wasm");
});

test("TypeScript rejects missing per-shader declarations without an ambient fallback", async () => {
    const entry = join(root, "consumer.ts");
    writeFileSync(
        entry,
        'import shader, { reflection, type BindingName } from "./main.slang";\n' +
            'const binding: BindingName = "output";\nexport { shader, reflection, binding };',
    );
    const config: ts.CompilerOptions = {
        allowArbitraryExtensions: true,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        noEmit: true,
        skipLibCheck: true,
        strict: true,
        types: [],
    };
    const diagnostics = (): ReadonlyArray<ts.Diagnostic> => ts.getPreEmitDiagnostics(ts.createProgram([entry], config));
    expect(diagnostics().map(({ code }) => code)).toContain(2307);
    await start();
    expect(diagnostics()).toEqual([]);
});

test("watch build picks up shared changes and new or deleted shader files", async () => {
    mkdirSync(join(root, "nested"));
    writeFileSync(join(root, "index.js"), 'export { default } from "./main.slang";');
    const watcher = await build({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [slang()],
        build: { lib: { entry: join(root, "index.js"), formats: ["es"], fileName: "index" }, watch: {} },
    });
    // eslint-disable-next-line cosmos/trust-domain-types -- Vite returns build outputs or a watcher; the watcher alone has an event API.
    if (!("on" in watcher)) {
        throw new Error("Vite did not start a build watcher");
    }
    try {
        const declaration = join(root, "main.d.slang.ts");
        await vi.waitFor(
            () => {
                expect(existsSync(declaration)).toBe(true);
            },
            { timeout: 5000 },
        );
        const bundle = join(root, "dist", "index.mjs");
        await vi.waitFor(
            () => {
                expect(readFileSync(bundle, "utf8")).toContain("@workgroup_size(8, 1, 1)");
            },
            { timeout: 5000 },
        );
        writeFileSync(join(root, "shared.h"), "#define Width 4");
        await vi.waitFor(
            () => {
                expect(readFileSync(declaration, "utf8")).toContain('readonly "threadGroupSize": readonly [4, 1, 1]');
                expect(readFileSync(bundle, "utf8")).toContain("@workgroup_size(4, 1, 1)");
            },
            { timeout: 5000 },
        );
        const other = join(root, "nested", "other.slang");
        writeFileSync(other, Source.replace("shared.h", "../shared.h"));
        await vi.waitFor(
            () => {
                expect(existsSync(join(root, "nested", "other.d.slang.ts"))).toBe(true);
            },
            { timeout: 5000 },
        );
        unlinkSync(other);
        await vi.waitFor(
            () => {
                expect(existsSync(join(root, "nested", "other.d.slang.ts"))).toBe(false);
            },
            { timeout: 5000 },
        );
    } finally {
        await watcher.close();
    }
}, 25_000);

test("preserves graphics shader imports with a cbuffer and multiple stages", async () => {
    writeFileSync(
        join(root, "main.slang"),
        `
        cbuffer Globals : register(b0, space0) { float gain; };
        [shader("vertex")] float4 vertexMain(uint i : SV_VertexID) : SV_Position {
            return float4(float(i), 0.0, 0.0, 1.0);
        }
        [shader("fragment")] float4 fragmentMain() : SV_Target {
            return float4(gain, gain, gain, 1.0);
        }
    `,
    );
    const dev = await start();
    const runtime = await shaderModule(dev);
    expect(runtime.code).toContain("@vertex");
    expect(runtime.code).toContain("@fragment");
    expect(runtime.reflection).toMatchObject({
        parameters: [{ name: "Globals", type: { kind: "constantBuffer" } }],
        entryPoints: [
            { name: "vertexMain", stage: "vertex" },
            { name: "fragmentMain", stage: "fragment" },
        ],
    });
    expect(readFileSync(join(root, "main.d.slang.ts"), "utf8")).toBe(generateDeclaration(runtime.reflection));
});

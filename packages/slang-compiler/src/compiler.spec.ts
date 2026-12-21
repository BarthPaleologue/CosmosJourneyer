import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, expect, test } from "vitest";

import { createSlangCompiler } from "./index.ts";
import type { SlangCompiler } from "./index.ts";

let compiler: SlangCompiler;
beforeAll(async () => {
    compiler = await createSlangCompiler();
});
afterAll(() => {
    compiler.dispose();
});

test.each([
    { name: "buildTerrainChunk", groups: [8, 8, 1], resource: "positions", access: "readWrite" },
    { name: "computeTerrainHeights", groups: [64, 1, 1], resource: "coordinates", access: undefined },
])("reflects $name before and after WGSL emission", ({ name, groups, resource, access }) => {
    const path = fileURLToPath(new URL(`../../game/src/shaders/compute/terrain/${name}.slang`, import.meta.url));
    const options = { path, source: readFileSync(path, "utf8"), target: "WGSL" } as const;
    const linked = compiler.compile({ ...options, mode: "link" });
    const emitted = compiler.compile(options);
    expect(compiler.version).toBe("2026.19");
    expect(linked.kind).toBe("shader");
    if (linked.kind !== "shader" || emitted.kind !== "shader") {
        throw new Error(JSON.stringify({ linked, emitted }));
    }
    expect(linked.code).toBeUndefined();
    expect(emitted.code).toContain("@compute");
    expect(linked.reflection).toEqual(emitted.reflection);
    expect(emitted.dependencies).toEqual([join(path, "../proceduralTerrain.slang")]);
    expect(linked.reflection.parameters).toHaveLength(3);
    const first = linked.reflection.parameters[0];
    expect(first).toMatchObject({
        name: resource,
        binding: { kind: "descriptorTableSlot", index: 0 },
        type: { kind: "resource", baseShape: "structuredBuffer" },
    });
    if (access !== undefined) {
        expect(first).toMatchObject({ type: { access } });
    }
    expect(linked.reflection.entryPoints).toMatchObject([{ name: "main", stage: "compute", threadGroupSize: groups }]);
});

test("links two entry points and refreshes imports and nested includes across compilations", () => {
    const root = mkdtempSync(join(tmpdir(), "slang-compiler-"));
    try {
        const path = join(root, "shader.slang");
        const shared = join(root, "shared.slang");
        const header = join(root, "sizes.h");
        writeFileSync(shared, 'module shared;\n#include "sizes.h"\npublic static const uint Size = SHARED_SIZE;');
        writeFileSync(header, "#define SHARED_SIZE 8");
        const source = `import shared;
            [shader("compute")][numthreads(Size, 1, 1)] void first() {}
            [shader("compute")][numthreads(1, 4, 1)] void second() {}`;
        const input = { path, source, target: "WGSL" } as const;
        const before = compiler.compile(input);
        expect(before.dependencies).toContain(shared);
        expect(before.dependencies).toContain(header);
        expect(before).toMatchObject({
            kind: "shader",
            reflection: {
                entryPoints: [
                    { name: "first", stage: "compute", threadGroupSize: [8, 1, 1] },
                    { name: "second", stage: "compute", threadGroupSize: [1, 4, 1] },
                ],
            },
        });
        writeFileSync(header, "#define SHARED_SIZE 16");
        expect(compiler.compile(input)).toMatchObject({
            kind: "shader",
            reflection: { entryPoints: [{ name: "first", threadGroupSize: [16, 1, 1] }, { name: "second" }] },
        });
    } finally {
        rmSync(root, { force: true, recursive: true });
    }
});

test("reports source diagnostics, discovers libraries and rejects use after disposal", async () => {
    const instance = await createSlangCompiler();
    const input = { path: "shader.slang", target: "WGSL" } as const;
    try {
        const failure = instance.compile({ ...input, source: '#include "absent.h"' });
        if (failure.kind !== "error") {
            throw new Error("The nonexistent include did not fail compilation");
        }
        expect(failure.diagnostics[0]?.phase).toBe("load");
        expect(failure.diagnostics[0]?.message).toContain("absent.h");
        expect(instance.compile({ ...input, source: "float square(float x) { return x * x; }" })).toEqual({
            kind: "library",
            dependencies: [],
        });
    } finally {
        instance.dispose();
    }
    instance.dispose();
    expect(() => instance.compile({ ...input, source: "" })).toThrow("disposed");
});

test("reflects concrete scalar representations and padded structure layout after linking", () => {
    const source = `
        struct Params { uint count; float3 center; float scale; };
        [vk::binding(1, 2)] StructuredBuffer<Params> params;
        [vk::binding(2, 2)] RWStructuredBuffer<float> output;
        [shader("compute")][numthreads(2, 3, 4)]
        void main(uint3 id : SV_DispatchThreadID) { output[id.x] = params[id.x].scale; }`;
    const input = { source, path: "layout.slang", target: "WGSL" } as const;
    const linked = compiler.compile({ ...input, mode: "link" });
    const emitted = compiler.compile(input);
    expect(linked).toMatchObject({
        kind: "shader",
        reflection: {
            parameters: [
                {
                    name: "params",
                    binding: { space: 2, index: 1 },
                    type: {
                        resultType: {
                            sizes: [{ kind: "uniform", value: 32, alignment: 16 }],
                            fields: [
                                { name: "count", type: { scalarType: "uint32" }, binding: { offset: 0, size: 4 } },
                                { name: "center", binding: { offset: 16, size: 12, elementStride: 4 } },
                                { name: "scale", binding: { offset: 28, size: 4 } },
                            ],
                        },
                    },
                },
                { name: "output" },
            ],
        },
    });
    if (linked.kind !== "shader" || emitted.kind !== "shader") {
        throw new Error(JSON.stringify({ linked, emitted }));
    }
    expect(linked.reflection).toEqual(emitted.reflection);
});

import { spawnSync } from "node:child_process";
import type { SpawnSyncReturns } from "node:child_process";
import {
    existsSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    statSync,
    unlinkSync,
    utimesSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, expect, test } from "vitest";

import { generateDeclaration } from "./index.ts";

let root: string;

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "slang-typegen-"));
});
afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

const Source = `
    struct Params { uint count; float2 center; };
    [vk::binding(7, 2)] StructuredBuffer<Params> config;
    [vk::binding(8, 2)] RWStructuredBuffer<float> output;
    [shader("compute")][numthreads(2, 3, 4)]
    void accumulate(uint3 id : SV_DispatchThreadID) { output[id.x] = float(config[id.x].count); }
`;

/**
 * Invoke the standalone package binary with the fixture as its workspace.
 * @param args CLI arguments after the executable.
 * @returns The child process status and output.
 */
function runCli(...args: Array<string>): SpawnSyncReturns<string> {
    const run = spawnSync(process.execPath, [fileURLToPath(new URL("./cli.ts", import.meta.url)), ...args], {
        cwd: root,
        encoding: "utf8",
    });
    if (run.error !== undefined) {
        throw run.error;
    }
    return run;
}

test("CLI checks deterministically, preserves identical files and removes only owned stale declarations", () => {
    const shader = join(root, "shader.slang");
    const declaration = join(root, "shader.d.slang.ts");
    const handwritten = join(root, "manual.d.slang.ts");
    const args = ["**/*.slang", "--target", "WGSL"];
    writeFileSync(shader, Source);
    writeFileSync(handwritten, "export type Manual = string;\n");

    const missing = runCli(...args, "--check");
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("out of date");
    expect(existsSync(declaration)).toBe(false);
    expect(runCli(...args)).toMatchObject({ status: 0 });
    const first = readFileSync(declaration, "utf8");
    expect(first).toContain('readonly "name": "config"');
    expect(first).toContain('readonly "stage": "compute"');
    expect(first).toContain('readonly "threadGroupSize": readonly [2, 3, 4]');
    expect(first).toContain('readonly "scalarType": "uint32"');
    expect(first).toContain('readonly "index": 7');
    expect(first).toContain('readonly "space": 2');

    utimesSync(declaration, 1, 1);
    writeFileSync(shader, Source.replace("float(config[id.x].count)", "2.0 * float(config[id.x].count)"));
    expect(runCli(...args)).toMatchObject({ status: 0 });
    expect(statSync(declaration).mtimeMs).toBe(1000);
    expect(runCli(...args, "--check")).toMatchObject({ status: 0 });

    unlinkSync(shader);
    expect(runCli(...args, "--check")).toMatchObject({ status: 1 });
    expect(readFileSync(declaration, "utf8")).toBe(first);
    expect(runCli(...args)).toMatchObject({ status: 0 });
    expect(existsSync(declaration)).toBe(false);
    expect(readFileSync(handwritten, "utf8")).toBe("export type Manual = string;\n");
    expect(existsSync(join(root, "shader.wgsl"))).toBe(false);
}, 20_000);

test("rejects unsupported resources and invalid workgroup reflection", () => {
    const entryPoints = [{ name: "main", stage: "compute", threadGroupSize: [1, 1, 1], scope: { kind: "none" } }];
    const reflection = { version: "1.1", globalScope: { kind: "none" }, entryPoints };
    expect(() =>
        generateDeclaration({
            ...reflection,
            parameters: [
                {
                    name: "bindings",
                    type: { kind: "parameterBlock" },
                    binding: { kind: "descriptorTableSlot", index: 0 },
                },
            ],
        }),
    ).toThrow("parameters");
    expect(() =>
        generateDeclaration({
            ...reflection,
            parameters: [],
            entryPoints: [{ ...entryPoints[0], threadGroupSize: [0, 1, 1] }],
        }),
    ).toThrow("threadGroupSize");
});

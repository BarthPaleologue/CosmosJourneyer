import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createSlangCompiler } from "slang-compiler";
import type { SlangCompiler, SlangTarget } from "slang-compiler";

import { discoverFiles } from "./files.ts";
import { declarationPath, updateDeclaration } from "./output.ts";
import type { DeclarationStatus } from "./output.ts";

export { generateDeclaration } from "./declaration.ts";
export { isDiscoveryPath } from "./files.ts";
export { updateDeclaration } from "./output.ts";
export type { DeclarationStatus } from "./output.ts";

export type GenerationOptions = {
    cwd: string;
    patterns?: ReadonlyArray<string>;
    files?: ReadonlyArray<string>;
    target: SlangTarget;
    check?: boolean;
    include?: (path: string) => boolean;
    compile?: SlangCompiler["compile"];
};

export type GenerationReport = {
    declarations: Array<{ path: string; status: DeclarationStatus }>;
    errors: Array<{ path: string; message: string }>;
    dependencies: Set<string>;
};

/**
 * Synchronize declarations for the selected shaders.
 * @param options File scope, compiler options and whether to check without writing.
 * @returns Declaration statuses, diagnostics and the dependencies visited by Slang.
 */
export async function generateDeclarations(options: Readonly<GenerationOptions>): Promise<GenerationReport> {
    const { shaders, declarations } = discoverFiles(options.cwd, options.patterns ?? []);
    for (const file of options.files ?? []) {
        shaders.add(resolve(options.cwd, file));
    }
    const report: GenerationReport = { declarations: [], errors: [], dependencies: new Set() };
    const inputs = [...new Set([...shaders, ...declarations])].filter((path) => options.include?.(path) !== false);
    const compiler =
        options.compile === undefined && inputs.some((path) => shaders.has(path))
            ? await createSlangCompiler()
            : undefined;
    const compile = options.compile ?? compiler?.compile;
    try {
        for (const path of inputs.sort()) {
            try {
                const reflection =
                    shaders.has(path) && compile !== undefined ? reflectShader(path, compile) : undefined;
                const status = updateDeclaration(path, reflection, { check: options.check === true });
                report.declarations.push({ path: declarationPath(path), status });
            } catch (error) {
                report.errors.push({ path, message: error instanceof Error ? error.message : String(error) });
            }
        }
        return report;
    } finally {
        compiler?.dispose();
    }

    /**
     * Compile one selected source, collecting its dependencies even when compilation fails.
     * @param path The shader file.
     * @param compileShader The selected compiler implementation.
     * @returns Reflection for an executable shader, or undefined for a library.
     */
    function reflectShader(path: string, compileShader: SlangCompiler["compile"]): unknown {
        try {
            const source = readFileSync(path, "utf8");
            const result = compileShader({ path, source, target: options.target });
            for (const dependency of result.dependencies) {
                report.dependencies.add(dependency);
            }
            if (result.kind === "error") {
                throw new Error(result.diagnostics.map(({ phase, message }) => `${phase}: ${message}`).join("\n"));
            }
            return result.kind === "shader" ? result.reflection : undefined;
        } catch (error) {
            if (options.check !== true) {
                try {
                    updateDeclaration(path, undefined);
                } catch (cleanupError) {
                    report.errors.push({ path, message: `Could not invalidate declaration: ${String(cleanupError)}` });
                }
            }
            throw error;
        }
    }
}

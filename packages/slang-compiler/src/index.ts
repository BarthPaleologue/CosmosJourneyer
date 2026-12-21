// Compiler flow adapted from vite-slang 0.7.0. See ../LICENSE.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { z } from "zod";

import createModule from "../vendor/slang-2026.19/slang-wasm.js";
import type { MainModule } from "../vendor/slang-2026.19/slang-wasm.js";
import { MountPoint, mountInputs, virtualPath } from "./fileSystem.ts";

export type SlangTarget = "WGSL";

export type CompileOptions = {
    source: string;
    path: string;
    target: SlangTarget;
    /** With "link", inspect the target layout without asking Slang to emit code. */
    mode?: "link" | "emit";
};

const ReflectionRecord = z.record(z.string(), z.json());
const ReflectionSchema = z
    .object({
        version: z.string(),
        parameters: z.array(ReflectionRecord),
        entryPoints: z.array(z.object({ name: z.string(), stage: z.string() }).catchall(z.json())),
    })
    .catchall(z.json());
export type SlangReflection = z.infer<typeof ReflectionSchema>;

export type Compilation =
    | { kind: "shader"; code: string | undefined; reflection: SlangReflection; dependencies: ReadonlyArray<string> }
    | { kind: "library"; dependencies: ReadonlyArray<string> }
    | { kind: "error"; diagnostics: ReadonlyArray<SlangDiagnostic>; dependencies: ReadonlyArray<string> };

export type SlangDiagnostic = {
    path: string;
    phase: "session" | "load" | "link" | "emit" | "reflect";
    message: string;
};

export type SlangCompiler = {
    version: string;
    compile: (options: Readonly<CompileOptions>) => Compilation;
    dispose(): void;
};

/**
 * Owns one WASM instance. Each synchronous compilation owns a fresh session and filesystem mount.
 * @returns The compiler to reuse and dispose.
 */
export async function createSlangCompiler(): Promise<SlangCompiler> {
    const wasmBinary = await readFile(new URL("../vendor/slang-2026.19/slang-wasm.wasm", import.meta.url));
    const slang = await createModule({ wasmBinary });
    const globalSession = slang.createGlobalSession();
    if (globalSession === null) {
        throw new Error("Could not initialize Slang: " + slang.getLastError().message);
    }
    const { FS: fs } = slang;
    fs.mkdir(MountPoint);
    let disposed = false;

    return {
        version: slang.getVersionString(),
        compile(options): Compilation {
            if (disposed) {
                throw new Error("The Slang compiler has been disposed");
            }

            const path = resolve(options.path);
            const dependencies = new Set<string>();
            let phase: SlangDiagnostic["phase"] = "session";
            try {
                const target = slang.getCompileTargets().find(({ name }) => name === "WGSL");
                if (target?.name !== options.target) {
                    throw new Error(`Unsupported Slang target: ${options.target}`);
                }
                using handles = new DisposableStack();
                const session = ownHandle(globalSession.createSession(target.value), slang, handles);

                phase = "load";
                const input = virtualPath(path);
                handles.defer(mountInputs(fs, input, options.source, dependencies));
                const module = ownHandle(
                    session.loadModuleFromSource(options.source, "__slang_input", input),
                    slang,
                    handles,
                );
                const count = module.getDefinedEntryPointCount();
                if (count === 0) {
                    return { kind: "library", dependencies: [...dependencies] };
                }

                phase = "link";
                const entryPoints = Array.from({ length: count }, (_, index) =>
                    ownHandle(module.getDefinedEntryPoint(index), slang, handles),
                );
                const composite = ownHandle(
                    session.createCompositeComponentType([module, ...entryPoints]),
                    slang,
                    handles,
                );
                const program = ownHandle(composite.link(), slang, handles);

                phase = "emit";
                const code = options.mode === "link" ? undefined : program.getTargetCode(0);
                if (code === "") {
                    throw new Error(slang.getLastError().message || "Slang emitted empty target code");
                }

                phase = "reflect";
                // getLayout returns a borrowed pointer to the program's layout.
                const layout = requireHandle(program.getLayout(0), slang);
                const reflection = ReflectionSchema.parse(layout.toJsonObject());
                return { kind: "shader", code, reflection, dependencies: [...dependencies] };
            } catch (error) {
                const message = (error instanceof Error ? error.message : String(error)).replaceAll(
                    MountPoint + (process.platform === "win32" ? "/" : ""),
                    "",
                );
                return { kind: "error", diagnostics: [{ path, phase, message }], dependencies: [...dependencies] };
            }
        },
        dispose(): void {
            if (!disposed) {
                disposed = true;
                globalSession.delete();
            }
        },
    };
}

/**
 * Register an owned Embind handle for release before its dependencies.
 * @param handle The result of creating a session or component.
 * @param slang The WASM instance reporting allocation failures.
 * @param stack The compilation's disposal stack.
 * @returns The owned handle.
 */
function ownHandle<T extends { delete(): void }>(handle: T | null, slang: MainModule, stack: DisposableStack): T {
    return stack.adopt(requireHandle(handle, slang), (owned) => {
        owned.delete();
    });
}

/**
 * Read the native diagnostic when a binding call returns null.
 * @param handle A WASM binding result.
 * @param slang The WASM instance that made the call.
 * @returns The non-null result.
 */
function requireHandle<T>(handle: T | null, slang: MainModule): T {
    if (handle === null) {
        throw new Error(slang.getLastError().message || "Slang returned no result");
    }
    return handle;
}

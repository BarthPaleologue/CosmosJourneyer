// Projection of the Slang 2026.19 Emscripten interface.d.ts used by this package.
// Slang is licensed under Apache-2.0 WITH LLVM-exception. See LICENSE beside this file.
type OwnedHandle = { delete(): void };

type Component = OwnedHandle & {
    link(): Component | null;
    getTargetCode(index: number): string;
    getLayout(index: number): { toJsonObject(): unknown } | null;
};
type Module = Component & {
    getDefinedEntryPointCount(): number;
    getDefinedEntryPoint(index: number): Component | null;
};
export type Session = OwnedHandle & {
    loadModuleFromSource(source: string, name: string, path: string): Module | null;
    createCompositeComponentType(components: ReadonlyArray<Component>): Component | null;
};
export type GlobalSession = OwnedHandle & { createSession(target: number): Session | null };

type FileSystem = {
    lookupPath(this: void, path: string, options?: { parent?: boolean }): unknown;
    mkdir(path: string): void;
    mkdirTree(path: string): void;
    writeFile(path: string, data: Uint8Array | string): void;
    mount(type: object, options: object, path: string): void;
    unmount(path: string): void;
    filesystems: { MEMFS: object };
};

export type MainModule = {
    FS: FileSystem;
    createGlobalSession(): GlobalSession | null;
    getVersionString(): string;
    getCompileTargets(): ReadonlyArray<{ name: string; value: number }>;
    getLastError(): { type: string; result: number; message: string };
};

export default function createModule(options: { wasmBinary: Uint8Array }): Promise<MainModule>;

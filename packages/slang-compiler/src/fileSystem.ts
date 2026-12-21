import { readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";

import { z } from "zod";

import type { MainModule } from "../vendor/slang-2026.19/slang-wasm.js";

export const MountPoint = "/slang-input";

/**
 * Represent a host file under the virtual mount.
 * @param path A host shader path.
 * @returns An absolute MEMFS path.
 */
export function virtualPath(path: string): string {
    return MountPoint + "/" + resolve(path).split(sep).join("/").replace(/^\//, "");
}

/**
 * Let Slang's own preprocessor and module loader resolve paths, materializing host files
 * only when the WASM filesystem looks them up. Each compile gets a fresh MEMFS mount.
 * @param fs The compiler instance's MEMFS adapter.
 * @param path Virtual path of the entry shader.
 * @param source Source text supplied by the caller.
 * @param dependencies Collector for host file candidates accessed by Slang.
 * @returns An operation that restores the lookup function and releases the mount.
 */
export function mountInputs(fs: MainModule["FS"], path: string, source: string, dependencies: Set<string>): () => void {
    const lookup = fs.lookupPath;
    const attempted = new Set([path]);
    fs.mount(fs.filesystems.MEMFS, {}, MountPoint);

    try {
        fs.mkdirTree(dirname(path));
        fs.writeFile(path, source);
        fs.lookupPath = (requested, options) => {
            if (requested.startsWith(MountPoint + "/") && options?.parent !== true && !attempted.has(requested)) {
                attempted.add(requested);
                const suffix = requested.slice(MountPoint.length);
                const hostPath = process.platform === "win32" ? suffix.slice(1) : suffix;
                if (isAbsolute(hostPath) && !requested.endsWith(".slang-module")) {
                    loadFile(requested, hostPath);
                }
            }
            return lookup(requested, options);
        };
        return unmount;
    } catch (error) {
        unmount();
        throw error;
    }

    /**
     * Copy one compiler-selected source file into MEMFS.
     * @param requested The virtual path requested by Slang.
     * @param hostPath The corresponding host filesystem path.
     */
    function loadFile(requested: string, hostPath: string): void {
        try {
            if (statSync(hostPath, { throwIfNoEntry: false })?.isDirectory() === true) {
                return;
            }
            dependencies.add(resolve(hostPath));
            const contents = readFileSync(hostPath);
            fs.mkdirTree(dirname(requested));
            fs.writeFile(requested, contents);
        } catch (error) {
            // Let Slang report missing candidates at the include or import site.
            const missing = z.object({ code: z.enum(["ENOENT", "ENOTDIR", "EISDIR"]) }).safeParse(error);
            if (!missing.success) {
                throw error;
            }
        }
    }

    /** Restore the original filesystem after this compilation. */
    function unmount(): void {
        fs.lookupPath = lookup;
        fs.unmount(MountPoint);
    }
}

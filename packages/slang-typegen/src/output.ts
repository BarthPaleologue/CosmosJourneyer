import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";

import { generateDeclaration, GeneratedHeader } from "./declaration.ts";

export type DeclarationStatus = "written" | "unchanged" | "removed" | "stale";

/**
 * Synchronize a single declaration from existing compiler reflection.
 * @param shader The path of the .slang file.
 * @param reflection Compiler reflection, or undefined when the shader was deleted or became a library.
 * @param options Whether to check for drift without changing files.
 * @returns The outcome of comparing the sidecar with the supplied interface.
 */
export function updateDeclaration(
    shader: string,
    reflection: unknown,
    options?: Readonly<{ check: boolean }>,
): DeclarationStatus {
    const path = declarationPath(shader);
    const check = options?.check === true;
    let desired: string | null;
    try {
        desired = reflection === undefined ? null : generateDeclaration(reflection);
    } catch (error) {
        try {
            synchronize(path, null, check);
        } catch (cleanupError) {
            throw new AggregateError(
                [error, cleanupError],
                `${String(error)}\nCould not invalidate declaration: ${String(cleanupError)}`,
                { cause: cleanupError },
            );
        }
        throw error;
    }
    return synchronize(path, desired, check);
}

/**
 * Apply TypeScript's arbitrary-extension declaration naming convention.
 * @param shader A .slang file path.
 * @returns The adjacent declaration path.
 */
export function declarationPath(shader: string): string {
    if (!shader.endsWith(".slang")) {
        throw new Error(`Expected a .slang shader path, received ${shader}`);
    }
    return shader.replace(/\.slang$/, ".d.slang.ts");
}

/**
 * Apply a declaration update under a per-file lock.
 * @param path The sidecar path.
 * @param desired The intended contents, or an absent declaration.
 * @param check Whether to report drift without writing.
 * @returns The observed result of checking or updating the declaration.
 */
function synchronize(path: string, desired: string | null, check: boolean): DeclarationStatus {
    const initial = compareDeclaration(path, desired);
    if (initial === "unchanged" || check) {
        return initial;
    }

    // Writers share a lock across Vite and CLI processes. Readers see a complete file across renames.
    const lock = resolve(dirname(path), `.${basename(path)}.lock`);
    mkdirSync(lock);
    try {
        if (compareDeclaration(path, desired) === "unchanged") {
            return "unchanged";
        }
        if (desired === null) {
            unlinkSync(path);
            return "removed";
        }
        const temporary = resolve(lock, "declaration");
        writeFileSync(temporary, desired, { flag: "wx" });
        renameSync(temporary, path);
        return "written";
    } finally {
        rmSync(lock, { recursive: true, force: true });
    }
}

/**
 * Compare against a desired interface while protecting files created by other authors.
 * @param path The sidecar path.
 * @param desired The intended contents, or an absent declaration.
 * @returns Whether synchronization needs a write or removal.
 */
function compareDeclaration(path: string, desired: string | null): "unchanged" | "stale" {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat === undefined) {
        return desired === null ? "unchanged" : "stale";
    }
    const current = stat.isFile() ? readFileSync(path, "utf8") : undefined;
    if (current?.startsWith(GeneratedHeader + "\n") !== true) {
        if (desired !== null) {
            throw new Error(`Declaration path already exists and is not owned by slang-typegen: ${path}`);
        }
        return "unchanged";
    }
    return current === desired ? "unchanged" : "stale";
}

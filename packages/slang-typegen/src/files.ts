import { globSync, statSync } from "node:fs";
import { dirname, isAbsolute, matchesGlob, relative, resolve } from "node:path";

const IgnoredDirectories = ["node_modules", ".git", ".next", "dist", "coverage", "out", "doc", "target"];
const GlobToken = /[*?[\]{}()]/;
const Exclusions = IgnoredDirectories.map((name) => `**/${name}`);

/**
 * Check whether a path is eligible for automatic shader discovery.
 * @param path A path relative to the discovery root.
 * @returns Whether its directories are eligible.
 */
export function isDiscoveryPath(path: string): boolean {
    return !path.split(/[/\\]/).some((part) => IgnoredDirectories.includes(part));
}

/**
 * Find the fixed directory prefix of a shader glob or file path.
 * @param pattern The caller's glob or filename.
 * @param cwd The directory the pattern is relative to.
 * @returns The absolute directory from which to scan.
 */
export function scanRoot(pattern: string, cwd: string): string {
    const absolute = resolve(cwd, pattern);
    const firstGlob = absolute.search(GlobToken);
    return dirname(firstGlob === -1 ? absolute : absolute.slice(0, firstGlob) + "_");
}

/**
 * Expand patterns and find sidecar candidates in the same scope.
 * @param cwd The directory the patterns are relative to.
 * @param patterns The globs and filenames supplied by the caller.
 * @returns Source and sidecar candidates keyed by shader path.
 */
export function discoverFiles(
    cwd: string,
    patterns: ReadonlyArray<string>,
): { shaders: Set<string>; declarations: Set<string> } {
    const shaders = new Set<string>();
    const declarations = new Set<string>();
    for (const pattern of patterns) {
        const absolute = resolve(cwd, pattern);
        const asFile = absolute.endsWith(".slang") && statSync(absolute, { throwIfNoEntry: false })?.isFile() === true;
        if (asFile || !GlobToken.test(absolute)) {
            shaders.add(absolute);
            continue;
        }

        // Relative patterns let Node prune excluded directories from the starting point.
        const root = scanRoot(pattern, cwd);
        for (const file of globSync(isAbsolute(pattern) ? absolute : pattern, { cwd, exclude: Exclusions })) {
            const path = resolve(cwd, file);
            if (
                path.endsWith(".slang") &&
                isDiscoveryPath(relative(root, path)) &&
                statSync(path, { throwIfNoEntry: false })?.isFile() === true
            ) {
                shaders.add(path);
            }
        }
        for (const file of globSync("**/*.d.slang.ts", { cwd: root, exclude: Exclusions })) {
            const shader = resolve(root, file).replace(/\.d\.slang\.ts$/, ".slang");
            if (isDiscoveryPath(relative(root, shader)) && matchesGlob(shader, absolute)) {
                declarations.add(shader);
            }
        }
    }
    return { shaders, declarations };
}

// Vite integration adapted from vite-slang 0.7.0. See ../LICENSE.
import { existsSync, statSync } from "node:fs";
import { dirname, relative } from "node:path";

import { createSlangCompiler } from "slang-compiler";
import type { Compilation, SlangCompiler, SlangTarget } from "slang-compiler";
import { generateDeclarations, isDiscoveryPath, updateDeclaration } from "slang-typegen";
import type { GenerationReport } from "slang-typegen";
import { normalizePath } from "vite";
import type { Plugin, ResolvedConfig, ViteDevServer } from "vite";

type FilterPattern = string | RegExp;
type FilterList = FilterPattern | Array<FilterPattern>;
type Filter = FilterList | { include?: FilterList; exclude?: FilterList };

export type SlangLoaderOptions = {
    target: SlangTarget;
    filter: Filter;
    typegen: boolean;
};

type CachedCompilation = { source: string; result: Compilation };

/**
 * Integrate Slang compilation and declaration generation with Vite.
 * @param options Target, shader filter and whether to generate declarations.
 * @returns A Vite 8 plugin.
 */
export default function slang(options?: Readonly<Partial<SlangLoaderOptions>>): Plugin {
    const target = options?.target ?? "WGSL";
    const filter = options?.filter ?? /\.slang$/;
    const typegen = options?.typegen ?? true;
    const cache = new Map<string, CachedCompilation>();
    let compiler: Promise<SlangCompiler> | undefined;
    let config: ResolvedConfig;
    let devServer: ViteDevServer | undefined;
    const watchedDirectories = new Set<string>();

    /**
     * Match Slang modules against the configured Vite filter.
     * @param path A Vite file ID.
     * @returns Whether the loader handles the module.
     */
    function accepts(path: string): boolean {
        return path.endsWith(".slang") && matchesFilter(path, filter);
    }

    /**
     * Share initialization among Vite hooks and allow retries after initialization fails.
     * @returns The loader's compiler instance.
     */
    async function getCompiler(): Promise<SlangCompiler> {
        compiler ??= createSlangCompiler().catch((error: unknown) => {
            compiler = undefined;
            throw error;
        });
        return compiler;
    }

    /**
     * Reuse the emitted program and reflection across discovery and Vite transforms.
     * @param instance The compiler initialized by this plugin.
     * @returns A compiler operation backed by the loader's invalidation cache.
     */
    function compileWith(instance: SlangCompiler): SlangCompiler["compile"] {
        return (input) => {
            const path = normalizePath(input.path);
            const cached = cache.get(path);
            if (cached?.source === input.source) {
                return cached.result;
            }
            const result = instance.compile(input);
            cache.set(path, { source: input.source, result });
            return result;
        };
    }

    /**
     * Find the shader paths whose cached compilation depends on a Vite file event.
     * @param file The changed file's normalized path.
     * @returns Entry or library source paths that must be reconsidered.
     */
    function affectedShaders(file: string): Set<string> {
        const paths = new Set<string>();
        if (accepts(file) && isDiscoveryPath(relative(config.root, file))) {
            paths.add(file);
        }
        for (const [path, { result }] of cache) {
            if (path === file || result.dependencies.some((dependency) => normalizePath(dependency) === file)) {
                paths.add(path);
            }
        }
        return paths;
    }

    /**
     * Synchronize declarations for the project or a specific set of changed files.
     * @param files File paths for a scoped pass, or null to discover project shaders.
     * @returns The result of generating the selected interfaces.
     */
    async function generate(files: ReadonlyArray<string> | null): Promise<GenerationReport> {
        const instance = await getCompiler();
        return generateDeclarations({
            cwd: config.root,
            ...(files === null ? { patterns: ["**/*.slang"] } : { files }),
            target,
            include: (path) => accepts(normalizePath(path)),
            compile: compileWith(instance),
        });
    }

    /**
     * Extend the Vite watcher for dependencies outside its project root.
     * @param server The dev server that owns the watcher.
     * @param dependencies The filesystem paths Slang attempted in a compilation pass.
     */
    function watchExternalDependencies(server: ViteDevServer, dependencies: Iterable<string>): void {
        for (const dependency of dependencies) {
            const directory = normalizePath(dirname(dependency));
            if (directory === config.root || directory.startsWith(config.root + "/")) {
                continue;
            }
            if (!watchedDirectories.has(directory) && existsSync(directory)) {
                watchedDirectories.add(directory);
                server.watcher.add(directory);
            }
        }
    }

    /** Release the WASM instance when Vite closes its build or watcher. */
    async function dispose(): Promise<void> {
        const pending = compiler;
        compiler = undefined;
        cache.clear();
        (await pending)?.dispose();
    }

    return {
        name: "slang-vite-loader",
        enforce: "pre",
        configResolved(resolved): void {
            config = resolved;
        },

        async configureServer(server): Promise<void> {
            devServer = server;
            if (typegen) {
                const report = await generate(null);
                watchExternalDependencies(server, report.dependencies);
                reportDevErrors(server, report);
            }
        },

        async buildStart(): Promise<void> {
            if (config.command !== "build" || !typegen) {
                return;
            }
            const report = await generate(null);
            if (this.meta.watchMode) {
                this.addWatchFile(config.root);
                for (const path of cache.keys()) {
                    this.addWatchFile(path);
                    this.addWatchFile(dirname(path));
                }
                for (const path of report.dependencies) {
                    if (existsSync(path)) {
                        this.addWatchFile(path);
                    }
                }
            }
            if (report.errors.length > 0) {
                this.error(formatErrors(report));
            }
        },

        async transform(source, id): Promise<{ code: string; map: { mappings: string } } | undefined> {
            if (!accepts(id)) {
                return undefined;
            }
            const instance = await getCompiler();
            const result = compileWith(instance)({ path: id, source, target });
            if (devServer === undefined) {
                for (const dependency of result.dependencies) {
                    if (existsSync(dependency)) {
                        this.addWatchFile(dependency);
                    }
                }
            } else {
                watchExternalDependencies(devServer, result.dependencies);
            }

            try {
                if (typegen) {
                    updateDeclaration(id, result.kind === "shader" ? result.reflection : undefined);
                }
            } catch (error) {
                this.error(`Could not generate Slang declaration: ${String(error)}`);
            }
            if (result.kind === "error") {
                this.error(result.diagnostics.map(({ phase, message }) => `${phase}: ${message}`).join("\n"));
            }
            if (result.kind === "library" || result.code === undefined) {
                this.error("An imported Slang shader must define an entry point with a [shader(...)] attribute.");
            }
            return {
                map: { mappings: "" },
                code: `export const code = ${JSON.stringify(result.code)};\nexport const reflection = JSON.parse(${JSON.stringify(JSON.stringify(result.reflection))});\nexport default code;\n`,
            };
        },

        async watchChange(id): Promise<void> {
            if (devServer !== undefined && this.environment.name !== "client") {
                return;
            }
            const paths = affectedShaders(normalizePath(id));
            if (paths.size === 0) {
                return;
            }
            for (const path of paths) {
                cache.delete(path);
                if (devServer !== undefined) {
                    for (const environment of Object.values(devServer.environments)) {
                        environment.moduleGraph.onFileChange(path);
                    }
                }
            }
            if (devServer === undefined || !typegen) {
                return;
            }

            const existing = [];
            for (const path of paths) {
                if (statSync(path, { throwIfNoEntry: false })?.isFile() === true) {
                    existing.push(path);
                } else {
                    updateDeclaration(path, undefined);
                }
            }
            if (existing.length > 0) {
                const report = await generate(existing);
                watchExternalDependencies(devServer, report.dependencies);
                reportDevErrors(devServer, report);
            }
        },

        hotUpdate({ file, modules }): typeof modules | undefined {
            const paths = affectedShaders(file);
            if (paths.size === 0) {
                return undefined;
            }
            const graph = this.environment.moduleGraph;
            return [
                ...new Set([...modules, ...[...paths].flatMap((path) => [...(graph.getModulesByFile(path) ?? [])])]),
            ];
        },

        async closeBundle(): Promise<void> {
            if ((devServer !== undefined && this.environment.name === "client") || !this.meta.watchMode) {
                await dispose();
            }
        },

        async closeWatcher(): Promise<void> {
            await dispose();
        },
    };
}

/**
 * Evaluate the vite-slang filter shapes independently of the Vite transform hook.
 * @param id A normalized Vite file ID.
 * @param filter An exact path, regular expression, list or include/exclude pair.
 * @returns Whether the ID passes the filter.
 */
function matchesFilter(id: string, filter: Filter): boolean {
    if (typeof filter === "string") {
        return id === filter;
    }
    if (filter instanceof RegExp) {
        return new RegExp(filter).test(id);
    }
    if (Array.isArray(filter)) {
        return filter.some((pattern) => matchesFilter(id, pattern));
    }
    return (
        (filter.exclude === undefined || !matchesFilter(id, filter.exclude)) &&
        (filter.include === undefined || matchesFilter(id, filter.include))
    );
}

/**
 * Format diagnostics with their compilation unit paths for Vite's output.
 * @param report The declaration generation result.
 * @returns One diagnostic per line.
 */
function formatErrors(report: Readonly<GenerationReport>): string {
    return report.errors.map(({ path, message }) => `${path}: ${message}`).join("\n");
}

/**
 * Send generation errors to the terminal and Vite error overlay.
 * @param server The active dev server.
 * @param report The declaration generation result.
 */
function reportDevErrors(server: ViteDevServer, report: Readonly<GenerationReport>): void {
    if (report.errors.length > 0) {
        const message = formatErrors(report);
        server.config.logger.error(message);
        server.environments.client.hot.send({ type: "error", err: { message, stack: "" } });
    }
}

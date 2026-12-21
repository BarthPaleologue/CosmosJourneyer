#!/usr/bin/env node
import { existsSync, watch } from "node:fs";
import type { FSWatcher } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { parseArgs } from "node:util";

import { createSlangCompiler } from "slang-compiler";

import { isDiscoveryPath, scanRoot } from "./files.ts";
import { generateDeclarations } from "./index.ts";
import type { GenerationReport } from "./index.ts";

try {
    await main();
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
}

/** Run the CLI with the process arguments and working directory. */
async function main(): Promise<void> {
    const { positionals: patterns, values } = parseArgs({
        allowPositionals: true,
        options: {
            target: { type: "string" },
            check: { type: "boolean" },
            watch: { type: "boolean" },
            help: { type: "boolean" },
        },
    });
    if (values.help === true) {
        console.log("Usage: slang-typegen <files-or-globs...> --target WGSL [--check | --watch]");
        return;
    }
    if (patterns.length === 0 || values.target !== "WGSL" || (values.watch === true && values.check === true)) {
        throw new Error("Usage: slang-typegen <files-or-globs...> --target WGSL [--check | --watch]");
    }

    const cwd = process.cwd();
    const options = { cwd, patterns, target: values.target, check: values.check === true } as const;
    if (values.watch !== true) {
        process.exitCode = printReport(await generateDeclarations(options));
        return;
    }

    const compiler = await createSlangCompiler();
    const roots = new Set(patterns.map((pattern) => scanRoot(pattern, cwd)));
    const watchers = new Map<string, FSWatcher>();
    let dependencies = new Set<string>();
    let pending: NodeJS.Timeout | undefined;
    process.once("exit", () => {
        for (const watcher of watchers.values()) {
            watcher.close();
        }
        compiler.dispose();
    });
    await regenerate();

    /** Synchronize declarations and watch their source and dependency directories. */
    async function regenerate(): Promise<void> {
        const report = await generateDeclarations({ ...options, compile: compiler.compile });
        printReport(report);
        dependencies = report.dependencies;
        const directories = new Set(roots);
        for (const dependency of dependencies) {
            const directory = dirname(dependency);
            if (
                ![...roots].some((root) => {
                    const fromRoot = relative(root, directory);
                    return (
                        fromRoot !== ".." &&
                        !fromRoot.startsWith("../") &&
                        !fromRoot.startsWith("..\\") &&
                        !isAbsolute(fromRoot)
                    );
                })
            ) {
                directories.add(directory);
            }
        }
        for (const [directory, watcher] of watchers) {
            if (!directories.has(directory)) {
                watcher.close();
                watchers.delete(directory);
            }
        }
        for (const directory of directories) {
            if (!watchers.has(directory) && existsSync(directory)) {
                watchers.set(
                    directory,
                    watch(directory, { recursive: roots.has(directory) }, (event, name) => {
                        const path = name === null ? directory : resolve(directory, name);
                        const changedSource =
                            name !== null &&
                            isDiscoveryPath(name) &&
                            (path.endsWith(".slang") || (event === "rename" && !name.includes(".d.slang.ts")));
                        if (name === null || dependencies.has(path) || changedSource) {
                            clearTimeout(pending);
                            pending = setTimeout(() => {
                                regenerate().catch((error: unknown) => {
                                    console.error(error);
                                });
                            }, 50);
                        }
                    }),
                );
            }
        }
    }
}

/**
 * Report every generation issue and determine the CLI exit status.
 * @param report The generation pass result.
 * @returns A failing status if any declaration is stale or generation failed.
 */
function printReport(report: Readonly<GenerationReport>): number {
    for (const { path, message } of report.errors) {
        console.error(`${path}: ${message}`);
    }
    const stale = report.declarations.filter(({ status }) => status === "stale");
    for (const { path } of stale) {
        console.error(`${path}: declaration out of date. Rerun slang-typegen without --check.`);
    }
    return report.errors.length + stale.length === 0 ? 0 : 1;
}

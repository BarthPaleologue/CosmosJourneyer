import { AST_NODE_TYPES, ASTUtils, TSESLint } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/create-rule.mts";

const testDirectory = /(?:^|\/)(?:__tests__|__mocks__|test|tests|fixtures|test-utils)\//u;
const testFile = /(?:\.(?:spec|test)|Test)\.[cm]?[jt]sx?$/u;

/**
 * Protects test fidelity and construction invariants at recognizable call sites.
 */
export default createRule({
    name: "test-observable-behavior",
    meta: {
        type: "problem",
        docs: {
            description: "Test observable behavior through explicit contracts and valid construction.",
        },
        schema: [],
        messages: {
            methodSpying:
                "Spying on an existing method intercepts its implementation. Assert an observable result or supply a fake through the dependency's contract.",
            moduleMocking:
                "Replacing a module intercepts dependencies behind their contracts. Use the real dependency or supply a fake through an explicit boundary.",
            prototypeFabrication:
                "Creating an instance from a constructor's prototype bypasses its construction invariants. Use its constructor or implement the consumer's contract.",
        },
    },
    create(context) {
        const filename = context.filename.replaceAll("\\", "/");
        let isTestSource = testFile.test(filename) || testDirectory.test(filename);
        return {
            Program(node) {
                isTestSource ||= node.body.some(
                    (statement) =>
                        statement.type === AST_NODE_TYPES.ImportDeclaration && statement.source.value === "vitest",
                );
            },
            CallExpression(node) {
                const { callee } = node;
                if (callee.type !== AST_NODE_TYPES.MemberExpression) {
                    return;
                }

                const scope = context.sourceCode.getScope(node);
                const method = ASTUtils.getPropertyName(callee, scope);
                switch (method) {
                    case null:
                        return;
                    case "spyOn":
                    case "mock":
                    case "doMock":
                        if (isVitestUtilities(callee.object, scope)) {
                            context.report({
                                node: callee,
                                messageId: method === "spyOn" ? "methodSpying" : "moduleMocking",
                            });
                        }
                        return;
                    case "create":
                    case "setPrototypeOf": {
                        const prototype = node.arguments[method === "create" ? 0 : 1];
                        if (
                            isTestSource &&
                            prototype?.type === AST_NODE_TYPES.MemberExpression &&
                            fabricatesInstance(callee.object, method, prototype, scope)
                        ) {
                            context.report({ node: callee, messageId: "prototypeFabrication" });
                        }
                        return;
                    }
                }
            },
        };
    },
});

/**
 * Resolves the Vitest utilities to their import so similarly named or shadowed objects are ignored.
 * @param node Receiver of a potential spy or mock.
 * @param scope Lexical scope of the call.
 * @returns Whether the receiver is Vitest's utilities object.
 */
function isVitestUtilities(node: TSESTree.MemberExpression["object"], scope: TSESLint.Scope.Scope): boolean {
    const binding = node.type === AST_NODE_TYPES.MemberExpression ? node.object : node;
    if (binding.type !== AST_NODE_TYPES.Identifier) {
        return false;
    }

    const definition = ASTUtils.findVariable(scope, binding)?.defs[0];
    if (
        definition?.type !== TSESLint.Scope.DefinitionType.ImportBinding ||
        definition.parent.type !== AST_NODE_TYPES.ImportDeclaration ||
        definition.parent.source.value !== "vitest"
    ) {
        return false;
    }

    if (node.type === AST_NODE_TYPES.MemberExpression) {
        const exportedName = ASTUtils.getPropertyName(node, scope);
        return (
            definition.node.type === AST_NODE_TYPES.ImportNamespaceSpecifier &&
            (exportedName === "vi" || exportedName === "vitest")
        );
    }
    if (definition.node.type !== AST_NODE_TYPES.ImportSpecifier) {
        return false;
    }
    const imported = definition.node.imported;
    const exportedName = imported.type === AST_NODE_TYPES.Identifier ? imported.name : imported.value;
    return exportedName === "vi" || exportedName === "vitest";
}

/**
 * Identifies direct use of a constructor prototype in a built-in fabrication call.
 * @param receiver Receiver of the call.
 * @param method Static API name.
 * @param prototype New prototype expression, when provided.
 * @param scope Lexical scope of the call.
 * @returns Whether the call installs a constructor prototype without running the constructor.
 */
function fabricatesInstance(
    receiver: TSESTree.MemberExpression["object"],
    method: "create" | "setPrototypeOf",
    prototype: TSESTree.MemberExpression,
    scope: TSESLint.Scope.Scope,
): boolean {
    const isObject = isGlobal(receiver, "Object", scope);
    if (!isObject && !(method === "setPrototypeOf" && isGlobal(receiver, "Reflect", scope))) {
        return false;
    }

    return ASTUtils.getPropertyName(prototype, scope) === "prototype" && !isGlobal(prototype.object, "Object", scope);
}

/**
 * Matches an unshadowed JavaScript built-in.
 * @param node Reference to inspect.
 * @param name Name of the built-in.
 * @param scope Lexical scope of the reference.
 * @returns Whether the reference can refer to the built-in.
 */
function isGlobal(node: TSESTree.MemberExpression["object"], name: string, scope: TSESLint.Scope.Scope): boolean {
    return (
        node.type === AST_NODE_TYPES.Identifier &&
        node.name === name &&
        (ASTUtils.findVariable(scope, node)?.defs.length ?? 0) === 0
    );
}

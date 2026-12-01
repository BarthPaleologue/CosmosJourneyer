import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/create-rule.mts";

export default createRule({
    name: "no-return-type",
    meta: {
        type: "suggestion",
        docs: {
            description: "Disallow the ReturnType utility type in favor of named return types.",
        },
        schema: [],
        messages: {
            noReturnType: "Name the return type at its definition so callers can reuse the same contract.",
        },
    },
    create(context) {
        const reportReturnTypeReference = (node: Readonly<TSESTree.Node>): void => {
            if (isReturnTypeReference(node)) {
                context.report({ node, messageId: "noReturnType" });
            }
        };

        return {
            TSTypeReference(node) {
                reportReturnTypeReference(node.typeName);
            },
            TSInterfaceHeritage(node) {
                reportReturnTypeReference(node.expression);
            },
            TSClassImplements(node) {
                reportReturnTypeReference(node.expression);
            },
        };
    },
});

/**
 * @param node Name of a referenced type.
 * @returns Whether the reference names the ReturnType utility.
 */
function isReturnTypeReference(node: Readonly<TSESTree.Node>): boolean {
    if (node.type === AST_NODE_TYPES.Identifier) {
        return node.name === "ReturnType";
    }

    if (node.type === AST_NODE_TYPES.TSQualifiedName) {
        return (
            node.left.type === AST_NODE_TYPES.Identifier &&
            node.left.name === "globalThis" &&
            node.right.name === "ReturnType"
        );
    }

    return (
        node.type === AST_NODE_TYPES.MemberExpression &&
        !node.computed &&
        node.object.type === AST_NODE_TYPES.Identifier &&
        node.object.name === "globalThis" &&
        node.property.type === AST_NODE_TYPES.Identifier &&
        node.property.name === "ReturnType"
    );
}

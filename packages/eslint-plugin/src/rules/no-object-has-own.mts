import { AST_NODE_TYPES, ASTUtils } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/create-rule.mts";

/** Creates the rule that disallows accessing Object.hasOwn. */
export default createRule({
    name: "no-object-has-own",
    meta: {
        type: "problem",
        docs: {
            description: "Disallow access to Object.hasOwn.",
        },
        schema: [],
        messages: {
            noObjectHasOwn:
                "Object.hasOwn is not allowed. Use Map.has or Set.has for keyed data, or validate the value at the boundary.",
        },
    },
    create(context) {
        return {
            MemberExpression(node) {
                if (ASTUtils.getPropertyName(node) === "hasOwn" && isObjectConstructor(node.object)) {
                    context.report({ node, messageId: "noObjectHasOwn" });
                }
            },
            ObjectPattern(node) {
                const parent = node.parent;
                if (
                    parent.type !== AST_NODE_TYPES.VariableDeclarator &&
                    parent.type !== AST_NODE_TYPES.AssignmentExpression &&
                    parent.type !== AST_NODE_TYPES.AssignmentPattern
                ) {
                    return;
                }

                const source = parent.type === AST_NODE_TYPES.VariableDeclarator ? parent.init : parent.right;
                if (source === null || !isObjectConstructor(source)) {
                    return;
                }

                for (const property of node.properties) {
                    if (property.type === AST_NODE_TYPES.Property && ASTUtils.getPropertyName(property) === "hasOwn") {
                        context.report({ node: property, messageId: "noObjectHasOwn" });
                    }
                }
            },
        };
    },
});

/**
 * @param node Receiver of a property access or source of a destructuring pattern.
 * @returns Whether the expression names Object or globalThis.Object directly.
 */
function isObjectConstructor(node: Readonly<TSESTree.Node>): boolean {
    return (
        (node.type === AST_NODE_TYPES.Identifier && node.name === "Object") ||
        (node.type === AST_NODE_TYPES.MemberExpression &&
            node.object.type === AST_NODE_TYPES.Identifier &&
            node.object.name === "globalThis" &&
            ASTUtils.getPropertyName(node) === "Object")
    );
}

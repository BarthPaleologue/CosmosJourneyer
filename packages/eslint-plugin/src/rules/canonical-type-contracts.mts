import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/create-rule.mts";

const restrictedTypeNames: ReadonlySet<string> = new Set(["Pick", "Omit"]);

export default createRule({
    name: "canonical-type-contracts",
    meta: {
        type: "suggestion",
        docs: {
            description: "Use explicit semantic type contracts with clear ownership.",
        },
        schema: [],
        messages: {
            derivedShape:
                "Deriving a contract with {{typeName}} can couple it to an unrelated type and obscure ownership. Consider a consumer-owned interface, a shared canonical domain type, or a boundary translation.",
            derivedReturnType:
                "Deriving a contract with ReturnType can hide who owns the result shape. Name the result where it is defined and reuse that contract, or translate the foreign result at the boundary.",
        },
    },
    create(context) {
        const reportReturnTypeReference = (node: Readonly<TSESTree.Node>): void => {
            if (isReturnTypeReference(node)) {
                context.report({ node, messageId: "derivedReturnType" });
            }
        };

        return {
            TSTypeReference(node) {
                const typeName = getRestrictedTypeName(node);
                if (typeName !== null) {
                    context.report({ node, messageId: "derivedShape", data: { typeName } });
                }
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

/**
 * Returns the restricted utility type name when a type reference names `Pick` or `Omit`.
 * @param node Type reference to inspect.
 * @returns The utility type name, or `null` for unrelated references.
 */
function getRestrictedTypeName(node: Readonly<TSESTree.TSTypeReference>): string | null {
    const typeName = node.typeName;
    if (typeName.type !== AST_NODE_TYPES.Identifier || !restrictedTypeNames.has(typeName.name)) {
        return null;
    }

    return typeName.name;
}

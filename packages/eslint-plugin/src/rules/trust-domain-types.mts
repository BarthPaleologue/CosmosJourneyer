import { AST_NODE_TYPES, ASTUtils } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/create-rule.mts";

type FunctionLikeWithReturnType =
    | TSESTree.ArrowFunctionExpression
    | TSESTree.FunctionDeclaration
    | TSESTree.FunctionExpression
    | TSESTree.TSDeclareFunction
    | TSESTree.TSEmptyBodyFunctionExpression
    | TSESTree.TSFunctionType
    | TSESTree.TSCallSignatureDeclaration
    | TSESTree.TSConstructSignatureDeclaration
    | TSESTree.TSMethodSignature;

/** Keeps validation at external boundaries and narrowing grounded in domain types. */
export default createRule({
    name: "trust-domain-types",
    meta: {
        type: "problem",
        docs: {
            description: "Validate external data at boundaries and trust precise domain types internally.",
        },
        schema: [],
        messages: {
            stringKeyProbe:
                "A string-literal key with in probes for structure the contract may not express. Validate external data with Zod at the boundary, or model known variants with explicit domain types and discriminants. Use Map.has or Set.has for keyed data.",
            ownPropertyProbe:
                "Accessing Object.hasOwn can substitute property probing for an explicit contract. Use Map.has or Set.has for keyed data, validate external data with Zod, or check the known value you need.",
            handwrittenPredicate:
                "TypeScript trusts handwritten narrowing assertions such as '{{paramName}} is T' without proving them. Validate external data with Zod, use compiler-inferred predicates, or narrow known domain variants explicitly.",
        },
    },
    create(context) {
        return {
            BinaryExpression(node) {
                const left = node.left;
                if (node.operator === "in" && left.type === AST_NODE_TYPES.Literal && typeof left.value === "string") {
                    context.report({ node: left, messageId: "stringKeyProbe" });
                }
            },
            MemberExpression(node) {
                if (ASTUtils.getPropertyName(node) === "hasOwn" && isObjectConstructor(node.object)) {
                    context.report({ node, messageId: "ownPropertyProbe" });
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
                        context.report({ node: property, messageId: "ownPropertyProbe" });
                    }
                }
            },
            ArrowFunctionExpression: checkWrittenPredicate,
            FunctionDeclaration: checkWrittenPredicate,
            FunctionExpression: checkWrittenPredicate,
            TSDeclareFunction: checkWrittenPredicate,
            TSEmptyBodyFunctionExpression: checkWrittenPredicate,
            TSFunctionType: checkWrittenPredicate,
            TSCallSignatureDeclaration: checkWrittenPredicate,
            TSConstructSignatureDeclaration: checkWrittenPredicate,
            TSMethodSignature: checkWrittenPredicate,
        };

        /**
         * Reports the node when its return type is a type predicate.
         * @param node Function-like node to inspect.
         */
        function checkWrittenPredicate(node: FunctionLikeWithReturnType): void {
            const returnType = node.returnType;
            if (returnType === undefined || returnType.typeAnnotation.type !== AST_NODE_TYPES.TSTypePredicate) {
                return;
            }

            const predicate = returnType.typeAnnotation;
            context.report({
                node: predicate,
                messageId: "handwrittenPredicate",
                data: {
                    paramName:
                        predicate.parameterName.type === AST_NODE_TYPES.Identifier
                            ? predicate.parameterName.name
                            : "this",
                },
            });
        }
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

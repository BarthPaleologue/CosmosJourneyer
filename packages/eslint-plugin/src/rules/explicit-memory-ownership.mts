import { AST_NODE_TYPES, ASTUtils, ESLintUtils } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/utils";
import ts from "typescript";

import { createRule } from "../utils/create-rule.mts";

/** Reports replacements of the mutable position and quaternion owned by Babylon transforms. */
export default createRule({
    name: "explicit-memory-ownership",
    meta: {
        type: "problem",
        docs: {
            description: "Preserve explicit ownership of mutable objects and resources.",
        },
        schema: [],
        messages: {
            position:
                "Assigning Babylon TransformNode.position can share a mutable vector between owners. Preserve the node's ownership by updating its existing position in place.",
            rotationQuaternion:
                "Assigning Babylon TransformNode.rotationQuaternion can share a mutable quaternion between owners. Initialize an absent quaternion with ??= Quaternion.Identity(), then update the node's value in place.",
        },
    },
    create(context) {
        const services = ESLintUtils.getParserServices(context);
        const checker = services.program.getTypeChecker();

        return {
            AssignmentExpression(node) {
                if (node.left.type !== AST_NODE_TYPES.MemberExpression) {
                    return;
                }

                const property = ASTUtils.getPropertyName(node.left);
                if (property !== "position" && property !== "rotationQuaternion") {
                    return;
                }

                const receiver = services.getTypeAtLocation(node.left.object);
                const receiverType = checker.getBaseConstraintOfType(receiver) ?? receiver;
                if (!hasBabylonMember(receiverType, property, "TransformNode")) {
                    return;
                }

                if (property === "rotationQuaternion" && node.operator === "??=" && isQuaternionIdentity(node.right)) {
                    return;
                }

                context.report({ node: node.left, messageId: property });
            },
        };

        /**
         * @param node Assignment value.
         * @returns Whether the value comes from Babylon's zero-argument identity quaternion factory.
         */
        function isQuaternionIdentity(node: Readonly<TSESTree.Expression>): boolean {
            return (
                node.type === AST_NODE_TYPES.CallExpression &&
                !node.optional &&
                node.arguments.length === 0 &&
                node.callee.type === AST_NODE_TYPES.MemberExpression &&
                ASTUtils.getPropertyName(node.callee) === "Identity" &&
                hasBabylonMember(services.getTypeAtLocation(node.callee.object), "Identity", "Quaternion")
            );
        }
    },
});

/**
 * @param type Type of the member's receiver.
 * @param memberName Member whose declaration determines ownership.
 * @param className Babylon class declaring the member.
 * @returns Whether a receiver can expose the member declared by the Babylon class.
 */
function hasBabylonMember(type: ts.Type, memberName: string, className: string): boolean {
    if (type.isUnionOrIntersection()) {
        return type.types.some((variant) => hasBabylonMember(variant, memberName, className));
    }

    return (
        type
            .getProperty(memberName)
            ?.getDeclarations()
            ?.some((declaration) => {
                const owner = declaration.parent;
                return (
                    ts.isClassDeclaration(owner) &&
                    owner.name?.text === className &&
                    declaration.getSourceFile().fileName.includes("/@babylonjs/core/")
                );
            }) ?? false
    );
}

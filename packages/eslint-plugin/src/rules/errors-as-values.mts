import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/create-rule.mts";

/**
 * Keeps recoverable failures visible in function contracts.
 */
export default createRule({
    name: "errors-as-values",
    meta: {
        type: "problem",
        docs: {
            description: "Represent recoverable failures explicitly in function contracts.",
        },
        schema: [],
        messages: {
            promiseRejection:
                "Promise.reject() sends failure through exceptional control flow. If callers can recover, express the failure in the return contract with Promise<Result<T, E>> or Promise<T | undefined>.",
        },
    },
    create(context) {
        return {
            CallExpression(node) {
                if (!isPromiseRejectCall(node)) {
                    return;
                }

                context.report({ node, messageId: "promiseRejection" });
            },
        };
    },
});

/**
 * Checks whether a call expression statically names `Promise.reject`.
 * @param node Call expression to inspect.
 * @returns Whether the callee is a non-computed `Promise.reject` member expression.
 */
function isPromiseRejectCall(node: Readonly<TSESTree.CallExpression>): boolean {
    const callee = node.callee;

    return (
        callee.type === AST_NODE_TYPES.MemberExpression &&
        !callee.computed &&
        callee.object.type === AST_NODE_TYPES.Identifier &&
        callee.object.name === "Promise" &&
        callee.property.type === AST_NODE_TYPES.Identifier &&
        callee.property.name === "reject"
    );
}

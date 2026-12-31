import type { TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/create-rule.mts";

/** Keeps operations visible at the call site. */
export default createRule({
    name: "explicit-property-access",
    meta: {
        type: "suggestion",
        docs: {
            description: "Use fields for data and explicit method calls for operations.",
        },
        schema: [],
        messages: {
            accessor:
                "A property access can silently execute this accessor. Use a field for data or a method for an operation.",
        },
    },
    create(context) {
        return {
            MethodDefinition: checkAccessor,
            Property: checkAccessor,
        };

        /**
         * @param node Class member or object property to inspect.
         */
        function checkAccessor(node: TSESTree.MethodDefinition | TSESTree.Property): void {
            if (node.kind === "get" || node.kind === "set") {
                context.report({ node, messageId: "accessor" });
            }
        }
    },
});

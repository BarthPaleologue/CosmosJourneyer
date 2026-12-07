import type { TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/create-rule.mts";

/**
 * Keeps implementation dependencies explicit through composition.
 */
export default createRule({
    name: "composition-over-inheritance",
    meta: {
        type: "problem",
        docs: {
            description: "Prefer composition over implementation inheritance.",
        },
        schema: [],
        messages: {
            implementationInheritance:
                "Class inheritance via extends couples implementations. Consider an interface with composition or delegation, or use a factory when setup is the only shared responsibility.",
        },
    },
    create(context) {
        return {
            ClassDeclaration: checkClass,
            ClassExpression: checkClass,
        };

        /**
         * Reports a class declaration or expression that declares a superclass.
         * @param node Class node to inspect.
         */
        function checkClass(node: TSESTree.ClassDeclaration | TSESTree.ClassExpression): void {
            if (node.superClass === null) {
                return;
            }

            context.report({ node: node.superClass, messageId: "implementationInheritance" });
        }
    },
});

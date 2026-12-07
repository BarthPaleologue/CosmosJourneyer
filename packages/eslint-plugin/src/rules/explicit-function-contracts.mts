import { AST_NODE_TYPES, ESLintUtils } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/utils";
import type * as ts from "typescript";

import { createRule } from "../utils/create-rule.mts";

type NodeWithParams =
    | TSESTree.ArrowFunctionExpression
    | TSESTree.FunctionDeclaration
    | TSESTree.FunctionExpression
    | TSESTree.TSConstructorType
    | TSESTree.TSConstructSignatureDeclaration
    | TSESTree.TSCallSignatureDeclaration
    | TSESTree.TSDeclareFunction
    | TSESTree.TSEmptyBodyFunctionExpression
    | TSESTree.TSFunctionType
    | TSESTree.TSMethodSignature;

/** Makes constitutive inputs, dependencies, and optional configuration visible in signatures. */
export default createRule({
    name: "explicit-function-contracts",
    meta: {
        type: "problem",
        docs: {
            description: "Make required data and dependencies explicit, and group optional configuration.",
        },
        schema: [],
        messages: {
            parameterDefault:
                "A parameter default can conceal a decision from the caller. Pass required data or dependencies explicitly, or resolve optional configuration from a trailing options object.",
            optionalParameter:
                "The ? on {{paramName}} can hide required data or a dependency. Make it required, or put genuine configuration in a trailing optional options object.",
            undefinedRequiredParameter:
                "Required parameter '{{paramName}}' accepts undefined, which can hide a decision or dependency. Pass a defined value or group optional configuration in a trailing options object. Document any genuine domain absence.",
        },
    },
    create(context) {
        return {
            FunctionDeclaration: checkParametersWithDefaults,
            FunctionExpression: checkParametersWithDefaults,
            ArrowFunctionExpression: checkParametersWithDefaults,
            TSFunctionType: checkParametersWithDefaults,
            TSConstructorType: checkParametersWithDefaults,
            TSConstructSignatureDeclaration: checkParametersWithDefaults,
            TSMethodSignature: checkParametersWithDefaults,
            TSCallSignatureDeclaration: checkParameters,
            TSEmptyBodyFunctionExpression: checkParameters,
            TSDeclareFunction(node) {
                // Optionality and undefined checks exempt ambient declarations.
                if (node.declare) {
                    checkDefaults(node);
                    return;
                }
                checkParametersWithDefaults(node);
            },
        };

        /**
         * Runs the default and optionality checks on signatures covered by both.
         * @param node Function-like node to inspect.
         */
        function checkParametersWithDefaults(node: NodeWithParams): void {
            checkDefaults(node);
            checkParameters(node);
        }

        /**
         * Reports each default in the parameter patterns.
         * @param node Function-like node to inspect.
         */
        function checkDefaults(node: NodeWithParams): void {
            for (const param of node.params) {
                for (const assignment of collectAssignmentPatterns(param)) {
                    context.report({ node: assignment, messageId: "parameterDefault" });
                }
            }
        }

        /**
         * Checks optional parameters and explicitly annotated required parameters.
         * @param node Function-like node to inspect.
         */
        function checkParameters(node: NodeWithParams): void {
            for (const [index, param] of node.params.entries()) {
                const target = unwrapParameterProperty(param);
                if (isOptionalParameter(target)) {
                    if (index !== node.params.length - 1 || !isOptionsIdentifier(target)) {
                        context.report({
                            node: param,
                            messageId: "optionalParameter",
                            data: { paramName: describeParameter(target, "this destructured parameter") },
                        });
                    }
                    continue;
                }
                checkRequiredParameter(param, target);
            }
        }

        /**
         * Resolves the type only for an explicitly annotated required parameter.
         * @param param Original parameter to report.
         * @param target Parameter unwrapped from any constructor parameter property.
         */
        function checkRequiredParameter(param: TSESTree.Parameter, target: TSESTree.Node): void {
            if (!hasRequiredTypeAnnotation(target)) {
                return;
            }

            const services = ESLintUtils.getParserServices(context);
            const checker = services.program.getTypeChecker();
            const type = services.getTypeAtLocation(target);
            if (typeIncludesUndefined(type, checker.getUndefinedType())) {
                context.report({
                    node: param,
                    messageId: "undefinedRequiredParameter",
                    data: { paramName: describeParameter(target, "destructured") },
                });
            }
        }
    },
});

/**
 * Unwraps a constructor parameter property to the parameter it wraps.
 * @param param Parameter node to unwrap.
 * @returns The inner parameter for parameter properties, the node itself otherwise.
 */
function unwrapParameterProperty(param: TSESTree.Node): TSESTree.Node {
    return param.type === AST_NODE_TYPES.TSParameterProperty ? param.parameter : param;
}

/**
 * Checks whether a parameter carries the optional `?` modifier.
 * @param param Unwrapped parameter node to inspect.
 * @returns Whether the parameter is optional.
 */
function isOptionalParameter(param: TSESTree.Node): boolean {
    return (
        (param.type === AST_NODE_TYPES.Identifier ||
            param.type === AST_NODE_TYPES.ObjectPattern ||
            param.type === AST_NODE_TYPES.ArrayPattern) &&
        param.optional
    );
}

/**
 * Checks for the trailing options identifier.
 * @param param Unwrapped parameter node to inspect.
 * @returns Whether the parameter is a plain identifier named `options`.
 */
function isOptionsIdentifier(param: TSESTree.Node): boolean {
    return param.type === AST_NODE_TYPES.Identifier && param.name === "options";
}

/**
 * Identifies annotations eligible for the type-aware check after optional parameters are handled.
 * @param param Unwrapped non-optional parameter node to inspect.
 * @returns Whether a required parameter has an explicit type annotation.
 */
function hasRequiredTypeAnnotation(param: TSESTree.Node): boolean {
    return (
        (param.type === AST_NODE_TYPES.Identifier ||
            param.type === AST_NODE_TYPES.ObjectPattern ||
            param.type === AST_NODE_TYPES.ArrayPattern) &&
        param.typeAnnotation !== undefined
    );
}

/**
 * Checks whether a type includes `undefined`, looking through unions and type aliases.
 * @param type Type to inspect.
 * @param undefinedType The checker's singleton `undefined` type, used for comparison.
 * @returns Whether `undefined` is part of the type.
 */
function typeIncludesUndefined(type: ts.Type, undefinedType: ts.Type): boolean {
    if (type === undefinedType) {
        return true;
    }
    return type.isUnion() && type.types.some((part) => typeIncludesUndefined(part, undefinedType));
}

/**
 * Returns a human-readable name for a parameter in report messages.
 * @param param Unwrapped parameter node to describe.
 * @param fallback Description for a destructured pattern.
 * @returns The identifier name, or a placeholder for destructured patterns.
 */
function describeParameter(param: TSESTree.Node, fallback: string): string {
    return param.type === AST_NODE_TYPES.Identifier ? param.name : fallback;
}

/**
 * Collects the assignment patterns of a parameter pattern, i.e. every `= value` default it contains.
 * Default value expressions are not traversed: a nested function inside a default is visited on its own.
 * @param pattern Parameter pattern to inspect.
 * @returns The assignment patterns found in the pattern, in source order.
 */
function collectAssignmentPatterns(pattern: TSESTree.Node): Array<TSESTree.AssignmentPattern> {
    const found: Array<TSESTree.AssignmentPattern> = [];
    visit(pattern);
    return found;

    /**
     * Walks a parameter pattern and collects its assignment patterns. Default value expressions are
     * not entered: a nested function inside a default is visited through its own function-like node.
     * @param node Pattern node to visit.
     */
    function visit(node: TSESTree.Node): void {
        if (node.type === AST_NODE_TYPES.AssignmentPattern) {
            found.push(node);
            visit(node.left);
            return;
        }
        if (node.type === AST_NODE_TYPES.ObjectPattern) {
            for (const property of node.properties) {
                visit(property.type === AST_NODE_TYPES.Property ? property.value : property.argument);
            }
            return;
        }
        if (node.type === AST_NODE_TYPES.ArrayPattern) {
            for (const element of node.elements) {
                if (element !== null) {
                    visit(element);
                }
            }
            return;
        }
        if (node.type === AST_NODE_TYPES.RestElement) {
            visit(node.argument);
            return;
        }
        if (node.type === AST_NODE_TYPES.TSParameterProperty) {
            visit(node.parameter);
        }
    }
}

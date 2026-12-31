import type { TSESLint } from "@typescript-eslint/utils";

import canonicalTypeContracts from "./rules/canonical-type-contracts.mts";
import compositionOverInheritance from "./rules/composition-over-inheritance.mts";
import errorsAsValues from "./rules/errors-as-values.mts";
import explicitFunctionContracts from "./rules/explicit-function-contracts.mts";
import explicitMemoryOwnership from "./rules/explicit-memory-ownership.mts";
import explicitPropertyAccess from "./rules/explicit-property-access.mts";
import testObservableBehavior from "./rules/test-observable-behavior.mts";
import trustDomainTypes from "./rules/trust-domain-types.mts";

type RuleDefinitions = NonNullable<TSESLint.FlatConfig.Plugin["rules"]>;

type CosmosPlugin = TSESLint.FlatConfig.Plugin & {
    rules: RuleDefinitions;
    configs: {
        all: TSESLint.FlatConfig.Config;
    };
};

const rules = {
    "canonical-type-contracts": canonicalTypeContracts,
    "composition-over-inheritance": compositionOverInheritance,
    "errors-as-values": errorsAsValues,
    "explicit-function-contracts": explicitFunctionContracts,
    "explicit-memory-ownership": explicitMemoryOwnership,
    "explicit-property-access": explicitPropertyAccess,
    "test-observable-behavior": testObservableBehavior,
    "trust-domain-types": trustDomainTypes,
} satisfies RuleDefinitions;

const allPlugins: TSESLint.FlatConfig.Plugins = {};

const allConfig: TSESLint.FlatConfig.Config = {
    name: "cosmos/all",
    plugins: allPlugins,
    rules: Object.fromEntries(Object.keys(rules).map((ruleName) => [`cosmos/${ruleName}`, "error"] as const)),
};

const plugin: CosmosPlugin = {
    meta: {
        name: "@cosmos-journeyer/eslint-plugin",
        version: "1.11.3",
    },
    rules,
    configs: {
        all: allConfig,
    },
};

allPlugins["cosmos"] = plugin;

export default plugin;

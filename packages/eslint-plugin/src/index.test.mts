import assert from "node:assert/strict";
import { test } from "node:test";

import { TSESLint } from "@typescript-eslint/utils";

import cosmosPlugin from "./index.mts";

void test("all preset enables every registered rule", () => {
    const registeredRuleNames = Object.keys(cosmosPlugin.rules);
    const presetRuleNames = Object.keys(cosmosPlugin.configs.all.rules ?? {});

    assert.deepEqual(
        new Set(registeredRuleNames),
        new Set([
            "canonical-type-contracts",
            "composition-over-inheritance",
            "errors-as-values",
            "explicit-function-contracts",
            "explicit-memory-ownership",
            "explicit-property-access",
            "test-observable-behavior",
            "trust-domain-types",
        ]),
    );
    assert.deepEqual(new Set(presetRuleNames), new Set(registeredRuleNames.map((ruleName) => `cosmos/${ruleName}`)));

    for (const ruleName of registeredRuleNames) {
        assert.equal(cosmosPlugin.configs.all.rules?.[`cosmos/${ruleName}`], "error");
    }

    assert.equal(cosmosPlugin.configs.all.plugins?.["cosmos"], cosmosPlugin);
});

void test("a justified principle suppression affects only its target line", () => {
    const linter = new TSESLint.Linter();
    const principleRuleId = "cosmos/trust-domain-types";
    const source = `
        // eslint-disable-next-line cosmos/trust-domain-types -- The API method may be inherited on this browser.
        "getDirectory" in storage;
        "name" in payload;
    `;
    const config: TSESLint.FlatConfig.Config = {
        plugins: { cosmos: cosmosPlugin },
        rules: { [principleRuleId]: "error" },
        linterOptions: { reportUnusedDisableDirectives: "error" },
    };
    const messages = linter.verify(source, config);

    assert.deepEqual(
        messages.map(({ ruleId, messageId, line }) => ({ ruleId, messageId, line })),
        [{ ruleId: principleRuleId, messageId: "stringKeyProbe", line: 4 }],
    );
    assert.deepEqual(
        linter
            .verify(source, config, { allowInlineConfig: false })
            .map(({ ruleId, messageId, line }) => ({ ruleId, messageId, line })),
        [
            { ruleId: principleRuleId, messageId: "stringKeyProbe", line: 3 },
            { ruleId: principleRuleId, messageId: "stringKeyProbe", line: 4 },
        ],
    );
});

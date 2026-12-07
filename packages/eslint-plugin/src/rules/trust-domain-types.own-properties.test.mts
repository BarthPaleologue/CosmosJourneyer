import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./trust-domain-types.mts";

const ruleTester = new RuleTester();

ruleTester.run("trust-domain-types (own properties)", rule, {
    valid: [
        "const has = registry.has(key);",
        "const keys = Object.keys(record);",
        "const custom = validator.hasOwn(value);",
        "const dynamic = Object[property];",
        "const { hasOwn } = validator;",
        "const { keys } = Object;",
    ],
    invalid: [
        {
            code: 'function isNamed(value: object): value is Named { return "name" in value && Object.hasOwn(value, "name"); }',
            errors: [
                { messageId: "handwrittenPredicate", data: { paramName: "value" } },
                { messageId: "stringKeyProbe" },
                { messageId: "ownPropertyProbe" },
            ],
        },
        {
            code: "Object.hasOwn(record, key);",
            errors: [{ messageId: "ownPropertyProbe" }],
        },
        {
            code: 'Object["hasOwn"](record, key);',
            errors: [{ messageId: "ownPropertyProbe" }],
        },
        {
            code: "const has = Object?.hasOwn;",
            errors: [{ messageId: "ownPropertyProbe" }],
        },
        {
            code: "globalThis.Object.hasOwn(record, key);",
            errors: [{ messageId: "ownPropertyProbe" }],
        },
        {
            code: "const { hasOwn: has } = Object;",
            errors: [{ messageId: "ownPropertyProbe" }],
        },
        {
            code: "({ hasOwn } = Object);",
            errors: [{ messageId: "ownPropertyProbe" }],
        },
    ],
});

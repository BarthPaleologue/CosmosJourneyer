import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./no-object-has-own.mts";

const ruleTester = new RuleTester();

ruleTester.run("no-object-has-own", rule, {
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
            code: "Object.hasOwn(record, key);",
            errors: [{ messageId: "noObjectHasOwn" }],
        },
        {
            code: 'Object["hasOwn"](record, key);',
            errors: [{ messageId: "noObjectHasOwn" }],
        },
        {
            code: "const has = Object?.hasOwn;",
            errors: [{ messageId: "noObjectHasOwn" }],
        },
        {
            code: "globalThis.Object.hasOwn(record, key);",
            errors: [{ messageId: "noObjectHasOwn" }],
        },
        {
            code: "const { hasOwn: has } = Object;",
            errors: [{ messageId: "noObjectHasOwn" }],
        },
        {
            code: "({ hasOwn } = Object);",
            errors: [{ messageId: "noObjectHasOwn" }],
        },
    ],
});

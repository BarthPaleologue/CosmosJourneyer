import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./explicit-property-access.mts";

const ruleTester = new RuleTester();

ruleTester.run("explicit-property-access", rule, {
    valid: [
        "class Counter { readonly count = 0; getCount() { return this.count; } }",
        "const options = { get: 1, set: 2, getCount() { return 0; } };",
        "function read(counter: { readonly count: number }) { return counter.count; }",
    ],
    invalid: [
        {
            code: "class Counter { get count(): number { return 0; } }",
            errors: [{ messageId: "accessor" }],
        },
        {
            code: 'class Counter { static set ["count"](value: number) {} }',
            errors: [{ messageId: "accessor" }],
        },
        {
            code: "const counter = { get count() { return 0; }, set count(value: number) {} };",
            errors: [{ messageId: "accessor" }, { messageId: "accessor" }],
        },
    ],
});

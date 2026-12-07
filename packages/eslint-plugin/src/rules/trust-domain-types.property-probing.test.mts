import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./trust-domain-types.mts";

const ruleTester = new RuleTester();

ruleTester.run("trust-domain-types (property probing)", rule, {
    valid: [
        "const has = key in obj;",
        "const has = 0 in arr;",
        "if (control instanceof Button) { control.press(); }",
        "const parsed = schema.safeParse(value);",
        "const has = registry.has('key');",
        "const type = obj.type;",
        "for (const key in obj) { console.log(key); }",
    ],
    invalid: [
        {
            code: 'if ("name" in target) { console.log(target.name); }',
            errors: [{ messageId: "stringKeyProbe" }],
        },
        {
            code: 'const has = "connectTo" in value;',
            errors: [{ messageId: "stringKeyProbe" }],
        },
        {
            code: 'return "storage" in navigator && "getDirectory" in navigator.storage;',
            errors: [{ messageId: "stringKeyProbe" }, { messageId: "stringKeyProbe" }],
        },
        {
            code: 'const segments = mirror !== null && "thinInstanceCount" in mirror ? mirror.thinInstanceCount : 0;',
            errors: [{ messageId: "stringKeyProbe" }],
        },
    ],
});

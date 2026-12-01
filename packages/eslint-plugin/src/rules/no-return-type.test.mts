import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./no-return-type.mts";

const ruleTester = new RuleTester();

ruleTester.run("no-return-type", rule, {
    valid: [
        "type Reading = { value: number }; declare function read(): Reading;",
        "type Reading = External.ReturnType;",
        "function ReturnType() {} ReturnType();",
        "class Reader extends ReturnType {}",
    ],
    invalid: [
        {
            code: "type Reading = ReturnType<typeof read>;",
            errors: [{ messageId: "noReturnType" }],
        },
        {
            code: "class Sensor { reading: Readonly<ReturnType<typeof read>>; }",
            errors: [{ messageId: "noReturnType" }],
        },
        {
            code: "type Reading = globalThis.ReturnType<typeof read>;",
            errors: [{ messageId: "noReturnType" }],
        },
        {
            code: "interface Reading extends ReturnType<typeof read> {}",
            errors: [{ messageId: "noReturnType" }],
        },
        {
            code: "class Reading implements globalThis.ReturnType<typeof read> {}",
            errors: [{ messageId: "noReturnType" }],
        },
    ],
});

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./canonical-type-contracts.mts";

const ruleTester = new RuleTester();

ruleTester.run("canonical-type-contracts (return types)", rule, {
    valid: [
        "type Reading = { value: number }; declare function read(): Reading;",
        "type Reading = External.ReturnType;",
        "function ReturnType() {} ReturnType();",
        "class Reader extends ReturnType {}",
    ],
    invalid: [
        {
            code: "type Reading = ReturnType<typeof read>;",
            errors: [{ messageId: "derivedReturnType" }],
        },
        {
            code: "class Sensor { reading: Readonly<ReturnType<typeof read>>; }",
            errors: [{ messageId: "derivedReturnType" }],
        },
        {
            code: "type Reading = globalThis.ReturnType<typeof read>;",
            errors: [{ messageId: "derivedReturnType" }],
        },
        {
            code: "interface Reading extends ReturnType<typeof read> {}",
            errors: [{ messageId: "derivedReturnType" }],
        },
        {
            code: "class Reading implements globalThis.ReturnType<typeof read> {}",
            errors: [{ messageId: "derivedReturnType" }],
        },
    ],
});

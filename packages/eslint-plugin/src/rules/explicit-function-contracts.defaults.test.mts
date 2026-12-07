import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./explicit-function-contracts.mts";

const ruleTester = new RuleTester({
    languageOptions: {
        parserOptions: {
            projectService: { allowDefaultProject: ["*.ts"] },
            tsconfigRootDir: import.meta.dirname,
        },
    },
});

ruleTester.run("explicit-function-contracts (defaults)", rule, {
    valid: [
        "function foo(x: number) {}",
        "const foo = (x: number) => x;",
        "function foo({ a, b }: Options) {}",
        "function foo([a, b]: Array<number>) {}",
        "function foo(...rest: Array<number>) {}",
        "function foo(callback: (x: number) => void) {}",
        "type Callback = (x: number) => void;",
        "interface Service { run(task: string): void }",
        "class Foo { constructor(private x: number) {} }",
        "class Foo { method(x: number) {} }",
        "class Foo { set value(x: number) {} }",
        "const obj = { method(x: number) {} };",
        // Fallbacks resolved in the body are allowed, not only in signatures.
        "function foo(options?: Options) { const quality = options?.quality ?? 2; }",
        // Destructuring defaults in variable declarations are not parameter defaults.
        "const { a = 1 } = obj;",
        "function foo() { const { a = 1 } = obj; return a; }",
        "function foo() { let [x = 2] = arr; return x; }",
        "for (const { a = 1 } of list) {}",
        // Nested functions without defaults are fine.
        "function foo() { return (x: number) => x; }",
    ],
    invalid: [
        {
            code: "const foo = (x?: number) => x;",
            errors: [{ messageId: "optionalParameter", data: { paramName: "x" } }],
        },
        {
            code: "function foo(x?: number) {}",
            errors: [{ messageId: "optionalParameter", data: { paramName: "x" } }],
        },
        {
            code: "function foo(x = 1) {}",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "function foo(x: number = 1) {}",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "const foo = (x = 1) => x;",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "function foo(a: string, b = 2) {}",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "function foo(a = 1, b = 2) {}",
            errors: [{ messageId: "parameterDefault" }, { messageId: "parameterDefault" }],
        },
        {
            code: "function foo({ a = 1 }: Options) {}",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "function foo({ a } = {}) {}",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "function foo([a = 1]: Array<number>) {}",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "const foo = ({ a = 1 }: Options) => a;",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "class Foo { constructor(private x = 5) {} }",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "class Foo { method(x = 1) {} }",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "class Foo { set value(x = 1) {} }",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "const obj = { method(x = 1) {} };",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "array.map((item = 0) => item);",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            // The default of the outer parameter and the default of the nested callback are both reported.
            code: "function foo(cb = (x = 1) => x) {}",
            errors: [{ messageId: "parameterDefault" }, { messageId: "parameterDefault" }],
        },
        {
            code: "type F = (x = 1) => void;",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "interface I { m(x = 1): void }",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "type C = new (x = 1) => Foo;",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "declare function foo(x = 1): void;",
            errors: [{ messageId: "parameterDefault" }],
        },
    ],
});

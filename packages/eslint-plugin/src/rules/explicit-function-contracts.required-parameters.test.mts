import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./explicit-function-contracts.mts";

const ruleTester = new RuleTester({
    languageOptions: {
        parserOptions: {
            projectService: {
                allowDefaultProject: ["*.ts"],
            },
            tsconfigRootDir: import.meta.dirname,
        },
    },
});

ruleTester.run("explicit-function-contracts (required parameters)", rule, {
    valid: [
        "function foo(a: number): void {}",
        "function foo(a: number | string): void {}",
        "function foo(a: number, options?: { b?: string }): void {}",
        "function foo(...rest: Array<number>): void {}",
        "function foo(a: unknown): void {}",
        "function foo(a: any): void {}",
        "function foo(a: number): number | undefined { return a > 0 ? a : undefined; }",
        "type Alias = number; function foo(a: Alias): void {}",
        "type Fn = (a: number) => number | undefined;",
        "declare function external(a: number | undefined): void;",
        "const values = [1, undefined]; values.filter((value) => value !== undefined);",
        "declare const rules: Record<string, (env: unknown | undefined) => void>; rules['link_open'] = (env) => {};",
        "class Foo { method(a: number, options?: { b?: string }): void {} }",
        "class Foo { constructor(private a: number, options?: { b?: string }) {} }",
    ],
    invalid: [
        {
            code: `type MaybeNumber = number | undefined;
function example(
    required: MaybeNumber,
    fallback = 1,
    optional?: MaybeNumber,
    options?: { quality?: number },
) {}`,
            errors: [
                { messageId: "undefinedRequiredParameter", line: 3, column: 5, data: { paramName: "required" } },
                { messageId: "parameterDefault", line: 4, column: 5 },
                { messageId: "optionalParameter", line: 5, column: 5, data: { paramName: "optional" } },
            ],
        },
        {
            code: "function foo(a = 1): void {}",
            errors: [{ messageId: "parameterDefault" }],
        },
        {
            code: "function foo(a?: number): void {}",
            errors: [{ messageId: "optionalParameter", data: { paramName: "a" } }],
        },
        {
            code: "function foo(a: number | undefined): void {}",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "type MaybeNumber = number | undefined; function foo(a: MaybeNumber): void {}",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "function foo(a: number, b: string | undefined): void {}",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "b" } }],
        },
        {
            code: "const foo = (a: string | undefined) => a;",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "type Opts = { a: number }; function foo({ a }: Opts | undefined): void {}",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "destructured" } }],
        },
        {
            code: "class Foo { constructor(private a: number | undefined) {} }",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "class Foo { method(a: number | undefined): void {} }",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "interface Service { run(a: number | undefined): void }",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "type Callback = (a: number | undefined) => void;",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "type Factory = new (a: number | undefined) => Foo;",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "interface Service { new (a: number | undefined): Foo }",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "interface Service { (a: number | undefined): void }",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
        {
            code: "function overloaded(a: number | undefined): void; function overloaded(a: number): void {}",
            errors: [{ messageId: "undefinedRequiredParameter", data: { paramName: "a" } }],
        },
    ],
});

const syntaxOnlyTester = new RuleTester();

syntaxOnlyTester.run("explicit-function-contracts (without type information)", rule, {
    valid: [
        "const read = (value) => value;",
        "function render(options?: Options) {}",
        "interface Callback { (value = 1): void }",
        "abstract class Service { abstract run(value = 1): void }",
    ],
    invalid: [
        {
            code: "function render(quality = 1, signal?: AbortSignal) {}",
            errors: [
                { messageId: "parameterDefault" },
                { messageId: "optionalParameter", data: { paramName: "signal" } },
            ],
        },
    ],
});

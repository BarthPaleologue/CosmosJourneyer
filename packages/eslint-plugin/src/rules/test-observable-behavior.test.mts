import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./test-observable-behavior.mts";

const ruleTester = new RuleTester();

ruleTester.run("test-observable-behavior", rule, {
    valid: [
        'import { vi } from "vitest"; const fn = vi.fn(); run({ notify: fn }); expect(fn).toHaveBeenCalledWith("ready");',
        'import * as testing from "vitest"; testing.vi.useFakeTimers(); testing.vi.setSystemTime(new Date(0));',
        'import { vi } from "other"; vi.spyOn(target, "open"); vi.mock("lib"); vi.doMock("lib");',
        'import { vi } from "vitest"; function configure(vi) { vi.mock("lib"); vi.spyOn(target, "open"); }',
        'import * as unrelated from "other"; unrelated.vi["spyOn"](target, "open");',
        'import { vi as test } from "vitest"; const alias = test; alias.spyOn(target, "open");',
        { filename: "src/widget.ts", code: "Object.create(Widget.prototype);" },
        { filename: "test/widget.ts", code: "new Widget(); Object.create(null); Object.create(Object.prototype);" },
        { filename: "test/widget.ts", code: "const defaults = { ready: false }; Object.create(defaults);" },
        { filename: "test/widget.ts", code: "Widget.prototype.toString.call(widget); Object.getPrototypeOf(widget);" },
        { filename: "test/widget.ts", code: "function compose(Object) { Object.create(Widget.prototype); }" },
        {
            filename: "test/widget.ts",
            code: "function compose(Reflect) { Reflect.setPrototypeOf(origin, Widget.prototype); }",
        },
    ],
    invalid: [
        {
            code: 'import { vi } from "vitest"; vi.spyOn(target, "open");',
            errors: [{ messageId: "methodSpying" }],
        },
        {
            code: 'import { vi as testing } from "vitest"; testing.mock("lib"); testing["doMock"]("lib");',
            errors: [{ messageId: "moduleMocking" }, { messageId: "moduleMocking" }],
        },
        {
            code: 'import * as tests from "vitest"; const operation = "spyOn"; tests["vi"][operation](target, "read");',
            errors: [{ messageId: "methodSpying" }],
        },
        {
            code: 'import { vitest as test } from "vitest"; test["spyOn"](target, "read");',
            errors: [{ messageId: "methodSpying" }],
        },
        {
            code: 'import * as testing from "vitest"; testing.vitest.doMock("lib");',
            errors: [{ messageId: "moduleMocking" }],
        },
        {
            filename: "src/widget.spec.ts",
            code: 'import { vi } from "vitest"; vi.spyOn(target, "open"); vi.mock("lib"); Object.create(Widget.prototype);',
            errors: [
                { messageId: "methodSpying" },
                { messageId: "moduleMocking" },
                { messageId: "prototypeFabrication" },
            ],
        },
        {
            filename: "src/fixtures/widget.ts",
            code: "Object.setPrototypeOf({}, Widget.prototype);",
            errors: [{ messageId: "prototypeFabrication" }],
        },
        {
            filename: "src/test-utils/widget.ts",
            code: 'Reflect["setPrototypeOf"]({}, widgets.Widget["prototype"]);',
            errors: [{ messageId: "prototypeFabrication" }],
        },
        {
            filename: "src/widgetTest.ts",
            code: "Object.create(Widget.prototype);",
            errors: [{ messageId: "prototypeFabrication" }],
        },
        {
            filename: "src/setup.ts",
            code: 'import { beforeAll } from "vitest"; beforeAll(() => Object.create(Widget.prototype));',
            errors: [{ messageId: "prototypeFabrication" }],
        },
    ],
});

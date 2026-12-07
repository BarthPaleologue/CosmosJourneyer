import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./composition-over-inheritance.mts";

const ruleTester = new RuleTester();

ruleTester.run("composition-over-inheritance", rule, {
    valid: [
        "class Foo {}",
        "const Foo = class {};",
        "abstract class Foo {}",
        "class Foo implements Bar {}",
        "interface Foo extends Bar {}",
        "type Foo = Bar & Baz;",
    ],
    invalid: [
        {
            code: "class Foo extends Bar {}",
            errors: [{ messageId: "implementationInheritance" }],
        },
        {
            code: "const Foo = class extends Bar {};",
            errors: [{ messageId: "implementationInheritance" }],
        },
        {
            code: "class Foo extends ns.Bar {}",
            errors: [{ messageId: "implementationInheritance" }],
        },
        {
            code: "class Foo extends getBase() {}",
            errors: [{ messageId: "implementationInheritance" }],
        },
        {
            code: "class Foo extends Bar implements Baz {}",
            errors: [{ messageId: "implementationInheritance" }],
        },
        {
            code: "class Foo extends Bar {}\nclass Baz extends Qux {}",
            errors: [{ messageId: "implementationInheritance" }, { messageId: "implementationInheritance" }],
        },
    ],
});

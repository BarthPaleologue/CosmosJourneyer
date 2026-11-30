import { fileURLToPath } from "node:url";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./no-babylon-transform-assignment.mts";

const gameRoot = fileURLToPath(new URL("../../../game/", import.meta.url));
const filename = fileURLToPath(new URL("../../../game/babylon-eslint-probe.ts", import.meta.url));
const ruleTester = new RuleTester({
    languageOptions: {
        parserOptions: {
            tsconfigRootDir: gameRoot,
            projectService: { allowDefaultProject: ["babylon-eslint-probe.ts"] },
        },
    },
});

const imports = `
    import type { Mesh } from "@babylonjs/core/Meshes/mesh";
    import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
    import { Quaternion as BabylonQuaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
    declare const node: TransformNode;
    declare const other: Mesh;
`;

ruleTester.run("no-babylon-transform-assignment", rule, {
    valid: [
        {
            filename,
            code: `${imports}
                node.position.copyFrom(other.position);
                node.position.x = 1;
                (node.rotationQuaternion ??= BabylonQuaternion.Identity()).copyFrom(BabylonQuaternion.Identity());`,
        },
        {
            filename,
            code: `${imports}
                const model = { position: Vector3.Zero(), rotationQuaternion: BabylonQuaternion.Identity() };
                model.position = node.position;
                model.rotationQuaternion = BabylonQuaternion.Identity();
                document.body.style.position = "absolute";`,
        },
    ],
    invalid: [
        {
            filename,
            code: `${imports} node.position = other.position;`,
            errors: [{ messageId: "position" }],
        },
        {
            filename,
            code: `${imports} other["position"] = Vector3.Zero();`,
            errors: [{ messageId: "position" }],
        },
        {
            filename,
            code: `${imports} function move<T extends TransformNode>(target: T) { target.position = node.position; }`,
            errors: [{ messageId: "position" }],
        },
        {
            filename,
            code: `${imports} other.rotationQuaternion = node.rotationQuaternion;`,
            errors: [{ messageId: "rotationQuaternion" }],
        },
        {
            filename,
            code: `${imports} node.rotationQuaternion = BabylonQuaternion.Identity();`,
            errors: [{ messageId: "rotationQuaternion" }],
        },
        {
            filename,
            code: `${imports} node.rotationQuaternion ??= BabylonQuaternion.FromEulerVector(node.rotation);`,
            errors: [{ messageId: "rotationQuaternion" }],
        },
        {
            filename,
            code: `${imports}
                const shared = BabylonQuaternion.Identity();
                const Quaternion = { Identity: () => shared };
                node.rotationQuaternion ??= Quaternion.Identity();`,
            errors: [{ messageId: "rotationQuaternion" }],
        },
    ],
});

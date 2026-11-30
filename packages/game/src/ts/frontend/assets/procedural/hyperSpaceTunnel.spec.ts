import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { seconds } from "@cosmos-journeyer/physics";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { FloatingOriginSystem } from "@/frontend/helpers/floatingOriginSystem";

import { HyperSpaceTunnel } from "./hyperSpaceTunnel";

describe("HyperSpaceTunnel", () => {
    let engine: NullEngine;
    let scene: Scene;

    beforeEach(() => {
        engine = new NullEngine();
        scene = new Scene(engine);
    });

    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    it("preserves the ship's position relative to the star when rebasing after a jump", () => {
        const tunnel = new HyperSpaceTunnel(Vector3.Forward(), scene, { seamlessPerlin: new Texture(null, scene) });
        const ship = new TransformNode("ship", scene);
        const star = new TransformNode("star", scene);
        ship.position.set(1e6, 0, 0);
        star.position.set(2e6, 0, 0);
        tunnel.setParent(ship);
        tunnel.setEnabled(true);
        tunnel.update(seconds(1 / 60));
        tunnel.setEnabled(false);

        const floatingOrigin = new FloatingOriginSystem(scene, 1e5);
        floatingOrigin.update(ship.getAbsolutePosition().clone());

        expect(ship.getAbsolutePosition().subtract(star.getAbsolutePosition()).asArray()).toEqual([-1e6, 0, 0]);
    });
});

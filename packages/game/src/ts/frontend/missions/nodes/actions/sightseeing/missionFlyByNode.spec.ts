import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";
import { expect, it } from "vitest";

import { getVestaModel } from "@/modules/vesta/vesta";

import { MissionFlyByNode } from "./missionFlyByNode";

it("completes a fly-by of a module entity that is absent from core orbital objects", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const transform = new TransformNode("fractal", scene);
    const { starSystem } = getVestaModel();
    const target = {
        id: "fractal",
        name: "Fractal",
        getTransform: () => transform,
        getBoundingRadius: () => meters(100),
    };
    const currentSystem = {
        model: starSystem,
        getOrbitalObjectById: () => undefined,
        getSystemObjectById: () => target,
    };
    const node = new MissionFlyByNode({ systemCoordinates: starSystem.coordinates, idInSystem: target.id });
    try {
        node.updateState({ currentSystem, playerPosition: new Vector3(301, 0, 0) });
        expect(node.isCompleted()).toBe(false);
        node.updateState({ currentSystem, playerPosition: new Vector3(299, 0, 0) });
        expect(node.isCompleted()).toBe(true);
    } finally {
        scene.dispose();
        engine.dispose();
    }
});

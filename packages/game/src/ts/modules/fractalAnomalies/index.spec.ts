import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { NodeMaterial } from "@babylonjs/core/Materials/Node/nodeMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import {
    generateJuliaSetModel,
    generateMandelboxModel,
    generateMandelbulbModel,
    generateMengerSpongeModel,
    generateSierpinskiPyramidModel,
} from "@cosmos-journeyer/universe-generation";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { EncyclopaediaGalacticaLocal } from "@/backend/encyclopaedia/encyclopaediaGalacticaLocal";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { DiscoveryScanner, isScannerInRange } from "@/frontend/spaceship/components/discoveryScanner";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import type { SystemEntity } from "@/frontend/systemEntity/systemEntity";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";
import { TargetType } from "@/frontend/targeting/target";

import { I18n } from "@/i18n";
import { getVestaModel } from "@/modules/vesta/vesta";

import { FractalAnomalyModule } from ".";
import { JuliaSet } from "./juliaSet/juliaSet";
import { Mandelbox } from "./mandelbox/mandelbox";
import { Mandelbulb } from "./mandelbulb/mandelbulb";
import { MengerSponge } from "./mengerSponge/mengerSponge";
import { SierpinskiPyramid } from "./sierpinskiPyramid/sierpinskiPyramid";
import { toFractalEntity } from "./toFractalEntity";

const generators = [
    generateMandelbulbModel,
    generateMandelboxModel,
    generateJuliaSetModel,
    generateMengerSpongeModel,
    generateSierpinskiPyramidModel,
];

describe("fractal anomaly module", () => {
    let backend: SystemEntityBackend;
    let processors: SystemEntityProcessors;
    beforeEach(async () => {
        backend = new SystemEntityBackend();
        const universe = new UniverseBackend(backend);
        processors = new SystemEntityProcessors();
        FractalAnomalyModule.setup(
            createGameModuleApi(
                { universe, encyclopaedia: new EncyclopaediaGalacticaLocal(universe) },
                new SystemEntityLoader(),
                processors,
                new ModuleAssetRegistry(),
                new StarMapSystemInfoRegistry(),
                new Map(),
                await I18n.New(),
            ),
        );
    });
    afterEach(() => {
        processors.dispose();
    });

    it.each(["authored", "procedural"] as const)("keeps anomaly identities and placements in %s systems", (origin) => {
        const { starSystem } = getVestaModel();
        const anomalies = generators.map((generate, index) =>
            generate(`fractal-${index}`, index, `Fractal ${index}`, starSystem.stellarObjects),
        );
        const models = backend.getModels({
            system: { ...starSystem, anomalies },
            origin,
            galacticPosition: Vector3.Zero(),
        });
        expect(models).toHaveLength(anomalies.length);
        for (const [index, anomaly] of anomalies.entries()) {
            expect(models[index]).toMatchObject({
                id: anomaly.id,
                name: anomaly.name,
                content: { type: anomaly.type, radius: anomaly.radius },
                placement: {
                    type: "inOrbit",
                    orbit: anomaly.orbit,
                    mass: anomaly.mass,
                    attitude: { spin: anomaly.spin },
                },
            });
        }
    });

    it.each([
        {
            generate: generateMandelbulbModel,
            create: (scene: Scene, depthRendererManager: DepthRendererManager) =>
                new Mandelbulb(generateMandelbulbModel("fractal", 0, "Fractal", []), scene, depthRendererManager),
        },
        {
            generate: generateMandelboxModel,
            create: (scene: Scene, depthRendererManager: DepthRendererManager) =>
                new Mandelbox(generateMandelboxModel("fractal", 0, "Fractal", []), scene, depthRendererManager),
        },
        {
            generate: generateJuliaSetModel,
            create: (scene: Scene, depthRendererManager: DepthRendererManager) =>
                new JuliaSet(generateJuliaSetModel("fractal", 0, "Fractal", []), scene, depthRendererManager),
        },
        {
            generate: generateMengerSpongeModel,
            create: (scene: Scene, depthRendererManager: DepthRendererManager) =>
                new MengerSponge(generateMengerSpongeModel("fractal", 0, "Fractal", []), scene, depthRendererManager),
        },
        {
            generate: generateSierpinskiPyramidModel,
            create: (scene: Scene) =>
                new SierpinskiPyramid(generateSierpinskiPyramidModel("fractal", 0, "Fractal", []), scene),
        },
    ])("exposes targeting, discovery and surface depth for $generate", async ({ generate, create }) => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const model = toFractalEntity(generate("fractal", 0, "Fractal", []));
        const camera = new FreeCamera("depth", Vector3.Zero(), scene);
        const depthManager = new DepthRendererManager(scene);
        const content = create(scene, depthManager);
        const entity: SystemEntity = {
            model,
            content,
            placement: { type: "inFrame", getTransform: () => content.getTransform() },
        };
        try {
            expect(processors.targeting.dispatch(entity)[0]?.type).toBe(TargetType.ANOMALY);
            const discovery = processors.scannableObjects.dispatch(entity);
            expect(discovery?.id).toBe(model.id);
            if (discovery === null) {
                throw new Error("Missing discovery registration");
            }
            const scanner = new DiscoveryScanner({ type: "discoveryScanner", size: 1, quality: 1 });
            expect(
                isScannerInRange(
                    scanner,
                    new Vector3(model.content.radius * scanner.relativeRange * 0.95, 0, 0),
                    discovery,
                ),
            ).toBe(true);
            expect(
                isScannerInRange(
                    scanner,
                    new Vector3(model.content.radius * scanner.relativeRange * 1.05, 0, 0),
                    discovery,
                ),
            ).toBe(false);
            const pass = depthManager.getDepthRenderer(camera).getDepthMap().renderPassId;
            const depthMaterial = content.getTransform().getMaterialForRenderPass(pass);
            if (content instanceof SierpinskiPyramid) {
                expect(depthMaterial).toBeUndefined();
                expect(processors.shadowCasters.dispatch(entity)).toEqual([content.getTransform()]);
                expect(content.getTransform().receiveShadows).toBe(true);
            } else {
                if (!(depthMaterial instanceof NodeMaterial)) {
                    throw new Error("Missing fractal depth material");
                }
                expect(depthMaterial).not.toBe(content.getTransform().material);
                if (depthMaterial.buildIsInProgress) {
                    await new Promise<void>((resolve, reject) => {
                        depthMaterial.onBuildObservable.addOnce(() => {
                            resolve();
                        });
                        depthMaterial.onBuildErrorObservable.addOnce((error) => {
                            reject(new Error(error));
                        });
                    });
                }
                const shaders = depthMaterial.compiledShaders;
                const fragmentDepth = /gl_FragDepth\s*=\s*(\w+);/.exec(shaders)?.[1];
                expect(fragmentDepth).toBeDefined();
                expect(shaders).toMatch(new RegExp(`vec3\\(\\s*${fragmentDepth}\\s*,`));
            }
            expect(processors.gravitySources.dispatch(entity)).toEqual({
                mass: model.placement.mass,
                radius: model.content.radius,
                position: content.getTransform().getAbsolutePosition(),
            });
            expect(
                processors.gravitySources.dispatch({
                    ...entity,
                    model: { ...model, placement: { type: "inFrame", parentId: "frame" } },
                }),
            ).toBeNull();
            const materialCount = scene.materials.length;
            content.dispose();
            expect(scene.meshes).toHaveLength(0);
            expect(scene.materials).toHaveLength(materialCount - (content instanceof SierpinskiPyramid ? 1 : 2));
        } finally {
            scene.dispose();
            engine.dispose();
        }
    });
});

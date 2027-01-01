import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { NodeMaterial } from "@babylonjs/core/Materials/Node/nodeMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { getRngFromSeed } from "@cosmos-journeyer/random";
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
import { generateJuliaSetModel } from "./juliaSet/juliaSetModel";
import { Mandelbox } from "./mandelbox/mandelbox";
import { generateMandelboxModel } from "./mandelbox/mandelboxModel";
import { Mandelbulb } from "./mandelbulb/mandelbulb";
import { generateMandelbulbModel } from "./mandelbulb/mandelbulbModel";
import { MengerSponge } from "./mengerSponge/mengerSponge";
import { generateMengerSpongeModel } from "./mengerSponge/mengerSpongeModel";
import { generateFractalAnomalies, generateFractalPlacement } from "./proceduralGeneration/fractalEntityGenerator";
import { SierpinskiPyramid } from "./sierpinskiPyramid/sierpinskiPyramid";
import { generateSierpinskiPyramidModel } from "./sierpinskiPyramid/sierpinskiPyramidModel";

const OmicronDraconisCoordinates = {
    starSectorX: -2,
    starSectorY: 2,
    starSectorZ: 0,
    localX: 0.23122233698667138,
    localY: -0.03583097017176029,
    localZ: 0.431877308493423,
};

describe("fractal anomaly module", () => {
    let universe: UniverseBackend;
    let encyclopaedia: EncyclopaediaGalacticaLocal;
    let processors: SystemEntityProcessors;
    beforeEach(async () => {
        universe = new UniverseBackend(new SystemEntityBackend());
        encyclopaedia = new EncyclopaediaGalacticaLocal(universe);
        processors = new SystemEntityProcessors();
        FractalAnomalyModule.setup(
            createGameModuleApi(
                { universe, encyclopaedia },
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

    it("generates a deterministic anomaly owned by the module", async () => {
        const id = { systemCoordinates: OmicronDraconisCoordinates, idInSystem: "[[]->star0]->sierpinskiPyramid0" };
        const withoutModule = new UniverseBackend(new SystemEntityBackend()).getSystemContentModelAt(
            id.systemCoordinates,
        );
        expect(withoutModule?.system.name).toBe("Omicron Draconis");
        expect(withoutModule?.system).not.toHaveProperty("anomalies");
        expect(withoutModule?.entities).toEqual([]);

        const content = universe.getSystemContentModelAt(id.systemCoordinates);
        expect(content?.entities).toMatchObject([
            {
                id: id.idInSystem,
                name: "Omicron Draconis Ω",
                content: { type: "sierpinskiPyramid", radius: 200_000 },
                placement: {
                    type: "inOrbit",
                    mass: 1e20,
                    orbit: {
                        parentIds: ["[]->star0"],
                        semiMajorAxis: 1183554002.1693118,
                        initialMeanAnomaly: 5.165967611017911,
                    },
                },
            },
        ]);
        expect(universe.getObjectModel(id)).toEqual({ type: "systemEntity", object: content?.entities[0] });

        const position = universe.getSystemGalacticPosition(id.systemCoordinates);
        const price = await encyclopaedia.estimateDiscovery(id);
        expect(price).toEqual({
            success: true,
            value: Math.ceil(Math.hypot(position.x, position.y, position.z) * 200),
        });
    });

    it("selects every fractal type independently of anomaly occurrence", () => {
        const { starSystem } = getVestaModel();
        const types = new Set<string>();
        for (let seed = 0; seed < 1000; seed++) {
            const rng = getRngFromSeed(seed);
            const anomalies = generateFractalAnomalies(starSystem.name, starSystem.stellarObjects, rng);
            for (const anomaly of anomalies) {
                types.add(anomaly.content.type);
            }
        }
        expect(types).toEqual(new Set(["mandelbulb", "mandelbox", "juliaSet", "sierpinskiPyramid", "mengerSponge"]));
    });

    it("skips generation for authored systems", () => {
        universe.registerAuthoredSystem({ ...getVestaModel().starSystem, coordinates: OmicronDraconisCoordinates });
        expect(universe.getSystemContentModelAt(OmicronDraconisCoordinates)?.entities).toEqual([]);
    });

    it.each([
        {
            generate: generateMandelbulbModel,
            create: (scene: Scene, depthRendererManager: DepthRendererManager) =>
                new Mandelbulb(generateMandelbulbModel(0), scene, depthRendererManager),
        },
        {
            generate: generateMandelboxModel,
            create: (scene: Scene, depthRendererManager: DepthRendererManager) =>
                new Mandelbox(generateMandelboxModel(0), scene, depthRendererManager),
        },
        {
            generate: generateJuliaSetModel,
            create: (scene: Scene, depthRendererManager: DepthRendererManager) =>
                new JuliaSet(generateJuliaSetModel(0), scene, depthRendererManager),
        },
        {
            generate: generateMengerSpongeModel,
            create: (scene: Scene, depthRendererManager: DepthRendererManager) =>
                new MengerSponge(generateMengerSpongeModel(0), scene, depthRendererManager),
        },
        {
            generate: generateSierpinskiPyramidModel,
            create: (scene: Scene) => new SierpinskiPyramid(generateSierpinskiPyramidModel(0), scene),
        },
    ])("exposes targeting, discovery and surface depth for $generate", async ({ generate, create }) => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const model = {
            id: "fractal",
            name: "Fractal",
            content: generate(0),
            placement: generateFractalPlacement(getRngFromSeed(0), []),
        };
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

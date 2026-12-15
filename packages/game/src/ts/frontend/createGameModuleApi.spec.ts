import "@babylonjs/core/Physics/physicsEngineComponent";

import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { meters, seconds } from "@cosmos-journeyer/physics";
import { ok } from "@cosmos-journeyer/typescript";
import type { StarSystemModel } from "@cosmos-journeyer/universe-model";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

import { EncyclopaediaGalacticaLocal } from "@/backend/encyclopaedia/encyclopaediaGalacticaLocal";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import type { SystemContentModel } from "@/backend/systemEntity/systemEntityModel";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { I18n } from "@/i18n";
import type { GameModuleApi } from "@/modules/gameModuleApi";
import { MonolithModule } from "@/modules/monolith";
import { Monolith } from "@/modules/monolith/entity";
import { getVestaModel } from "@/modules/vesta/vesta";

import { LoadingProgressMonitor } from "./assets/loadingProgressMonitor";
import { ModuleAssetRegistry } from "./assets/moduleAssetRegistry";
import { ModuleAssets } from "./assets/moduleAssets";
import { SoundPlayerMock } from "./audio/soundPlayer";
import { createGameModuleApi } from "./createGameModuleApi";
import type { ClusteredLightingRegion } from "./helpers/clusteredLightingSystem";
import { DepthRendererManager } from "./helpers/depthRendererManager";
import { createHavokForTests } from "./helpers/havokTest";
import { Player } from "./player/player";
import { StarMapSystemInfoRegistry } from "./starmap/starMapSystemInfoRegistry";
import { makeSystemContentType } from "./systemEntity/systemEntity";
import type { SystemContent, SystemEntity } from "./systemEntity/systemEntity";
import { SystemEntityLoader } from "./systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "./systemEntity/systemEntityProcessors";
import { getSystemTargets } from "./targeting/createTargets";
import { TargetType } from "./targeting/target";
import { enableTestDepthTextures } from "./test/depthTextures";
import { createTestRenderingAssets } from "./test/renderingAssets";
import { createTestTerrainSystem } from "./test/terrainSystem";
import { NotificationManagerMock } from "./ui/notificationManager";
import { DiscoveryDetails } from "./ui/spaceStation/discoveryDetails";
import type { ILandingPad } from "./universe/orbitalFacility/landingPadProvider";
import { LandingPadProvider, LandingPadSize } from "./universe/orbitalFacility/landingPadProvider";
import { StarSystemController } from "./universe/starSystemController";
import { StarSystemLoader } from "./universe/starSystemLoader";
import type { SpatialGeometry } from "./universe/systemObject";
import { createSystemView } from "./universe/systemView";

const type = makeSystemContentType<SystemContentModel<"capabilities-test">, SystemContent>("capabilities-test");

const ignoredType = makeSystemContentType<SystemContentModel<"no-capabilities">, SystemContent>("no-capabilities");

describe("module entity capabilities", () => {
    let engine: NullEngine;
    let scene: Scene;
    let processors: SystemEntityProcessors;
    let api: GameModuleApi;
    let loader: SystemEntityLoader;
    let havok: HavokPhysicsWithBindings;
    let i18n: I18n;
    let universeBackend: UniverseBackend;
    let encyclopaedia: EncyclopaediaGalacticaLocal;
    let starMapSystemInfo: StarMapSystemInfoRegistry;
    let entity: SystemEntity<typeof type>;
    let ignored: SystemEntity;
    let geometry: SpatialGeometry;
    let disposeContent: Mock<() => void>;
    beforeAll(async () => {
        havok = await createHavokForTests();
    });

    beforeEach(async () => {
        i18n = await I18n.New();
        engine = new NullEngine();
        scene = new Scene(engine);
        processors = new SystemEntityProcessors();
        loader = new SystemEntityLoader();
        starMapSystemInfo = new StarMapSystemInfoRegistry();
        universeBackend = new UniverseBackend(new SystemEntityBackend());
        encyclopaedia = new EncyclopaediaGalacticaLocal(universeBackend);
        api = createGameModuleApi(
            { universe: universeBackend, encyclopaedia },
            loader,
            processors,
            new ModuleAssetRegistry(),
            starMapSystemInfo,
            new Map(),
            i18n,
        );
        const model = getVestaModel().systemEntities[0];
        if (model === undefined) {
            throw new Error("Vesta needs an authored entity");
        }
        const transform = new TransformNode("entity", scene);
        transform.position.z = -30;
        disposeContent = vi.fn();
        entity = {
            model: { ...model, content: { type: "capabilities-test" } },
            content: { getTransform: () => transform, dispose: disposeContent },
            placement: { type: "onSurface", getTransform: () => transform },
        };
        ignored = { ...entity, model: { ...model, id: "ignored", content: { type: "no-capabilities" } } };
        geometry = { getTransform: () => transform, getBoundingRadius: () => meters(10) };
    });
    afterEach(() => {
        processors.dispose();
        scene.dispose();
        engine.dispose();
    });

    /** @returns A constructed system with both fixture entities orbiting a single star. */
    async function createController() {
        scene.enablePhysics(Vector3.Zero(), new HavokPlugin(true, havok));
        scene.activeCamera = new FreeCamera("camera", Vector3.Zero(), scene);
        engine._features.supportCSM = true;
        enableTestDepthTextures(engine);
        loader.registerFactory(type, () => ok(entity.content));
        loader.registerFactory(ignoredType, () => {
            const transform = new TransformNode("ignored", scene);
            return ok({
                getTransform: () => transform,
                dispose: () => {
                    transform.dispose();
                },
            });
        });

        const loneStar = getLoneStarSystem().system;
        const stellarBody = loneStar.stellarObjects[0];
        if (stellarBody.type !== "star") {
            throw new Error("The controller fixture requires a star");
        }
        const system: StarSystemModel = { ...loneStar, stellarObjects: [{ ...stellarBody, radius: meters(990) }] };
        const placement = { type: "inFrame", parentId: stellarBody.id } as const;
        vi.useFakeTimers({ toFake: ["setTimeout"] });
        try {
            const loading = StarSystemController.CreateAsync(
                system,
                new StarSystemLoader(),
                [
                    { ...entity.model, placement },
                    { ...ignored.model, placement },
                ],
                loader,
                createTestTerrainSystem(),
                createTestRenderingAssets(scene),
                new ModuleAssets([]),
                new DepthRendererManager(scene),
                scene,
                new LoadingProgressMonitor(),
                processors,
            );
            await vi.runAllTimersAsync();
            const result = await loading;
            if (!result.success) {
                throw result.error;
            }
            return result.value;
        } finally {
            vi.useRealTimers();
        }
    }

    it("rejects discoveries without spatial geometry before registering their category", () => {
        expect(() => {
            api.discovery.systemEntities.register(type, {
                valueMultiplier: 3,
                getCategory: () => "Test entity",
                scanRangeMultiplier: 1,
            });
        }).toThrow(/spatial geometry/);
        expect(processors.discoveryCategories.has(type)).toBe(false);
    });

    it("registers scanning, valuation and presentation for a module entity in a frame", async () => {
        const { starSystem } = getVestaModel();
        const coordinates = { ...starSystem.coordinates, starSectorX: 2 };
        const discoveryEntity: SystemEntity<typeof type> = {
            ...entity,
            model: {
                ...entity.model,
                placement: { type: "inFrame", parentId: starSystem.stellarObjects[0].id },
            },
            placement: { type: "inFrame", getTransform: () => entity.content.getTransform() },
        };
        const { model } = discoveryEntity;
        api.starSystems.registerAuthored({ ...starSystem, coordinates });
        api.systemEntities.registerAuthored(coordinates, [model]);
        const target = { systemCoordinates: coordinates, idInSystem: model.id };

        expect(processors.scannableObjects.dispatch(discoveryEntity)).toBeNull();
        expect(await encyclopaedia.estimateDiscovery(target)).toEqual({
            success: false,
            error: "Object is not registered for discovery valuation",
        });

        api.systemEntities.registerSpatialGeometry(type, () => geometry);
        api.discovery.systemEntities.register(type, {
            valueMultiplier: 3,
            getCategory: () => "Test entity",
            scanRangeMultiplier: 2,
        });

        const position = universeBackend.getSystemGalacticPosition(coordinates);
        expect(await encyclopaedia.estimateDiscovery(target)).toEqual({
            success: true,
            value: Math.ceil(Math.hypot(position.x, position.y, position.z) * 100 * 3),
        });
        const scannable = processors.scannableObjects.dispatch(discoveryEntity);
        expect(scannable?.getTransform()).toBe(geometry.getTransform());
        expect(scannable?.getBoundingRadius()).toBe(geometry.getBoundingRadius());
        expect(scannable).toMatchObject({
            scanRangeMultiplier: 2,
            id: model.id,
            name: model.name,
        });
        expect(processors.scannableObjects.dispatch(ignored)).toBeNull();

        const player = Player.Default(universeBackend);
        const discovery = { objectId: target, discoveryTimestamp: 0, explorerName: "Explorer" };
        player.discoveries.local.push(discovery);
        const details = new DiscoveryDetails(
            player,
            encyclopaedia,
            universeBackend,
            processors.discoveryCategories,
            new SoundPlayerMock(),
            new NotificationManagerMock(),
            i18n.getT(),
        );
        await details.setDiscovery(discovery, universeBackend);
        expect(details.objectType.innerText).toContain("Test entity");
        expect(details.htmlRoot.contains(details.sellDiscoveryButton)).toBe(true);
        expect(details.htmlRoot.contains(details.orbitDuration)).toBe(false);
    });

    it("registers geometry, lighting, landing pads and camera-aware updates for the matching entity type", () => {
        const region: ClusteredLightingRegion = { ...geometry, getLights: () => [] };
        const provider = new LandingPadProvider([]);
        const update = vi.fn();
        api.systemEntities.registerSpatialGeometry(type, () => geometry);
        api.rendering.lighting.systemEntities.registerRegion(type, () => region);
        api.landingPad.systemEntities.register(type, () => provider);
        api.systemEntities.registerUpdate(type, update);
        const { starSystem, systemEntities } = getVestaModel();
        const context = {
            camera: new FreeCamera("camera", Vector3.Zero(), scene),
            observerPosition: new Vector3(1, 2, 3),
            deltaSeconds: seconds(0.5),
            system: createSystemView({ system: starSystem, entities: systemEntities }, []),
        };

        expect(processors.spatialGeometry.dispatch(entity)).toBe(geometry);
        expect(processors.lightingRegions.dispatch(entity)).toBe(region);
        expect(processors.landingPadProviders.dispatch(entity)).toBe(provider);
        expect(processors.spatialGeometry.dispatch(ignored)).toBeNull();
        expect(processors.lightingRegions.dispatch(ignored)).toBeNull();
        expect(processors.landingPadProviders.dispatch(ignored)).toBeNull();
        processors.updateEntities([entity, ignored], context);
        expect(update).toHaveBeenCalledExactlyOnceWith(entity, context);

        processors.dispose();
        expect(processors.spatialGeometry.dispatch(entity)).toBeNull();
        expect(processors.lightingRegions.dispatch(entity)).toBeNull();
        expect(processors.landingPadProviders.dispatch(entity)).toBeNull();
        processors.updateEntities([entity], context);
        expect(update).toHaveBeenCalledOnce();
        expect(disposeContent).not.toHaveBeenCalled();
    });

    it("uses registered entity geometry for ID lookup and nearest bounding surfaces", async () => {
        api.systemEntities.registerSpatialGeometry(type, () => geometry);
        const controller = await createController();
        const [star] = controller.getStellarObjects();
        star.getTransform().position.set(0, 0, 1000);
        star.getTransform().computeWorldMatrix(true);
        geometry.getTransform().setAbsolutePosition(new Vector3(0, 0, -30));
        geometry.getTransform().computeWorldMatrix(true);

        expect(controller.getSystemObjects().map((object) => object.id)).toEqual([star.model.id, entity.model.id]);
        const found = controller.getSystemObjectById(entity.model.id);
        expect(found?.getTransform()).toBe(geometry.getTransform());
        expect(found?.getBoundingRadius()).toBe(10);
        expect(controller.getSystemObjectById("missing")).toBeUndefined();
        expect(controller.getNearestSystemObject(Vector3.Zero()).id).toBe(star.model.id);
        expect(controller.getNearestSystemObject(new Vector3(0, 0, -30)).id).toBe(entity.model.id);
    });

    it("uses the monolith's physical bounds for navigation", () => {
        MonolithModule.setup(api);
        const content = new Monolith(scene);
        const monolith: SystemEntity = {
            ...entity,
            model: { ...entity.model, content: { type: "monolith" } },
            content,
        };
        try {
            const bounds = processors.spatialGeometry.dispatch(monolith);
            expect(bounds?.getTransform()).toBe(content.getTransform());
            const target = processors.targeting.dispatch(monolith)[0];
            expect(target?.getTransform()).toBe(bounds?.getTransform());
            expect(bounds?.getBoundingRadius()).toBeGreaterThan(3);
            expect(bounds?.getBoundingRadius()).toBeLessThan(4);
        } finally {
            content.dispose();
        }
    });
    it("exposes registered pads for facility selection, lookup and targeting", async () => {
        const padTransform = new TransformNode("pad", scene);
        const pad: ILandingPad = {
            getTransform: () => padTransform,
            getBoundingRadius: () => meters(1),
            getIdentifier: () => "A",
            getPadSize: () => LandingPadSize.SMALL,
            getPadHeight: () => meters(1),
        };
        const provider = new LandingPadProvider([pad]);
        api.systemEntities.registerSpatialGeometry(type, () => geometry);
        api.landingPad.systemEntities.register(type, () => provider);
        const controller = await createController();
        const facilities = controller.getLandableFacilities();
        expect(facilities.map((facility) => facility.id)).toEqual([entity.model.id]);
        const facility = facilities.find((candidate) => candidate.id === entity.model.id);
        expect(facility?.getLandingPadProvider()).toBe(provider);
        expect(facility?.getTransform()).toBe(geometry.getTransform());
        expect(controller.getLandableFacilityById(entity.model.id)?.getLandingPadProvider()).toBe(provider);
        expect(controller.getLandableFacilityById("missing")).toBeUndefined();
        const padTargets = getSystemTargets(controller, () => []).filter(
            (target) => target.type === TargetType.LANDING_PAD,
        );
        expect(padTargets).toHaveLength(1);
        expect(padTargets[0]?.getTransform()).toBe(padTransform);
        const factory = (candidate: SystemEntity) => (candidate.model.id === entity.model.id ? padTargets : []);
        expect(
            getSystemTargets(controller, factory).filter((target) => target.type === TargetType.LANDING_PAD),
        ).toEqual(padTargets);
    });

    it("requires spatial geometry for a landing provider and handles a system without landable facilities", async () => {
        api.landingPad.systemEntities.register(type, () => new LandingPadProvider([]));
        const controller = await createController();
        expect(controller.getLandableFacilities()).toEqual([]);
        expect(controller.getLandableFacilityById(entity.model.id)).toBeUndefined();
    });

    it("shares module information registrations with the game's star-map registry", () => {
        api.starMapSystemInfo.register(({ system }) => system.name);
        const content = { system: getVestaModel().starSystem, entities: [] };
        expect(starMapSystemInfo.getInfo(content)).toEqual([content.system.name]);
    });
});

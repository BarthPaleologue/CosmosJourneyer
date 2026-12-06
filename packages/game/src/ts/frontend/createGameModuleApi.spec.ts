import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { meters, seconds } from "@cosmos-journeyer/physics";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

import { EncyclopaediaGalacticaLocal } from "@/backend/encyclopaedia/encyclopaediaGalacticaLocal";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import type { SystemContentModel } from "@/backend/systemEntity/systemEntityModel";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { I18n } from "@/i18n";
import type { GameModuleApi } from "@/modules/gameModuleApi";
import { MonolithModule } from "@/modules/monolith";
import { Monolith } from "@/modules/monolith/entity";
import { getVestaModel } from "@/modules/vesta/vesta";

import { ModuleAssetRegistry } from "./assets/moduleAssetRegistry";
import { SoundPlayerMock } from "./audio/soundPlayer";
import { createGameModuleApi } from "./createGameModuleApi";
import type { ClusteredLightingRegion } from "./helpers/clusteredLightingSystem";
import { Player } from "./player/player";
import { StarMapSystemInfoRegistry } from "./starmap/starMapSystemInfoRegistry";
import { makeSystemContentType } from "./systemEntity/systemEntity";
import type { SystemContent, SystemEntity } from "./systemEntity/systemEntity";
import { SystemEntityLoader } from "./systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "./systemEntity/systemEntityProcessors";
import { getSystemTargets } from "./targeting/createTargets";
import { TargetType } from "./targeting/target";
import { NotificationManagerMock } from "./ui/notificationManager";
import { DiscoveryDetails } from "./ui/spaceStation/discoveryDetails";
import type { ILandingPad } from "./universe/orbitalFacility/landingPadProvider";
import { LandingPadProvider, LandingPadSize } from "./universe/orbitalFacility/landingPadProvider";
import { StarSystemController } from "./universe/starSystemController";
import type { SpatialGeometry } from "./universe/systemObject";
import { createSystemView } from "./universe/systemView";

const type = makeSystemContentType<SystemContentModel<"capabilities-test">, SystemContent>("capabilities-test");

/**
 * Builds a fresh per-test object inheriting the class prototype, narrowed by a runtime
 * instanceof check so no type assertion is needed and the shared class prototype stays untouched.
 * @param fields State and method overrides placed on the fresh object.
 * @returns A per-test instance of the class, narrowed by a runtime instanceof check.
 */
function createStarSystemController(fields: Record<string, unknown>): StarSystemController {
    const candidate: unknown = Object.setPrototypeOf(fields, StarSystemController.prototype);
    if (!(candidate instanceof StarSystemController)) {
        throw new Error("unreachable: candidate inherits StarSystemController.prototype");
    }

    return candidate;
}

describe("module entity capabilities", () => {
    let engine: NullEngine;
    let scene: Scene;
    let processors: SystemEntityProcessors;
    let api: GameModuleApi;
    let i18n: I18n;
    let universeBackend: UniverseBackend;
    let encyclopaedia: EncyclopaediaGalacticaLocal;
    let starMapSystemInfo: StarMapSystemInfoRegistry;
    let entity: SystemEntity<typeof type>;
    let ignored: SystemEntity;
    let geometry: SpatialGeometry;
    let disposeContent: Mock<() => void>;
    beforeEach(async () => {
        i18n = await I18n.New();
        engine = new NullEngine();
        scene = new Scene(engine);
        processors = new SystemEntityProcessors();
        starMapSystemInfo = new StarMapSystemInfoRegistry();
        universeBackend = new UniverseBackend(new SystemEntityBackend());
        encyclopaedia = new EncyclopaediaGalacticaLocal(universeBackend, processors.discovery);
        api = createGameModuleApi(
            universeBackend,
            new SystemEntityLoader(),
            processors,
            new ModuleAssetRegistry(),
            starMapSystemInfo,
            [],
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

        expect(processors.discovery.getScannableObject(discoveryEntity)).toBeNull();
        expect(await encyclopaedia.estimateDiscovery(target)).toEqual({
            success: false,
            error: "Object is not registered for discovery valuation",
        });

        const getScannableObject = vi.fn((item: SystemEntity<typeof type>) => ({
            ...geometry,
            id: item.model.id,
            name: item.model.name,
            scanRangeMultiplier: 1,
        }));
        api.discovery.systemEntities.register(type, {
            valueMultiplier: 3,
            getCategory: () => "Test entity",
            getScannableObject,
        });

        const position = universeBackend.getSystemGalacticPosition(coordinates);
        expect(await encyclopaedia.estimateDiscovery(target)).toEqual({
            success: true,
            value: Math.ceil(Math.hypot(position.x, position.y, position.z) * 100 * 3),
        });
        expect(getScannableObject).not.toHaveBeenCalled();
        expect(processors.discovery.getScannableObject(discoveryEntity)).toMatchObject({
            id: model.id,
            name: model.name,
        });
        expect(processors.discovery.getScannableObject(ignored)).toBeNull();

        const player = Player.Default(universeBackend);
        const discovery = { objectId: target, discoveryTimestamp: 0, explorerName: "Explorer" };
        player.discoveries.local.push(discovery);
        const details = new DiscoveryDetails(
            player,
            encyclopaedia,
            universeBackend,
            processors.discovery,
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

    it("uses registered entity geometry for ID lookup and nearest bounding surfaces", () => {
        api.systemEntities.registerSpatialGeometry(type, () => geometry);
        const bodyTransform = new TransformNode("body", scene);
        bodyTransform.position.z = 1000;
        const body = {
            model: { id: "body", name: "Body" },
            getTransform: () => bodyTransform,
            getBoundingRadius: () => 990,
        };
        const controller = createStarSystemController({
            stellarObjects: [body],
            planets: [],
            satellites: [],
            anomalies: [],
            systemEntityProcessors: processors,
            systemEntities: [entity, ignored],
        });

        expect(controller.getSystemObjects().map((object) => object.id)).toEqual(["body", entity.model.id]);
        const found = controller.getSystemObjectById(entity.model.id);
        expect(found?.getTransform()).toBe(geometry.getTransform());
        expect(found?.getBoundingRadius()).toBe(10);
        expect(controller.getSystemObjectById("missing")).toBeUndefined();
        expect(controller.getNearestSystemObject(Vector3.Zero()).id).toBe("body");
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
    it("exposes registered pads for facility selection, lookup and targeting", () => {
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
        const controller = createStarSystemController({
            stellarObjects: [],
            planets: [],
            satellites: [],
            anomalies: [],
            systemTargets: [],
            systemEntityProcessors: processors,
            systemEntities: [entity],
        });
        const facilities = controller.getLandableFacilities();
        expect(facilities.map((facility) => facility.id)).toEqual([entity.model.id]);
        const facility = facilities.find((candidate) => candidate.id === entity.model.id);
        expect(facility?.getLandingPadProvider()).toBe(provider);
        expect(facility?.getTransform()).toBe(geometry.getTransform());
        expect(controller.getLandableFacilityById(entity.model.id)?.getLandingPadProvider()).toBe(provider);
        expect(controller.getLandableFacilityById("missing")).toBeUndefined();
        const targets = getSystemTargets(controller, () => []);
        expect(targets).toHaveLength(1);
        expect(targets[0]?.type).toBe(TargetType.LANDING_PAD);
        expect(targets[0]?.getTransform()).toBe(padTransform);
        const factory = () => targets;
        expect(getSystemTargets(controller, factory)).toHaveLength(1);
    });

    it("requires spatial geometry for a landing provider and handles a system without landable facilities", () => {
        api.landingPad.systemEntities.register(type, () => new LandingPadProvider([]));
        const controller = createStarSystemController({
            stellarObjects: [],
            planets: [],
            satellites: [],
            anomalies: [],
            systemTargets: [],
            systemEntityProcessors: processors,
            systemEntities: [entity],
        });
        expect(controller.getLandableFacilities()).toEqual([]);
        expect(controller.getLandableFacilityById(entity.model.id)).toBeUndefined();
    });

    it("shares module information registrations with the game's star-map registry", () => {
        api.starMapSystemInfo.register(({ system }) => system.name);
        const content = { system: getVestaModel().starSystem, entities: [] };
        expect(starMapSystemInfo.getInfo(content)).toEqual([content.system.name]);
    });
});

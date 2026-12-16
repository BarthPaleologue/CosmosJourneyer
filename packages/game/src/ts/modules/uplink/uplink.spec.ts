//  This file is part of Cosmos Journeyer
//
//  Copyright (C) 2026 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>
//
//  This program is free software: you can redistribute it and/or modify
//  it under the terms of the GNU Affero General Public License as published by
//  the Free Software Foundation, either version 3 of the License, or
//  (at your option) any later version.
//
//  This program is distributed in the hope that it will be useful,
//  but WITHOUT ANY WARRANTY; without even the implied warranty of
//  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
//  GNU Affero General Public License for more details.
//
//  You should have received a copy of the GNU Affero General Public License
//  along with this program.  If not, see <https://www.gnu.org/licenses/>.

import "@babylonjs/core/Materials/standardMaterial";
import "@babylonjs/core/Physics/physicsEngineComponent";

import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { meters, seconds } from "@cosmos-journeyer/physics";
import { createOrbitalObjectId } from "@cosmos-journeyer/universe-model";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import type { SystemEntityModel } from "@/backend/systemEntity/systemEntityModel";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { initializeCsg2 } from "@/frontend/helpers/csg2";
import { createHavokForTests } from "@/frontend/helpers/havokTest";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import type { SystemEntity } from "@/frontend/systemEntity/systemEntity";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";
import {
    DefaultRadioSensitivity,
    DefaultVisibleSensitivity,
    RadioSensor,
    VisibleSensor,
} from "@/frontend/targeting/sensors";
import { integrateSpectralPower, RadioBand } from "@/frontend/targeting/spectrum";
import { TargetType } from "@/frontend/targeting/target";
import { TargetAcquisition } from "@/frontend/targeting/targetContact";
import { LandingPadSize } from "@/frontend/universe/orbitalFacility/landingPadProvider";
import { createSystemView } from "@/frontend/universe/systemView";

import { getPhysicsEngineV2 } from "@/utils/physicsEngineV2";

import { I18n } from "@/i18n";
import { getVestaModel } from "@/modules/vesta/vesta";

import { UplinkModule } from ".";
import { Uplink } from "./uplink";
import type { UplinkModel } from "./uplinkModel";

describe("uplink", () => {
    let havok: HavokPhysicsWithBindings;
    let engine: NullEngine;
    let scene: Scene;
    let material: PBRMaterial;
    let uplink: Uplink | null = null;

    const model: SystemEntityModel<UplinkModel> = {
        id: "uplink",
        name: "Uplink",
        content: { type: "uplink" },
        placement: { type: "inFrame", parentId: createOrbitalObjectId([], "planet", 0) },
    };

    beforeAll(async () => {
        havok = await createHavokForTests();
        await initializeCsg2();
    });

    beforeEach(() => {
        engine = new NullEngine();
        scene = new Scene(engine);
        scene.useRightHandedSystem = true;
        scene.enablePhysics(Vector3.Zero(), new HavokPlugin(true, havok));
        material = new PBRMaterial("landingPadMaterial", scene);
    });

    afterEach(() => {
        uplink?.dispose();
        uplink = null;
        scene.dispose();
        engine.dispose();
    });

    /**
     * @returns An uplink owned by the current test scene.
     */
    function createUplink(): Uplink {
        const instance = new Uplink(model.content, material, scene);
        uplink = instance;
        return instance;
    }

    it("adds a single landing pad deep inside the cavity aligned with the entrance", () => {
        const instance = createUplink();
        const pads = instance.getLandingPadProvider().getLandingPads();
        expect(pads).toHaveLength(1);
        const [pad] = pads;
        if (pad === undefined) {
            throw new Error("Uplink should expose one landing pad");
        }
        expect(pad.getIdentifier()).toBe("1");
        expect(pad.getPadSize()).toBe(LandingPadSize.SMALL);
        const padTransform = pad.getTransform();
        expect(padTransform.parent).toBe(instance.getTransform());
        padTransform.computeWorldMatrix(true);
        const padPosition = padTransform.getAbsolutePosition();
        const padRadius = pad.getBoundingRadius();
        expect(padPosition.z + padRadius).toBeLessThan(800);
        expect(Math.hypot(padPosition.x, padPosition.y, padPosition.z) + padRadius).toBeLessThan(950);
        expect(padPosition.y).toBeLessThan(-100);
        expect(padTransform.up.y).toBeGreaterThan(0.99);
        expect(padTransform.forward.z).toBeLessThan(-0.99);
        expect(instance.getBoundingRadius()).toBeGreaterThan(1000);
    });

    it("keeps the surface orb and light budget bounded", () => {
        const instance = createUplink();
        expect(instance.getLights().length).toBeGreaterThan(0);
        expect(instance.getLights().length).toBeLessThanOrEqual(13);
    });

    it("is detected by both visible and radio sensors and emits in the radio band", () => {
        const instance = createUplink();
        const radioPower = integrateSpectralPower(instance.spectrum, RadioBand);
        expect(radioPower).toBeGreaterThan(0);
        const radioRange = new RadioSensor(DefaultRadioSensitivity).getDetectionRange({
            type: TargetType.CUSTOM,
            getTransform: () => instance.getTransform(),
            getBoundingRadius: () => instance.getBoundingRadius(),
            spectrum: instance.spectrum,
        });
        expect(radioRange).toBeGreaterThan(1e7);
        const visibleRange = new VisibleSensor(DefaultVisibleSensitivity).getDetectionRange({
            type: TargetType.CUSTOM,
            getTransform: () => instance.getTransform(),
            getBoundingRadius: () => instance.getBoundingRadius(),
            spectrum: instance.spectrum,
        });
        expect(visibleRange).toBeGreaterThan(100e3);
        expect(radioRange).toBeGreaterThan(visibleRange);
    });

    it("creates mesh colliders when the observer gets close and releases them when leaving", () => {
        const instance = createUplink();
        const physics = getPhysicsEngineV2(scene);
        const initialCount = physics.getBodies().length;
        instance.update(new Vector3(0, 0, 0), seconds(1));
        expect(physics.getBodies().length).toBeGreaterThan(initialCount);
        const closeCount = physics.getBodies().length;
        instance.update(new Vector3(0, 0, 1e9), seconds(1));
        expect(physics.getBodies().length).toBeLessThan(closeCount);
        instance.update(new Vector3(0, 0, 1e9), seconds(1));
        expect(physics.getBodies().length).toBeLessThan(closeCount);
    });

    it("registers geometry, lighting, landing pad, targeting and update with the module API", async () => {
        const i18n = await I18n.New();
        const processors = new SystemEntityProcessors();
        const loader = new SystemEntityLoader();
        const api = createGameModuleApi(
            new UniverseBackend(new SystemEntityBackend()),
            loader,
            processors,
            new ModuleAssetRegistry(),
            new StarMapSystemInfoRegistry(),
            i18n,
        );
        UplinkModule.setup(api);
        const instance = createUplink();
        const entity: SystemEntity = {
            model,
            content: instance,
            placement: { type: "inFrame", getTransform: () => instance.getTransform() },
        };

        expect(processors.spatialGeometry.dispatch(entity)).toBe(instance);
        expect(processors.lightingRegions.dispatch(entity)).toBe(instance);
        expect(processors.landingPadProviders.dispatch(entity)).toBe(instance.getLandingPadProvider());
        const contributions = processors.targeting.dispatch(entity);
        expect(contributions).toHaveLength(2);
        const [structureContribution, padContribution] = contributions;
        expect(structureContribution?.target).toMatchObject({
            type: TargetType.CUSTOM,
            properName: model.name,
            spectrum: instance.spectrum,
        });
        expect(structureContribution?.acquisition).toBe(TargetAcquisition.KNOWN);
        expect(structureContribution?.createCursorPresentation).toBeTypeOf("function");
        expect(padContribution?.acquisition).toBe(TargetAcquisition.SENSOR);
        const pad = instance.getLandingPadProvider().getLandingPads()[0];
        expect(pad).toBeDefined();
        expect(padContribution?.target.getTransform()).toBe(pad?.getTransform());
        if (structureContribution?.createCursorPresentation !== undefined) {
            const presentation = structureContribution.createCursorPresentation(
                structureContribution.target,
                i18n.getT(),
            );
            expect(presentation.displayName).toBe(model.name);
            expect(presentation.appearance.shape).toBe("rounded");
        }

        const observerPosition = new Vector3(1, 2, 3);
        const deltaSeconds = seconds(0.5);
        const camera = new FreeCamera("camera", Vector3.Zero(), scene);
        const ring = instance
            .getTransform()
            .getChildMeshes()
            .find((mesh) => mesh.name === "Ring0");
        if (ring === undefined || ring.rotationQuaternion === null) {
            throw new Error("Uplink should expose its rotating rings");
        }
        const before = ring.rotationQuaternion.clone();
        processors.updateEntities([entity], {
            camera,
            observerPosition,
            deltaSeconds,
            system: createSystemView({ system: getVestaModel().starSystem, entities: [] }, []),
        });
        expect(ring.rotationQuaternion.equals(before)).toBe(false);
        processors.dispose();
    });

    it("is authored in Vesta and registered as a landable lighting module entity", () => {
        const { systemEntities } = getVestaModel();
        const uplinkModel = systemEntities.find((entity) => entity.content.type === "uplink");
        expect(uplinkModel).toMatchObject({
            id: "kagareUplink",
            name: "Kagare uplink",
            content: { type: "uplink" },
            placement: {
                type: "inOrbit",
                mass: 1000e3,
                orbit: {
                    parentIds: ["vesta"],
                    eccentricity: 0,
                    semiMajorAxis: meters(696_340_000 * 3),
                },
            },
        });
    });
});

//  This file is part of Cosmos Journeyer
//
//  Copyright (C) 2024 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>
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

import { CreateSphere, DirectionalLight, GlowLayer, PBRMaterial } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { astronomicalUnitToMeters, meters, seconds } from "@cosmos-journeyer/physics";
import { generateTelluricPlanetModel } from "@cosmos-journeyer/universe-generation";
import type { StarSystemModel } from "@cosmos-journeyer/universe-model";

import { getSunModel } from "@/backend/universe/customSystems/sol/sun";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { ModuleAssets } from "@/frontend/assets/moduleAssets";
import { loadRenderingAssets } from "@/frontend/assets/renderingAssets";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { ClusteredLightingSystem } from "@/frontend/helpers/clusteredLightingSystem";
import { toKeplerian } from "@/frontend/helpers/orbitalObject";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { ensureRotationQuaternion, lookAt } from "@/frontend/helpers/transform";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";
import { createInOrbitPlacement } from "@/frontend/systemEntity/systemEntityLoader";
import { CustomOrbitalObject } from "@/frontend/universe/customOrbitalObject";
import { KeplerianOrbitalSimulation } from "@/frontend/universe/keplerianOrbitalSimulation";

import { generateSpaceElevatorModel } from "@/modules/orbitalFacilities/proceduralGeneration/spaceElevatorModelGenerator";
import { SpaceElevator } from "@/modules/orbitalFacilities/spaceElevator";
import { Settings } from "@/settings";

import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting space-elevator geometry.
 */
export async function createSpaceElevatorScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine, {
        useFloatingOrigin: true,
    });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const assets = await loadRenderingAssets(scene, progressMonitor);

    const defaultControls = new DefaultControls(scene);
    defaultControls.speed = 2000;

    const camera = defaultControls.getActiveCamera();
    camera.maxZ = Settings.EARTH_RADIUS * 1e5;
    camera.attachControl();

    const coordinates = {
        starSectorX: 0,
        starSectorY: 0,
        starSectorZ: 0,
        localX: 0,
        localY: 0,
        localZ: 0,
    };

    const sun = getSunModel();
    const planet = generateTelluricPlanetModel("dummy", 0, "Dummy", [sun]);
    planet.orbit.semiMajorAxis = astronomicalUnitToMeters(1);

    const systemModel: StarSystemModel = {
        name: "Space Elevator PG",
        coordinates: coordinates,
        stellarObjects: [sun],
        planets: [planet],
        satellites: [],
        anomalies: [],
    };

    const urlParams = new URLSearchParams(window.location.search);
    const seedParam = urlParams.get("seed");

    const spaceElevatorModel = generateSpaceElevatorModel(
        "station",
        seedParam !== null ? Number(seedParam) : Math.random() * Settings.SEED_HALF_RANGE,
        planet,
        systemModel,
    );

    const spaceElevator = new SpaceElevator(spaceElevatorModel.name, spaceElevatorModel.content, {
        assets,
        scene,
        moduleAssets: new ModuleAssets([]),
    });
    const spaceElevatorPlacement = createInOrbitPlacement(spaceElevatorModel.id, spaceElevatorModel.placement, scene);

    spaceElevator.getTransform().parent = spaceElevatorPlacement.getTransform();
    const { yaw, pitch, roll } = spaceElevatorModel.placement.attitude.localFrameOrientation;
    Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, ensureRotationQuaternion(spaceElevator.getTransform()));

    const clusteredLightingSystem = new ClusteredLightingSystem(scene);
    clusteredLightingSystem.registerRegion(spaceElevator);

    const landingBay = spaceElevator.landingBays[0];
    if (landingBay === undefined) {
        throw new Error("Space elevator has no landing bay");
    }

    const planetMesh = CreateSphere("planetMesh", { diameter: 2 * planet.radius, segments: 64 }, scene);
    const planetImpostor = new CustomOrbitalObject(planetMesh, {
        ...planet,
        type: "custom",
        orbit: {
            ...planet.orbit,
            parentIds: [],
            semiMajorAxis: meters(0),
        },
    });

    const planetMaterial = new PBRMaterial("planetMaterial", scene);
    planetMaterial.roughness = 0.7;
    planetMaterial.metallic = 0.0;
    planetMesh.material = planetMaterial;

    new DirectionalLight("sun", new Vector3(-1, -1, 1).normalize(), scene);

    new GlowLayer("glow", scene);

    let elapsedSeconds = seconds(0);
    const keplerianObjects = [toKeplerian(planetImpostor), spaceElevatorPlacement];
    const orbitalSimulation = new KeplerianOrbitalSimulation(keplerianObjects);

    orbitalSimulation.update(elapsedSeconds);
    for (const object of keplerianObjects) {
        const orbitalTransform = orbitalSimulation.getTransform(object.id);
        if (orbitalTransform === undefined) {
            continue;
        }
        const transform = object.getTransform();
        transform.position.copyFrom(orbitalTransform.position);
        ensureRotationQuaternion(transform).copyFrom(orbitalTransform.orientation);
        transform.computeWorldMatrix(true);
    }
    spaceElevator.update(Vector3.Zero(), elapsedSeconds);

    landingBay.getTransform().computeWorldMatrix(true);
    defaultControls
        .getTransform()
        .position.copyFrom(
            landingBay.getTransform().getAbsolutePosition().add(spaceElevator.getTransform().up.scale(3e3)),
        );
    lookAt(defaultControls.getTransform(), spaceElevator.getTransform().position, scene.useRightHandedSystem);

    defaultControls.getTransform().setParent(spaceElevator.getTransform());
    clusteredLightingSystem.update(camera);

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);
        elapsedSeconds = seconds(elapsedSeconds + deltaSeconds);

        defaultControls.update(deltaSeconds);

        const cameraWorldPosition = camera.globalPosition;

        orbitalSimulation.update(elapsedSeconds);
        for (const object of keplerianObjects) {
            const orbitalTransform = orbitalSimulation.getTransform(object.id);
            if (orbitalTransform === undefined) {
                continue;
            }
            const transform = object.getTransform();
            transform.position.copyFrom(orbitalTransform.position);
            ensureRotationQuaternion(transform).copyFrom(orbitalTransform.orientation);
            transform.computeWorldMatrix(true);
        }
        spaceElevator.update(cameraWorldPosition, deltaSeconds);
        clusteredLightingSystem.update(camera);
    });

    attachImageProcessingPipeline(scene, [camera]);

    return scene;
}

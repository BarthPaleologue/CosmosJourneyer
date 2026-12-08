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

import { Axis } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { generateNeutronStarModel } from "@cosmos-journeyer/universe-generation";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { loadTextures } from "@/frontend/assets/textures";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { CelestialBodyUberShaderPass } from "@/frontend/postProcesses/celestialBodyUberShader/celestialBodyUberShaderPass";
import { ColorCorrection } from "@/frontend/postProcesses/colorCorrection";
import { LensFlarePostProcess } from "@/frontend/postProcesses/lensFlarePostProcess";
import { VolumetricLight } from "@/frontend/postProcesses/volumetricLight/volumetricLight";
import { NeutronStar } from "@/frontend/universe/stellarObjects/neutronStar/neutronStar";

import { enablePhysics } from "../utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting neutron-star rendering.
 */
export async function createNeutronStarScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.setAll(0);

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const textures = await loadTextures(scene, engine, progressMonitor);

    const defaultControls = new DefaultControls(scene);
    defaultControls.speed = 2e9;

    const camera = defaultControls.getActiveCamera();
    camera.attachControl();

    scene.activeCamera = camera;

    const depthRendererManager = new DepthRendererManager(scene);

    const neutronStarModel = generateNeutronStarModel("neutronStar", 456, "Neutron Star Demo", []);
    const neutronStar = new NeutronStar(neutronStarModel, textures, scene);
    neutronStar.getTransform().position.copyFrom(new Vector3(0, 0, 1).scaleInPlace(neutronStar.getRadius() * 2000000));

    const volumetricLight = new VolumetricLight(neutronStar.mesh, neutronStar.volumetricLightUniforms, [], scene);
    camera.attachPostProcess(volumetricLight);

    const celestialBodyUberShader = new CelestialBodyUberShaderPass(
        {
            transform: neutronStar.getTransform(),
            boundingRadius: neutronStar.getRadius(),
            emitsLight: true,
        },
        {
            matterJets: { dipoleTilt: neutronStar.model.dipoleTilt },
            rings: neutronStar.ringsUniforms,
        },
        { stellarObjects: [], shadowCasters: [] },
        depthRendererManager,
        scene,
    );
    camera.attachPostProcess(celestialBodyUberShader.get());

    const lensFlare = new LensFlarePostProcess(scene, {
        sources: [
            {
                transform: neutronStar.getTransform(),
                boundingRadius: neutronStar.getRadius(),
                color: neutronStar.getEmissiveColor(),
            },
        ],
        depthRendererManager,
    });
    camera.attachPostProcess(lensFlare.get());

    const colorCorrection = new ColorCorrection("colorCorrection", scene);
    camera.attachPostProcess(colorCorrection.get());

    camera.maxZ = 1e12;
    lookAt(defaultControls.getTransform(), neutronStar.getTransform().position, scene.useRightHandedSystem);

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);
        defaultControls.update(deltaSeconds);
        neutronStar.getTransform().rotate(Axis.Y, (2 * Math.PI * deltaSeconds) / neutronStarModel.spin.siderealPeriod);
        celestialBodyUberShader.update(deltaSeconds);
    });

    return scene;
}

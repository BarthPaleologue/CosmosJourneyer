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

import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Light } from "@babylonjs/core/Lights/light";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes";
import type { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";
import type { Meters, Seconds } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import type { SystemEntityModel } from "@/backend/systemEntity/systemEntityModel";

import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import { isSizeOnScreenEnough } from "@/frontend/helpers/isObjectVisibleOnScreen";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";
import type { SystemContent } from "@/frontend/systemEntity/systemEntity";
import { LandingPadProvider } from "@/frontend/universe/orbitalFacility/landingPadProvider";
import type { ILandingPad } from "@/frontend/universe/orbitalFacility/landingPadProvider";

import { LandingBay } from "@/modules/orbitalFacilities/assets/landingBay/landingBay";

import { createFacilitySections } from "./createFacilitySections";
import type { SpaceStationModel } from "./spaceStationModel";
import type { StationSection } from "./stationSection";

export class SpaceStation implements SystemContent {
    readonly name: string;

    readonly sections: Array<StationSection>;
    readonly landingBays: Array<LandingBay>;

    private readonly root: TransformNode;

    private readonly boundingRadius: Meters;

    private readonly landingPadProvider: LandingPadProvider;

    constructor(model: DeepReadonly<SystemEntityModel<SpaceStationModel>>, assets: RenderingAssets, scene: Scene) {
        this.name = model.name;

        this.root = new TransformNode(this.name, scene);
        ensureRotationQuaternion(this.root);

        this.sections = createFacilitySections(this.root, model.content.sections, model.name, assets, scene);
        this.landingBays = this.sections.filter((section) => section instanceof LandingBay);

        const allLandingPads: Array<ILandingPad> = [];
        const landingPadToLandingBay = new Map<ILandingPad, { bay: LandingBay; index: number }>();
        for (const bay of this.landingBays) {
            for (const [landingPadIndex, landingPad] of bay.landingPads.entries()) {
                allLandingPads.push(landingPad);
                landingPadToLandingBay.set(landingPad, { bay, index: landingPadIndex });
            }
        }
        this.landingPadProvider = new LandingPadProvider(allLandingPads);
        this.landingPadProvider.onStatusChanged.add(({ pad, status }) => {
            const padInfo = landingPadToLandingBay.get(pad);
            if (padInfo === undefined) {
                console.warn("Landing pad not found in landing bay map");
                return;
            }

            padInfo.bay.setLandingPadStatus(padInfo.index, status);
        });

        // center the space station on its center of mass
        const boundingVectors = this.getTransform().getHierarchyBoundingVectors();
        const centerWorld = boundingVectors.max.add(boundingVectors.min).scale(0.5);
        const deltaPosition = this.getTransform().getAbsolutePosition().subtract(centerWorld);

        this.getTransform()
            .getChildTransformNodes(true)
            .forEach((transform) => transform.position.addInPlace(deltaPosition));

        const extendSize = boundingVectors.max.subtract(boundingVectors.min).scale(0.5);
        this.boundingRadius = meters(Math.max(extendSize.x, extendSize.y, extendSize.z));
    }

    getLights(): ReadonlyArray<Light> {
        return this.sections.flatMap((section) => section.getLights());
    }

    getLandingPadProvider(): LandingPadProvider {
        return this.landingPadProvider;
    }

    getLandingBays(): Array<LandingBay> {
        return this.landingBays;
    }

    public getBoundingRadius(): Meters {
        return this.boundingRadius;
    }

    public computeCulling(camera: Camera): void {
        this.getTransform().setEnabled(isSizeOnScreenEnough(this, camera));
    }

    update(observerPosition: Vector3, deltaSeconds: Seconds): void {
        for (const section of this.sections) {
            section.update(observerPosition, deltaSeconds);
        }
    }

    getTransform(): TransformNode {
        return this.root;
    }

    dispose(): void {
        for (const section of this.sections) {
            section.dispose();
        }
        this.root.dispose();
    }
}

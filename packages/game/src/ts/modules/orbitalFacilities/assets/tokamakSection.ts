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

import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Axis } from "@babylonjs/core/Maths/math.axis";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox, CreateCylinder, Mesh } from "@babylonjs/core/Meshes";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsShapeType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import type { Scene } from "@babylonjs/core/scene";
import { cubicMeters, getRadiatorAreaForHeat, kelvin, meters, watts } from "@cosmos-journeyer/physics";

import { createRing } from "@/frontend/assets/procedural/helpers/ringBuilder";
import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import { createEnvironmentAggregate } from "@/frontend/helpers/havok";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";

import { getRgbFromTemperature } from "@/utils/specrend";

import type { FusionSectionModel } from "@/modules/orbitalFacilities/sections/fusion";
import type { StationSection } from "@/modules/orbitalFacilities/stationSection";

import { getFacilityLightIntensity } from "./facilityLight";
import { createRingHabitatMaterial } from "./habitats/ring/ringHabitatMaterial";

export class TokamakSection implements StationSection {
    private readonly attachment: Mesh;
    private attachmentAggregate: PhysicsAggregate | null = null;

    private readonly tokamak: Mesh;
    private tokamakAggregate: PhysicsAggregate | null = null;

    private readonly arms: Array<Mesh> = [];
    private readonly armAggregates: Array<PhysicsAggregate> = [];

    private readonly radiators: Array<Mesh> = [];
    private readonly radiatorAggregates: Array<PhysicsAggregate> = [];

    private readonly radiatorMaterial: PBRMaterial;

    private readonly lights: Array<PointLight> = [];

    constructor(model: FusionSectionModel, assets: RenderingAssets, scene: Scene) {
        const attachmentRadius = 35;
        const tessellation = 6;
        const attachmentSize = 300;

        this.attachment = CreateCylinder(
            "TokamakSectionRoot",
            {
                height: attachmentSize,
                diameter: attachmentRadius * 2,
                tessellation,
                cap: Mesh.NO_CAP,
            },
            scene,
        );
        this.attachment.convertToFlatShadedMesh();
        this.attachment.material = assets.materials.metalSection;
        const efficiency = 0.4;

        const requiredNetPowerOutput = model.netPowerOutput;

        const requiredPowerOutput = watts(requiredNetPowerOutput / efficiency);

        // https://www.slac.stanford.edu/slac/sass/talks/simeon_iter.pdf
        const iterPowerOutput = watts(500e6);
        const iterPlasmaVolume = cubicMeters(840);

        const fusionPowerDensity = iterPowerOutput / iterPlasmaVolume;
        const plasmaVolume = cubicMeters(requiredPowerOutput / fusionPowerDensity);

        const aspectRatio = 12;
        const elongation = 1.5;

        const minorRadius = meters(Math.cbrt(plasmaVolume / (2 * Math.PI ** 2 * aspectRatio * elongation)));
        const majorRadius = meters(aspectRatio * minorRadius);

        this.tokamak = createRing(majorRadius, 2 * minorRadius, 2 * minorRadius * elongation, 32, scene);
        this.tokamak.convertToFlatShadedMesh();
        this.tokamak.parent = this.getTransform();
        this.tokamak.material = createRingHabitatMaterial(
            meters(majorRadius - minorRadius),
            meters(2 * minorRadius),
            meters(2 * minorRadius * elongation),
            assets.textures.materials.metalPanels,
            scene,
        );

        const armCount = tessellation / 2;
        const armLength = majorRadius - attachmentRadius * Math.cos(Math.PI / tessellation) - minorRadius;
        const armThickness = Math.min(1.8 * minorRadius * elongation, 20);

        for (let i = 0; i < armCount; i++) {
            const theta = (2 * Math.PI * i) / armCount;

            const arm = CreateCylinder(
                `TokamakArm${i}`,
                {
                    height: armLength,
                    diameter: armThickness,
                    tessellation: 6,
                    cap: Mesh.NO_CAP,
                },
                scene,
            );
            arm.translate(Vector3.UpReadOnly, armLength / 2 + attachmentRadius * Math.cos(Math.PI / tessellation));
            arm.bakeCurrentTransformIntoVertices();
            arm.convertToFlatShadedMesh();
            arm.material = assets.materials.metalSection;
            arm.parent = this.getTransform();

            ensureRotationQuaternion(arm).copyFrom(
                Quaternion.RotationAxis(Axis.Y, theta).multiply(Quaternion.RotationAxis(Axis.X, Math.PI / 2)),
            );

            this.arms.push(arm);
        }

        const heatOutput = watts(requiredPowerOutput - requiredNetPowerOutput);
        // see DOI 10.1140/epja/i2008-10666-6 "Emissivity measurements of opaque gray bodies up to 2000 ◦C by a dual-frequency pyrometer"
        const radiatorTargetTemperature = kelvin(1300);
        const emissivity = 0.8;
        const radiatorArea = getRadiatorAreaForHeat(heatOutput, radiatorTargetTemperature, emissivity, true);
        const radiatorEmissiveColor = getRgbFromTemperature(radiatorTargetTemperature);

        this.radiatorMaterial = new PBRMaterial("RadiatorMaterial", scene);
        this.radiatorMaterial.metallic = 0.0;
        this.radiatorMaterial.roughness = 0.2;
        this.radiatorMaterial.albedoColor = Color3.FromHexString("#888888");
        this.radiatorMaterial.emissiveColor = new Color3(
            radiatorEmissiveColor.r,
            radiatorEmissiveColor.g,
            radiatorEmissiveColor.b,
        );
        this.radiatorMaterial.emissiveIntensity = 5;

        const radiatorWidth = 30;
        const radiatorCount = armCount * 3;
        for (let i = 0; i < radiatorCount; i++) {
            const radiatorDepth = radiatorArea / (radiatorWidth * radiatorCount);
            const radiator = CreateBox(
                `Radiator${i}`,
                {
                    height: 0.1,
                    width: radiatorWidth,
                    depth: radiatorDepth,
                },
                scene,
            );
            radiator.position.z = radiatorDepth / 2 + majorRadius + minorRadius;
            radiator.rotateAround(Vector3.Zero(), Vector3.Up(), 2 * Math.PI * (i / radiatorCount));
            radiator.parent = this.attachment;
            radiator.material = this.radiatorMaterial;
            this.radiators.push(radiator);

            const lightRange = meters(radiatorDepth * 5);
            const light = new PointLight(`RadiatorLight${i}`, radiator.position, scene, true);
            light.parent = this.attachment;
            light.diffuse = this.radiatorMaterial.emissiveColor;
            light.range = lightRange;
            light.intensity = getFacilityLightIntensity(lightRange);
            this.lights.push(light);
        }
    }

    getLights(): Array<PointLight> {
        return this.lights;
    }

    update(cameraWorldPosition: Vector3): void {
        const distanceToCamera = meters(
            Vector3.Distance(cameraWorldPosition, this.getTransform().getAbsolutePosition()),
        );

        const toggleDistance = 20e3;
        const hysteresisDistance = 10e3;

        if (distanceToCamera < toggleDistance && this.attachmentAggregate === null) {
            this.attachmentAggregate = createEnvironmentAggregate(
                this.attachment,
                PhysicsShapeType.MESH,
                this.getTransform().getScene(),
            );
            this.tokamakAggregate = createEnvironmentAggregate(
                this.tokamak,
                PhysicsShapeType.MESH,
                this.getTransform().getScene(),
            );
            for (const radiator of this.radiators) {
                const radiatorAggregate = createEnvironmentAggregate(
                    radiator,
                    PhysicsShapeType.BOX,
                    this.getTransform().getScene(),
                );
                this.radiatorAggregates.push(radiatorAggregate);
            }
            this.arms.forEach((arm) => {
                const armAggregate = createEnvironmentAggregate(
                    arm,
                    PhysicsShapeType.MESH,
                    this.getTransform().getScene(),
                );
                this.armAggregates.push(armAggregate);
            });
        } else if (distanceToCamera > toggleDistance + hysteresisDistance && this.attachmentAggregate !== null) {
            this.attachmentAggregate.dispose();
            this.attachmentAggregate = null;

            this.tokamakAggregate?.dispose();
            this.tokamakAggregate = null;

            for (const radiatorAggregate of this.radiatorAggregates) {
                radiatorAggregate.dispose();
            }
            this.radiatorAggregates.length = 0;

            this.armAggregates.forEach((armAggregate) => {
                armAggregate.dispose();
            });
            this.armAggregates.length = 0;
        }
    }

    public getTransform(): TransformNode {
        return this.attachment;
    }

    public dispose(): void {
        this.radiatorMaterial.dispose();

        this.attachment.dispose();
        this.attachmentAggregate?.dispose();
        this.attachmentAggregate = null;

        this.tokamak.dispose();
        this.tokamakAggregate?.dispose();
        this.tokamakAggregate = null;

        for (const light of this.lights) {
            light.dispose();
        }

        for (const radiator of this.radiators) {
            radiator.dispose();
        }
        this.radiators.length = 0;

        for (const radiatorAggregate of this.radiatorAggregates) {
            radiatorAggregate.dispose();
        }
        this.radiatorAggregates.length = 0;

        this.arms.forEach((arm) => {
            arm.dispose();
        });
        this.armAggregates.forEach((armAggregate) => {
            armAggregate.dispose();
        });
    }
}

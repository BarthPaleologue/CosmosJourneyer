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
import type { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Axis, Space } from "@babylonjs/core/Maths/math.axis";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh, Mesh } from "@babylonjs/core/Meshes";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsShapeType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import type { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";

import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import { createEnvironmentAggregate } from "@/frontend/helpers/havok";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";

import type { SolarSectionModel } from "@/modules/orbitalFacilities/sections/solar";
import type { StationSection } from "@/modules/orbitalFacilities/stationSection";
import { Settings } from "@/settings";

import { getFacilityLightIntensity } from "./facilityLight";
import { createMetalSectionMaterial } from "./metalSectionMaterial";

export class SolarSection implements StationSection {
    private readonly attachment: Mesh;
    private attachmentAggregate: PhysicsAggregate | null = null;

    private readonly arms: Array<Mesh> = [];
    private readonly armAggregates: Array<PhysicsAggregate> = [];

    private readonly solarPanels: Array<AbstractMesh> = [];
    private readonly solarPanelAggregates: Array<PhysicsAggregate> = [];

    private readonly metalSectionMaterial: Material;

    private readonly lights: Array<PointLight> = [];

    constructor(model: SolarSectionModel, assets: RenderingAssets, scene: Scene) {
        const axisCount = model.axisCount;

        let attachmentLength = 200;

        const requiredSurface = model.surface;

        if (axisCount === 1) {
            // in this case we will need a larger body to fit all the panels on the main attachment
            const sideSurface = requiredSurface / 2;
            const squareSideSize = Math.sqrt(sideSurface);

            attachmentLength = squareSideSize * 1.618;
        } else if (axisCount === 2) {
            attachmentLength = Math.sqrt(requiredSurface) * 1.2;
        }

        const attachmentRadius = 50;

        const attachmentTessellation = axisCount < 3 ? 6 : axisCount * 2;
        this.attachment = MeshBuilder.CreateCylinder(
            "SolarSectionAttachment",
            {
                diameter: attachmentRadius * 2,
                height: attachmentLength,
                tessellation: attachmentTessellation,
            },
            scene,
        );
        this.attachment.convertToFlatShadedMesh();

        this.metalSectionMaterial = createMetalSectionMaterial(
            "SolarSectionMetalMaterial",
            assets.textures.materials.metalPanels,
            scene,
        );
        this.attachment.material = this.metalSectionMaterial;

        const lampHeight = 30;
        const lightRadius = 5;
        const lightInstances = MeshBuilder.CreateCylinder(
            "utilitySectionLightMesh",
            { height: lampHeight, diameter: lightRadius * 2, tessellation: 6 },
            scene,
        );
        lightInstances.parent = this.getTransform();
        const lightMaterial = new StandardMaterial("utilitySectionLightMaterial", scene);
        lightMaterial.disableLighting = true;
        lightMaterial.emissiveColor = Color3.FromHexString(Settings.FACILITY_LIGHT_COLOR);
        lightInstances.material = lightMaterial;

        const lightPoints: Array<{ position: Vector3; rotation?: Quaternion; scale?: Vector3 }> = [];
        const lightYStep = 200;
        for (
            let lightY = -attachmentLength / 2 + lightYStep;
            lightY <= attachmentLength / 2 - lightYStep;
            lightY += lightYStep
        ) {
            for (let sideIndex = 0; sideIndex < attachmentTessellation; sideIndex += 2) {
                const theta = ((2 * Math.PI) / attachmentTessellation) * sideIndex + Math.PI / attachmentTessellation;
                const lightPosition = new Vector3(
                    (attachmentRadius + lightRadius) * Math.cos(theta) * Math.cos(Math.PI / attachmentTessellation),
                    lightY,
                    (attachmentRadius + lightRadius) * Math.sin(theta) * Math.cos(Math.PI / attachmentTessellation),
                );
                lightPoints.push({ position: lightPosition });
            }
        }

        if (axisCount === 1) {
            this.generateSpikePattern(
                this.getTransform(),
                attachmentLength,
                attachmentRadius,
                attachmentTessellation,
                requiredSurface,
                assets.materials.solarPanel,
            );
        } else if (axisCount === 2) {
            const secondaryArmLength = attachmentLength / 2.5;
            const secondaryArmTessellation = 6;
            const secondaryArmRadius = attachmentRadius;

            const secondaryArmCount = model.secondaryArmCount ?? 2;

            for (let secondaryArmIndex = 0; secondaryArmIndex < secondaryArmCount; secondaryArmIndex++) {
                const secondaryArm = MeshBuilder.CreateCylinder(
                    "Arm1",
                    {
                        height: secondaryArmLength,
                        diameter: secondaryArmRadius * 2,
                        tessellation: secondaryArmTessellation,
                    },
                    scene,
                );
                secondaryArm.convertToFlatShadedMesh();
                secondaryArm.parent = this.getTransform();
                secondaryArm.material = this.metalSectionMaterial;
                const rotation = Quaternion.RotationAxis(
                    Axis.Y,
                    (2 * Math.PI * secondaryArmIndex) / secondaryArmCount,
                ).multiply(Quaternion.RotationAxis(Axis.X, Math.PI / 2));
                ensureRotationQuaternion(secondaryArm).copyFrom(rotation);
                secondaryArm.translate(
                    Axis.Y,
                    secondaryArmLength / 2 + attachmentRadius * Math.cos(Math.PI / attachmentTessellation),
                );

                lightPoints.push(
                    ...this.getSecondaryArmLightPoints(
                        rotation,
                        secondaryArmLength,
                        secondaryArmRadius,
                        lightRadius,
                        secondaryArmTessellation,
                    ),
                );

                this.generateSpikePattern(
                    secondaryArm,
                    secondaryArmLength,
                    attachmentRadius / 2,
                    attachmentTessellation,
                    requiredSurface / secondaryArmCount,
                    assets.materials.solarPanel,
                );
            }
        } else if (axisCount >= 3) {
            const starPatternLightPoints = this.generateStarPattern(
                axisCount,
                requiredSurface,
                assets.materials.solarPanel,
            );
            lightPoints.push(...starPatternLightPoints);
        }

        this.addSolarPanelLightPoints(lightPoints);

        const lightInstanceBuffer = new Float32Array(lightPoints.length * 16);
        for (const [i, { position, rotation, scale }] of lightPoints.entries()) {
            lightInstanceBuffer.set(
                Matrix.Compose(scale ?? Vector3.OneReadOnly, rotation ?? Quaternion.Identity(), position).asArray(),
                i * 16,
            );
            const lightRange = meters(200);
            const light = new PointLight(`SolarSectionLight${i}`, position, scene, true);
            light.range = lightRange;
            light.parent = this.getTransform();
            light.diffuse = Color3.FromHexString(Settings.FACILITY_LIGHT_COLOR);
            light.intensity = getFacilityLightIntensity(lightRange);
            this.lights.push(light);
        }
        lightInstances.thinInstanceSetBuffer("matrix", lightInstanceBuffer, 16, true);
    }

    private getSecondaryArmLightPoints(
        rotation: Quaternion,
        armLength: number,
        armRadius: number,
        lightRadius: number,
        armTessellation: number,
    ): Array<{ position: Vector3; rotation: Quaternion }> {
        const lightPoints: Array<{ position: Vector3; rotation: Quaternion }> = [];
        const lightYStep = 200;
        for (let lightY = lightYStep; lightY <= armLength - lightYStep; lightY += lightYStep) {
            for (let sideIndex = 0; sideIndex < armTessellation; sideIndex += 2) {
                const theta = ((2 * Math.PI) / armTessellation) * sideIndex + Math.PI / armTessellation;
                const position = new Vector3(
                    (armRadius + lightRadius) * Math.cos(theta) * Math.cos(Math.PI / armTessellation),
                    lightY,
                    (armRadius + lightRadius) * Math.sin(theta) * Math.cos(Math.PI / armTessellation),
                );
                position.rotateByQuaternionToRef(rotation, position);

                lightPoints.push({ position, rotation });
            }
        }

        return lightPoints;
    }

    private generateSpikePattern(
        arm: TransformNode,
        armLength: number,
        armRadius: number,
        armTessellation: number,
        requiredSurface: number,
        solarPanelMaterial: Material,
    ): void {
        const scene = this.getTransform().getScene();
        const halfRequiredSurface = requiredSurface / 2;
        const armSize = armLength;
        const nbPanelsPerSide = Math.ceil(armSize / 1000);

        const gap = 200;

        const panelDimensionY = armSize / nbPanelsPerSide - gap;
        const panelDimensionX = halfRequiredSurface / armSize;

        for (let i = 0; i < nbPanelsPerSide; i++) {
            const panel1 = MeshBuilder.CreateBox(
                "SolarPanel1",
                {
                    height: 0.3,
                    width: panelDimensionY,
                    depth: panelDimensionX,
                },
                scene,
            );
            panel1.parent = arm;
            panel1.material = solarPanelMaterial;
            panel1.translate(Axis.Y, (panelDimensionY + gap) * (i - (nbPanelsPerSide - 1) / 2));
            panel1.translate(Axis.Z, panelDimensionX / 2 + armRadius * Math.cos(Math.PI / armTessellation));
            panel1.rotate(Axis.Z, Math.PI / 2);
            this.solarPanels.push(panel1);

            const panel2 = panel1.clone("SolarPanel2");
            panel2.rotateAround(Vector3.Zero(), Axis.X, Math.PI);
            this.solarPanels.push(panel2);
        }
    }

    private generateStarPattern(
        armCount: number,
        requiredSurface: number,
        solarPanelMaterial: Material,
    ): Array<{ position: Vector3; rotation: Quaternion }> {
        const scene = this.getTransform().getScene();

        const lightPoints: Array<{ position: Vector3; rotation: Quaternion }> = [];

        // there will be two solar array per arm, so the surface is distributed over 2*nbArms
        const surfacePerArm = requiredSurface / (2 * armCount);
        const squareSideSize = Math.sqrt(surfacePerArm);
        const armLength = squareSideSize * 2.618;
        for (let i = 0; i <= armCount; i++) {
            const armThickness = 100;
            const armTessellation = 6;
            const arm = MeshBuilder.CreateCylinder(
                `RingHabitatArm${i}`,
                {
                    height: armLength,
                    diameter: armThickness,
                    tessellation: armTessellation,
                },
                scene,
            );
            arm.position.y = armLength / 2;
            arm.bakeCurrentTransformIntoVertices();
            arm.convertToFlatShadedMesh();

            const theta = (i / armCount) * Math.PI * 2;
            const rotation = Quaternion.RotationAxis(Axis.Y, theta).multiply(
                Quaternion.RotationAxis(Axis.Z, Math.PI / 2),
            );
            ensureRotationQuaternion(arm).copyFrom(rotation);

            arm.parent = this.getTransform();
            arm.material = this.metalSectionMaterial;
            this.arms.push(arm);

            const lightYStepArm = 200;
            const lightRadius = 5;
            for (let lightY = lightYStepArm; lightY <= armLength - lightYStepArm; lightY += lightYStepArm) {
                for (let sideIndex = 0; sideIndex < armTessellation; sideIndex += 2) {
                    const thetaLight = ((2 * Math.PI) / armTessellation) * sideIndex + Math.PI / armTessellation;
                    const position = new Vector3(
                        (armThickness / 2 + lightRadius) * Math.cos(thetaLight) * Math.cos(Math.PI / armTessellation),
                        lightY,
                        (armThickness / 2 + lightRadius) * Math.sin(thetaLight) * Math.cos(Math.PI / armTessellation),
                    );
                    position.rotateByQuaternionToRef(rotation, position);

                    lightPoints.push({ position, rotation });
                }
            }

            const armOffset = (armCount * 0.3 * surfacePerArm) / armLength;
            const hexagonOffset = armThickness * (1 - Math.sqrt(3) / 2);

            const solarPanel1 = MeshBuilder.CreateBox(
                "SolarPanel1",
                {
                    height: 0.3,
                    width: armLength,
                    depth: surfacePerArm / armLength,
                },
                scene,
            );
            solarPanel1.rotate(Axis.Z, Math.PI / 2, Space.LOCAL);
            solarPanel1.parent = arm;
            solarPanel1.translate(Axis.X, armOffset + armLength / 2);
            solarPanel1.translate(Axis.Z, 0.5 * (surfacePerArm / armLength + armThickness - hexagonOffset));
            solarPanel1.material = solarPanelMaterial;
            this.solarPanels.push(solarPanel1);

            const solarPanel2 = solarPanel1.clone("SolarPanel2");
            solarPanel2.rotateAround(Vector3.Zero(), Axis.Y, Math.PI);
            this.solarPanels.push(solarPanel2);
        }

        return lightPoints;
    }

    private addSolarPanelLightPoints(
        lightPoints: Array<{ position: Vector3; rotation?: Quaternion; scale?: Vector3 }>,
    ): void {
        if (this.solarPanels.length === 0) {
            return;
        }

        const attachment = this.getTransform();
        attachment.computeWorldMatrix(true);
        const attachmentWorldInverse = attachment.getWorldMatrix().clone().invert();
        const attachmentRotation = attachment.absoluteRotationQuaternion;
        const panelLightScale = new Vector3(1, 0.35, 1);

        this.solarPanels.forEach((panel) => {
            panel.computeWorldMatrix(true);
            const panelWorldMatrix = panel.getWorldMatrix();
            const panelWorldRotation = panel.absoluteRotationQuaternion;
            const panelRotation = attachmentRotation.clone().conjugate().multiply(panelWorldRotation);
            const { extendSize } = panel.getBoundingInfo().boundingBox;

            const panelHalfWidth = extendSize.x;
            const panelHalfDepth = extendSize.z;
            const outlineLightStep = 200;
            const lightsAlongWidth = Math.max(2, Math.floor((panelHalfWidth * 2) / outlineLightStep));
            const lightsAlongDepth = Math.max(2, Math.floor((panelHalfDepth * 2) / outlineLightStep));

            const localOffsets: Array<Vector3> = [];

            for (let i = 0; i <= lightsAlongWidth; i += 2) {
                const t = i / lightsAlongWidth;
                const x = -panelHalfWidth + t * panelHalfWidth * 2;
                localOffsets.push(new Vector3(x, 0, panelHalfDepth));
                localOffsets.push(new Vector3(x, 0, -panelHalfDepth));
            }

            for (let i = 0; i <= lightsAlongDepth; i += 2) {
                const t = i / lightsAlongDepth;
                const z = -panelHalfDepth + t * panelHalfDepth * 2;
                localOffsets.push(new Vector3(panelHalfWidth, 0, z));
                localOffsets.push(new Vector3(-panelHalfWidth, 0, z));
            }

            localOffsets.forEach((localOffset) => {
                const worldPosition = Vector3.TransformCoordinates(localOffset, panelWorldMatrix);
                const attachmentLocalPosition = Vector3.TransformCoordinates(worldPosition, attachmentWorldInverse);
                lightPoints.push({
                    position: attachmentLocalPosition,
                    rotation: panelRotation,
                    scale: panelLightScale,
                });
            });
        });
    }

    getLights(): Array<PointLight> {
        return this.lights;
    }

    update(cameraWorldPosition: Vector3): void {
        const distanceToCamera = meters(
            Vector3.Distance(cameraWorldPosition, this.getTransform().getAbsolutePosition()),
        );

        if (distanceToCamera < 350e3 && this.attachmentAggregate === null) {
            this.attachmentAggregate = createEnvironmentAggregate(
                this.attachment,
                PhysicsShapeType.MESH,
                this.getTransform().getScene(),
            );
            this.arms.forEach((arm) => {
                const armAggregate = createEnvironmentAggregate(
                    arm,
                    PhysicsShapeType.MESH,
                    this.getTransform().getScene(),
                );
                this.armAggregates.push(armAggregate);
            });
            this.solarPanels.forEach((solarPanel) => {
                const solarPanelAggregate = createEnvironmentAggregate(
                    solarPanel,
                    PhysicsShapeType.BOX,
                    this.getTransform().getScene(),
                );
                this.solarPanelAggregates.push(solarPanelAggregate);
            });
        } else if (distanceToCamera > 360e3 && this.attachmentAggregate !== null) {
            this.attachmentAggregate.dispose();
            this.attachmentAggregate = null;

            this.armAggregates.forEach((armAggregate) => {
                armAggregate.dispose();
            });
            this.armAggregates.length = 0;

            this.solarPanelAggregates.forEach((solarPanelAggregate) => {
                solarPanelAggregate.dispose();
            });
            this.solarPanelAggregates.length = 0;
        }
    }

    public getTransform(): TransformNode {
        return this.attachment;
    }

    public dispose(): void {
        this.attachment.dispose();
        this.attachmentAggregate?.dispose();
        this.attachmentAggregate = null;

        for (const light of this.lights) {
            light.dispose();
        }

        this.arms.forEach((arm) => {
            arm.dispose();
        });
        this.armAggregates.forEach((armAggregate) => {
            armAggregate.dispose();
        });

        this.solarPanels.forEach((solarPanel) => {
            solarPanel.dispose();
        });
        this.solarPanelAggregates.forEach((solarPanelAggregate) => {
            solarPanelAggregate.dispose();
        });

        this.metalSectionMaterial.dispose();
    }
}

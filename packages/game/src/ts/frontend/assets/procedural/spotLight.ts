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

import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";

import type { Transformable } from "@/frontend/universe/architecture/transformable";

import { InstanceGlowMaterial } from "../materials/instanceGlow";

const DiskColorStride = 4;

export type ProceduralSpotLightInstanceData = {
    rootPosition: Vector3;
    upDirection?: Vector3;
    lookAtTarget: Vector3;
    color: Color3;
    intensity: number;
    range?: number;
    lampSize?: number;
    postHeight?: number;
    postDiameter?: number;
};

export class ProceduralSpotLightInstances implements Transformable {
    private readonly root: TransformNode;
    private readonly lampPost: Mesh;
    private readonly lightCap: Mesh;
    private readonly lightDisk: Mesh;
    private readonly lightDiskRadius: number;
    private diskColors = new Float32Array(0);

    readonly lights: Array<SpotLight> = [];

    private readonly aperture: number;

    private readonly scene: Scene;

    constructor(lightAperture: number, scene: Scene) {
        this.root = new TransformNode("ProceduralSpotLightInstancesRoot", scene);

        this.lampPost = MeshBuilder.CreateCylinder(
            "Lamp Post",
            {
                diameter: 1,
                height: 1,
            },
            scene,
        );
        this.lampPost.translate(Vector3.UpReadOnly, 0.5);
        this.lampPost.bakeCurrentTransformIntoVertices();
        this.lampPost.parent = this.root;

        const lampPostMaterial = new PBRMaterial("LampPostMaterial", scene);
        lampPostMaterial.metallic = 1;
        lampPostMaterial.roughness = 0.4;
        this.lampPost.material = lampPostMaterial;

        this.aperture = lightAperture;
        this.scene = scene;

        this.lightCap = MeshBuilder.CreateCylinder(
            "Light Cap",
            {
                diameterBottom: Math.tan(lightAperture / 2),
                diameterTop: Math.tan(lightAperture / 2) * 2,
                height: 1,
            },
            scene,
        );
        this.lightCap.translate(Vector3.UpReadOnly, 0.5);
        this.lightCap.bakeCurrentTransformIntoVertices();
        this.lightCap.parent = this.root;

        const lightCapMaterial = new PBRMaterial("LightCapMaterial", scene);
        lightCapMaterial.metallic = 1;
        lightCapMaterial.roughness = 0.2;
        this.lightCap.material = lightCapMaterial;

        this.lightDiskRadius = Math.tan(lightAperture / 2) * 0.8;
        this.lightDisk = MeshBuilder.CreateDisc(
            "Light Disk",
            {
                radius: this.lightDiskRadius,
            },
            scene,
        );
        this.lightDisk.rotate(Vector3.RightReadOnly, Math.PI / 2);
        this.lightDisk.translate(Vector3.RightHandedForwardReadOnly, 1);
        this.lightDisk.bakeCurrentTransformIntoVertices();
        this.lightDisk.parent = this.root;

        const lightDiskMaterial = new InstanceGlowMaterial(scene).get();
        lightDiskMaterial.zOffset = -2;

        this.lightDisk.material = lightDiskMaterial;
    }

    setInstances(instanceData: ReadonlyArray<ProceduralSpotLightInstanceData>): void {
        const instanceCount = instanceData.length;
        const postTransforms = new Float32Array(instanceCount * 16);
        const lampTransforms = new Float32Array(instanceCount * 16);
        this.diskColors = new Float32Array(instanceCount * DiskColorStride);
        for (const [
            i,
            { rootPosition, upDirection, lookAtTarget, color, intensity, range, lampSize, postHeight, postDiameter },
        ] of instanceData.entries()) {
            const upDirectionFinal = upDirection ?? Vector3.UpReadOnly;
            const postScaling = new Vector3(postDiameter ?? 0.4, postHeight ?? 1, postDiameter ?? 0.4);
            const postTransform = Matrix.Compose(
                postScaling,
                Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, upDirectionFinal, Quaternion.Identity()),
                rootPosition,
            );
            postTransform.copyToArray(postTransforms, i * 16);

            const lampScale = lampSize ?? 0.5;
            const lampScaling = Vector3.One().scaleInPlace(lampScale);
            const lampPosition = rootPosition.add(upDirectionFinal.scale(postHeight ?? 1));
            const lightDirection = lookAtTarget.subtract(lampPosition).normalize();
            const lampTransform = Matrix.Compose(
                lampScaling,
                Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, lightDirection, Quaternion.Identity()),
                lampPosition,
            );
            lampTransform.copyToArray(lampTransforms, i * 16);

            this.writeDiskColor(i, color, intensity, lampScale);

            const light = new SpotLight(
                "ProceduralSpotLight",
                lampPosition,
                lightDirection,
                this.aperture,
                2,
                this.scene,
                true,
            );
            light.diffuse = color;
            light.range = range ?? 10;
            light.intensity = intensity;
            light.parent = this.root;
            this.lights.push(light);
        }

        this.lampPost.thinInstanceSetBuffer("matrix", postTransforms, 16, true);
        this.lightCap.thinInstanceSetBuffer("matrix", lampTransforms, 16, true);
        this.lightDisk.thinInstanceSetBuffer("matrix", lampTransforms, 16, true);
        this.lightDisk.thinInstanceSetBuffer("color", this.diskColors, DiskColorStride, false);
    }

    getTransform(): TransformNode {
        return this.root;
    }

    setColorAt(index: number, color: Color3, lampScale: number): void {
        const light = this.lights[index];
        if (light === undefined) {
            console.warn(`No light found at index ${index}`);
            return;
        }

        this.writeDiskColor(index, color, light.intensity, lampScale);
        this.lightDisk.thinInstancePartialBufferUpdate("color", 1, index);
        light.diffuse = color;
    }

    private writeDiskColor(index: number, tint: Readonly<Color3>, intensity: number, lampScale: number): void {
        const diskArea = Math.PI * (this.lightDiskRadius * lampScale) ** 2;
        const diskDataOffset = index * DiskColorStride;
        tint.scale(Math.fround(intensity / diskArea)).toArray(this.diskColors, diskDataOffset);
        this.diskColors[diskDataOffset + 3] = 1;
    }

    dispose(): void {
        for (const light of this.lights) {
            light.dispose();
        }

        this.lampPost.dispose(false, true);
        this.lightCap.dispose(false, true);
        this.lightDisk.dispose(false, true);
        this.root.dispose();
    }
}

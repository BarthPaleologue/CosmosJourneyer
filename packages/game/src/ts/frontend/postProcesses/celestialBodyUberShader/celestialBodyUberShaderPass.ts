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

import type { Camera } from "@babylonjs/core/Cameras/camera";
import { Constants } from "@babylonjs/core/Engines/constants";
import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Effect } from "@babylonjs/core/Materials/effect";
import { EffectWrapper } from "@babylonjs/core/Materials/effectRenderer";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
import type { Scene } from "@babylonjs/core/scene";
import { meters, seconds } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";

import type { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { AtmosphereTransmittanceLut } from "@/frontend/postProcesses/atmosphere/atmosphereTransmittanceLut";
import type { AtmosphereUniforms } from "@/frontend/postProcesses/atmosphere/atmosphereUniforms";
import { CloudsSamplerNames, CloudsUniformNames } from "@/frontend/postProcesses/clouds/cloudsUniforms";
import type { CloudsUniforms } from "@/frontend/postProcesses/clouds/cloudsUniforms";
import type { OceanUniforms } from "@/frontend/postProcesses/ocean/oceanUniforms";
import { RingsSamplerNames, RingsUniformNames } from "@/frontend/postProcesses/rings/ringsUniform";
import type { RingsUniforms } from "@/frontend/postProcesses/rings/ringsUniform";
import { CameraUniformNames, setCameraUniforms } from "@/frontend/postProcesses/uniforms/cameraUniforms";
import { ObjectUniformNames, setObjectUniforms } from "@/frontend/postProcesses/uniforms/objectUniforms";
import { SamplerUniformNames, setSamplerUniforms } from "@/frontend/postProcesses/uniforms/samplerUniforms";
import {
    setSphereShadowCasterUniforms,
    SphereShadowCasterUniformNames,
} from "@/frontend/postProcesses/uniforms/sphereShadowCasterUniforms";
import type { SphereShadowCaster } from "@/frontend/postProcesses/uniforms/sphereShadowCasterUniforms";
import {
    setStellarObjectUniforms,
    StellarObjectUniformNames,
} from "@/frontend/postProcesses/uniforms/stellarObjectUniforms";
import type { UpdatablePostProcess } from "@/frontend/postProcesses/updatablePostProcess";

import type { MatterJetsSettings } from "./matterJetsSettings";

import celestialBodyUberShaderFragment from "@shaders/celestialBodyUberShaderFragment.glsl";

const UberShaderUniformNames = {
    BODY_EMITS_LIGHT: "bodyEmitsLight",
    ELAPSED_SECONDS: "elapsedSeconds",
} as const;

const MatterJetsUniformNames = {
    INVERSE_ROTATION: "inverse_rotation",
    DIPOLE_TILT: "dipole_tilt",
} as const;

const AtmosphereTransmittanceSampler = "atmosphere_transmittanceLut";

export type CelestialBodyUberShaderFeatures = {
    readonly matterJets: MatterJetsSettings | null;
    readonly atmosphere: AtmosphereUniforms | null;
    readonly clouds: CloudsUniforms | null;
    readonly ocean: OceanUniforms | null;
    readonly rings: RingsUniforms | null;
};

export type CelestialBodyUberShaderBody = {
    readonly transform: TransformNode;
    readonly boundingRadius: number;
    readonly emitsLight: boolean;
};

export type CelestialBodyUberShaderLighting = {
    readonly stellarObjects: ReadonlyArray<DirectionalLight>;
    readonly shadowCasters: ReadonlyArray<SphereShadowCaster>;
};

export class CelestialBodyUberShaderPass implements UpdatablePostProcess {
    private readonly postProcess: PostProcess;

    private activeCamera: Camera | null = null;

    private elapsedSeconds = seconds(0);

    private readonly matterJetsInverseRotation = Matrix.Identity();

    readonly features: CelestialBodyUberShaderFeatures;

    constructor(
        body: CelestialBodyUberShaderBody,
        features: Partial<CelestialBodyUberShaderFeatures>,
        lighting: CelestialBodyUberShaderLighting,
        depthRendererManager: DepthRendererManager,
        scene: Scene,
    ) {
        const bodyTransform = body.transform;
        const enabledFeatures: CelestialBodyUberShaderFeatures = {
            matterJets: features.matterJets ?? null,
            atmosphere: features.atmosphere ?? null,
            clouds: features.clouds ?? null,
            ocean: features.ocean ?? null,
            rings: features.rings ?? null,
        };

        const shaderName = "celestialBodyUberShader";
        Effect.ShadersStore[`${shaderName}FragmentShader`] ??= celestialBodyUberShaderFragment;

        const uniforms: Array<string> = [
            ...Object.values(ObjectUniformNames),
            ...Object.values(StellarObjectUniformNames),
            ...Object.values(CameraUniformNames),
            UberShaderUniformNames.ELAPSED_SECONDS,
        ];
        const samplers: Array<string> = [...Object.values(SamplerUniformNames)];
        const defines: Array<string> = [];

        if (enabledFeatures.matterJets !== null) {
            uniforms.push(...Object.values(MatterJetsUniformNames));
            defines.push("#define HAS_MATTER_JETS");
        }

        const atmosphere = enabledFeatures.atmosphere;
        if (atmosphere !== null) {
            uniforms.push(...atmosphere.getUniformNames());
            samplers.push(AtmosphereTransmittanceSampler);
        }

        if (enabledFeatures.clouds !== null) {
            uniforms.push(...Object.values(CloudsUniformNames));
            samplers.push(...Object.values(CloudsSamplerNames));
            defines.push("#define HAS_CLOUDS");
        }

        if (enabledFeatures.ocean !== null) {
            uniforms.push(...enabledFeatures.ocean.getUniformNames());
            samplers.push(...enabledFeatures.ocean.getSamplerNames());
            defines.push("#define HAS_OCEAN");
        }

        if (enabledFeatures.rings !== null) {
            uniforms.push(
                ...Object.values(RingsUniformNames),
                ...Object.values(SphereShadowCasterUniformNames),
                UberShaderUniformNames.BODY_EMITS_LIGHT,
            );
            samplers.push(...Object.values(RingsSamplerNames));
            defines.push("#define HAS_RINGS");
        }

        const name = `${bodyTransform.name}CelestialBodyUberShaderPass`;
        const engine = scene.getEngine();
        const atmosphereDefines = [...defines, "#define HAS_ATMOSPHERE"].join("\n");
        this.postProcess = new PostProcess(
            name,
            shaderName,
            uniforms,
            samplers,
            1,
            null,
            Texture.BILINEAR_SAMPLINGMODE,
            engine,
            false,
            defines.join("\n"),
            Constants.TEXTURETYPE_HALF_FLOAT,
        );

        this.features = enabledFeatures;

        let atmosphereTexture: Texture | null = null;
        if (atmosphere !== null) {
            const lut = new AtmosphereTransmittanceLut(scene, atmosphere, meters(body.boundingRadius));
            let pendingAtmosphereEffect: EffectWrapper | null = new EffectWrapper({
                name,
                engine,
                fragmentShader: shaderName,
                useShaderStore: true,
                useAsPostProcess: true,
                uniforms,
                samplers,
                defines: atmosphereDefines,
            });

            const activation = this.postProcess.onActivateObservable.add(() => {
                const texture = lut.getGeneratedTexture();
                if (texture === null || pendingAtmosphereEffect?.isReady() !== true) {
                    return;
                }

                // Reuse the compiled effect from Babylon's cache before releasing the temporary wrapper.
                this.postProcess.updateEffect(atmosphereDefines);
                pendingAtmosphereEffect.dispose();
                pendingAtmosphereEffect = null;
                atmosphereTexture = texture;
                // Defer removal so Babylon still calls the remaining activation observers this frame.
                activation.remove(true);
            });

            this.postProcess.onDisposeObservable.addOnce(() => {
                activation.remove();
                pendingAtmosphereEffect?.dispose();
                lut.dispose();
            });
        }

        this.postProcess.onActivateObservable.add((camera) => {
            this.activeCamera = camera;
        });

        this.postProcess.onApplyObservable.add((effect) => {
            if (this.activeCamera === null) {
                console.warn("Camera is null");
                return;
            }

            const floatingOriginOffset = scene.floatingOriginOffset;
            const floatingOriginEnabled = scene.floatingOriginMode;

            setCameraUniforms(effect, this.activeCamera, floatingOriginEnabled);
            setStellarObjectUniforms(effect, lighting.stellarObjects);
            setObjectUniforms(effect, bodyTransform, body.boundingRadius, floatingOriginOffset);
            effect.setFloat(UberShaderUniformNames.ELAPSED_SECONDS, this.elapsedSeconds);

            if (atmosphere !== null && atmosphereTexture !== null) {
                atmosphere.setScatteringUniforms(effect);
                effect.setTexture(AtmosphereTransmittanceSampler, atmosphereTexture);
            }

            if (enabledFeatures.matterJets !== null) {
                bodyTransform.getWorldMatrix().getRotationMatrixToRef(this.matterJetsInverseRotation);
                this.matterJetsInverseRotation.transposeToRef(this.matterJetsInverseRotation);

                effect.setMatrix(MatterJetsUniformNames.INVERSE_ROTATION, this.matterJetsInverseRotation);
                effect.setFloat(MatterJetsUniformNames.DIPOLE_TILT, enabledFeatures.matterJets.dipoleTilt);
            }

            if (enabledFeatures.ocean !== null) {
                enabledFeatures.ocean.setUniforms(effect, bodyTransform);
                enabledFeatures.ocean.setSamplers(effect);
            }

            if (enabledFeatures.clouds !== null) {
                enabledFeatures.clouds.setUniforms(effect);
                enabledFeatures.clouds.setSamplers(effect);
            }

            if (enabledFeatures.rings !== null) {
                enabledFeatures.rings.setUniforms(effect);
                enabledFeatures.rings.setSamplers(effect);
                setSphereShadowCasterUniforms(effect, lighting.shadowCasters, floatingOriginOffset);
                effect.setBool(UberShaderUniformNames.BODY_EMITS_LIGHT, body.emitsLight);
            }

            setSamplerUniforms(effect, this.activeCamera, depthRendererManager);
        });
    }

    public update(deltaSeconds: Seconds): void {
        this.elapsedSeconds = seconds((this.elapsedSeconds + deltaSeconds) % (24 * 60 * 60));
    }

    get(): PostProcess {
        return this.postProcess;
    }

    dispose(camera: Camera): void {
        this.postProcess.dispose(camera);
    }
}

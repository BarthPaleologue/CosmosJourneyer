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

import { Color4, FreeCamera, GlowLayer, Quaternion, TransformNode, Vector3 } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Scene } from "@babylonjs/core/scene";
import { radians } from "@cosmos-journeyer/physics";
import type { Radians } from "@cosmos-journeyer/physics";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { SpaceDots } from "@/frontend/assets/procedural/spaceDots";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";

const DEFAULT_THROTTLE = 0.6;
const DEFAULT_YAW: Radians = radians(0);
const DEFAULT_PITCH: Radians = radians(0);
const DEFAULT_ROLL = 0;

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for tuning the space-dots motion effect.
 */
export async function createSpaceDotsScene(
    engine: AbstractEngine,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0, 0, 0, 1);

    const camera = new FreeCamera("camera", new Vector3(0, 0, 80), scene);
    camera.setTarget(new Vector3(0, 0, -80));
    camera.minZ = 0.1;
    camera.attachControl();

    const carrier = new TransformNode("spaceDotsCarrier", scene);
    ensureRotationQuaternion(carrier);

    const spaceDots = new SpaceDots(scene);
    spaceDots.getTransform().parent = carrier;
    spaceDots.setThrottle(DEFAULT_THROTTLE);
    spaceDots.setSteering(DEFAULT_YAW, DEFAULT_PITCH);
    const controls = createControlPanel(spaceDots, carrier);

    new GlowLayer("glow", scene);

    scene.onBeforeRenderObservable.add(() => {
        if (controls.isPaused()) {
            return;
        }

        const deltaSeconds = getDeltaSeconds(engine);
        spaceDots.update(deltaSeconds);
    });

    attachImageProcessingPipeline(scene, [camera]);

    return Promise.resolve(scene);
}

/**
 * @param title - Control label.
 * @param min - Lower bound.
 * @param max - Upper bound.
 * @param step - Value increment.
 * @param initialValue - Starting value.
 * @param onInput - Returns the displayed text; called initially and on input.
 * @returns Labeled range input.
 */
function createSlider(
    title: string,
    min: number,
    max: number,
    step: number,
    initialValue: number,
    onInput: (value: number) => string,
): HTMLElement {
    const wrapper = document.createElement("label");
    wrapper.style.display = "grid";
    wrapper.style.gap = "0.35rem";

    const titleElement = document.createElement("span");
    titleElement.textContent = title;
    titleElement.style.fontSize = "0.9rem";
    titleElement.style.fontWeight = "600";
    wrapper.appendChild(titleElement);

    const valueElement = document.createElement("span");
    valueElement.style.fontFamily = "monospace";
    valueElement.style.fontSize = "0.75rem";
    valueElement.style.opacity = "0.8";
    wrapper.appendChild(valueElement);

    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(initialValue);
    input.addEventListener("input", () => {
        valueElement.textContent = onInput(Number(input.value));
    });
    wrapper.appendChild(input);

    valueElement.textContent = onInput(initialValue);

    return wrapper;
}

/**
 * @param label - Initial button text.
 * @param onClick - Returns the new button text after a click.
 * @returns Button that updates its label from the click result.
 */
function createButton(label: string, onClick: () => string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.style.padding = "0.65rem 0.8rem";
    button.style.border = "1px solid rgba(255, 255, 255, 0.15)";
    button.style.borderRadius = "0.65rem";
    button.style.background = "rgba(255, 255, 255, 0.08)";
    button.style.color = "white";
    button.style.cursor = "pointer";
    button.style.fontFamily = "monospace";
    button.style.fontSize = "0.85rem";
    button.addEventListener("click", () => {
        button.textContent = onClick();
    });

    return button;
}

/**
 * @param spaceDots - Motion effect to control.
 * @param carrier - Transform steered by yaw and pitch.
 * @returns Steering controls and a query for pause state.
 */
function createControlPanel(
    spaceDots: SpaceDots,
    carrier: TransformNode,
): { panel: HTMLDivElement; isPaused: () => boolean } {
    let paused = false;
    let yaw = DEFAULT_YAW;
    let pitch = DEFAULT_PITCH;

    const panel = document.createElement("div");
    panel.style.position = "fixed";
    panel.style.top = "1rem";
    panel.style.right = "1rem";
    panel.style.display = "grid";
    panel.style.gap = "0.9rem";
    panel.style.width = "18rem";
    panel.style.padding = "1rem";
    panel.style.border = "1px solid rgba(255, 255, 255, 0.15)";
    panel.style.borderRadius = "0.75rem";
    panel.style.background = "rgba(5, 10, 20, 0.72)";
    panel.style.color = "white";
    panel.style.fontFamily = "monospace";

    panel.appendChild(
        createSlider("Throttle", 0, 1, 0.01, DEFAULT_THROTTLE, (value) => {
            spaceDots.setThrottle(value);
            return `throttle = ${value.toFixed(2)}`;
        }),
    );

    panel.appendChild(
        createSlider("Yaw bend", -1, 1, 0.01, DEFAULT_YAW, (value) => {
            yaw = radians(value);
            spaceDots.setSteering(yaw, pitch);
            return `yaw = ${value.toFixed(2)}`;
        }),
    );

    panel.appendChild(
        createSlider("Pitch bend", -1, 1, 0.01, DEFAULT_PITCH, (value) => {
            pitch = radians(value);
            spaceDots.setSteering(yaw, pitch);
            return `pitch = ${value.toFixed(2)}`;
        }),
    );

    panel.appendChild(
        createSlider("Ship roll", -180, 180, 1, DEFAULT_ROLL, (value) => {
            Quaternion.FromEulerAnglesToRef(0, 0, (value * Math.PI) / 180, ensureRotationQuaternion(carrier));
            return `roll = ${value.toFixed(0)} deg`;
        }),
    );

    panel.appendChild(
        createButton("Pause time", () => {
            paused = !paused;
            return paused ? "Resume time" : "Pause time";
        }),
    );

    document.body.appendChild(panel);
    return {
        panel,
        isPaused: () => paused,
    };
}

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

import {
    ArcRotateCamera,
    Axis,
    DirectionalLight,
    HemisphericLight,
    Matrix,
    MeshBuilder,
    PBRMaterial,
    PhysicsAggregate,
    PhysicsBody,
    PhysicsEngine,
    PhysicsMotionType,
    PhysicsShapeBox,
    PhysicsShapeType,
    Quaternion,
    TransformNode,
    Vector3,
} from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { NodeMaterial } from "@babylonjs/core/Materials/Node/nodeMaterial";
import { Scene } from "@babylonjs/core/scene";
import {
    add,
    builtinAttribute,
    createBslMaterial,
    getInstanceData,
    hash11,
    hslToRgb,
    mul,
    outputFragColor,
    outputVertexPosition,
    pbr,
    remap,
    transformDirection,
    transformPosition,
    uniformCameraPosition,
    uniformView,
    uniformViewProjection,
    uniformWorld,
    vec3,
} from "babylonjs-shading-language";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { createCheckerboardMaterial } from "@/frontend/assets/materials/checkerboard";
import { loadHumanoidPrefabs } from "@/frontend/assets/objects/humanoids";
import { CharacterControls } from "@/frontend/controls/characterControls/characterControls";
import { CharacterInputs } from "@/frontend/controls/characterControls/characterControlsInputs";
import { HumanoidAvatar } from "@/frontend/controls/characterControls/humanoidAvatar";
import { getDeltaSeconds } from "@/frontend/helpers/time";

import { addToWindow, enablePhysics, enableShadows } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Minimal scene for playground experiments.
 */
export async function createBabelScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;

    const sun = new DirectionalLight("sun", new Vector3(-1, -1, 0).normalize(), scene);
    const ambient = new HemisphericLight("ambient", Vector3.Up(), scene);
    ambient.intensity = 0.2;

    const physicsEngine = await enablePhysics(scene);

    enableShadows(sun);

    createShelfRange(scene);

    const range2 = createShelfRange(scene);
    range2.position.x = 10;

    const ground = MeshBuilder.CreateGround("ground", { width: 256, height: 256 }, scene);
    const groundAggregate = new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0 }, scene);
    ground.material = createCheckerboardMaterial(scene);

    const humanoids = await loadHumanoidPrefabs(scene, progressMonitor);
    const characterResult = humanoids.placeholder.spawn();
    if (!characterResult.success) {
        throw new Error(characterResult.error);
    }

    const avatar = new HumanoidAvatar(characterResult.value, physicsEngine, scene);
    const characterControls = new CharacterControls(avatar, scene);
    characterControls.getTransform().position.x = 5;
    characterControls.getTransform().rotationQuaternion ??= Quaternion.Identity();
    characterControls.getTransform().rotationQuaternion?.copyFrom(Quaternion.RotationAxis(Axis.Y, -Math.PI / 2));

    characterControls.getActiveCamera().attachControl();
    characterControls.getActiveCamera().minZ = 0.1;
    CharacterInputs.setEnabled(true);

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);
        characterControls.update(deltaSeconds);
    });

    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ ,.";
    const bookLength = 3200;

    addToWindow("permute", permute);
    addToWindow("book", (n: bigint) => generateBabelBook(n, alphabet, bookLength));

    return scene;
}

function createShelfRange(scene: Scene) {
    const shelvingRange = new TransformNode("shelvingRange", scene);

    const bayCount = 16;
    const baySize = 1;
    const rangeSize = bayCount * baySize;

    const shelfCount = 6;
    const shelfSpacing = 0.3;
    const shelvesYOffset = 0.15;
    const shelfExtent = 0.25;
    const rangeHeight = shelvesYOffset + shelfCount * shelfSpacing;

    const baySideWallsPositions = new Float32Array(16 * bayCount * 2);
    const baySideWallThickness = 0.02;
    const baySideWalls = MeshBuilder.CreateBox(
        "baySideWalls",
        { depth: baySideWallThickness, height: rangeHeight, width: shelfExtent },
        scene,
    );
    baySideWalls.position.y = rangeHeight / 2;
    baySideWalls.bakeCurrentTransformIntoVertices();
    baySideWalls.parent = shelvingRange;

    const shelfPositions = new Float32Array(16 * bayCount * shelfCount);
    const shelfThickness = 0.02;
    const shelves = MeshBuilder.CreateBox(
        "shelf",
        { width: shelfExtent, height: shelfThickness, depth: baySize },
        scene,
    );
    shelves.position.y = -shelfThickness / 2;
    shelves.bakeCurrentTransformIntoVertices();
    shelves.parent = shelvingRange;

    const bookCountPerShelf = 32;
    const bookCountPerBay = shelfCount * bookCountPerShelf;
    const bookCountPerRange = bayCount * bookCountPerBay;
    const bookThickness = 0.02;
    const bookPositions = new Float32Array(bookCountPerRange * 16);
    const books = MeshBuilder.CreateBox("book", { width: 0.15, height: 0.25, depth: bookThickness }, scene);
    books.position.y = 0.125;
    books.bakeCurrentTransformIntoVertices();
    books.parent = shelvingRange;

    for (let bayIndex = 0; bayIndex < bayCount; bayIndex++) {
        const zOffset = bayIndex * baySize - rangeSize / 2 + baySize / 2;
        const wall1 = zOffset - baySize / 2 + baySideWallThickness / 2;
        Matrix.Compose(Vector3.OneReadOnly, Quaternion.Identity(), new Vector3(0, 0, wall1)).copyToArray(
            baySideWallsPositions,
            bayIndex * 2 * 16,
        );
        const wall2 = zOffset + baySize / 2 - baySideWallThickness / 2;
        Matrix.Compose(Vector3.OneReadOnly, Quaternion.Identity(), new Vector3(0, 0, wall2)).copyToArray(
            baySideWallsPositions,
            (bayIndex * 2 + 1) * 16,
        );
        for (let shelfIndex = 0; shelfIndex < shelfCount; shelfIndex++) {
            const shelfRangeIndex = bayIndex * shelfCount + shelfIndex;
            Matrix.Compose(
                Vector3.OneReadOnly,
                Quaternion.Identity(),
                new Vector3(0, shelvesYOffset + shelfIndex * shelfSpacing, zOffset),
            ).copyToArray(shelfPositions, shelfRangeIndex * 16);
            for (let bookIndex = 0; bookIndex < bookCountPerShelf; bookIndex++) {
                const zBook = zOffset - baySize / 2 + (bookIndex * baySize) / bookCountPerShelf;
                const bookRangeIndex = (bayIndex * shelfCount + shelfIndex) * bookCountPerShelf + bookIndex;
                Matrix.Compose(
                    Vector3.OneReadOnly,
                    Quaternion.Identity(),
                    new Vector3(0, shelvesYOffset + shelfIndex * shelfSpacing, zBook),
                ).copyToArray(bookPositions, bookRangeIndex * 16);
            }
        }
    }
    baySideWalls.thinInstanceSetBuffer("matrix", baySideWallsPositions);
    shelves.thinInstanceSetBuffer("matrix", shelfPositions);
    books.thinInstanceSetBuffer("matrix", bookPositions);

    const rangeShape = new PhysicsShapeBox(
        new Vector3(0, rangeHeight / 2, 0),
        Quaternion.Identity(),
        new Vector3(shelfExtent, rangeHeight, rangeSize),
        scene,
    );
    const rangeBody = new PhysicsBody(shelvingRange, PhysicsMotionType.STATIC, false, scene);
    rangeBody.shape = rangeShape;

    const bookMaterial = createBookMaterial(scene);
    books.material = bookMaterial;

    return shelvingRange;
}

function generateBabelBook(n: bigint, alphabet: string, bookLength: number): string {
    const base = BigInt(alphabet.length);

    // JS string indexes UTF-16 units whereas converting to an array gives us one unicode character per index
    const charactersUnicodeCodePoints = Array.from(alphabet);
    const bookUnicodeCodePoints = new Array<string>(bookLength);

    for (let i = bookLength - 1; i >= 0; i--) {
        bookUnicodeCodePoints[i] = charactersUnicodeCodePoints[Number(n % base)];
        n /= base;
    }

    return bookUnicodeCodePoints.join("");
}

function permute(n: bigint): bigint {
    //const i = 29n ** 1600n;
    const i = 29n ** 4n;
    return (29n ** 3200n / i) * (n % i) + n / i;
}

function createBookMaterial(scene: Scene): NodeMaterial {
    const position = builtinAttribute("position");
    const normal = builtinAttribute("normal");

    const world0 = builtinAttribute("world0");
    const world1 = builtinAttribute("world1");
    const world2 = builtinAttribute("world2");
    const world3 = builtinAttribute("world3");

    const world = uniformWorld();

    const { output: instanceWorld, instanceID } = getInstanceData(world0, world1, world2, world3, world);

    const r1 = hash11(mul(instanceID, 3));
    const r2 = hash11(add(mul(instanceID, 3), 1));
    const r3 = hash11(add(mul(instanceID, 3), 2));

    const viewProjection = uniformViewProjection();
    const view = uniformView();

    const positionWorld = transformPosition(instanceWorld, position);
    const normalWorld = transformDirection(instanceWorld, normal);

    const positionClip = transformPosition(viewProjection, positionWorld);

    const bookAlbedoHsl = vec3({ x: r1, y: remap(r2, [0, 1], [0.4, 1]), z: remap(r3, [0, 1], [0.2, 0.8]) });
    const bookAlbedoRgb = hslToRgb(bookAlbedoHsl);

    const cameraPosition = uniformCameraPosition();
    const lighting = pbr(0, 0.7, normalWorld, view, cameraPosition, positionWorld, {
        albedoRgb: bookAlbedoRgb,
    }).lighting;

    return createBslMaterial("PlainColorMaterial", scene, {
        vertex: outputVertexPosition(positionClip),
        fragment: outputFragColor(lighting),
    });
}

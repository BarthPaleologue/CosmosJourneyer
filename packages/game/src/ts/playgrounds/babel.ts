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
    Color3,
    Color4,
    DirectionalLight,
    HemisphericLight,
    Matrix,
    MeshBuilder,
    PBRMaterial,
    Quaternion,
    Vector3,
} from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Scene } from "@babylonjs/core/scene";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";

import { addToWindow } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Minimal scene for playground experiments.
 */
export async function createBabelScene(
    engine: AbstractEngine,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);

    // This creates and positions a free camera (non-mesh)
    const camera = new ArcRotateCamera("camera1", 0, Math.PI / 2, 3, Vector3.Zero(), scene);
    camera.minZ = 0.1;
    camera.lowerRadiusLimit = 0.5;

    // This targets the camera to scene origin
    camera.setTarget(Vector3.Zero());
    camera.attachControl();

    new DirectionalLight("sun", new Vector3(-1, -1, 0).normalize(), scene);
    const ambient = new HemisphericLight("ambient", Vector3.Up(), scene);
    ambient.intensity = 0.2;

    const bookThickness = 0.02;
    const book = MeshBuilder.CreateBox("book", { width: 0.15, height: 1, depth: bookThickness }, scene);
    book.position.y = 0.5;
    book.bakeCurrentTransformIntoVertices();

    const bookCount = 1024;
    const shelves = new Float32Array(16 * bookCount);
    const colorBuffer = new Float32Array(3 * bookCount);

    const shelfHeight = 0.4;
    const countPerShelf = 256;

    const tmpMatrix = new Matrix();
    for (let i = 0; i < bookCount; i++) {
        Matrix.ComposeToRef(
            new Vector3(1, 0.2 + Math.random() * 0.05, 1),
            Quaternion.Identity(),
            new Vector3(0, Math.floor(i / countPerShelf) * shelfHeight, (i % countPerShelf) * bookThickness * 1.1),
            tmpMatrix,
        ).copyToArray(shelves, i * 16);
        new Color3(1, 0, 1).toArray(colorBuffer, i * 3);
    }

    book.thinInstanceSetBuffer("matrix", shelves);
    //book.thinInstanceSetBuffer("color", colorBuffer);

    const bookMaterial = new PBRMaterial("bookMaterial", scene);
    bookMaterial.metallic = 0;
    bookMaterial.roughness = 0.7;
    book.material = bookMaterial;

    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ ,.";
    const bookLength = 3200;

    addToWindow("permute", permute);
    addToWindow("book", (n: bigint) => generateBabelBook(n, alphabet, bookLength));

    return Promise.resolve(scene);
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

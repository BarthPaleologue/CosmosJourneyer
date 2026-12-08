import { test } from "@playwright/test";

import { renderAndSnap } from "../utils/renderSnap";

test("The Mandelbulb playground renders correctly", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "fractal",
        shotName: "baseline",
        flagToWait: "frozen",
        urlParams: {
            fractal: "mandelbulb",
            freeze: 1,
            seed: "0",
        },
    });
});

test("The Mandelbulb playground renders the fractal surface depth", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "fractal",
        shotName: "depth",
        flagToWait: "frozen",
        urlParams: {
            fractal: "mandelbulb",
            depth: "",
            freeze: 1,
            seed: "0",
        },
    });
});

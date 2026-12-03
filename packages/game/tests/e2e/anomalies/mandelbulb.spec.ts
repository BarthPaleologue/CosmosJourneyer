import { test } from "@playwright/test";

import { renderAndSnap } from "../utils/renderSnap";

test("The Mandelbulb playground renders correctly", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "mandelbulb",
        shotName: "baseline",
        flagToWait: "frozen",
        urlParams: {
            freeze: 1,
            seed: "0",
        },
    });
});

test("The Mandelbulb playground renders the fractal surface depth", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "mandelbulb",
        shotName: "depth",
        flagToWait: "frozen",
        urlParams: {
            depth: "",
            freeze: 1,
            seed: "0",
        },
    });
});

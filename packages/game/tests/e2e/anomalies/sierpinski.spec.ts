import { test } from "@playwright/test";

import { renderAndSnap } from "../utils/renderSnap";

test("The Sierpinski Pyramid playground renders correctly", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "fractal",
        shotName: "baseline",
        flagToWait: "frozen",
        urlParams: {
            fractal: "sierpinski",
            freeze: 4,
            seed: "0",
        },
    });
});

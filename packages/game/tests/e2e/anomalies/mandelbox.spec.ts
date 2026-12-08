import { test } from "@playwright/test";

import { renderAndSnap } from "../utils/renderSnap";

test("The Mandelbox playground renders correctly", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "fractal",
        shotName: "baseline",
        flagToWait: "frozen",
        urlParams: {
            fractal: "mandelbox",
            freeze: 1,
            seed: "0",
        },
    });
});

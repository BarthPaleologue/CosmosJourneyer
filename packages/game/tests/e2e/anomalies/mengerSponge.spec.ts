import { test } from "@playwright/test";

import { renderAndSnap } from "../utils/renderSnap";

test("The Menger Sponge playground renders correctly", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "fractal",
        shotName: "baseline",
        flagToWait: "frozen",
        urlParams: {
            fractal: "mengerSponge",
            freeze: 1,
            seed: "0",
        },
    });
});

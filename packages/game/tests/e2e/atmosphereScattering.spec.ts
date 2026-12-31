import { test } from "@playwright/test";

import { renderAndSnap } from "./utils/renderSnap";

test("The atmosphere playground renders correctly", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "atmosphericScattering",
        shotName: "baseline",
        flagToWait: "frozen",
        urlParams: { freeze: 1 },
    });
});

test("A surface sunset shows the lit atmosphere above the planet's shadow", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "atmosphericScattering",
        shotName: "earth-sunset",
        flagToWait: "frozen",
        urlParams: { view: "sunset", freeze: 1 },
    });
});

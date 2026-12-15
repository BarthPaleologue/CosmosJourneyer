import { test } from "@playwright/test";

import { renderAndSnap } from "./utils/renderSnap";

test("The uplink playground renders correctly", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "uplink",
        shotName: "baseline",
        flagToWait: "frozen",
        urlParams: { freeze: 1 },
    });
});

test("The uplink playground has correct physics", async ({ page }) => {
    await renderAndSnap(page, {
        scene: "uplink",
        shotName: "baseline-physics",
        flagToWait: "frozen",
        urlParams: { physicsViewer: "", freeze: 10 },
    });
});

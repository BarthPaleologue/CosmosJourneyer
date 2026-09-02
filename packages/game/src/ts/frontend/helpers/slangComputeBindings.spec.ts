//  This file is part of Cosmos Journeyer
//  SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, test } from "vitest";

import { createComputeBindingMappingFromSlang } from "./slangComputeBindings";

describe(createComputeBindingMappingFromSlang.name, () => {
    test("derives Babylon bindings from Slang descriptor slots", () => {
        expect(
            createComputeBindingMappingFromSlang({
                parameters: [
                    { name: "positions", binding: { index: 2, space: 1 }, type: { kind: "resource" } },
                    { name: "params", binding: { index: 3 }, type: { kind: "resource" } },
                ],
            }),
        ).toEqual({
            positions: { group: 1, binding: 2 },
            params: { group: 0, binding: 3 },
        });
    });
});

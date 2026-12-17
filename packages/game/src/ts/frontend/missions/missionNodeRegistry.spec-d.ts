import { expectTypeOf, test } from "vitest";
import { z } from "zod";

import type { MissionNodeRegistration } from "./nodes/missionNodeRegistry";

const schema = z.object({
    type: z.literal("typed_node"),
    value: z.number(),
});

test("deserializer payload types are inferred from the registered schema", () => {
    const registration: MissionNodeRegistration<typeof schema> = {
        schema,
        deserialize: (data) => {
            expectTypeOf(data).toEqualTypeOf<{ type: "typed_node"; value: number }>();
            return null;
        },
    };
    expectTypeOf(registration.schema).toEqualTypeOf<typeof schema>();
});

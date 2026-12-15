import { z } from "zod";

const Name = z.string().min(1);
const Index = z.int().nonnegative();
const Count = z.int().positive();
const UniformBinding = z.object({
    kind: z.literal("uniform"),
    offset: Index,
    size: Index,
    elementStride: Index,
});
const DescriptorBinding = z.object({
    kind: z.literal("descriptorTableSlot"),
    index: Index,
    space: Index.optional(),
    count: z.literal(1).optional(),
});
const VaryingBinding = z.object({
    kind: z.enum(["varyingInput", "varyingOutput"]),
    index: Index,
    count: Count.optional(),
});
const Size = z.union([
    z.object({ kind: z.literal("uniform"), value: Index, alignment: Count }),
    z.object({ kind: z.enum(["descriptorTableSlot", "varyingInput", "varyingOutput"]), value: Index }),
]);
const Sizes = z.array(Size).optional();

const Scalar = z.object({
    kind: z.literal("scalar"),
    scalarType: z.enum(["bool", "int32", "uint32", "float32", "float16"]),
    sizes: Sizes,
});
const Vector = z.object({
    kind: z.literal("vector"),
    elementCount: z.literal([2, 3, 4]),
    elementType: Scalar,
    sizes: Sizes,
});
const Value = z.discriminatedUnion("kind", [Scalar, Vector]);
const Struct = z.object({
    kind: z.literal("struct"),
    name: Name.optional(),
    fields: z.array(
        z.object({
            name: Name,
            type: Value,
            binding: z.union([UniformBinding, VaryingBinding]).optional(),
            bindings: z.never().optional(),
            semanticName: Name.optional(),
            semanticIndex: Index.optional(),
        }),
    ),
    sizes: Sizes,
});
const BufferElement = z.union([Value, Struct]);
const Resource = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("resource"),
        baseShape: z.enum(["structuredBuffer", "texture2D"]),
        access: z.enum(["readWrite", "write"]).optional(),
        resultType: BufferElement,
        sizes: Sizes,
    }),
    z.object({ kind: z.literal("samplerState"), sizes: Sizes }),
    z.object({
        kind: z.literal("constantBuffer"),
        elementType: Struct,
        elementVarLayout: z.object({ type: Struct, binding: UniformBinding }).optional(),
        sizes: Sizes,
    }),
]);

const Parameter = z.object({
    name: Name,
    binding: DescriptorBinding,
    type: Resource,
    format: Name.optional(),
    bindings: z.never().optional(),
});

const StageParameter = z.object({
    name: Name.optional(),
    type: BufferElement,
    binding: VaryingBinding.optional(),
    bindings: z.never().optional(),
    semanticName: Name.optional(),
    semanticIndex: Index.optional(),
});
const StageInterface = z.object({
    name: Name,
    parameters: z.array(StageParameter).optional(),
    result: StageParameter.optional(),
    scope: z.object({ kind: z.literal("none") }),
});

export const ShaderInterface = z.object({
    version: z.literal("1.1"),
    globalScope: z.object({ kind: z.literal("none") }),
    parameters: z.array(Parameter),
    entryPoints: z
        .array(
            z.discriminatedUnion("stage", [
                StageInterface.extend({
                    stage: z.literal("compute"),
                    threadGroupSize: z.tuple([Count, Count, Count]),
                }),
                StageInterface.extend({ stage: z.literal(["vertex", "fragment"]) }),
            ]),
        )
        .min(1),
});

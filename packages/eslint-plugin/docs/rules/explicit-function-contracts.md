# `cosmos/explicit-function-contracts`

## Principle

Function signatures should show the data, dependencies, and configuration a caller is responsible for providing.

## Rationale

A parameter default can conceal a decision such as a seed, physical bound, or fallback RNG. Scattered optional arguments can make it unclear which inputs are needed and which are configuration. Even a deterministic default moves a decision away from the caller.

## Architectural guidance

Make constitutive domain data and dependencies required. Group optional knobs into a trailing `options` object and resolve their fallbacks explicitly in the body. Prefer a named options type. `Partial<T>` can express optional fields when an appropriate canonical type already exists. Treat genuine absence as a domain state and decide how to represent it in the contract.

## Enforcement mechanisms

- `parameterDefault` reports each assignment pattern in a supported signature, including nested destructuring and constructor parameter properties. It also reports defaults on supported ambient declarations. Nested callbacks are visited separately, so a callback inside a default can produce its own diagnostic.
- `optionalParameter` reports a `?` parameter unless it is last and a plain identifier named `options`. Optional destructuring also reports.
- `undefinedRequiredParameter` uses the TypeScript checker to report explicitly annotated required parameters whose resolved type includes `undefined`, including through aliases. It checks the entire parameter type for destructured inputs. Inferred and contextually typed parameters, rest parameters, optional parameters, and parameters with defaults are outside this mechanism.

The checks cover ordinary functions, arrow functions, methods, constructors, and supported type signatures. Optionality and required-type checks also visit call signatures and bodyless class methods, and exempt ambient `declare function` signatures. The default check retains its own set of signatures.

## Examples

```ts
function generatePlanet(seed = 42, radius = 6371000): Planet {
    // ...
}

type MaybeTime = number | undefined;
function simulate(time: MaybeTime, quality?: number): void {
    // ...
}
```

```ts
declare function generatePlanet(seed: number, radius: number): Planet;

const planet = generatePlanet(worldSeed, EARTH_RADIUS);

type RenderOptions = { shadowQuality?: number };

function render(scene: Scene, options?: RenderOptions): void {
    const shadowQuality = options?.shadowQuality ?? DEFAULT_SHADOW_QUALITY;
    draw(scene, shadowQuality);
}
```

Destructuring defaults in local variables are outside the signature policy. A return type such as `Planet | undefined` can explicitly represent a failed lookup.

## Legitimate exceptions

A required parameter can legitimately accept `undefined`, for example when absence is part of an adapter's data flow or a framework invokes an override without a value. Keep the exception on the affected parameter or signature line and explain who relies on that behavior.

```ts
export function parse(
    // eslint-disable-next-line cosmos/explicit-function-contracts -- When the input is absent, parse returns undefined so callers can skip the connection.
    value: BslInput | undefined,
    options?: Partial<TargetOptions>,
): NodeMaterialConnectionPoint | undefined;
```

Callbacks can inherit an external signature through contextual typing. For example, a renderer callback can accept the environment type defined by markdown-it without restating the annotation.

## Limitations

The rule cannot establish whether a default hides a meaningful decision, whether `options` is an object containing only configuration, or whether `undefined` is legitimate. The required-type check looks at the whole parameter. Optional fields inside its object type do not trigger it. Choose how to express the contract before changing call sites.

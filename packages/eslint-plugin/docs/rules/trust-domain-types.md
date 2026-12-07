# `cosmos/trust-domain-types`

## Principle

Validate at boundaries and trust precise domain types internally.

## Rationale

When multiple systems probe for the same fields, each one makes its own assumptions about what the data means. A handwritten type predicate adds a narrowing contract whose correctness the compiler trusts. Both patterns can make changes to a domain model difficult to verify.

## Architectural guidance

Parse external payloads with Zod as they enter the application and translate them into domain types. When narrowing known domain data, use a discriminated union to express its states, `instanceof` for class instances, or `typeof` for primitive values. Let TypeScript infer predicates for straightforward conditions such as filtering out undefined entries. For keyed membership, consider a `Map` or `Set` when the domain calls for a collection.

## Enforcement mechanisms

- `stringKeyProbe` reports the string-literal key in a binary `in` expression.
- `ownPropertyProbe` reports statically named access to `hasOwn` on `Object` or `globalThis.Object`, including bracket access, references used as values, and direct destructuring.
- `handwrittenPredicate` reports explicit predicate annotations on supported function-like nodes, including functions, arrows, methods, overloads, and type-level signatures. It also reports assertion predicates on those nodes.

## Examples

```ts
if ("name" in payload) {
    // The presence of the key alone leaves its type and meaning open.
}

Object.hasOwn(record, key);
const { hasOwn } = globalThis.Object;

const named = values.filter((value): value is Named => value !== undefined);
```

```ts
const registered = registry.has(key);

const releaseSchema = z.looseObject({ published_at: z.string(), draft: z.literal(false) });
const release = releaseSchema.safeParse(await response.json());
if (release.success) {
    displayDate(release.data.published_at);
}

type Selection = { kind: "system"; id: string } | { kind: "none" };
function showSelection(selection: Selection): void {
    if (selection.kind === "system") {
        showSystem(selection.id);
    }
}

if (mirror instanceof Mesh) {
    showCount(mirror.thinInstanceCount);
}

const named = values.filter((value) => value !== undefined);
const meshes = sections.filter((section) => section instanceof LandingBay);
```

When a transformation has no natural predicate, `flatMap` can construct the output directly, for example `values.flatMap((value) => (value === undefined ? [] : [value]))`.

## Legitimate exceptions

Browser capability detection, external interoperability, and genuinely dynamic structures can require runtime inspection. If a browser API requires testing for an inherited method, an own-property check would miss it. For example, `StorageManager.getDirectory` lives on the prototype. Use a check that describes the capability you need, and document the constraint on the affected line if suppression is required.

## Limitations

These checks use syntax only. The rule leaves dynamic and numeric keys on `in`, `for...in`, and `Reflect.has` outside its scope. The own-property check matches receiver and member names syntactically and cannot track aliases of the constructor. The rule cannot establish whether a predicate is sound or a probe is necessary. A different spelling of the same probe leaves the underlying contract question open.

# `cosmos/canonical-type-contracts`

## Principle

Give each semantic contract one canonical definition and a clear owner.

## Rationale

Projecting a contract from another type can tie a consumer to details owned by an unrelated system. Deriving a named result from a function can also leave the contract's ownership implicit. Explicit contracts make dependency direction and intentional changes easier to review.

## Architectural guidance

Find the system that owns the meaning of the data. A consumer can own the interface it needs, with a producer satisfying it structurally. Related domain records can share a canonical sub-object, such as an orbital plane containing the inclination and longitude of the ascending node. Name meaningful result contracts where they are defined and translate foreign representations at boundaries. Reuse an existing canonical type when it already expresses the needed semantics.

## Enforcement mechanisms

- `derivedShape` reports unqualified type references named `Pick` or `Omit`, including nested references, constraints, annotations, and aliases.
- `derivedReturnType` reports `ReturnType` and `globalThis.ReturnType` in type references and interface heritage or class `implements` clauses.

## Examples

```ts
type LocaleRegistrar = Pick<I18n, "registerLocales">;
type Reading = ReturnType<typeof read>;
```

```ts
interface LocaleRegistrar {
    registerLocales(): void;
}

type Reading = { value: number };

declare function read(): Reading;
declare function display(reading: Reading): void;

type OriginLocation = {
    readonly hostname: string;
    readonly protocol: string;
};

function toOriginLocation(location: Location): OriginLocation {
    return { hostname: location.hostname, protocol: location.protocol };
}
```

## Legitimate exceptions

An external API may declare a type inline and require callers to use it exactly, as with Playwright's locator screenshot options. Derive and name it once at the integration boundary when that API owns the contract, with a line-scoped suppression explaining the constraint.

## Limitations

The rule matches names syntactically, so a project-local type with one of those names can also report. It cannot determine whether two shapes share semantics or which system should own the contract. Renaming a projection or duplicating a definition leaves those questions unresolved.

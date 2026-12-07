# `cosmos/errors-as-values`

## Principle

Represent recoverable failures explicitly in function contracts.

## Rationale

The caller needs to know which failures it can handle. A named error value travels through the same data flow as a success value and lets the compiler help callers handle both branches.

## Architectural guidance

Use `Result<T, E>` when callers need the reason for failure, `Promise<Result<T, E>>` for the asynchronous equivalent, or `T | undefined` when absence alone carries the meaning. Model expected failures close to their source and translate foreign errors at the integration boundary when callers can recover.

## Enforcement mechanisms

`promiseRejection` reports direct calls to the non-computed member `Promise.reject`, including `Promise?.reject()` and `Promise.reject?.()`.

## Examples

```ts
if (planet === undefined) {
    return Promise.reject(new Error("Planet not found"));
}
```

```ts
type LookupError = { kind: "planet-not-found"; id: string };

async function loadPlanet(id: string): Promise<Result<Planet, LookupError>> {
    const planet = await findPlanet(id);
    return planet === undefined ? err({ kind: "planet-not-found", id }) : ok(planet);
}
```

## Legitimate exceptions

Programming errors and violated invariants may warrant exceptions. External frameworks may require a rejected promise at their boundary. Where such an API requires a direct rejection, keep the suppression local to the integration and name the contract that requires it.

## Limitations

Computed access, aliases, qualified names such as `globalThis.Promise`, and indirect calls such as `Promise.reject.call(...)` are outside this syntax-only check. A shadowed identifier named `Promise` is still matched. The rule does not analyze throws or determine whether a caller can recover.

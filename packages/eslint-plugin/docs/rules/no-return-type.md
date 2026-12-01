# `no-return-type`

Disallows the TypeScript utility types `ReturnType<T>` and `globalThis.ReturnType<T>`.

A return value that is hard to name can signal an unclear contract. Naming its type where it is produced gives callers one contract to reuse and avoids repeating type projections.

## Examples

```ts
type Reading = ReturnType<typeof read>;
```

A named result type makes the same contract available to both `read` and `display`.

```ts
type Reading = { value: number };

declare function read(): Reading;
declare function display(reading: Reading): void;
```

## Scope

The rule matches type references by name, including in `extends` and `implements` clauses. An unqualified project-local type called `ReturnType` is also reported. For an external dependency that declares the required type inline, derive it once in a named alias at the boundary with a line-scoped suppression explaining the dependency's constraint.

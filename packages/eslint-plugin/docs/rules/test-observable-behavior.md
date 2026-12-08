# `cosmos/test-observable-behavior`

## Principle

Tests exercise real implementations through explicit contracts and verify observable behavior. A test double replaces a dependency at its declared boundary and respects the invariants of construction and the behavior under test.

## Rationale

A test should fail when behavior breaks with the implementation structure intact, and pass when the implementation changes with behavior intact. Internal interception can violate both expectations. It can replace the logic the test claims to cover or keep a test tied to the name and order of private calls.

Observable behavior includes returned values, errors, externally readable state, resource lifecycle guarantees, and interactions that form part of a contract.

## Architectural guidance

Start with valid, deterministic inputs and a real implementation. Use the same construction path as production and assert what a consumer can observe. Control clocks and external inputs through the platform's testing facilities or existing domain inputs.

Extract a pure calculation when it has its own meaningful contract. If a dependency is impractical to use, provide a small fake at the boundary the consumer actually needs. Keep existing abstractions proportional to their production responsibilities. Use both behavior and refactoring checks when deciding whether a test protects the right contract.

## Enforcement mechanisms

| Message ID             | Trigger                                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `methodSpying`         | Calls to `spyOn` on Vitest's imported `vi` or `vitest` utility object.                                                                                          |
| `moduleMocking`        | Calls to `mock` or `doMock` on the same utility object.                                                                                                         |
| `prototypeFabrication` | Calls to the built-in `Object.create`, `Object.setPrototypeOf`, or `Reflect.setPrototypeOf` with a direct constructor `.prototype` expression in a test source. |

The Vitest checks resolve named and namespace imports, including renamed bindings and statically identifiable member names. Test sources include spec and test files, files ending in `Test`, files under `test`, `tests`, `__tests__`, `__mocks__`, `fixtures`, and `test-utils`, and modules importing Vitest. The prototype check permits ordinary object composition such as `Object.create(null)` and `Object.create(defaults)`. The rule provides no autofix.

## Examples

Exercise the pricing function and assert the resulting amount. Spying on its internal discount helper would leave the final amount unchecked.

```ts
expect(invoiceTotal([{ unitPrice: 100, quantity: 2 }], { discount: 0.1 })).toBe(180);
```

Use a real backend with an unknown identifier to check the missing-data path. For a network client, supply a fake through the request contract when the test needs an external failure.

```ts
const backend = new UniverseBackend(new SystemEntityBackend());
expect(backend.getSystemContentModelAt(unregisteredCoordinates)).toBeNull();

const client = createReleaseClient(async () => new Response(null, { status: 503 }));
expect(await client.getRelease("v1.2.3")).toMatchObject({ success: false });
```

Use `new SettingsPanel(volume, t)` with a small volume control. Passing a class prototype would skip construction and tie the test to a class the panel does not need.

```ts
const setSoundtrackVolume = vi.fn<(volume: number) => void>();
const volume = { getVolume: () => 0.4, setSoundtrackVolume };
const settings = new SettingsPanel(volume, t);

changeVolumeSlider(settings.htmlRoot, 0.65);
expect(setSoundtrackVolume).toHaveBeenCalledExactlyOnceWith(0.65);
```

The callback invocation is part of the panel's contract. The rule permits interaction assertions, explicit `vi.fn()` dependencies, and standard fake timers. For example, freeze only `Date` when testing a deadline without changing the execution of asynchronous work.

```ts
vi.useFakeTimers({ toFake: ["Date"] });
try {
    vi.setSystemTime(new Date("2026-01-02T00:00:00Z"));
    expect(hasExpired(new Date("2026-01-01T00:00:00Z"))).toBe(true);
} finally {
    vi.useRealTimers();
}
```

A sampled distribution can take a deterministic random source.

```ts
const samples = getRngFromSeed(42);
expect(randRangeInt(-3, 8, samples, 7)).toBe(5);
```

## Legitimate exceptions

Use a line-scoped suppression where valid construction, deterministic input, and public observation cannot exercise an external constraint or reveal a required effect. Explain the specific limitation and the invariant the test protects. Examples include unavailable GPU or physics capabilities, external platform failures, and required native resource release for which the runtime exposes no public observation mechanism.

```ts
// eslint-disable-next-line cosmos/test-observable-behavior -- Havok exposes no public inventory of native shapes. Observe release of the container and its separately owned children when the telescope unloads.
const release = vi.spyOn(HavokPlugin.prototype, "disposeShape");
```

Let instrumentation call through when testing a real resource lifecycle. Where available, pair dependent-resource observation with public state such as removed bodies, released render targets, or detached observers.

## Limitations

Syntax and lexical scope identify selected calls without traversing imports or tracking values through assignments, re-exports, wrappers, destructuring, or arbitrary runtime mutations. The rule does not follow Vitest globals enabled by configuration. Arbitrary method assignment, prototype mutation and fabricated instances can still bypass construction invariants.

The checks cannot prove whether assertions protect meaningful behavior, interactions are contractual, a fake respects its contract, or a production abstraction is justified. Those decisions remain part of architectural review.

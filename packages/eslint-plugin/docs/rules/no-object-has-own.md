# `no-object-has-own`

Disallows direct access to `Object.hasOwn`. Use a `Map` or `Set` for membership in keyed
application data. For external data, validate the value with a schema at the boundary.
For a known runtime field, check the value you need.

## Reported patterns

```ts
Object.hasOwn(record, key);
Object["hasOwn"](record, key);
const has = Object.hasOwn;
globalThis.Object.hasOwn(record, key);
const { hasOwn } = Object;
```

## Allowed patterns

```ts
const registered = registry.has(key);
const parsed = schema.safeParse(input);
```

The rule checks statically named member accesses and direct destructuring from
`Object` or `globalThis.Object`. It does not track aliases of the constructor.

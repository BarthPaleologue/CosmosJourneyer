# `cosmos/composition-over-inheritance`

## Principle

Prefer composition over implementation inheritance.

## Rationale

A subclass depends on its base class's implementation, protected hooks, and lifecycle. Those dependencies can spread through a hierarchy and make changes to either implementation harder to reason about.

## Architectural guidance

Give the consumer an interface and compose it from collaborators. Use delegation when an existing object already provides the behavior. Use a discriminated union for a closed set of domain variants, or a factory when setup is the only shared responsibility.

## Enforcement mechanisms

`implementationInheritance` reports the superclass expression in each class declaration or class expression with `extends`. Class `implements`, interface inheritance, and type intersections are outside the check.

## Examples

```ts
class MengerSponge extends FractalAnomaly {}
const FoilMaterial = class extends NodeMaterial {};
```

A factory works when there is no additional state to manage.

```ts
function createFoilMaterial(scene: Scene): NodeMaterial {
    const material = new NodeMaterial("foil", scene);
    // Configure the material.
    return material;
}

mesh.material = createFoilMaterial(scene);
```

If setup and state have their own lifecycle, a composed owner can hold the material in a private field, expose the material to consumers, and delegate disposal to it.

## Legitimate exceptions

Babylon.js drives `PostProcess` and `NodeMaterialBlock` subclasses through framework hooks. A mock may also need to satisfy an external `EventEmitter`-based contract. Scope each exception to the class and explain the required integration.

```ts
// eslint-disable-next-line cosmos/composition-over-inheritance -- Babylon RegisterClass requires a real NodeMaterialBlock subclass.
export class InstanceIndexBlock extends NodeMaterialBlock {
    // ...
}
```

## Limitations

This syntax-only check cannot identify where the base class is defined or establish whether a framework requires inheritance. It cannot assess how well a composed design isolates responsibilities.

# `cosmos/explicit-memory-ownership`

## Principle

Make ownership of mutable objects and resources explicit.

## Rationale

Babylon.js stores the reference passed to the `TransformNode.position` and `TransformNode.rotationQuaternion` setters. If independent nodes share that reference, a mutation through either node can affect both. Explicit ownership also makes the lifetime of GPU resources easier to reason about.

## Architectural guidance

Determine which object owns the value and who may mutate or dispose of it. Preserve an owned transform by updating it in place with `copyFrom`, `set`, or a `ToRef` operation. Babylon starts with a position vector and a nullable quaternion. Allocate a quaternion only when one is absent.

## Enforcement mechanisms

The type-aware check reports assignment expressions targeting the Babylon `TransformNode.position` (`position`) or `TransformNode.rotationQuaternion` (`rotationQuaternion`) member, including subclasses such as meshes. It covers statically named bracket properties and receivers typed through generic constraints. A nullish assignment from Babylon's zero-argument `Quaternion.Identity()` factory is allowed for initial quaternion allocation.

## Examples

```ts
node.position = other.position;
node.rotationQuaternion = orientation;
```

```ts
node.position.copyFrom(other.position);
(node.rotationQuaternion ??= Quaternion.Identity()).copyFrom(orientation);
```

When converting Euler rotation, capture it before initializing the quaternion because the setter clears the Euler angles. If you need the updated world-space transform during the same render pass, call `computeWorldMatrix(true)` before reading it to refresh the cached matrix.

## Legitimate exceptions

An integration may require a particular transform instance or an intentional ownership transfer. Keep any exception local and explain who owns the object after the assignment and why its mutable reference is safe to use.

## Limitations

The check relies on the Babylon member declarations, so other classes and data objects with the same property names are outside its scope. It cannot follow writes through untyped values or dynamic property names, prove that a particular assignment aliases another owner, or verify resource disposal.

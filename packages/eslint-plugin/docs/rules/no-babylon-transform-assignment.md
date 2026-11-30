# `cosmos/no-babylon-transform-assignment`

Babylon.js stores the reference passed to the `TransformNode.position` and `TransformNode.rotationQuaternion` setters. Sharing a value between nodes lets a later mutation of either node affect both.

Update the existing object in place. Babylon starts with a position vector and a nullable quaternion. Use `??= Quaternion.Identity()` to allocate a quaternion only when one is absent.

```ts
node.position.copyFrom(other.position);
(node.rotationQuaternion ??= Quaternion.Identity()).copyFrom(orientation);
```

The rule covers direct assignments to these properties on `TransformNode` and its subclasses, including meshes. It uses TypeScript information to identify the Babylon declarations, so other classes and data objects with the same property names are outside its scope. Writes through untyped values or dynamic property names are outside the audit.

The rule reports assignments without rewriting them. For example, when converting an existing Euler rotation, capture it before initializing the quaternion because the setter clears the Euler angles.

If code needs the updated world-space transform during the same render pass, refresh the world matrix with `computeWorldMatrix(true)` before reading it. An in-place update can leave the current render pass's cached matrix in use.

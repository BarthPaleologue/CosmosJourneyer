# `cosmos/explicit-property-access`

## Principle

A property access should read or write data. Use a method call when the caller
is asking an object to perform an operation.

## Rationale

JavaScript getters and setters execute code behind ordinary property syntax.
Callers cannot tell from `screen.label = text` whether the assignment just
stores a value or also updates the DOM. Explicit calls make that distinction
visible.

## Architectural guidance

Expose stored data through fields. Use `readonly` or a read-only view where
callers should not mutate the value. Use methods for computed queries and
operations with effects.

## Enforcement

The rule reports `get` and `set` accessors in classes and object literals.
Ordinary fields and methods are allowed. The rule does not attempt to infer
whether a getter is cheap or pure.

## Legitimate exceptions

Adapters may need accessors to implement an external property contract.
Test fixtures can also use throwing accessors to fail immediately if the
subject under test reads an asset the fixture does not provide. Keep the
exception local and explain which contract or test invariant it preserves.

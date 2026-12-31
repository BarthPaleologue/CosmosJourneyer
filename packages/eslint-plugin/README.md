# `@cosmos-journeyer/eslint-plugin`

This plugin is an automated architectural reviewer for Cosmos Journeyer. It gives human contributors and AI coding agents feedback on the design of types, contracts, dependencies, and ownership as they work. The private monorepo package runs directly from its TypeScript source using Node.js native type stripping.

## Philosophy

Each custom rule represents an engineering principle Cosmos Journeyer wants to preserve as TypeScript, libraries, frameworks, and implementation details evolve. The rule identifier names the architectural property we want. Its AST checks are enforcement mechanisms, and one rule can recognize several constructs that raise the same design concern. Each diagnostic identifies the triggering pattern, explains the concern, and points toward an architectural solution.

Automated checks approximate principles. A violation is a reason to investigate a design, and a clean lint run leaves architectural judgment to contributors and reviewers. Legitimate domain requirements and external constraints may justify narrowly scoped suppressions with a technical explanation. A suppression applies to the whole principle on the affected line, so make sure the line contains only violations covered by that explanation.

## Responding to a diagnostic

1. Understand the principle named in the diagnostic.
2. Investigate why the offending construct was necessary.
3. Consider whether the underlying type, contract, dependency, ownership model, or data flow needs to change.
4. Resolve the architectural cause. Equivalent syntax, unnecessary wrappers, and weaker types leave the design concern in place.
5. If an external constraint or legitimate domain requirement makes the principle impractical to apply, use a local suppression and document the specific constraint.

## Principles

| Rule                                                                                  | Architectural property                                                              |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [`cosmos/trust-domain-types`](./docs/rules/trust-domain-types.md)                     | Validate external data at boundaries and work with precise domain types internally. |
| [`cosmos/explicit-function-contracts`](./docs/rules/explicit-function-contracts.md)   | Make required inputs and dependencies explicit, and group optional configuration.   |
| [`cosmos/canonical-type-contracts`](./docs/rules/canonical-type-contracts.md)         | Give each semantic contract one canonical definition and a clear owner.             |
| [`cosmos/composition-over-inheritance`](./docs/rules/composition-over-inheritance.md) | Compose implementations through explicit interfaces and delegation.                 |
| [`cosmos/errors-as-values`](./docs/rules/errors-as-values.md)                         | Represent recoverable failures in function contracts.                               |
| [`cosmos/explicit-memory-ownership`](./docs/rules/explicit-memory-ownership.md)       | Keep ownership of mutable objects and resources explicit.                           |
| [`cosmos/explicit-property-access`](./docs/rules/explicit-property-access.md)         | Make operations visible at the call site.                                           |
| [`cosmos/test-observable-behavior`](./docs/rules/test-observable-behavior.md)         | Test observable behavior through explicit contracts and valid construction.         |

## Configuration

The root `eslint.config.mts` extends `cosmos.configs.all` for workspace source files. The preset registers the `cosmos` namespace and enables every rule in the registry at error severity.

## Developing enforcement mechanisms

1. What architectural property are we trying to preserve?
2. Which concrete problem motivates the restriction?
3. Is the problem already covered by an existing engineering principle?
4. Is the check a reliable and proportionate approximation of that principle?
5. What legitimate patterns could it accidentally prohibit?
6. Will the diagnostic encourage an architectural improvement or merely a syntactic workaround?
7. Can the check be implemented simply and tested independently?

Extend an existing rule when its principle covers the concern. Introduce a public rule for a distinct, meaningful architectural property. Keep each rule coherent even if that means more rules. Some properties are better enforced through the type system, API design, unit tests, or code review.

Use `createRule` from `src/utils/create-rule.mts`, typed AST nodes, and a distinct typed `messageId` for each mechanism. Use syntax-only visitors where possible and request type information only for the mechanisms that need it. Cover accepted and reported patterns, and test that mechanisms sharing a visitor still report independently. Register new public rules explicitly in `src/index.mts` and document their principle, rationale, guidance, enforcement, examples, exceptions, and limitations in `docs/rules/`. The preset picks up each registration automatically.

## Validation

```bash
pnpm --filter @cosmos-journeyer/eslint-plugin typecheck
pnpm --filter @cosmos-journeyer/eslint-plugin test:unit
pnpm --filter @cosmos-journeyer/eslint-plugin lint
pnpm --filter @cosmos-journeyer/eslint-plugin format:check
```

Unit tests use `@typescript-eslint/rule-tester` with Node's test runner. Source and tests use `.mts` files and run without a build step.

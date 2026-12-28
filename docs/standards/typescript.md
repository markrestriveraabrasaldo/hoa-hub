# TypeScript standards

Applies to every `.ts` and `.tsx` file, in the PWA and the backend. Status: draft. How these files work: [README.md](README.md).

## Compiler and tools

**TS-1 (Tool). Strict compiler settings.** Turn on `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `isolatedModules` and `verbatimModuleSyntax` in every package. Do not turn one off to make an error go away.
Why: these catch the most common runtime bugs (missing values, wrong overrides) before the code runs.

**TS-2 (Tool). Type-aware linting, formatter for layout.** The linter runs rules that use type information, at the level typescript-eslint calls `recommended-type-checked` plus `stylistic-type-checked`. Layout (quotes, commas, line length) is decided by the formatter alone and is never discussed in review.
Why: typescript-eslint recommends that level for most teams, and says its stricter sets can change between minor versions.

**TS-3 (Tool). No floating promises.** Every promise is awaited, returned, or handled with `.catch`. No `async` function is called and forgotten.
Why: a dropped promise hides its error, and the request reports success while the work failed.

## Types

**TS-4 (Review). No `any`.** Use `unknown` and narrow it. Do not use `@ts-ignore`. `@ts-expect-error` is allowed only with a comment that says why.
Why: one `any` switches off checking for everything it touches.

**TS-5 (Review). Do not silence the compiler with `as` or `!`.** Prefer a runtime check. If an assertion is unavoidable, put a comment on that line saying why it is safe.
Why: an assertion is a promise the compiler cannot check, and it is wrong the day the data changes.

**TS-6 (Review). Check outside data where it enters.** Data from a request, the database's raw results, an environment variable, browser storage or another service is parsed with a schema at that edge, and the type comes from the schema. Inside the app, trust the types. Proposed: Zod.
Why: a TypeScript type is only a claim about outside data until something checks it.

**TS-7 (Review). Model states so wrong ones cannot be written.** Use a union of named states instead of several booleans or optional fields. Handle every member in a `switch`, with a `never` check in the default branch.
Why: the proposals are full of states (membership, payment, pass, visit). A missed state should be a compile error, not a bug at the gate.

**TS-8 (Review). Mark what does not change.** Use `const` by default and never `var`. Use `readonly` on fields and array types that are not reassigned. Do not mutate a function's arguments.
Why: code that cannot change a value by accident is easier to read and to review.

## Names and modules

**TS-9 (Tool). Naming.** `UpperCamelCase` for types, classes and components. `lowerCamelCase` for variables, functions and properties. `CONSTANT_CASE` for module-level constants. No `I` prefix on interfaces and no `_` prefix. Treat acronyms as words (`loadHoaUrl`). File and folder names are `kebab-case`.
Why: one convention, the one in Google's TypeScript guide, means nobody has to think about it.

**TS-10 (Tool). Named exports only.** No default exports, except where a tool requires one, such as a config file.
Why: a named export has one name everywhere, so search and rename work.

**TS-11 (Review). Import from the file, not from an index file.** Do not add `index.ts` files that only re-export.
Why: they hide circular imports and make the PWA bundle carry code it does not use.

## Behaviour

**TS-12 (Review). Throw only `Error` objects.** Use a subclass for errors the caller handles. Pass the original error as `cause`. Never leave a `catch` block empty, and never catch an error only to ignore it.
Why: a string has no stack trace, and a swallowed error turns a clear failure into wrong data later.

**TS-13 (Tool). Strict equality.** Use `===` and `!==`. The one exception is `== null`, which checks for both `null` and `undefined`.
Why: loose equality converts types in ways nobody remembers.

**TS-14 (Review). Money is whole centavos, time is an instant.** Amounts are integers of centavos from the moment they are parsed until they are formatted for display. Never use decimals for money. Times are passed around as instants in UTC and converted to the HOA's time zone only where a rule or a screen needs a local date.
Why: the payment proposal requires whole centavos, and billing dates depend on the HOA's time zone. Both go wrong quietly when mixed.

**TS-15 (Review). Small units, no leftovers.** A function does one job and fits on a screen. Delete dead code and commented-out code. A comment says why, not what.
Why: version control keeps the old code. The file should show only what runs.

## Sources

- [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html): naming, exports, assertions, errors, equality.
- [typescript-eslint shared configs](https://typescript-eslint.io/users/configs): which lint level to use and why.
- [The TSConfig Cheat Sheet](https://totaltypescript.com/tsconfig-cheat-sheet): the compiler options in TS-1.
- [Playwright best practices](https://playwright.dev/docs/best-practices): the floating promise rule.
- `openspec/changes/add-manual-payment/`: whole centavos and the HOA time zone.

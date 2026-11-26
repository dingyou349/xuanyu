import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers';

// Vitest 5 exposes the extension point on Matchers<R, T>; jest-dom 6 still
// augments the pre-5 Assertion<T> interface. Runtime registration is in the
// Vitest setup entry, so this file supplies types only.
declare module 'vitest' {
  interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown>
    extends TestingLibraryMatchers<T, R> {}
}

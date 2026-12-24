# ctrl-state
 
**English** | [Magyar](README.hu.md)
 
Riverpod-like providers and Flutter-like class components for React. A `StateNotifier` holds the state, a provider describes how to create it, `ProviderScope` stores the instances, and components read them through a `ComponentRef`.
 
## Requirements
 
- React 18 or newer
- A bundler that compiles TypeScript, e.g. Vite. The package ships its TypeScript sources.
 
## Installation
 
```bash
npm install github:szunyogh/ctrl-state
```
 
To pin a version, append a tag or a commit hash: `github:szunyogh/ctrl-state#<tag-or-commit>`.
 
## Setup
 
To use a class as a JSX tag (`<Counter />`), set the JSX import source in two places.
 
`tsconfig.app.json` (types):
 
```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "ctrl-state"
  }
}
```
 
`vite.config.ts` (runtime):
 
```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
 
export default defineConfig({
  plugins: [react({ jsxImportSource: "ctrl-state" })],
 
  // only needed when the library is linked from a local folder
  resolve: { dedupe: ["react", "react-dom"] },
  server: { fs: { allow: [".."] } },
});
```
 
If TypeScript cannot find `react` or reports conflicting React types for a linked folder, add `"preserveSymlinks": true` to `compilerOptions`.
 
## Quick start
 
```tsx
import {
  StateNotifier, StateNotifierProvider, ConsumerComponent, type ComponentRef,
} from "ctrl-state";
 
class CounterNotifier extends StateNotifier<number> {
  constructor() { super(0); }
  increment() { this.state = this.state + 1; }
}
 
export const counterProvider = new StateNotifierProvider(() => new CounterNotifier());
 
export class Counter extends ConsumerComponent {
  consume(ref: ComponentRef) {
    const count = ref.watch(counterProvider);
    return (
      <button onClick={() => ref.read(counterProvider).increment()}>
        {count}
      </button>
    );
  }
}
```
 
Wrap the app in a `ProviderScope`:
 
```tsx
import { createRoot } from "react-dom/client";
import { ProviderScope } from "ctrl-state";
import { Counter } from "./counter";
 
createRoot(document.getElementById("root")!).render(
  <ProviderScope>
    <Counter />
  </ProviderScope>,
);
```
 
## Providers in components
 
| Call | Subscribes | Use it |
|---|---|---|
| `ref.watch(provider)` | yes | while rendering |
| `ref.watch(provider.select(fn))` | yes, to a part | while rendering |
| `ref.read(provider)` | no | in event handlers and `initState`, returns the notifier |
 
`watch` is a **hook**. Call it at the top level of `build` / `consume`, never in `if`, loops, event handlers or `initState`.
 
Function components get the same `ref` from `useProviderRef()`:
 
```tsx
function CounterText() {
  const ref = useProviderRef();
  const count = ref.watch(counterProvider);
  return <p>{count}</p>;
}
```
 
Never mutate the state in place. Assign a new value (`this.state = [...this.state, item]`), because changes are detected with `Object.is`.
 
### select
 
```tsx
const count = ref.watch(cartProvider.select((cart) => cart.count));
```
 
The component re-renders only when the selected value changes. Return an existing field or a primitive: a selector that builds a new object or array on every call causes an infinite render loop.
 
### autoDispose
 
```ts
const searchProvider = new StateNotifierProvider(
  () => new SearchNotifier(),
  { autoDispose: true },
);
```
 
When the last subscriber leaves, the notifier is removed, its `listen` subscriptions are cancelled and `dispose()` runs. The next access creates a new one. Without `autoDispose` it lives as long as the `ProviderScope`.
 
A notifier that is only accessed with `read` never gets a subscriber, so it is not removed until the scope is disposed.
 
## Providers that depend on each other
 
Use `this.ref` inside a notifier, from `init()` on (not in the constructor):
 
```ts
class TotalNotifier extends StateNotifier<number> {
  constructor() { super(0); }
 
  init() {
    const sum = (prices: number[]) => prices.reduce((a, b) => a + b, 0);
    this.state = sum(this.ref.read(cartProvider).state);
    this.ref.listen(cartProvider, (prices) => (this.state = sum(prices)));
  }
}
```
 
`listen` reports only later changes, so read the initial value yourself. Do not create circular dependencies: they are not detected.
 
## Class components
 
| Base class | State | Providers | You implement |
|---|---|---|---|
| `StatelessComponent<P>` | no | no | `build()` |
| `StatefulComponent<P>` | yes | no | `build()` |
| `ConsumerComponent<P>` | no | yes | `consume(ref)` |
| `ConsumerStatefulComponent<P>` | yes | yes | `consume(ref)` |
 
Props are available as `this.props`. A stateless component is a new instance on every render, so its fields do not survive.
 
```tsx
class Stopwatch extends ConsumerStatefulComponent<{ step: number }> {
  seconds = 0;
  timer?: ReturnType<typeof setInterval>;
 
  initState() {
    this.timer = setInterval(
      () => this.setState(() => (this.seconds += this.props.step)),
      1000,
    );
  }
 
  dispose() { clearInterval(this.timer); }
 
  consume(ref: ComponentRef) {
    const count = ref.watch(counterProvider);
    return <p>{this.seconds} / {count}</p>;
  }
}
```
 
| Method | When it runs |
|---|---|
| `initState()` | after the first build, before painting |
| `postFrameCallback()` | after the first render, usually after painting |
| `didUpdateComponent(oldProps)` | after a build caused by new props from the parent |
| `dispose()` | when the component is removed |
 
- Because `initState` runs after the first build, give fields a sensible initial value.
- Change fields inside `setState`. It does nothing when the component is not mounted. Do not call it directly in `build`.
- In development `StrictMode` runs `initState`, `dispose`, `initState` on the same instance. Create resources in `initState`, release them in `dispose`.
- React hooks (e.g. `useParams`) may be called in `build` / `consume`, following the hook rules.
- In a `ConsumerStatefulComponent`, `this.ref` is also available in `initState` and event handlers.
 
### React Router
 
The router does not use your JSX runtime, so pass class components as `element`:
 
```tsx
{ path: "counter", element: <CounterPage /> }   // OK
{ path: "counter", Component: CounterPage }     // does not work with a class
```
 
## ProviderScope and tests
 
Every `ProviderScope` has its own instances. Removing it disposes all of them. Without a component tree you can use the container directly:
 
```ts
const container = new ProviderContainer();
container.read(counterProvider).increment();
console.log(container.read(counterProvider).state); // 1
container.dispose();
```
 
## API overview
 
| Export | Description |
|---|---|
| `StateNotifier<T>` | Base class of the state: `state`, `ref`, `init()`, `dispose()`, `subscribe()`. |
| `StateNotifierProvider` | Recipe of a notifier: `autoDispose` option, `select(fn)`. |
| `ProviderScope` | Owns the instances of a component tree. |
| `ProviderContainer` | The store behind the scope: `read`, `dispose`. |
| `Ref` | `this.ref` of a notifier: `read`, `listen`, `onDispose`. |
| `ComponentRef`, `useProviderRef()` | `read` and `watch` for components. |
| Component classes | See [Class components](#class-components). |
| `StateOf<N>`, `ProviderSelect`, `ProviderOptions` | Helper types and classes. |
 
## Upgrading from 0.1
 
Version 0.2 is a breaking change. `Controller`, `Locator`, `useController`, `useSelect`, `useRead`, `withHooks`, `shallowEqual` and logging were removed. There is no built-in provider override for tests.
 
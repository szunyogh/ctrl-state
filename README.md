# ctrl-state

**English** | [Magyar](README.hu.md)

Small controller-based state management for React. Controllers hold state, a `Locator` creates and disposes them, and hooks subscribe to them.

## Requirements

- React 18 or newer (the hooks use `useSyncExternalStore`)
- A bundler that compiles TypeScript, e.g. Vite. The package currently ships its TypeScript sources: `main`, `types` and `exports` point to `src/index.ts`.

## Installation

The library is not published to npm, install it straight from GitHub:

```bash
npm install github:szunyogh/ctrl-state
```

To pin a version, append a tag or a commit hash: `npm install github:szunyogh/ctrl-state#<tag-or-commit>`.

React is a peer dependency (`react >= 18`), so your app needs to have it installed as well.

## Vite setup

If you use the library from a local folder (`file:` dependency, `npm link`, or a workspace package) instead of installing it from GitHub, add this to the `vite.config.ts` of your React app:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  resolve: {
    dedupe: ["react", "react-dom"],
  },
  server: {
    fs: { allow: [".."] },
  },
});
```

### Why these two options?

**`resolve.dedupe: ["react", "react-dom"]`**
A locally linked library can end up with its own copy of React (from its own `node_modules`). Two React copies in one app break hooks and context: you get `Invalid hook call` errors, or `useContext` returns the default value instead of the one from `LocatorProvider`. `dedupe` forces Vite to resolve `react` and `react-dom` to a single copy.

**`server.fs.allow: [".."]`**
The Vite dev server only serves files inside the project root by default. A linked library lives outside of it, so its files are blocked with an error like `The request url ... is outside of Vite serving allow list`. Allowing the parent folder fixes this. Narrow it down to the library's exact path if you want to be stricter.

When the library is installed from GitHub into `node_modules`, you normally do not need either option.

## Quick start

### 1. Write a controller

```ts
import { Controller } from "ctrl-state";

type CounterState = { count: number };

export class CounterController extends Controller<CounterState> {
  static displayName = "CounterController";

  constructor() {
    super({ count: 0 });
  }

  increment = () => this.changeState((s) => ({ count: s.count + 1 }));
}
```

### 2. Register it

```ts
import { locator } from "ctrl-state";

locator.register(CounterController, () => new CounterController());
```

Registering only stores a factory. The instance is created lazily on the first `get`.

### 3. Use it in components

```tsx
import { useRead, useSelect } from "ctrl-state";

// Keep selectors outside the component so their reference is stable.
const selectCount = (s: CounterState) => s.count;

function Counter() {
  const count = useSelect(CounterController, selectCount);
  const counter = useRead(CounterController);
  return <button onClick={counter.increment}>Count: {count}</button>;
}
```

| Hook | Subscribes | Re-renders on |
|---|---|---|
| `useController(Type)` | yes | every state change |
| `useSelect(Type, selector, equals?)` | yes | changes of the selected slice |
| `useRead(Type)` | no | never (use for calling methods) |

### Selecting objects and arrays

By default `useSelect` compares the selected values with `Object.is`. A selector that returns a new object or array on every call would therefore re-render on every state change. Pass `shallowEqual` as the third argument to compare by content instead:

```tsx
import { useSelect, shallowEqual } from "ctrl-state";

const selectUser = (s: AppState) => ({ name: s.name, age: s.age });

function User() {
  const user = useSelect(AppController, selectUser, shallowEqual);
  // ...
}
```

`shallowEqual` compares plain objects and arrays one level deep. `Date`, `Map`, `Set` and other instances are equal by reference only.

## Lifecycle and dispose

A controller is disposed automatically when nobody uses it:

- **After the last unsubscribe**, `disposeDelay` ms later (default `0`: one tick, so React `StrictMode` does not dispose it between unmount and remount).
- **If it was created but nobody subscribed**, `idleGrace` ms after creation (default `5000`).
- **Never**, if `keepAlive = true`.

```ts
class SettingsController extends Controller<SettingsState> {
  protected keepAlive = true; // global state, never auto-disposed
}

class PanelController extends Controller<PanelState> {
  protected disposeDelay = 3000; // survives 3 s without subscribers
}
```

Stop timers, streams and other resources in `onDispose`:

```ts
class ClockController extends Controller<{ now: number }> {
  constructor() {
    super({ now: Date.now() });
    const id = setInterval(() => this.setState({ now: Date.now() }), 1000);
    this.onDispose(() => clearInterval(id));
  }
}
```

After disposal the locator removes the instance, and the next `get` creates a fresh one. Mounted components re-render and switch to the new instance automatically.

> **`useRead` does not keep a controller alive.** If a controller is only accessed through `useRead`, it is disposed after `idleGrace`. Either subscribe to it somewhere (`useController` / `useSelect`) or set `keepAlive = true`.

Other ways to dispose:

```ts
locator.get(CounterController).dispose(); // single instance
locator.register(CounterController, () => new CounterController()); // re-register: old instance is disposed
locator.unregister(CounterController); // removes factory and instance
locator.reset(); // disposes all instances, keeps the factories
```

## Controllers that depend on each other

Use `watch` / `watchSelect` inside a controller. The subscription is removed automatically on dispose, and while the watching controller lives, the watched one stays alive.

```ts
class SummaryController extends Controller<{ label: string }> {
  constructor(counter: CounterController) {
    super({ label: `${counter.state.count} clicks` });
    this.watchSelect(
      counter,
      (s) => s.count,
      (count) => this.setState({ label: `${count} clicks` }),
    );
  }
}

locator.register(CounterController, () => new CounterController());
locator.register(SummaryController, () => new SummaryController(locator.get(CounterController)));
```

Two safety nets are built in:

- If the factories depend on each other in a circle, `locator.get` throws `Circular dependency: A → B → A`.
- If two controllers watch each other and keep changing each other's state, the notification chain is cut after 100 nested changes and an error is logged.

## Tests and SSR

Do not share the global `locator` between requests or tests. Create a new one and provide it:

```tsx
import { createLocator, LocatorProvider } from "ctrl-state";

const testLocator = createLocator().register(CounterController, () => new CounterController());

render(
  <LocatorProvider locator={testLocator}>
    <App />
  </LocatorProvider>,
);

// afterEach / end of the SSR request
testLocator.reset();
```

## API overview

### `Controller<S>`

| Member | Description |
|---|---|
| `state` | The current state (read-only). |
| `isDisposed` | `true` after `dispose()`. |
| `setState(next)` | Protected. Replaces the state and notifies the listeners. Ignored if the value is identical (`Object.is`) or the controller is disposed. A listener that throws is logged and does not stop the others. |
| `changeState(updater)` | Shortcut for `setState(updater(state))`. |
| `subscribe(listener)` | Adds a listener and returns an unsubscribe function. The hooks use it. |
| `watch(other, onChange)` | Protected. Calls `onChange` on every state change of another controller. |
| `watchSelect(other, selector, onChange, equals?)` | Protected. Like `watch`, but only when the selected slice changes. |
| `onDispose(fn)` | Registers a cleanup callback and returns a function that removes it. If the controller is already disposed, `fn` runs immediately. |
| `dispose()` | Runs the cleanups and drops the listeners. |
| `keepAlive`, `disposeDelay`, `idleGrace` | Protected lifecycle settings (see above). |
| `static displayName` | Readable name for logs. |

### `Locator`

| Method | Description |
|---|---|
| `register(Type, factory)` | Stores the factory and returns the locator, so calls can be chained. Re-registering disposes the existing instance. |
| `get(Type)` | Returns the instance and creates it on first use. Throws if the type is not registered or on a circular dependency. |
| `unregister(Type)` | Removes the factory and disposes the instance. |
| `reset()` | Disposes all instances, keeps the factories. |

`locator` is the default global instance, `createLocator()` creates a new independent one.

### Other exports

| Export | Description |
|---|---|
| `useController`, `useSelect`, `useRead` | The hooks (see the table in Quick start). |
| `LocatorProvider`, `LocatorContext`, `useLocator()` | Provide and read a non-global locator (tests, SSR). |
| `shallowEqual(a, b)` | Shallow comparison for plain objects and arrays, for the `equals` argument of `useSelect`. |
| `log`, `setLogging`, `isLogging` | Logging (see below). |
| `Type<T>`, `StateOf<C>` | Types. `StateOf<C>` extracts the state type of a controller class. |

## Logging

Logging is on in development and off in production builds (detected through `process.env.NODE_ENV`). Toggle it manually with `setLogging(true | false)`; `isLogging()` returns the current setting. Errors are always reported through `console.error`, regardless of the switch. Set `static displayName` on controllers to get readable names in minified builds.
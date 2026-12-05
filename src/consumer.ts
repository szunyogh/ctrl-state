import React, { type ReactNode } from "react";
import type { Controller } from "./controller";
import type { Locator, Type } from "./locator";
import { LocatorContext, StateOf } from "./use-controller";

/** Bookkeeping for one controller used during a single render. */
type Usage = {
    ctrl: Controller<any>;
    /** State seen at render time, used to detect changes between render and subscribe. */
    state: unknown;
    /** `true` if the controller was watched without a selector (any change re-renders). */
    whole: boolean;
    /** One check per `select` call: returns `true` if the selected slice changed. */
    checks: Array<() => boolean>;
};

/**
 * Base class for class components that use controllers, the class-based counterpart of
 * the hooks (`useController`, `useSelect`, `useRead`). Similar to Riverpod's `ConsumerWidget`.
 *
 * Implement `build()` instead of `render()`, and inside it use:
 *  - `this.watch(Type)`            re-render on every state change of the controller
 *  - `this.select(Type, selector)` re-render only when the selected slice changes
 *  - `this.read(Type)`             get the controller without subscribing (event handlers, etc.)
 *
 * Any number of controllers can be used in one component.
 *
 * @example
 * class ProfilePage extends ConsumerComponent<{ id: string }> {
 *     protected build() {
 *         const user = this.watch(UserController);                  // whole state
 *         const mode = this.select(ThemeController, (s) => s.mode); // only `mode`
 *
 *         return (
 *             <div className={mode}>
 *                 <h1>{user.state.name}</h1>
 *                 <button onClick={() => this.read(CartController).clear()}>Clear</button>
 *             </div>
 *         );
 *     }
 * }
 *
 * How it works:
 *  - `watch`/`select` record which controllers the latest render used. After every commit
 *    the subscriptions are synchronized with that list: new controllers get subscribed,
 *    controllers no longer used (e.g. behind an `if`) get unsubscribed.
 *  - If a controller is disposed (manual dispose, re-registration, `locator.reset()`),
 *    the component re-renders and picks up the fresh instance from the locator.
 *
 * Rules:
 *  - Call `watch`/`select` only inside `build()`. Outside of it they throw.
 *  - They may be called conditionally or in loops (unlike hooks).
 *  - If you override `componentDidMount`, `componentDidUpdate` or `componentWillUnmount`,
 *    call `super.componentDidMount()` etc., otherwise the subscriptions break.
 *  - `static contextType` is used by this class for the `Locator`. To read another context,
 *    use `<OtherContext.Consumer>` inside `build()`.
 *  - The `Locator` comes from `LocatorContext` (the global one by default,
 *    replace it with `<LocatorProvider>`).
 */
export abstract class ConsumerComponent<P = {}, S = {}> extends React.Component<P, S> {
    static contextType = LocatorContext;
    declare context: Locator;

    /** Controllers used by the latest render. */
    private usage = new Map<Controller<any>, Usage>();
    /** Active subscriptions: controller -> function that removes them. */
    private active = new Map<Controller<any>, () => void>();
    private rendering = false;

    /**
     * Describe the UI here, like `render()` in a regular component.
     * This is the only place where `watch` and `select` may be called.
     */
    protected abstract build(): ReactNode;

    render(): ReactNode {
        this.usage = new Map();
        this.rendering = true;
        try {
            return this.build();
        } finally {
            this.rendering = false;
        }
    }

    /**
     * Returns the controller and re-renders the component on every state change.
     * Counterpart of `useController`. Only inside `build()`.
     */
    protected watch<C extends Controller<any>>(type: Type<C>): C {
        const u = this.use(type);
        u.whole = true;
        return u.ctrl as C;
    }

    /**
     * Returns a slice of the controller's state and re-renders only when that slice changes
     * (per `equals`, `Object.is` by default; pass `shallowEqual` for objects/arrays).
     * Counterpart of `useSelect`. Only inside `build()`.
     *
     * The selector can be an inline function, it doesn't need to be stable.
     *
     * @example
     * const count = this.select(CartController, (s) => s.items.length);
     */
    protected select<C extends Controller<any>, T>(
        type: Type<C>,
        selector: (state: StateOf<C>) => T,
        equals: (a: T, b: T) => boolean = Object.is,
    ): T {
        const u = this.use(type);
        const value = selector(u.ctrl.state as StateOf<C>);
        u.checks.push(() => !equals(value, selector(u.ctrl.state as StateOf<C>)));
        return value;
    }

    /**
     * Returns the controller without subscribing: no re-renders on state changes.
     * Counterpart of `useRead`. Can be called anywhere (event handlers, lifecycle methods).
     *
     * Since it doesn't subscribe, it does not keep the controller alive. If a controller is
     * only accessed through `read`, set `keepAlive` on it (see `Controller`).
     */
    protected read<C extends Controller<any>>(type: Type<C>): C {
        return this.context.get(type);
    }

    componentDidMount(): void {
        this.sync();
    }

    componentDidUpdate(): void {
        this.sync();
    }

    componentWillUnmount(): void {
        for (const off of this.active.values()) off();
        this.active.clear();
    }

    /** Resolves the controller from the locator and registers it as used by this render. */
    private use(type: Type<Controller<any>>): Usage {
        if (!this.rendering) {
            throw new Error("watch/select can only be used inside build()");
        }
        const ctrl = this.context.get(type);
        let u = this.usage.get(ctrl);
        if (!u) {
            u = { ctrl, state: ctrl.state, whole: false, checks: [] };
            this.usage.set(ctrl, u);
        }
        return u;
    }

    /** Decides whether a state change of `ctrl` affects the latest render. */
    private onChange(ctrl: Controller<any>): void {
        const u = this.usage.get(ctrl); // always the latest render's usage
        if (u && (u.whole || u.checks.some((changed) => changed()))) {
            this.forceUpdate();
        }
    }

    /** Aligns the subscriptions with the controllers used by the latest render. */
    private sync(): void {
        // Unsubscribe from controllers the latest render no longer uses.
        for (const [ctrl, off] of this.active) {
            if (!this.usage.has(ctrl)) {
                off();
                this.active.delete(ctrl);
            }
        }

        // Subscribe to newly used controllers.
        for (const [ctrl, u] of this.usage) {
            if (this.active.has(ctrl)) continue;

            const offSub = ctrl.subscribe(() => this.onChange(ctrl));
            const offDispose = ctrl.onDispose(() => {
                // The controller is gone (its listeners are already cleared).
                // The next render gets the fresh instance from the locator.
                this.active.delete(ctrl);
                this.forceUpdate();
            });
            this.active.set(ctrl, () => {
                offSub();
                offDispose();
            });

            // The state may have changed between render and subscribe
            // (same idea as in `useSyncExternalStore`).
            if (ctrl.state !== u.state) this.onChange(ctrl);
        }
    }
}
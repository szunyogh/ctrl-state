/**
 * Flutter-like class components built on React hooks.
 * To use a class as a JSX tag (`<MyPage />`), set `"jsxImportSource": "ctrl-state"`.
 */
import {
    createElement, useEffect, useLayoutEffect, useReducer, useRef, useState,
    type FunctionComponent, type ReactNode,
} from "react";
import { useProviderRef, type ComponentRef } from "./component-ref";

const COMPONENT_KIND = Symbol.for("ctrl-state.component");

/**
 * Component without its own state. A new instance is created on EVERY render,
 * so fields do not survive. Props are in `this.props`.
 *
 * @example
 * class Title extends StatelessComponent<{ text: string }> {
 *     build() { return <h1>{this.props.text}</h1>; }
 * }
 */
export abstract class StatelessComponent<P = {}> {
    static [COMPONENT_KIND] = "stateless";
    props!: P;
    abstract build(): ReactNode;
}

/**
 * Component with state: ONE instance per place in the tree, fields survive renders.
 * Change fields inside `setState`, otherwise the screen is not updated.
 *
 * Order, as in Flutter:
 * - mount: initState -> build -> postFrameCallback
 * - new props from the parent: didUpdateComponent -> build
 * - unmount: dispose (children first)
 *
 * initState and dispose run exactly once, also in StrictMode.
 *
 * @example
 * class Counter extends StatefulComponent {
 *     count = 0;
 *     build() {
 *         return <button onClick={() => this.setState(() => this.count++)}>{this.count}</button>;
 *     }
 * }
 */
export abstract class StatefulComponent<P = {}> {
    static [COMPONENT_KIND] = "stateful";
    props!: P;
    /** `true` from just before initState until dispose has run. */
    mounted = false;
    /** Internal: set by the host. */
    _rerender: () => void = () => { };
    /** Internal: what is running now. */
    _phase: "idle" | "initState" | "didUpdate" | "build" | "dispose" = "idle";

    /** Once, before the first build. `this.props` is set, the DOM does not exist yet. */
    initState(): void { }
    /** Once, after the first build has been painted. Measure the DOM here. */
    postFrameCallback(): void { }
    /** The parent rendered again with new props. Runs before `build`. */
    didUpdateComponent(_oldProps: P): void { }
    /** The component is removed. Stop what `initState` started. */
    dispose(): void { }
    /** Describes the UI. React hooks may be called here (same rules as in function components). */
    abstract build(): ReactNode;

    /** Internal: hooks the host needs before `initState`. */
    _useDependencies(): void { }

    /**
     * Changes fields and re-renders. Ignored when not mounted.
     * In initState and didUpdateComponent it only runs `fn`, because a build follows anyway.
     * Throws in `build`.
     */
    setState(fn: () => void = () => { }): void {
        if (!this.mounted || this._phase === "dispose") return;
        if (this._phase === "build") throw new Error("setState() called during build");
        fn();
        if (this._phase === "idle") this._rerender();
    }
}

/**
 * Stateless component with access to providers (like Riverpod's ConsumerWidget).
 * Implement `consume(ref)` instead of `build()`.
 *
 * @example
 * class CountText extends ConsumerComponent {
 *     consume(ref: ComponentRef) {
 *         return <p>{ref.watch(counterProvider)}</p>;
 *     }
 * }
 */
export abstract class ConsumerComponent<P = {}> extends StatelessComponent<P> {
    abstract consume(ref: ComponentRef): ReactNode;
    build(): ReactNode {
        return this.consume(useProviderRef());
    }
}

/**
 * Stateful component with access to providers (like Riverpod's ConsumerStatefulWidget).
 * `this.ref` is available from `initState` on: also in `consume` and event handlers.
 * `ref.watch` only in `consume`.
 */
export abstract class ConsumerStatefulComponent<P = {}> extends StatefulComponent<P> {
    ref!: ComponentRef;
    abstract consume(ref: ComponentRef): ReactNode;
    _useDependencies(): void {
        this.ref = useProviderRef();
    }
    build(): ReactNode {
        return this.consume(this.ref);
    }
}

// ----- Hosts: the real React function components that run the classes -----

function statelessHost(Cls: new () => StatelessComponent<any>): FunctionComponent<any> {
    return function StatelessHost(props: any) {
        const component = new Cls();
        component.props = props;
        return component.build();
    };
}

function runPhase(component: StatefulComponent<any>, phase: StatefulComponent["_phase"], fn: () => void) {
    const previous = component._phase;
    component._phase = phase;
    try { fn(); } finally { component._phase = previous; }
}

// React cleans up parents first, Flutter disposes children first: collect, then run in reverse.
let disposals: (() => void)[] = [];

function scheduleDispose(dispose: () => void) {
    if (disposals.push(dispose) > 1) return;
    queueMicrotask(() => {
        const batch = disposals.reverse();
        disposals = [];
        // One failing dispose must not stop the others.
        batch.forEach((run) => {
            try { run(); } catch (error) { setTimeout(() => { throw error; }); }
        });
    });
}

/** Runs `build`. A separate component, so it only exists after `initState`. */
function StatefulBody({ component, props }: { component: StatefulComponent<any>; props: any }) {
    const [, rerender] = useReducer((n: number) => n + 1, 0);
    component._rerender = rerender;
    component._useDependencies();

    if (component.props !== props) {
        const old = component.props;
        component.props = props;
        runPhase(component, "didUpdate", () => component.didUpdateComponent(old));
    }

    const previous = component._phase;
    component._phase = "build";
    try {
        return component.build();
    } finally {
        component._phase = previous;
    }
}

function statefulHost(Cls: new () => StatefulComponent<any>): FunctionComponent<any> {
    return function StatefulHost(props: any) {
        const [component] = useState(() => new Cls()); // survives renders
        const [ready, setReady] = useState(false);
        const alive = useRef(false);
        const framed = useRef(false);

        if (!ready) component.props = props;
        component._useDependencies();

        // initState runs in an effect, not in render: React may throw a render away
        // without ever cleaning it up. The update below is applied before painting.
        useLayoutEffect(() => {
            if (!component.mounted) {
                component.mounted = true;
                runPhase(component, "initState", () => component.initState());
            }
            setReady(true);
        }, []);

        // A passive effect, because Suspense keeps these when it only hides the component.
        useEffect(() => {
            alive.current = true;
            return () => {
                alive.current = false;
                // StrictMode remounts immediately: only dispose if we really stayed unmounted.
                scheduleDispose(() => {
                    if (alive.current || !component.mounted) return;
                    try {
                        runPhase(component, "dispose", () => component.dispose());
                    } finally {
                        component.mounted = false;
                    }
                });
            };
        }, []);

        useEffect(() => {
            if (!ready || framed.current) return;
            let timeout: ReturnType<typeof setTimeout> | undefined;
            // rAF runs just before a paint, the timeout after it.
            const frame = requestAnimationFrame(() => {
                timeout = setTimeout(() => {
                    framed.current = true;
                    component.postFrameCallback();
                });
            });
            return () => { cancelAnimationFrame(frame); clearTimeout(timeout); };
        }, [ready]);

        return ready ? createElement(StatefulBody, { component, props }) : null;
    };
}

// One host per class. A new one on every render would lose the state.
const hosts = new WeakMap<Function, FunctionComponent<any>>();

/** Internal (used by the JSX runtime): turns a component class into a React component. */
export function resolve(type: any): any {
    const kind = type?.[COMPONENT_KIND];
    if (kind !== "stateful" && kind !== "stateless") return type;
    let host = hosts.get(type);
    if (!host) {
        host = kind === "stateful" ? statefulHost(type) : statelessHost(type);
        host.displayName = type.name;
        hosts.set(type, host);
    }
    return host;
}
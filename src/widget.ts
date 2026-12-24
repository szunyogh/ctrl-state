/**
 * Flutter-like class components built on React hooks.
 * To use a class as a JSX tag (`<MyPage />`), set `"jsxImportSource": "ctrl-state"`.
 */
import {
    useEffect, useLayoutEffect, useReducer, useRef, useState,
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
 * Order: build -> initState -> postFrameCallback. So give fields a sensible initial value.
 * In development StrictMode runs initState -> dispose -> initState once: that is expected.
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
    /** `true` between initState and dispose. */
    mounted = false;
    /** Internal: set by the host. */
    _rerender: () => void = () => { };

    /** After the first build, before the screen is painted. Start timers here. */
    initState(): void { }
    /** After the first render, usually after painting (`useEffect`). */
    postFrameCallback(): void { }
    /** The parent rendered again with new props. Runs after `build`. */
    didUpdateComponent(_oldProps: P): void { }
    /** The component is removed. Stop what `initState` started. */
    dispose(): void { }
    /** Describes the UI. React hooks may be called here (same rules as in function components). */
    abstract build(): ReactNode;

    /** Changes fields and re-renders. Ignored when not mounted. Do not call it directly in `build`. */
    setState(fn: () => void = () => { }): void {
        if (!this.mounted) return;
        fn();
        this._rerender();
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
 * `this.ref` is available from the first build on: in `consume`, `initState` and event handlers.
 * `ref.watch` only in `consume`.
 */
export abstract class ConsumerStatefulComponent<P = {}> extends StatefulComponent<P> {
    ref!: ComponentRef;
    abstract consume(ref: ComponentRef): ReactNode;
    build(): ReactNode {
        this.ref = useProviderRef();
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

function statefulHost(Cls: new () => StatefulComponent<any>): FunctionComponent<any> {
    return function StatefulHost(props: any) {
        const [component] = useState(() => new Cls()); // survives renders
        const [, rerender] = useReducer((n: number) => n + 1, 0);
        const oldProps = useRef(props);
        component.props = props;
        component._rerender = rerender;

        useLayoutEffect(() => {
            component.mounted = true;
            component.initState();
            rerender(); // show what initState changed, before painting
            return () => { component.mounted = false; component.dispose(); };
        }, []);

        useLayoutEffect(() => {
            const old = oldProps.current;
            oldProps.current = props;
            if (old !== props) component.didUpdateComponent(old);
        });

        useEffect(() => { component.postFrameCallback(); }, []);

        return component.build();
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

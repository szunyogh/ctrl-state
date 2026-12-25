import {
    createContext, createElement, useContext, useEffect, useMemo, useRef, useState,
    useSyncExternalStore, type ReactNode,
} from "react";
import { ProviderContainer } from "./container";
import type { StateNotifier, StateOf } from "./notifier";
import {
    ProviderSelect, type AnyProvider, type StateNotifierProvider, type ValueOf,
} from "./provider";

const ScopeContext = createContext<ProviderContainer | null>(null);

/**
 * Put it around your app (main.tsx). It owns the container, so every state lives inside it.
 * Separate scopes mean separate state.
 *
 * @example
 * createRoot(root).render(<ProviderScope><App /></ProviderScope>);
 */
export function ProviderScope({ children }: { children?: ReactNode }) {
    const [container] = useState(() => new ProviderContainer());
    const alive = useRef(true);

    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            // StrictMode remounts immediately: only dispose if we really stayed unmounted.
            queueMicrotask(() => { if (!alive.current) container.dispose(); });
        };
    }, [container]);

    return createElement(ScopeContext.Provider, { value: container }, children);
}

function createComponentRef(container: ProviderContainer) {
    function watch<N extends StateNotifier<any>>(provider: StateNotifierProvider<N>): StateOf<N>;
    function watch<N extends StateNotifier<any>, R>(selected: ProviderSelect<N, R>): R;
    function watch(target: StateNotifierProvider<any> | ProviderSelect<any, any>) {
        const selected = target instanceof ProviderSelect;
        const notifier = container.read(selected ? target.provider : target);
        const getSnapshot = selected
            ? () => target.selector(notifier.getSnapshot())
            : notifier.getSnapshot;
        return useSyncExternalStore(notifier.subscribe, getSnapshot, getSnapshot);
    }

    return {
        /** The notifier or value without subscribing. Use it in event handlers: `ref.read(p).increment()`. */
        read<P extends AnyProvider>(provider: P): ValueOf<P> {
            return container.read(provider);
        },
        /**
         * The state (or a selected part), re-rendering on change.
         * It is a HOOK: call it at the top level of the render, never in `if`, loops,
         * event handlers or `initState`.
         */
        watch,
    };
}

/** What a COMPONENT uses to reach providers: `read` and `watch`. */
export type ComponentRef = ReturnType<typeof createComponentRef>;

/**
 * `ComponentRef` for plain function components.
 *
 * @example
 * function Counter() {
 *     const ref = useProviderRef();
 *     const count = ref.watch(counterProvider);
 *     return <button onClick={() => ref.read(counterProvider).increment()}>{count}</button>;
 * }
 */
export function useProviderRef(): ComponentRef {
    const container = useContext(ScopeContext);
    if (!container) throw new Error("Missing <ProviderScope>");
    return useMemo(() => createComponentRef(container), [container]);
}
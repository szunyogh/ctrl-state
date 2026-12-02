import {
    createContext,
    createElement,
    useContext,
    useEffect,
    useMemo,
    useReducer,
    useRef,
    useSyncExternalStore,
    type ReactNode,
} from "react";
import type { Controller } from "./controller";
import { locator as defaultLocator, type Locator, type Type } from "./locator";

export type StateOf<C> = C extends Controller<infer S> ? S : never;

/** The hooks work from this locator. The global one by default, replaceable for SSR. */
export const LocatorContext = createContext<Locator>(defaultLocator);

export function LocatorProvider(props: { locator: Locator; children?: ReactNode }) {
    return createElement(LocatorContext.Provider, { value: props.locator }, props.children);
}

export function useLocator(): Locator {
    return useContext(LocatorContext);
}

function isPlainContainer(o: object): boolean {
    const proto = Object.getPrototypeOf(o);
    return proto === Object.prototype || proto === null || Array.isArray(o);
}

// Shallow comparison for plain objects and arrays.
// Date, Map, Set and other instances are equal by reference only.
export function shallowEqual(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) return true;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
        return false;
    }
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (!isPlainContainer(a) || !isPlainContainer(b)) return false;

    const ao = a as Record<string, unknown>;
    const bo = b as Record<string, unknown>;
    const ka = Object.keys(ao);
    const kb = Object.keys(bo);
    return (
        ka.length === kb.length &&
        ka.every((k) => Object.prototype.hasOwnProperty.call(bo, k) && Object.is(ao[k], bo[k]))
    );
}

// Resolves the controller from the locator. If the controller is disposed (manual dispose,
// re-registration, reset), re-render to switch to the fresh instance
// instead of watching a dead controller.
function useResolved<C extends Controller<any>>(type: Type<C>): C {
    const controller = useContext(LocatorContext).get(type);
    const [, rerender] = useReducer((n: number) => n + 1, 0);
    useEffect(() => controller.onDispose(rerender), [controller]);
    return controller;
}

// Watches the whole state, re-renders on every change.
export function useController<C extends Controller<any>>(type: Type<C>): C {
    const controller = useResolved(type);
    const getSnapshot = () => controller.state;
    useSyncExternalStore(controller.subscribe, getSnapshot, getSnapshot);
    return controller;
}

/**
 * Subscribes to a slice of the controller's state and re-renders only when that slice changes.
 *
 * Memoization follows the `use-sync-external-store/with-selector` pattern:
 *  - the selector only re-runs when the state reference changed,
 *    so a selector returning a new object/array doesn't cause an infinite render loop,
 *  - if the new value is equal (per `equals`) to the last committed one, the old one is returned.
 *
 * Tip: define the selector outside the component (or wrap it in `useCallback`) to keep it stable.
 */
export function useSelect<C extends Controller<any>, T>(
    type: Type<C>,
    selector: (state: StateOf<C>) => T,
    equals: (a: T, b: T) => boolean = Object.is,
): T {
    const controller = useResolved(type);
    const committed = useRef<{ has: boolean; value: T }>({ has: false, value: undefined as T });

    const getSnapshot = useMemo(() => {
        let hasMemo = false;
        let memoState!: StateOf<C>;
        let memoSelection!: T;

        return (): T => {
            const state = controller.state as StateOf<C>;

            if (!hasMemo) {
                hasMemo = true;
                memoState = state;
                const next = selector(state);
                memoSelection =
                    committed.current.has && equals(committed.current.value, next)
                        ? committed.current.value
                        : next;
                return memoSelection;
            }

            if (Object.is(memoState, state)) return memoSelection;

            const next = selector(state);
            memoState = state;
            if (!equals(memoSelection, next)) memoSelection = next;
            return memoSelection;
        };
    }, [controller, selector, equals]);

    const value = useSyncExternalStore(controller.subscribe, getSnapshot, getSnapshot);

    useEffect(() => {
        committed.current = { has: true, value };
    }, [value]);

    return value;
}

/**
 * Returns the controller without subscribing to it: no re-renders on state changes.
 * Use it for calling methods (e.g. in event handlers).
 *
 * Since it doesn't subscribe, it does not keep the controller alive.
 * If nothing else subscribes to it, the controller will be disposed (see `keepAlive` in `Controller`).
 */
export function useRead<C extends Controller<any>>(type: Type<C>): C {
    return useContext(LocatorContext).get(type);
}
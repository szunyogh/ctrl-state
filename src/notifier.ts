import type { Ref } from "./container";

/**
 * Base class of every piece of state (like Riverpod's StateNotifier).
 *
 * Put the business logic in a subclass and change `this.state` to notify the UI.
 * You never create it yourself: a provider does it, inside a `<ProviderScope>`.
 *
 * @example
 * class CounterNotifier extends StateNotifier<number> {
 *     constructor() { super(0); }              // initial state
 *     increment() { this.state = this.state + 1; }
 * }
 */
export abstract class StateNotifier<T> {
    /** Access to other providers. Set by the container BEFORE `init()`, not usable in the constructor. */
    ref!: Ref;

    /** Set by the container for autoDispose providers. Internal. */
    onIdle?: () => void;

    private _state: T;
    private listeners = new Set<() => void>();

    constructor(initial: T) {
        this._state = initial;
    }

    /** Called once after creation. Start timers or listen to other providers here. */
    init(): void {}

    /** Called when the notifier is thrown away. Stop timers, streams, etc. here. */
    dispose(): void {}

    get state(): T {
        return this._state;
    }

    /**
     * Never mutate the state in place, assign a NEW value:
     * `this.state = [...this.state, item]`. The comparison is `Object.is`.
     */
    set state(value: T) {
        if (Object.is(this._state, value)) return;
        this._state = value;
        this.listeners.forEach((listener) => listener());
    }

    get hasListeners(): boolean {
        return this.listeners.size > 0;
    }

    /** Returns the unsubscribe function. Arrow function: stable reference for `useSyncExternalStore`. */
    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
            if (!this.hasListeners) this.onIdle?.();
        };
    };

    getSnapshot = (): T => this._state;
}

/** The state type of a notifier: `StateOf<CounterNotifier>` is `number`. */
export type StateOf<N> = N extends StateNotifier<infer T> ? T : never;

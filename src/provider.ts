import type { Ref } from "./container";
import type { StateNotifier, StateOf } from "./notifier";

/**
 * A plain value that never changes: services, repositories, API clients (like Riverpod's Provider).
 * Created on first `ref.read`, one instance per `<ProviderScope>`.
 * Use `ref` to read other providers, and `ref.onDispose` to clean up.
 *
 * @example
 * const storageProvider = new Provider(() => new StorageService());
 * const authProvider = new Provider((ref) => new AuthService(ref.read(storageProvider)));
 */
export class Provider<T> {
    readonly create: (ref: Ref) => T;

    constructor(create: (ref: Ref) => T) {
        this.create = create;
    }
}

/** Anything `ref.read` accepts. */
export type AnyProvider = Provider<any> | StateNotifierProvider<any>;

/** What `ref.read` returns: the notifier of a `StateNotifierProvider`, or the value of a `Provider`. */
export type ValueOf<P> =
    P extends StateNotifierProvider<infer N> ? N :
    P extends Provider<infer T> ? T : never;

export type ProviderOptions = {
    /**
     * Dispose the notifier when its last subscriber leaves. Default: `false`.
     * Note: `read` does not subscribe, so a notifier that is only read is never disposed this way.
     */
    autoDispose?: boolean;
};

/**
 * A recipe for creating a notifier. Declare it once, at module level.
 * The provider holds no state itself: every `<ProviderScope>` creates its own instance.
 *
 * @example
 * const counterProvider = new StateNotifierProvider(() => new CounterNotifier());
 * const searchProvider = new StateNotifierProvider(() => new SearchNotifier(), { autoDispose: true });
 */
export class StateNotifierProvider<N extends StateNotifier<any>> {
    readonly create: () => N;
    readonly autoDispose: boolean;

    constructor(create: () => N, options: ProviderOptions = {}) {
        this.create = create;
        this.autoDispose = options.autoDispose ?? false;
    }

    /**
     * Watch only a part of the state: the component re-renders only when that part changes.
     * Return an existing field or a primitive. A selector that builds a new object or array
     * on every call causes an infinite render loop.
     *
     * @example
     * const count = ref.watch(counterProvider.select((value) => value.count));
     */
    select<R>(selector: (value: StateOf<N>) => R): ProviderSelect<N, R> {
        return new ProviderSelect<N, R>(this, selector);
    }
}

/** Result of `provider.select(...)`. Only used as an argument of `ref.watch`. */
export class ProviderSelect<N extends StateNotifier<any>, R> {
    readonly provider: StateNotifierProvider<N>;
    readonly selector: (value: StateOf<N>) => R;

    constructor(provider: StateNotifierProvider<N>, selector: (value: StateOf<N>) => R) {
        this.provider = provider;
        this.selector = selector;
    }
}
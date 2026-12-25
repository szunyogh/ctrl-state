import type { StateNotifier, StateOf } from "./notifier";
import { StateNotifierProvider, type AnyProvider, type Provider, type ValueOf } from "./provider";

/**
 * Stores the living notifiers and values, one per provider.
 * `<ProviderScope>` creates it; you normally only need it in tests.
 */
export class ProviderContainer {
    private notifiers = new Map<StateNotifierProvider<any>, StateNotifier<any>>();
    private refs = new Map<StateNotifier<any>, Ref>();
    private values = new Map<Provider<any>, { value: unknown; ref: Ref }>();

    /** Returns the notifier or value of the provider, creating it on first use. */
    read<P extends AnyProvider>(provider: P): ValueOf<P> {
        const result = provider instanceof StateNotifierProvider
            ? this.readNotifier(provider)
            : this.readValue(provider as Provider<unknown>);
        return result as ValueOf<P>;
    }

    private readValue<T>(provider: Provider<T>): T {
        const existing = this.values.get(provider);
        if (existing) return existing.value as T;

        const ref = new Ref(this);
        const value = provider.create(ref);
        this.values.set(provider, { value, ref });
        return value;
    }

    private readNotifier<N extends StateNotifier<any>>(provider: StateNotifierProvider<N>): N {
        const existing = this.notifiers.get(provider) as N | undefined;
        if (existing) return existing;

        const notifier = provider.create();
        const ref = new Ref(this);
        this.notifiers.set(provider, notifier);
        this.refs.set(notifier, ref);
        notifier.ref = ref;
        notifier.init();

        if (provider.autoDispose) {
            notifier.onIdle = () => queueMicrotask(() => {
                // Wait a moment: StrictMode or a component swap may resubscribe right away.
                if (notifier.hasListeners || this.notifiers.get(provider) !== notifier) return;
                this.notifiers.delete(provider);
                this.disposeNotifier(notifier);
            });
        }
        return notifier;
    }

    /** Disposes every notifier, then runs the cleanups of the plain providers. */
    dispose(): void {
        // Cleared only at the end: a `read` inside a `dispose` gets the existing instance.
        // Notifiers go first, because they may still use services while disposing.
        this.notifiers.forEach((notifier) => this.disposeNotifier(notifier));
        // Reverse creation order: dependents before their dependencies.
        [...this.values.values()].reverse().forEach(({ ref }) => ref.runCleanups());
        this.notifiers.clear();
        this.values.clear();
    }

    private disposeNotifier(notifier: StateNotifier<any>): void {
        notifier.onIdle = undefined;
        this.refs.get(notifier)?.runCleanups(); // removes its `listen` subscriptions
        this.refs.delete(notifier);
        notifier.dispose();
    }
}

/** What a NOTIFIER gets as `this.ref`, and a `Provider` in `create`. (Components get a `ComponentRef`.) */
export class Ref {
    private container: ProviderContainer;
    private cleanups: (() => void)[] = [];

    constructor(container: ProviderContainer) {
        this.container = container;
    }

    /** Another notifier or value, without subscribing. */
    read<P extends AnyProvider>(provider: P): ValueOf<P> {
        return this.container.read(provider);
    }

    /**
     * Calls `onChange` on every LATER change of another provider (not with the current value:
     * read that with `ref.read(provider).state`). Removed automatically on dispose.
     *
     * @example
     * init() {
     *     this.ref.listen(cartProvider, (items) => this.state = items.length);
     * }
     */
    listen<N extends StateNotifier<any>>(
        provider: StateNotifierProvider<N>,
        onChange: (value: StateOf<N>) => void,
    ): () => void {
        const notifier = this.read(provider);
        const unsubscribe = notifier.subscribe(() => onChange(notifier.state));
        this.onDispose(unsubscribe);
        return unsubscribe;
    }

    /** Runs `cleanup` when the owner (notifier or `Provider` value) is disposed. */
    onDispose(cleanup: () => void): void {
        this.cleanups.push(cleanup);
    }

    /** Internal: called by the container. */
    runCleanups(): void {
        this.cleanups.splice(0).forEach((cleanup) => cleanup());
    }
}
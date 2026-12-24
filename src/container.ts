import type { StateNotifier, StateOf } from "./notifier";
import type { StateNotifierProvider } from "./provider";

/**
 * Stores the living notifiers, one per provider.
 * `<ProviderScope>` creates it; you normally only need it in tests.
 */
export class ProviderContainer {
    private notifiers = new Map<StateNotifierProvider<any>, StateNotifier<any>>();
    private refs = new Map<StateNotifier<any>, Ref>();

    /** Returns the notifier of the provider, creating it on first use. */
    read<N extends StateNotifier<any>>(provider: StateNotifierProvider<N>): N {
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

    /** Disposes every notifier. */
    dispose(): void {
        const all = [...this.notifiers.values()];
        this.notifiers.clear();
        all.forEach((notifier) => this.disposeNotifier(notifier));
    }

    private disposeNotifier(notifier: StateNotifier<any>): void {
        notifier.onIdle = undefined;
        this.refs.get(notifier)?.runCleanups(); // removes its `listen` subscriptions
        this.refs.delete(notifier);
        notifier.dispose();
    }
}

/** What a NOTIFIER gets as `this.ref`. (Components get a `ComponentRef`.) */
export class Ref {
    private container: ProviderContainer;
    private cleanups: (() => void)[] = [];

    constructor(container: ProviderContainer) {
        this.container = container;
    }

    /** Another notifier, without subscribing. */
    read<N extends StateNotifier<any>>(provider: StateNotifierProvider<N>): N {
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

    /** Runs `cleanup` when the owner notifier is disposed. */
    onDispose(cleanup: () => void): void {
        this.cleanups.push(cleanup);
    }

    /** Internal: called by the container. */
    runCleanups(): void {
        this.cleanups.splice(0).forEach((cleanup) => cleanup());
    }
}

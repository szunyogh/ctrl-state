import { log, logError } from "./logger";

const noop = () => {};

/** Break the chain after this many nested notifications (e.g. two controllers watching each other). */
const MAX_NOTIFY_DEPTH = 100;

/**
 * State holder instantiated by the `Locator` and observed by the hooks.
 *
 * Lifecycle (autoDispose):
 *  - disposed `disposeDelay` ms after the last unsubscribe (one tick by default: StrictMode-friendly),
 *  - if the Locator created it but nobody subscribed, it is disposed after `idleGrace` ms,
 *  - with `keepAlive = true` it is never disposed automatically.
 *
 * Note: `useRead` does not subscribe, so it does not keep the controller alive.
 * If a controller is only accessed through `useRead`, set `keepAlive`.
 */
export abstract class Controller<S> {
    /** Readable name for logs. `constructor.name` is meaningless in minified builds. */
    static displayName?: string;

    private _state: S;
    private listeners = new Set<() => void>();
    private cleanups = new Set<() => void>();
    private disposed = false;
    private notifyDepth = 0;
    private idleTimer: ReturnType<typeof setTimeout> | undefined;
    private readonly _tag: string;

    protected keepAlive = false;
    /** Delay in ms before disposing after the last unsubscribe (can be increased for Suspense/transitions). */
    protected disposeDelay = 0;
    /** Grace period in ms if the controller was created but nobody has subscribed yet. */
    protected idleGrace = 5000;

    constructor(initial: S) {
        this._tag = (this.constructor as typeof Controller).displayName ?? this.constructor.name;
        this._state = initial;
        log(this._tag, "created", initial);
    }

    get state(): S {
        return this._state;
    }

    get isDisposed(): boolean {
        return this.disposed;
    }

    protected setState(next: S): void {
        if (this.disposed) {
            log(this._tag, "setState ignored: controller is already disposed");
            return;
        }
        if (Object.is(this._state, next)) return;
        if (this.notifyDepth >= MAX_NOTIFY_DEPTH) {
            logError(
                this._tag,
                "notification loop (mutual watch?), chain aborted",
                new Error(`at least ${MAX_NOTIFY_DEPTH} nested state changes`),
            );
            return;
        }

        this._state = next;
        log(this._tag, "new state", next);

        this.notifyDepth++;
        try {
            // Iterate over a snapshot so listeners subscribing/unsubscribing mid-loop don't interfere.
            for (const listener of [...this.listeners]) {
                if (!this.listeners.has(listener)) continue; // unsubscribed or disposed in the meantime
                try {
                    listener();
                } catch (error) {
                    logError(this._tag, "a listener threw", error);
                }
            }
        } finally {
            this.notifyDepth--;
        }
    }

    changeState(updater: (current: S) => S): void {
        this.setState(updater(this._state));
    }

    subscribe = (listener: () => void): (() => void) => {
        if (this.disposed) {
            log(this._tag, "subscribe ignored: controller is already disposed");
            return noop;
        }
        this.clearIdleTimer();

        // Own wrapper, so the same function can subscribe twice and unsubscribe separately.
        const entry = () => listener();
        this.listeners.add(entry);

        let active = true;
        return () => {
            if (!active) return;
            active = false;
            this.listeners.delete(entry);

            if (this.listeners.size === 0 && !this.keepAlive && !this.disposed) {
                // Delayed: StrictMode unmounts and remounts the component, we must not dispose in between.
                this.scheduleDispose(this.disposeDelay);
            }
        };
    };

    /**
     * Internal use: called by the Locator right after creation, so a controller
     * that never gets a subscriber doesn't stay alive forever.
     */
    scheduleIdleCheck(): void {
        if (!this.disposed && !this.keepAlive && this.listeners.size === 0) {
            this.scheduleDispose(this.idleGrace);
        }
    }

    /**
    * Subscribes to another controller's state changes and calls `onChange` on each one.
    * The subscription is removed automatically when this controller is disposed.
    */
    protected watch(other: Controller<any>, onChange: () => void): void {
        if (this.disposed) return;
        this.onDispose(other.subscribe(onChange));
    }

    /**
    * Like `watch`, but only reacts when the selected slice of the other controller's state
    * changes (per `equals`). `onChange` receives the new selected value.
    */
    protected watchSelect<O, T>(
        other: Controller<O>,
        selector: (state: O) => T,
        onChange: (value: T) => void,
        equals: (a: T, b: T) => boolean = Object.is,
    ): void {
        if (this.disposed) return;
        let prev = selector(other.state);
        this.onDispose(
            other.subscribe(() => {
                const next = selector(other.state);
                if (equals(prev, next)) return;
                prev = next;
                onChange(next);
            }),
        );
    }

    /**
     * Anything that must be stopped on disposal (timer, stream).
     * Returns a function that removes the callback. If the controller is already disposed, it runs immediately.
     */
    onDispose(fn: () => void): () => void {
        if (this.disposed) {
            this.runCleanup(fn);
            return noop;
        }
        const entry = () => fn();
        this.cleanups.add(entry);
        return () => {
            this.cleanups.delete(entry);
        };
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.clearIdleTimer();
        log(this._tag, "disposed");

        const cleanups = [...this.cleanups];
        this.cleanups.clear();
        this.listeners.clear();
        // A failing cleanup must not block the others.
        for (const cleanup of cleanups) this.runCleanup(cleanup);
    }

    private runCleanup(fn: () => void): void {
        try {
            fn();
        } catch (error) {
            logError(this._tag, "a cleanup threw", error);
        }
    }

    private clearIdleTimer(): void {
        if (this.idleTimer !== undefined) {
            clearTimeout(this.idleTimer);
            this.idleTimer = undefined;
        }
    }

    private scheduleDispose(delay: number): void {
        this.clearIdleTimer();
        const timer = setTimeout(() => {
            this.idleTimer = undefined;
            if (!this.disposed && !this.keepAlive && this.listeners.size === 0) {
                this.dispose();
            }
        }, delay);
        // Under Node (SSR, tests) a pending timer must not keep the process alive.
        (timer as unknown as { unref?: () => void }).unref?.();
        this.idleTimer = timer;
    }
}
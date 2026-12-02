import { Controller } from "./controller";
import { log } from "./logger";

export type Type<T> = abstract new (...args: any[]) => T;

export class Locator {
    private factories = new Map<Type<any>, () => unknown>();
    private instances = new Map<Type<any>, unknown>();
    private resolving: Type<any>[] = [];

    /** Registers a factory. If an instance of the type already exists it is disposed, and the next `get` creates a new one. */
    register<T>(type: Type<T>, factory: () => T): this {
        this.factories.set(type, factory);
        if (this.instances.has(type)) {
            log("Locator", `re-registered, replacing old instance: ${type.name}`);
            this.evict(type);
        }
        return this;
    }

    unregister(type: Type<any>): void {
        this.factories.delete(type);
        this.evict(type);
    }

    get<T>(type: Type<T>): T {
        if (this.instances.has(type)) return this.instances.get(type) as T;

        const factory = this.factories.get(type);
        if (!factory) throw new Error(`Not registered: ${type.name}`);

        if (this.resolving.includes(type)) {
            const chain = [...this.resolving, type].map((t) => t.name).join(" → ");
            throw new Error(`Circular dependency: ${chain}`);
        }

        this.resolving.push(type);
        let inst: T;
        try {
            inst = factory() as T;
        } finally {
            this.resolving.pop();
        }
        this.instances.set(type, inst);

        if (inst instanceof Controller) {
            // When the controller is disposed, remove it; the next get creates a new one.
            // Only delete if this exact instance is still registered: don't touch a newer one created in the meantime.
            inst.onDispose(() => {
                if (this.instances.get(type) === inst) {
                    this.instances.delete(type);
                    log("Locator", `removed: ${type.name}`);
                }
            });
            // A controller that never gets a subscriber must not stay alive forever.
            inst.scheduleIdleCheck();
        }
        return inst;
    }

    /** Disposes all instances (factories are kept). Useful in tests and at the end of SSR requests. */
    reset(): void {
        const all = [...this.instances.values()];
        this.instances.clear();
        for (const inst of all) {
            if (inst instanceof Controller) inst.dispose();
        }
        log("Locator", "reset");
    }

    private evict(type: Type<any>): void {
        if (!this.instances.has(type)) return;
        const inst = this.instances.get(type);
        this.instances.delete(type);
        if (inst instanceof Controller) inst.dispose();
    }
}

/** A new, independent locator (per request in SSR, per test in tests). */
export function createLocator(): Locator {
    return new Locator();
}

/** The default global locator. On the server, don't share it between requests. */
export const locator = createLocator();
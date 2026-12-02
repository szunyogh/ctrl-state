// Local declaration so @types/node is not required. Bundlers (Vite, webpack, esbuild)
// replace the `process.env.NODE_ENV` expression literally, so it has to be written exactly like this.
declare const process: { env: Record<string, string | undefined> };

function detectDev(): boolean {
    try {
        return process.env.NODE_ENV !== "production";
    } catch {
        // no `process` and no bundler replacement (e.g. raw browser run): development mode
        return true;
    }
}

let enabled = detectDev();

/** Turns logging on or off. Disabled by default in production builds. */
export function setLogging(on: boolean): void {
    enabled = on;
}

export function isLogging(): boolean {
    return enabled;
}

function stamp(): string {
    return new Date().toLocaleTimeString("en-GB");
}

export function log(tag: string, message: string, ...data: unknown[]): void {
    if (!enabled) return;
    console.log(`[${stamp()}] [${tag}]: ${message}`, ...data);
}

/** Errors are always reported, regardless of the logging switch. */
export function logError(tag: string, message: string, error: unknown): void {
    console.error(`[${stamp()}] [${tag}]: ${message}`, error);
}
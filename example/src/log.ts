import { useSyncExternalStore } from "react";
import { StateNotifier } from "ctrl-state";

// The event log is also a StateNotifier, without a provider, so it can be written to from anywhere.
class LogNotifier extends StateNotifier<string[]> {
  constructor() { super([]); }
  add(line: string) { this.state = [line, ...this.state].slice(0, 30); }
  clear() { this.state = []; }
}
export const logger = new LogNotifier();
// deferred, because init() can also run during rendering
export const log = (line: string) => queueMicrotask(() => logger.add(line));
export const useLog = () => useSyncExternalStore(logger.subscribe, logger.getSnapshot);

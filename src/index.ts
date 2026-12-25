/** Public API of ctrl-state. */
import { createElement as reactCreateElement } from "react";
import { resolve } from "./widget";

export { StateNotifier, type StateOf } from "./notifier";
export {
    Provider, StateNotifierProvider, ProviderSelect,
    type ProviderOptions, type AnyProvider, type ValueOf,
} from "./provider";
export { ProviderContainer, Ref } from "./container";
export { ProviderScope, useProviderRef, type ComponentRef } from "./component-ref";
export {
    StatelessComponent, StatefulComponent, ConsumerComponent, ConsumerStatefulComponent,
} from "./widget";

/** The compiler calls this when a `key` comes after `{...props}`. */
export const createElement = (type: any, ...rest: any[]) =>
    reactCreateElement(resolve(type), ...rest);
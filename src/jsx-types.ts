/** TypeScript only: allows component classes as JSX tags. */
import type { JSX as ReactJSX } from "react";
import type { StatefulComponent, StatelessComponent } from "./widget";

export namespace JSX {
    export type ElementType =
        | ReactJSX.ElementType
        | (new () => StatefulComponent<any>)
        | (new () => StatelessComponent<any>);
    export interface Element extends ReactJSX.Element {}
    export interface ElementClass extends ReactJSX.ElementClass {}
    export interface ElementAttributesProperty { props: {} }
    export interface ElementChildrenAttribute { children: {} }
    export interface IntrinsicAttributes extends ReactJSX.IntrinsicAttributes {}
    export interface IntrinsicElements extends ReactJSX.IntrinsicElements {}
}

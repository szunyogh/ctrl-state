/** Used by the compiler in development mode. */
import * as React from "react/jsx-dev-runtime";
import { resolve } from "./widget";

export type { JSX } from "./jsx-types";
export const Fragment = React.Fragment;
export const jsxDEV = (type: any, ...rest: [any, any?, any?, any?, any?]) =>
    React.jsxDEV(resolve(type), ...rest);

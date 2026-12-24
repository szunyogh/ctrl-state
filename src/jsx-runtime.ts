/** Used by the compiler in production builds: `<X />` becomes `jsx(X, props)`. */
import * as React from "react/jsx-runtime";
import { resolve } from "./widget";

export type { JSX } from "./jsx-types";
export const Fragment = React.Fragment;
export const jsx = (type: any, props: any, key?: any) => React.jsx(resolve(type), props, key);
export const jsxs = (type: any, props: any, key?: any) => React.jsxs(resolve(type), props, key);

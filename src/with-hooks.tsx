import { ComponentType } from "react";

/**
 * Lets a class component use hooks: the hooks are called in a thin function
 * component and their results are passed to the class as props.
 *
 * @example
 * const withRouter = withHooks(() => ({
 *     params: useParams(),
 *     navigate: useNavigate(),
 * }));
 */
export function withHooks<H extends object>(useHooks: () => H) {
    return function <P extends H>(Component: ComponentType<P>) {
        return function WithHooks(props: Omit<P, keyof H>) {
            const hooks = useHooks();
            return <Component {...(props as any)} {...hooks} />;
        };
    };
}
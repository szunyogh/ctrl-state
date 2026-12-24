import { NavLink, Navigate, Outlet, type RouteObject } from "react-router";
import { logger, useLog } from "./log";
import { CartPage } from "./pages/CartPage";
import { DisposePage } from "./pages/DisposePage";
import { LifecyclePage } from "./pages/LifecyclePage";

function Layout() {
  const lines = useLog();
  return (
    <main>
      <h1>ctrl-state</h1>
      <nav>
        <NavLink to="/cart">Providers</NavLink>
        <NavLink to="/lifecycle">Lifecycle</NavLink>
        <NavLink to="/dispose">Dispose</NavLink>
      </nav>
      <Outlet />
      <section className="card log">
        <h2>Event log <button className="ghost" onClick={() => logger.clear()}>clear</button></h2>
        <ol data-testid="log">{lines.map((l, i) => <li key={lines.length - i}>{l}</li>)}</ol>
      </section>
    </main>
  );
}

// class component: pass it as element, not as Component
export const routes: RouteObject[] = [{
  path: "/", element: <Layout />,
  children: [
    { index: true, element: <Navigate to="cart" replace /> },
    { path: "cart", element: <CartPage /> },
    { path: "lifecycle", element: <LifecyclePage /> },
    { path: "dispose", element: <DisposePage /> },
  ],
}];

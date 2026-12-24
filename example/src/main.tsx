import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { ProviderScope } from "ctrl-state";
import { routes } from "./routes";
import "./style.css";

const router = createBrowserRouter(routes);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ProviderScope>
      <RouterProvider router={router} />
    </ProviderScope>
  </StrictMode>,
);

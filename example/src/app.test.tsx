// @vitest-environment jsdom
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ProviderContainer, ProviderScope } from "ctrl-state";
import { logger } from "./log";
import { cartProvider, totalProvider } from "./providers";
import { routes } from "./routes";

beforeEach(() => { vi.useFakeTimers(); logger.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const click = async (name: string) => { fireEvent.click(screen.getByText(name)); await tick(); };
const logText = () => screen.getByTestId("log").textContent ?? "";
async function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<StrictMode><ProviderScope><RouterProvider router={router} /></ProviderScope></StrictMode>);
  await tick();
}

test("listen: total follows the cart", () => {
  const c = new ProviderContainer();
  const total = c.read(totalProvider);
  c.read(cartProvider).add("x", 100);
  c.read(cartProvider).add("y", 50);
  expect(total.state).toBe(150);
  c.dispose();
});

test("cart and navigation: state is preserved, total is disposed", async () => {
  await open("/cart");
  await click("+ Coffee");
  expect(screen.getByTestId("total").textContent).toBe("900 HUF");
  await click("Lifecycle");
  expect(logText()).toContain("total: dispose");
  expect(logText()).not.toContain("cart: dispose");
  await click("Providers");
  expect(screen.getByTestId("total").textContent).toBe("900 HUF");
});

test("lifecycle: initState, didUpdateComponent, dispose", async () => {
  await open("/lifecycle");
  await tick(2000);
  expect(screen.getByText("2")).toBeTruthy();
  await click("Increase step");
  await tick(1000);
  expect(screen.getByText("4")).toBeTruthy();
  await click("Remove");
  for (const s of ["initState", "postFrameCallback", "didUpdateComponent 1 → 2", "stopwatch: dispose"]) {
    expect(logText()).toContain(s);
  }
});

test("autoDispose: only after the last listener leaves", async () => {
  await open("/dispose");
  await tick(2000);
  expect(screen.getByText(/A: 2 s/)).toBeTruthy();
  await click("Toggle A");
  expect(logText()).not.toContain("clock: dispose");
  await click("Toggle B");
  expect(logText()).toContain("clock: dispose");
  await click("Toggle A");
  expect(screen.getByText(/A: 0 s/)).toBeTruthy();
});

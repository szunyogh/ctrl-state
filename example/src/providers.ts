import { StateNotifier, StateNotifierProvider } from "ctrl-state";
import { log } from "./log";

export type Item = { id: number; name: string; price: number };

export class CartNotifier extends StateNotifier<{ items: Item[]; note: string }> {
  private nextId = 1;
  constructor() { super({ items: [], note: "" }); }
  init() { log("cart: init"); }
  dispose() { log("cart: dispose"); }
  add(name: string, price: number) {
    this.state = { ...this.state, items: [...this.state.items, { id: this.nextId++, name, price }] };
  }
  remove(id: number) { this.state = { ...this.state, items: this.state.items.filter(i => i.id !== id) }; }
  setNote(note: string) { this.state = { ...this.state, note }; }
}
export const cartProvider = new StateNotifierProvider(() => new CartNotifier());

// LISTENS TO ANOTHER PROVIDER
export class TotalNotifier extends StateNotifier<number> {
  constructor() { super(0); }
  init() {
    const sum = (items: Item[]) => items.reduce((a, i) => a + i.price, 0);
    this.state = sum(this.ref.read(cartProvider).state.items);
    this.ref.listen(cartProvider, cart => (this.state = sum(cart.items)));
    log("total: init (listens to cart)");
  }
  dispose() { log("total: dispose"); }
}
export const totalProvider = new StateNotifierProvider(() => new TotalNotifier(), { autoDispose: true });

export class ClockNotifier extends StateNotifier<number> {
  private timer?: ReturnType<typeof setInterval>;
  constructor() { super(0); }
  init() { log("clock: init"); this.timer = setInterval(() => this.state++, 1000); }
  dispose() { log("clock: dispose"); clearInterval(this.timer); }
}
export const clockProvider = new StateNotifierProvider(() => new ClockNotifier(), { autoDispose: true });

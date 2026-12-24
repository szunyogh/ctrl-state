import { ConsumerComponent, useProviderRef, type ComponentRef } from "ctrl-state";
import { cartProvider, totalProvider } from "../providers";
import { Card } from "../ui";

class CartList extends ConsumerComponent {
  consume(ref: ComponentRef) {
    const items = ref.watch(cartProvider.select(c => c.items));
    const cart = () => ref.read(cartProvider);
    return (
      <Card title="Cart" hint="ConsumerComponent + select(c => c.items)">
        <div className="row">
          <button onClick={() => cart().add("Coffee", 900)}>+ Coffee</button>
          <button onClick={() => cart().add("Scone", 450)}>+ Scone</button>
        </div>
        <ul>
          {items.map(i => (
            <li key={i.id}>{i.name} – {i.price} HUF
              <button className="ghost" onClick={() => cart().remove(i.id)}>remove</button></li>
          ))}
        </ul>
      </Card>
    );
  }
}

// plain function component
function Total() {
  const ref = useProviderRef();
  const total = ref.watch(totalProvider);
  return (
    <Card title="Total" hint="Function component; totalProvider watches cartProvider">
      <p className="big" data-testid="total">{total} HUF</p>
    </Card>
  );
}

class Note extends ConsumerComponent {
  consume(ref: ComponentRef) {
    const state = ref.watch(cartProvider);
    return (
      <Card title="Full state" hint="watch: updates on every change. Typing a note does not re-render the list.">
        <input placeholder="Note" value={state.note}
          onChange={e => ref.read(cartProvider).setNote(e.target.value)} />
        <pre>{JSON.stringify(state, null, 2)}</pre>
      </Card>
    );
  }
}

export function CartPage() {
  return <><CartList /><Total /><Note /></>;
}

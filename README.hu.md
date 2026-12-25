# ctrl-state

[English](README.md) | **Magyar**

Riverpod-szerű providerek és Flutter-szerű class komponensek Reacthez. A `StateNotifier` tartja az állapotot, a provider írja le, hogyan kell létrehozni, a `ProviderScope` tárolja a példányokat, a komponensek pedig egy `ComponentRef`-en keresztül érik el őket.

## Követelmények

- React 18 vagy újabb
- TypeScript 5.1 vagy újabb, `@types/react`-tel
- TypeScriptet fordító bundler, pl. Vite. A csomag a TypeScript forrásfájlokat szállítja.

## Telepítés

```bash
npm install github:szunyogh/ctrl-state
```

Verzió rögzítéséhez fűzz hozzá taget vagy commit hasht: `github:szunyogh/ctrl-state#<tag-vagy-commit>`.

## Beállítás

Ahhoz, hogy egy class JSX tagként használható legyen (`<Counter />`), két helyen kell megadni a JSX import forrást.

`tsconfig.app.json` (típusok):

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "ctrl-state"
  }
}
```

`vite.config.ts` (futás):

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react({ jsxImportSource: "ctrl-state" })],

  // csak akkor kell, ha a könyvtár helyi mappából van linkelve
  resolve: { dedupe: ["react", "react-dom"] },
  server: { fs: { allow: [".."] } },
});
```

Ha linkelt mappánál a TypeScript nem találja a `react`-et, vagy ütköző React típusokat jelez, add a `compilerOptions`-höz: `"preserveSymlinks": true`.

## Gyors kezdés

```tsx
import {
  StateNotifier, StateNotifierProvider, ConsumerComponent, type ComponentRef,
} from "ctrl-state";

class CounterNotifier extends StateNotifier<number> {
  constructor() { super(0); }
  increment() { this.state = this.state + 1; }
}

export const counterProvider = new StateNotifierProvider(() => new CounterNotifier());

export class Counter extends ConsumerComponent {
  consume(ref: ComponentRef) {
    const count = ref.watch(counterProvider);
    return (
      <button onClick={() => ref.read(counterProvider).increment()}>
        {count}
      </button>
    );
  }
}
```

Az appot csomagold `ProviderScope`-ba:

```tsx
import { createRoot } from "react-dom/client";
import { ProviderScope } from "ctrl-state";
import { Counter } from "./counter";

createRoot(document.getElementById("root")!).render(
  <ProviderScope>
    <Counter />
  </ProviderScope>,
);
```

## Providerek a komponensekben

| Hívás | Feliratkozik | Mikor használd |
|---|---|---|
| `ref.watch(provider)` | igen | renderelés közben |
| `ref.watch(provider.select(fn))` | igen, egy részletre | renderelés közben |
| `ref.read(provider)` | nem | eseménykezelőben és `initState`-ben, a notifiert vagy az értéket adja vissza |

A `watch` **hook**. A `build` / `consume` felső szintjén hívd, `if`-ben, ciklusban, eseménykezelőben vagy `initState`-ben soha.

Függvénykomponensben ugyanezt a `ref`-et a `useProviderRef()` adja:

```tsx
function CounterText() {
  const ref = useProviderRef();
  const count = ref.watch(counterProvider);
  return <p>{count}</p>;
}
```

Az állapotot ne módosítsd helyben. Adj új értéket (`this.state = [...this.state, item]`), mert a változást `Object.is` érzékeli.

### select

```tsx
const count = ref.watch(cartProvider.select((prices) => prices.length));
```

A komponens csak a kiválasztott érték változásakor renderel újra. Meglévő mezőt vagy primitív értéket adj vissza: ha a selector minden hívásra új objektumot vagy tömböt készít, végtelen renderelés lesz.

### autoDispose

```ts
const searchProvider = new StateNotifierProvider(
  () => new SearchNotifier(),
  { autoDispose: true },
);
```

Amikor az utolsó feliratkozó is eltűnik, a notifier törlődik, a `listen` feliratkozásai megszűnnek, és lefut a `dispose()`. A következő hozzáférés újat hoz létre. A törlés egy microtaskkal később történik, így az azonnal újra feliratkozott notifier megmarad. `autoDispose` nélkül addig él, amíg a `ProviderScope`.

Amit csak `read`-del érsz el, annak nem lesz feliratkozója, ezért a scope megszűnéséig nem törlődik. Egy másik provider `ref.listen` hívása feliratkozónak számít, és életben tartja.

## Sima értékek: Provider

A `Provider` a soha nem változó dolgokra való: service-ek, repository-k, API kliensek. Az érték az első `read`-nél jön létre, `ProviderScope`-onként egy.

```ts
export const apiProvider = new Provider(() => new ApiClient());

export const userRepositoryProvider = new Provider((ref) => {
  const repository = new UserRepository(ref.read(apiProvider));
  ref.onDispose(() => repository.close());
  return repository;
});
```

`read`-del éred el, komponensben (`ref.read(userRepositoryProvider)`) és notifierben (`this.ref.read(userRepositoryProvider)`) is. A `watch` nem fogad `Provider`-t, és `autoDispose` sincs: az érték addig él, amíg a scope.

## Egymástól függő providerek

A notifierben a `this.ref`-et használd, az `init()`-től kezdve (a konstruktorban még nem):

```ts
class TotalNotifier extends StateNotifier<number> {
  constructor() { super(0); }

  init() {
    const sum = (prices: number[]) => prices.reduce((a, b) => a + b, 0);
    this.state = sum(this.ref.read(cartProvider).state);
    this.ref.listen(cartProvider, (prices) => (this.state = sum(prices)));
  }
}
```

A `listen` csak a későbbi változásokat jelzi, a kezdőértéket neked kell kiolvasni. Csak `StateNotifierProvider`-rel működik, leiratkozó függvényt ad vissza, és dispose-kor magától megszűnik. Egyéb takarítást a `this.ref.onDispose(fn)`-nel regisztrálhatsz. Körkörös függőséget ne hozz létre: a könyvtár nem ismeri fel.

## Class komponensek

| Alaposztály | Állapot | Providerek | Amit megírsz |
|---|---|---|---|
| `StatelessComponent<P>` | nincs | nincs | `build()` |
| `StatefulComponent<P>` | van | nincs | `build()` |
| `ConsumerComponent<P>` | nincs | van | `consume(ref)` |
| `ConsumerStatefulComponent<P>` | van | van | `consume(ref)` |

A propok a `this.props`-ban vannak. A stateless komponens minden rendernél új példány, ezért a mezői nem maradnak meg. Ha gyerekeket is fogadna a komponens, a `P`-ben vedd fel a `children?: ReactNode` mezőt.

```tsx
class Stopwatch extends ConsumerStatefulComponent<{ step: number }> {
  seconds = 0;
  timer?: ReturnType<typeof setInterval>;

  initState() {
    this.timer = setInterval(
      () => this.setState(() => (this.seconds += this.props.step)),
      1000,
    );
  }

  dispose() { clearInterval(this.timer); }

  consume(ref: ComponentRef) {
    const count = ref.watch(counterProvider);
    return <p>{this.seconds} / {count}</p>;
  }
}
```

| Metódus | Mikor fut |
|---|---|
| `initState()` | egyszer, az első `build` előtt |
| `didUpdateComponent(oldProps)` | amikor a szülő újrarendereli a komponenst, a `build` előtt |
| `postFrameCallback()` | egyszer, miután az első `build` kirajzolódott |
| `dispose()` | egyszer, a komponens eltávolításakor; előbb a gyerekek |

- Az `initState` és a `dispose` pontosan egyszer fut, `StrictMode` alatt is. A `build` ott kétszer is futhat, ezért ne legyen mellékhatása.
- A stateful komponens két lépésben renderel, mindkettő kirajzolás előtt: először `initState`, utána `build`. Szerveroldali rendernél ezért nem ad kimenetet.
- A mezőket a `setState`-en belül módosítsd. Az `initState`-ben és a `didUpdateComponent`-ben nem indít külön renderelést, mert úgyis `build` következik. A `build`-ben hibát dob. Ha a komponens nincs felcsatolva, nem csinál semmit. `await` után a `this.mounted` mezővel ellenőrizheted.
- A `didUpdateComponent`-ben ne módosíts provider állapotot, mert renderelés közben fut.
- React hookok (pl. `useParams`) hívhatók a `build` / `consume` metódusban, a hook szabályok szerint.
- `ConsumerStatefulComponent`-ben a `this.ref` az `initState`-ben és az eseménykezelőkben is elérhető. A `ref.watch` csak a `consume`-ban.

### React Router, lazy, memo

A class komponens csak ott működik, ahol a saját JSX-ed rendereli (`<CounterPage />`). A router, a `React.lazy` és a `memo` a kapott típust a te JSX runtime-od nélkül rendereli, ezért classt nem adhatsz át nekik közvetlenül.

```tsx
{ path: "counter", element: <CounterPage /> }   // OK
{ path: "counter", Component: CounterPage }     // classdal nem működik
```

A `lazy`-hez és a `memo`-hoz csomagold a classt függvénykomponensbe:

```tsx
// counter-route.tsx, betöltése: lazy(() => import("./counter-route"))
export default function CounterRoute() {
  return <CounterPage />;
}
```

## ProviderScope és tesztek

Minden `ProviderScope`-nak saját példányai vannak. Az eltávolításakor mind megszűnik: előbb a notifierek, majd a sima providerek takarítói a létrehozással fordított sorrendben. Komponensfa nélkül közvetlenül a containert használhatod:

```ts
const container = new ProviderContainer();
container.read(counterProvider).increment();
console.log(container.read(counterProvider).state); // 1
container.dispose();
```

## API áttekintés

| Export | Leírás |
|---|---|
| `StateNotifier<T>` | Az állapot alaposztálya: `state`, `ref`, `init()`, `dispose()`, `subscribe()`, `getSnapshot()`, `hasListeners`. |
| `Provider<T>` | Egy sima érték receptje, lásd [Sima értékek](#sima-értékek-provider). |
| `StateNotifierProvider` | A notifier receptje: `autoDispose` opció, `select(fn)`. |
| `ProviderScope` | Egy komponensfa példányainak tulajdonosa. |
| `ProviderContainer` | A scope mögötti tároló: `read`, `dispose`. |
| `Ref` | A notifier `this.ref`-je és a `Provider` paramétere: `read`, `listen`, `onDispose`. |
| `ComponentRef`, `useProviderRef()` | `read` és `watch` komponenseknek. |
| Komponens osztályok | Lásd [Class komponensek](#class-komponensek). |
| `StateOf<N>`, `ValueOf<P>`, `AnyProvider`, `ProviderSelect`, `ProviderOptions` | Segédtípusok és osztályok. |
| `createElement` | A fordító használja, neked nem kell hívnod. |

## Frissítés a 0.1-ről

A 0.2 törő változás. Megszűnt a `Controller`, a `Locator`, a `useController`, a `useSelect`, a `useRead`, a `withHooks`, a `shallowEqual` és a naplózás. Teszteléshez nincs beépített provider-felülírás.
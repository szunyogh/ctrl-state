# ctrl-state
 
[English](README.md) | **Magyar**
 
Riverpod-szerű providerek és Flutter-szerű class komponensek Reacthez. A `StateNotifier` tartja az állapotot, a provider írja le, hogyan kell létrehozni, a `ProviderScope` tárolja a példányokat, a komponensek pedig egy `ComponentRef`-en keresztül érik el őket.
 
## Követelmények
 
- React 18 vagy újabb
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
| `ref.read(provider)` | nem | eseménykezelőben és `initState`-ben, a notifiert adja vissza |
 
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
const count = ref.watch(cartProvider.select((cart) => cart.count));
```
 
A komponens csak a kiválasztott érték változásakor renderel újra. Meglévő mezőt vagy primitív értéket adj vissza: ha a selector minden hívásra új objektumot vagy tömböt készít, végtelen renderelés lesz.
 
### autoDispose
 
```ts
const searchProvider = new StateNotifierProvider(
  () => new SearchNotifier(),
  { autoDispose: true },
);
```
 
Amikor az utolsó feliratkozó is eltűnik, a notifier törlődik, a `listen` feliratkozásai megszűnnek, és lefut a `dispose()`. A következő hozzáférés újat hoz létre. `autoDispose` nélkül addig él, amíg a `ProviderScope`.
 
Amit csak `read`-del érsz el, annak nem lesz feliratkozója, ezért a scope megszűnéséig nem törlődik.
 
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
 
A `listen` csak a későbbi változásokat jelzi, a kezdőértéket neked kell kiolvasni. Körkörös függőséget ne hozz létre: a könyvtár nem ismeri fel.
 
## Class komponensek
 
| Alaposztály | Állapot | Providerek | Amit megírsz |
|---|---|---|---|
| `StatelessComponent<P>` | nincs | nincs | `build()` |
| `StatefulComponent<P>` | van | nincs | `build()` |
| `ConsumerComponent<P>` | nincs | van | `consume(ref)` |
| `ConsumerStatefulComponent<P>` | van | van | `consume(ref)` |
 
A propok a `this.props`-ban vannak. A stateless komponens minden rendernél új példány, ezért a mezői nem maradnak meg.
 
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
| `initState()` | az első build után, kirajzolás előtt |
| `postFrameCallback()` | az első render után, jellemzően kirajzolás után |
| `didUpdateComponent(oldProps)` | a szülő új propjai miatti build után |
| `dispose()` | a komponens eltávolításakor |
 
- Mivel az `initState` az első build után fut, a mezőknek adj értelmes kezdőértéket.
- A mezőket a `setState`-en belül módosítsd. Ha a komponens nincs felcsatolva, nem csinál semmit. Közvetlenül a `build`-ben ne hívd.
- Fejlesztői módban a `StrictMode` ugyanazon a példányon `initState`, `dispose`, `initState` sorrendet futtat. Az erőforrást az `initState`-ben hozd létre, a `dispose`-ban zárd le.
- React hookok (pl. `useParams`) hívhatók a `build` / `consume` metódusban, a hook szabályok szerint.
- `ConsumerStatefulComponent`-ben a `this.ref` az `initState`-ben és az eseménykezelőkben is elérhető.
 
### React Router
 
A router nem a te JSX runtime-odat használja, ezért a class komponenst `element`-ként add át:
 
```tsx
{ path: "counter", element: <CounterPage /> }   // OK
{ path: "counter", Component: CounterPage }     // classdal nem működik
```
 
## ProviderScope és tesztek
 
Minden `ProviderScope`-nak saját példányai vannak. Az eltávolításakor mind megszűnik. Komponensfa nélkül közvetlenül a containert használhatod:
 
```ts
const container = new ProviderContainer();
container.read(counterProvider).increment();
console.log(container.read(counterProvider).state); // 1
container.dispose();
```
 
## API áttekintés
 
| Export | Leírás |
|---|---|
| `StateNotifier<T>` | Az állapot alaposztálya: `state`, `ref`, `init()`, `dispose()`, `subscribe()`. |
| `StateNotifierProvider` | A notifier receptje: `autoDispose` opció, `select(fn)`. |
| `ProviderScope` | Egy komponensfa példányainak tulajdonosa. |
| `ProviderContainer` | A scope mögötti tároló: `read`, `dispose`. |
| `Ref` | A notifier `this.ref`-je: `read`, `listen`, `onDispose`. |
| `ComponentRef`, `useProviderRef()` | `read` és `watch` komponenseknek. |
| Komponens osztályok | Lásd [Class komponensek](#class-komponensek). |
| `StateOf<N>`, `ProviderSelect`, `ProviderOptions` | Segédtípusok és osztályok. |
 
## Frissítés a 0.1-ről
 
A 0.2 törő változás. Megszűnt a `Controller`, a `Locator`, a `useController`, a `useSelect`, a `useRead`, a `withHooks`, a `shallowEqual` és a naplózás. Teszteléshez nincs beépített provider-felülírás.
 
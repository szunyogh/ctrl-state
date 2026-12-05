# ctrl-state

[English](README.md) | **Magyar**

Kicsi, controller-alapú állapotkezelő React-hez. A controllerek tartják az állapotot, a `Locator` hozza létre és szünteti meg őket, a hookok pedig feliratkoznak rájuk. Class komponensek is használhatják a `ConsumerComponent` alaposztályon keresztül.

## Követelmények

- React 18 vagy újabb (a hookok a `useSyncExternalStore`-t használják)
- Olyan bundler, amely lefordítja a TypeScriptet, pl. Vite. A csomag jelenleg a TypeScript forrásfájlokat szállítja: a `main`, a `types` és az `exports` az `src/index.ts`-re mutat.

## Telepítés

A könyvtár nincs publikálva az npm-re, közvetlenül GitHubról telepítheted:

```bash
npm install github:szunyogh/ctrl-state
```

Verzió rögzítéséhez fűzz hozzá egy taget vagy commit hasht: `npm install github:szunyogh/ctrl-state#<tag-vagy-commit>`.

A React peer dependency (`react >= 18`), ezért az alkalmazásodban is telepítve kell lennie.

## Vite beállítás

Ha a könyvtárat helyi mappából használod (`file:` függőség, `npm link` vagy workspace csomag) a GitHubról telepítés helyett, add hozzá ezt a React alkalmazásod `vite.config.ts` fájljához:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  resolve: {
    dedupe: ["react", "react-dom"],
  },
  server: {
    fs: { allow: [".."] },
  },
});
```

### Miért kell ez a két opció?

**`resolve.dedupe: ["react", "react-dom"]`**
Egy helyileg linkelt könyvtár saját React-példányt kaphat (a saját `node_modules` mappájából). Két React-példány egy alkalmazásban tönkreteszi a hookokat és a contextet: `Invalid hook call` hibát kapsz, vagy a `useContext` a `LocatorProvider` által adott érték helyett az alapértelmezettet adja vissza. A `dedupe` rákényszeríti a Vite-ot, hogy a `react`-et és a `react-dom`-ot egyetlen példányra oldja fel.

**`server.fs.allow: [".."]`**
A Vite dev szerver alapértelmezetten csak a projekt gyökerén belüli fájlokat szolgálja ki. A linkelt könyvtár ezen kívül van, ezért a fájljait blokkolja, és ilyen hibát kapsz: `The request url ... is outside of Vite serving allow list`. A szülőmappa engedélyezése megoldja. Ha szigorúbb szeretnél lenni, szűkítsd a könyvtár pontos útvonalára.

Ha a könyvtárat GitHubról telepíted a `node_modules` mappába, általában egyik opcióra sincs szükség.

## Gyors kezdés

### 1. Írj egy controllert

```ts
import { Controller } from "ctrl-state";

type CounterState = { count: number };

export class CounterController extends Controller<CounterState> {
  static displayName = "CounterController";

  constructor() {
    super({ count: 0 });
  }

  increment = () => this.changeState((s) => ({ count: s.count + 1 }));
}
```

### 2. Regisztráld

```ts
import { locator } from "ctrl-state";

locator.register(CounterController, () => new CounterController());
```

A regisztráció csak egy factoryt tárol el. A példány lazy módon, az első `get` híváskor jön létre.

### 3. Használd komponensekben

```tsx
import { useRead, useSelect } from "ctrl-state";

// A selectorokat a komponensen kívül definiáld, hogy a referenciájuk stabil legyen.
const selectCount = (s: CounterState) => s.count;

function Counter() {
  const count = useSelect(CounterController, selectCount);
  const counter = useRead(CounterController);
  return <button onClick={counter.increment}>Count: {count}</button>;
}
```

| Hook | Feliratkozik | Mikor renderel újra |
|---|---|---|
| `useController(Type)` | igen | minden állapotváltozásnál |
| `useSelect(Type, selector, equals?)` | igen | a kiválasztott részlet változásakor |
| `useRead(Type)` | nem | soha (metódushívásra használd) |

### Objektumok és tömbök kiválasztása

A `useSelect` alapértelmezetten `Object.is`-szal hasonlítja össze a kiválasztott értékeket. Egy olyan selector, amely minden híváskor új objektumot vagy tömböt ad vissza, ezért minden állapotváltozásnál újrarenderelne. Add meg harmadik argumentumként a `shallowEqual`-t, hogy tartalom szerint hasonlítson:

```tsx
import { useSelect, shallowEqual } from "ctrl-state";

const selectUser = (s: AppState) => ({ name: s.name, age: s.age });

function User() {
  const user = useSelect(AppController, selectUser, shallowEqual);
  // ...
}
```

A `shallowEqual` sima objektumokat és tömböket hasonlít össze egy szint mélységig. A `Date`, `Map`, `Set` és más példányok csak referencia szerint egyenlők.

## Class komponensek

Class komponensben nem hívhatók hookok, ezért a könyvtár egy alaposztályt ad, a `ConsumerComponent`-et, amely a Riverpod `ConsumerWidget`-jéhez hasonlít. A `render()` helyett a `build()` metódust implementáld, és abban használd a `watch`, `select` és `read` hívásokat. Egy komponens tetszőleges számú controllerhez csatlakozhat.

```tsx
import { ConsumerComponent } from "ctrl-state";

class ProfilePage extends ConsumerComponent<{ id: string }> {
  protected build() {
    const user = this.watch(UserController);                  // teljes állapot
    const mode = this.select(ThemeController, (s) => s.mode); // csak a `mode`

    return (
      <div className={mode}>
        <h1>{user.state.name}</h1>
        <button onClick={() => this.read(CartController).clear()}>Törlés</button>
      </div>
    );
  }
}
```

| Metódus | Feliratkozik | Mikor renderel újra | Hook megfelelője |
|---|---|---|---|
| `this.watch(Type)` | igen | minden állapotváltozásnál | `useController` |
| `this.select(Type, selector, equals?)` | igen | a kiválasztott részlet változásakor | `useSelect` |
| `this.read(Type)` | nem | soha (metódushívásra használd) | `useRead` |

Működés:

- A `watch` és a `select` rögzíti, hogy a legutóbbi render mely controllereket használta. Minden commit után a feliratkozások ehhez a listához igazodnak: az új controllerekre feliratkozik, a már nem használtakról (pl. egy `if` mögött) leiratkozik.
- Ha egy controller megszűnik (dispose), a komponens újrarenderel, és a locatortól átveszi az új példányt.
- A selector lehet inline függvény, nem kell stabilnak lennie. Ha új objektumot vagy tömböt ad vissza, add meg harmadik argumentumként a `shallowEqual`-t.

Szabályok:

- A `watch`-ot és a `select`-et csak a `build()`-ben hívd, különben hibát dobnak. A hookokkal ellentétben feltételesen vagy ciklusban is hívhatók.
- A `read` bárhol hívható. A `useRead`-hez hasonlóan nem tartja életben a controllert (lásd lent).
- Ha felülírod a `componentDidMount`, `componentDidUpdate` vagy `componentWillUnmount` metódust, hívd meg a `super` megfelelőjét is, különben megszakad a feliratkozás.
- Az osztály a `Locator` eléréséhez a `static contextType`-ot használja. Másik context olvasásához használj `<MásikContext.Consumer>`-t a `build()`-ben.
- A `render()`-t ne írd felül.

### Más könyvtárak hookjainak használata

Az olyan hookok, mint a `useParams` vagy a `useNavigate` (React Router), nem hívhatók a `build()`-ben. Hívd meg őket egy vékony függvény komponensben, és az eredményt propként add át a classnak. A `withHooks` ezt elintézi helyetted:

```tsx
import { useNavigate, useParams } from "react-router";
import { ConsumerComponent, withHooks } from "ctrl-state";

const withRouter = withHooks(() => ({
  params: useParams(),
  navigate: useNavigate(),
}));

type RouterProps = {
  params: Readonly<Record<string, string | undefined>>;
  navigate: ReturnType<typeof useNavigate>;
};

class ProductDialogView extends ConsumerComponent<RouterProps> {
  protected build() {
    const { params, navigate } = this.props;
    // ...
  }
}

export const ProductDialog = withRouter(ProductDialogView);
```

A hookok által visszaadott propok kikerülnek a becsomagolt komponens propjai közül, így a `<ProductDialog />` megadásuk nélkül használható.

## Életciklus és dispose

A controller automatikusan megszűnik (dispose), ha senki nem használja:

- **Az utolsó leiratkozás után** `disposeDelay` ezredmásodperccel (alapértelmezetten `0`: egy tick, így a React `StrictMode` nem szünteti meg a komponens unmount és újra-mount között).
- **Ha létrejött, de senki nem iratkozott fel**, a létrehozás után `idleGrace` ezredmásodperccel (alapértelmezetten `5000`).
- **Soha**, ha `keepAlive = true`.

```ts
class SettingsController extends Controller<SettingsState> {
  protected keepAlive = true; // globális állapot, soha nem szűnik meg automatikusan
}

class PanelController extends Controller<PanelState> {
  protected disposeDelay = 3000; // 3 másodpercig él feliratkozók nélkül
}
```

Az időzítőket, streameket és más erőforrásokat az `onDispose`-ban állítsd le:

```ts
class ClockController extends Controller<{ now: number }> {
  constructor() {
    super({ now: Date.now() });
    const id = setInterval(() => this.setState({ now: Date.now() }), 1000);
    this.onDispose(() => clearInterval(id));
  }
}
```

A megszűnés után a locator eltávolítja a példányt, és a következő `get` újat hoz létre. A felcsatolt komponensek újrarenderelnek, és automatikusan átállnak az új példányra.

> **A `useRead` és a `read` nem tartja életben a controllert.** Ha egy controllerhez csak `useRead`-del (vagy classban `this.read`-del) férsz hozzá, az `idleGrace` után megszűnik. Iratkozz fel rá valahol (`useController` / `useSelect` / `watch` / `select`), vagy állítsd be a `keepAlive = true`-t.

További módok a megszüntetésre:

```ts
locator.get(CounterController).dispose(); // egyetlen példány
locator.register(CounterController, () => new CounterController()); // újraregisztráció: a régi példány megszűnik
locator.unregister(CounterController); // eltávolítja a factoryt és a példányt
locator.reset(); // minden példányt megszüntet, a factoryk megmaradnak
```

## Egymástól függő controllerek

Használd a `watch` / `watchSelect` metódusokat a controllerben. A feliratkozás dispose-kor automatikusan megszűnik, és amíg a figyelő controller él, a figyelt is életben marad.

```ts
class SummaryController extends Controller<{ label: string }> {
  constructor(counter: CounterController) {
    super({ label: `${counter.state.count} clicks` });
    this.watchSelect(
      counter,
      (s) => s.count,
      (count) => this.setState({ label: `${count} clicks` }),
    );
  }
}

locator.register(CounterController, () => new CounterController());
locator.register(SummaryController, () => new SummaryController(locator.get(CounterController)));
```

Két beépített védelem működik:

- Ha a factoryk körkörösen függenek egymástól, a `locator.get` `Circular dependency: A → B → A` hibát dob.
- Ha két controller figyeli egymást, és folyamatosan változtatják egymás állapotát, az értesítési lánc 100 egymásba ágyazott változás után megszakad, és hibát naplóz.

## Tesztek és SSR

Ne oszd meg a globális `locator`-t kérések vagy tesztek között. Hozz létre egy újat, és add át:

```tsx
import { createLocator, LocatorProvider } from "ctrl-state";

const testLocator = createLocator().register(CounterController, () => new CounterController());

render(
  <LocatorProvider locator={testLocator}>
    <App />
  </LocatorProvider>,
);

// afterEach / az SSR kérés végén
testLocator.reset();
```

## API áttekintés

### `Controller<S>`

| Tag | Leírás |
|---|---|
| `state` | A jelenlegi állapot (csak olvasható). |
| `isDisposed` | `true`, ha a `dispose()` már lefutott. |
| `setState(next)` | Protected. Lecseréli az állapotot, és értesíti a listenereket. Figyelmen kívül marad, ha az érték azonos (`Object.is`), vagy a controller már megszűnt. Ha egy listener hibát dob, az naplózódik, de a többit nem állítja meg. |
| `changeState(updater)` | Rövidítés a `setState(updater(state))` helyett. |
| `subscribe(listener)` | Hozzáad egy listenert, és visszaad egy leiratkozó függvényt. A hookok ezt használják. |
| `watch(other, onChange)` | Protected. Egy másik controller minden állapotváltozásakor meghívja az `onChange`-et. |
| `watchSelect(other, selector, onChange, equals?)` | Protected. Mint a `watch`, de csak akkor, ha a kiválasztott részlet változik. |
| `onDispose(fn)` | Regisztrál egy takarító callbacket, és visszaad egy függvényt, amely eltávolítja. Ha a controller már megszűnt, az `fn` azonnal lefut. |
| `dispose()` | Lefuttatja a takarításokat, és eldobja a listenereket. |
| `keepAlive`, `disposeDelay`, `idleGrace` | Protected életciklus-beállítások (lásd fent). |
| `static displayName` | Olvasható név a naplókhoz. |

### `Locator`

| Metódus | Leírás |
|---|---|
| `register(Type, factory)` | Eltárolja a factoryt, és visszaadja a locatort, így a hívások láncolhatók. Újraregisztrációkor a meglévő példány megszűnik. |
| `get(Type)` | Visszaadja a példányt, és az első használatkor létrehozza. Hibát dob, ha a típus nincs regisztrálva, vagy körkörös függőség van. |
| `unregister(Type)` | Eltávolítja a factoryt, és megszünteti a példányt. |
| `reset()` | Minden példányt megszüntet, a factoryk megmaradnak. |

A `locator` az alapértelmezett globális példány, a `createLocator()` pedig egy újat, függetlent hoz létre.

### Egyéb exportok

| Export | Leírás |
|---|---|
| `useController`, `useSelect`, `useRead` | A hookok (lásd a táblázatot a Gyors kezdésben). |
| `ConsumerComponent` | Alaposztály class komponensekhez: `build()`, `watch`, `select`, `read` (lásd Class komponensek). |
| `withHooks(useHooks)` | Hookokat hív egy függvény komponensben, és az eredményt propként adja át egy class komponensnek. |
| `LocatorProvider`, `LocatorContext`, `useLocator()` | Nem globális locator megadása és olvasása (tesztek, SSR). |
| `shallowEqual(a, b)` | Sekély összehasonlítás sima objektumokra és tömbökre, a `useSelect` `equals` argumentumához. |
| `log`, `setLogging`, `isLogging` | Naplózás (lásd lent). |
| `Type<T>`, `StateOf<C>` | Típusok. A `StateOf<C>` kinyeri egy controller osztály állapottípusát. |

## Naplózás

A naplózás fejlesztői módban be van kapcsolva, éles (production) buildben ki (a `process.env.NODE_ENV` alapján érzékeli). Kézzel a `setLogging(true | false)` hívással kapcsolhatod; az `isLogging()` visszaadja a jelenlegi beállítást. A hibák a kapcsolótól függetlenül mindig megjelennek a `console.error`-on keresztül. Állíts be `static displayName`-et a controllereken, hogy a minifikált buildekben is olvasható nevek legyenek.
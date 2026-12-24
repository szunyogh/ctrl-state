import { ConsumerStatefulComponent, StatefulComponent, type ComponentRef } from "ctrl-state";
import { log } from "../log";
import { cartProvider } from "../providers";
import { Card } from "../ui";

class Stopwatch extends ConsumerStatefulComponent<{ step: number }> {
  seconds = 0;
  timer?: ReturnType<typeof setInterval>;

  initState() {
    log(`stopwatch: initState (in cart: ${this.ref.read(cartProvider).state.items.length})`);
    this.timer = setInterval(() => this.setState(() => (this.seconds += this.props.step)), 1000);
  }
  postFrameCallback() { log("stopwatch: postFrameCallback"); }
  didUpdateComponent(old: { step: number }) {
    if (old.step !== this.props.step) log(`stopwatch: didUpdateComponent ${old.step} → ${this.props.step}`);
  }
  dispose() { log("stopwatch: dispose"); clearInterval(this.timer); }

  consume(ref: ComponentRef) {
    const count = ref.watch(cartProvider.select(c => c.items.length));
    return (
      <>
        <p className="big">{this.seconds}</p>
        <p>step: {this.props.step}, in cart: {count}</p>
      </>
    );
  }
}

export class LifecyclePage extends StatefulComponent {
  show = true;
  step = 1;

  build() {
    return (
      <Card title="Lifecycle" hint="StatefulComponent parent, ConsumerStatefulComponent child">
        {this.show && <Stopwatch step={this.step} />}
        <div className="row">
          <button onClick={() => this.setState(() => (this.show = !this.show))}>{this.show ? "Remove" : "Restore"}</button>
          <button onClick={() => this.setState(() => this.step++)}>Increase step</button>
        </div>
      </Card>
    );
  }
}

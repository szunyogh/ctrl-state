import { ConsumerComponent, StatefulComponent, type ComponentRef } from "ctrl-state";
import { clockProvider } from "../providers";
import { Card } from "../ui";

class Clock extends ConsumerComponent<{ name: string }> {
  consume(ref: ComponentRef) {
    return <p className="big">{this.props.name}: {ref.watch(clockProvider)} s</p>;
  }
}

export class DisposePage extends StatefulComponent {
  a = true;
  b = true;

  build() {
    return (
      <Card title="autoDispose" hint="The clock is only disposed when both listeners are gone (or you navigate away).">
        {this.a && <Clock name="A" />}
        {this.b && <Clock name="B" />}
        <div className="row">
          <button onClick={() => this.setState(() => (this.a = !this.a))}>Toggle A</button>
          <button onClick={() => this.setState(() => (this.b = !this.b))}>Toggle B</button>
        </div>
      </Card>
    );
  }
}

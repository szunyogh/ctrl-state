import type { ReactNode } from "react";
import { StatelessComponent } from "ctrl-state";

export class Card extends StatelessComponent<{ title: string; hint?: string; children?: ReactNode }> {
  build() {
    return (
      <section className="card">
        <h2>{this.props.title}</h2>
        {this.props.hint && <p className="hint">{this.props.hint}</p>}
        {this.props.children}
      </section>
    );
  }
}

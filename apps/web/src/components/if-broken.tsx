import { Component, type ReactNode } from 'react';

interface Props {
  /** What shows instead when a part under it breaks. */
  readonly instead: ReactNode;
  readonly children: ReactNode;
}

/** Keeps the rest of a page when one part of it breaks, such as a map on a phone that can't draw one. */
export class IfBroken extends Component<Props, { readonly isBroken: boolean }> {
  override state = { isBroken: false };

  static getDerivedStateFromError(): { isBroken: boolean } {
    return { isBroken: true };
  }

  override render(): ReactNode {
    return this.state.isBroken ? this.props.instead : this.props.children;
  }
}

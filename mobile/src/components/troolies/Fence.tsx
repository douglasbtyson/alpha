import { Component, type ReactNode } from "react";

interface Props {
  /** Opened again after a failure, what's in here is tried again. */
  open?: boolean;
  onFall?(error: unknown): void;
  children: ReactNode;
}

interface State {
  fallen: boolean;
  open: boolean;
}

/**
 * Keeps a failure of the game's inside the game: whatever in it can't be drawn is left out, and the app
 * around it goes on. (An error while drawing would otherwise close the whole app, as one did in
 * December 2026: `Quietly` in Travel.tsx.) lib/troolies/snag.ts says what happens then.
 */
export class Fence extends Component<Props, State> {
  state: State = { fallen: false, open: true };
  static getDerivedStateFromError(): Partial<State> {
    return { fallen: true };
  }
  static getDerivedStateFromProps({ open = true }: Pick<Props, "open">, was: State): State | null {
    return open === was.open ? null : { open, fallen: was.fallen && !open };
  }
  componentDidCatch(error: unknown) {
    this.props.onFall?.(error);
  }
  render() {
    return this.state.fallen ? null : this.props.children;
  }
}

import { Component, type ReactNode } from 'react';

/**
 * Catches a screen that fails to draw, so the family sees a friendly card with a Try again button instead of a
 * blank page. The game itself lives on the laptop server, so reloading never loses the room.
 */
export class CrashGuard extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Screen crashed', error);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0b3a26] p-6">
        <div className="max-w-md border-[3px] border-black bg-[#fdf6e7] p-6 text-center shadow-[8px_8px_0_#000]">
          <h1 className="text-2xl font-black uppercase">Oops, this screen tripped</h1>
          <p className="mt-2 text-sm font-semibold">
            Your game is safe on the laptop. Press Try again. If it keeps happening, restart the game server on the laptop
            (close its window and start it again).
          </p>
          <p className="mt-3 break-words font-mono text-xs opacity-60">{this.state.error.message}</p>
          <div className="mt-4 flex justify-center gap-3">
            <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
              Try again
            </button>
            <a className="btn btn-outline" href="/menu">
              Main menu
            </a>
          </div>
        </div>
      </div>
    );
  }
}

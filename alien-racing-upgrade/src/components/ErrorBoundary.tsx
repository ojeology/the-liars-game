import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  message: string | null;
}

/** Keeps a rendering error from blanking the whole page. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { message: null };

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Alien Racing UI error:", error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.message !== null) {
      return (
        <div className="flex h-full items-center justify-center" style={{ background: "var(--ink)", color: "var(--cream)", padding: 24 }}>
          <div className="results-panel rise" style={{ maxWidth: 440, padding: "24px 28px" }}>
            <div style={{ color: "var(--coral)", fontSize: 14, fontWeight: 700, letterSpacing: "0.18em" }}>
              SOMETHING WENT WRONG
            </div>
            <p className="mt-3" style={{ fontSize: 16 }}>{this.state.message}</p>
            <button type="button" className="cta mt-4" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

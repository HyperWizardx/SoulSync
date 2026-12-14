// Si una escena 3D falla (WebGL, modelo), se muestra el respaldo en lugar de romper la pantalla.
import { Component, type ReactNode } from "react";

export class SceneBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? (this.props.fallback ?? null) : this.props.children; }
}

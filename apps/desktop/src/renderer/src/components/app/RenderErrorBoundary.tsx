import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RecoveryScreen } from './RecoveryScreen'

export interface RenderErrorBoundaryProps {
  children: ReactNode
  onReload: () => void
}

/** A class because React offers no hook for catching a render error. */
export class RenderErrorBoundary extends Component<RenderErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('The renderer failed to draw', error, info.componentStack)
  }

  render(): ReactNode {
    return this.state.failed ? <RecoveryScreen onReload={this.props.onReload} /> : this.props.children
  }
}

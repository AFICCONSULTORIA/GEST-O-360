import { Component, type ErrorInfo, type ReactNode } from 'react';
import { SystemErrorPage } from './SystemErrorPage';

interface AppErrorBoundaryProps {
  children: ReactNode;
  fullScreen?: boolean;
  resetKey?: string;
  onGoHome?: () => void;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  declare props: Readonly<AppErrorBoundaryProps>;
  declare setState: (
    state:
      | AppErrorBoundaryState
      | Partial<AppErrorBoundaryState>
      | ((prevState: Readonly<AppErrorBoundaryState>) => AppErrorBoundaryState | Partial<AppErrorBoundaryState> | null)
  ) => void;

  state: AppErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : typeof error === 'string'
        ? error
        : 'Erro desconhecido de renderização.';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('[AppErrorBoundary] Erro capturado:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: AppErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleGoHome = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onGoHome) {
      this.props.onGoHome();
    } else {
      window.location.href = '/';
    }
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <SystemErrorPage
          variant="500"
          fullScreen={this.props.fullScreen ?? false}
          details={this.state.errorMessage}
          primaryActionLabel="Tentar novamente"
          onPrimaryAction={this.handleRetry}
          secondaryActionLabel={this.props.onGoHome ? 'Voltar ao Início' : 'Recarregar Sistema'}
          onSecondaryAction={
            this.props.onGoHome ? this.handleGoHome : () => window.location.reload()
          }
        />
      );
    }

    return this.props.children;
  }
}

export default AppErrorBoundary;

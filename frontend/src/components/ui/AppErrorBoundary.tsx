import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorScreen } from './ErrorDisplay';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  public state: AppErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro não tratado na interface:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.assign('/');
  };

  public render() {
    if (this.state.hasError) {
      return (
        <ErrorScreen
          error={this.state.error}
          variant="unexpected"
          title="ERRO INESPERADO NA INTERFACE"
          description="Ocorreu uma falha ao renderizar esta tela. Nenhuma operação foi perdida — recarregue para continuar."
          onRetry={this.handleReload}
          retryLabel="Recarregar aplicação"
          secondaryAction={{
            label: 'Voltar para o início',
            onClick: this.handleReset,
          }}
        />
      );
    }

    return this.props.children;
  }
}

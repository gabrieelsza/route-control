import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../src/pages/LoginPage';

vi.mock('../src/services/authService', () => ({
  authService: {
    me: vi.fn().mockRejectedValue(new Error('No session')),
    login: vi.fn(),
    logout: vi.fn(),
  },
}));

describe('LoginPage — Pacote 1 (Design System Dark + Halftone)', () => {
  it('renderiza formulário de acesso com campos obrigatórios e botão principal', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText('CONTROLE DE ROTAS')).toBeInTheDocument();
    expect(screen.getByLabelText('E-MAIL DE ACESSO')).toBeInTheDocument();
    expect(screen.getByLabelText('SENHA')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Entrar na Plataforma/i })).toBeInTheDocument();
  });
});

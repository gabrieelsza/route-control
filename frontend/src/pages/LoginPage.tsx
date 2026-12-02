import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { HalftoneBackdrop } from '../components/ui/HalftoneBackdrop';
import { MonoLabel } from '../components/ui/MonoLabel';
import { useAuth } from '../hooks/useAuth';
import { classifyApiError } from '../services/apiClient';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, isLoggingIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    try {
      await login({ email, password });
      navigate('/app', { replace: true });
    } catch (err) {
      const classified = classifyApiError(err);
      setErrorMessage(classified.message);
    }
  }

  return (
    <div
      data-theme="dark"
      className="relative min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex items-center justify-center px-4 py-10"
    >
      <HalftoneBackdrop />

      <div className="relative z-10 w-full max-w-md surface-modal p-6 sm:p-8">
        <div className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <MonoLabel dotColor="red">ACESSO RESTRITO</MonoLabel>
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-[4px] bg-[var(--bg-surface-subtle)] inline-flex items-center justify-center shrink-0"
            >
              <span className="w-[6px] h-[6px] rounded-full bg-[#ff0000]" />
            </span>
          </div>
          <h1 className="mt-3 text-3xl sm:text-4xl font-bold uppercase leading-[0.92]">
            CONTROLE DE ROTAS
          </h1>
          <p className="mt-2.5 text-sm text-[var(--fg-muted)] leading-[1.5]">
            Planejamento logístico, execução em campo e acompanhamento diário em um único fluxo.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="email"
              className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-2"
            >
              E-MAIL DE ACESSO
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@empresa.com"
              className="w-full h-[50px] px-4 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-base sm:text-sm focus:outline-none focus:border-[var(--fg-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-2"
            >
              SENHA
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-[50px] px-4 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-base sm:text-sm focus:outline-none focus:border-[var(--fg-primary)]"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-[6px] bg-[#ff0000]/12 text-sm text-[var(--fg-primary)] flex items-start gap-2.5"
            >
              <span className="mt-1.5 w-[6px] h-[6px] rounded-full bg-[#ff0000] shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <Button type="submit" className="w-full mt-2" disabled={isLoggingIn}>
            {isLoggingIn ? 'Autenticando...' : 'Entrar na Plataforma'}
          </Button>
        </form>
      </div>
    </div>
  );
}

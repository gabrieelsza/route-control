import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Modal } from '../src/components/ui/Modal';
import { Button } from '../src/components/ui/Button';
import { StopActionSheet } from '../src/pages/driver/StopActionSheet';
import type { DriverRouteStop } from '../src/types/api';

const sampleStop: DriverRouteStop = {
  id: 'stop-1',
  routeId: 'route-1',
  deliveryId: 'del-1',
  sequenceOrder: 1,
  status: 'PENDING',
  executedAt: null,
  completedByDriverId: null,
  completedByDriverName: null,
  receiverName: null,
  failureReason: null,
  executionNotes: null,
  delivery: {
    id: 'del-1',
    recipientName: 'Sabin — Asa Sul',
    recipientPhone: '(61) 3329-8000',
    addressText: 'SHLS 716, Conjunto L, Bloco 2 - Asa Sul, Brasília - DF',
    lat: -15.8267,
    lng: -47.9218,
    orderCode: 'SAB-101',
    isStandard: false,
    productNotes: null,
    notes: null,
    status: 'IN_ROUTE',
  },
};

function ModalHarness() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir Modal Teste
      </button>
      <button type="button">Ação de Fundo</button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Modal Isolado"
        tag="TESTE"
        footer={
          <div className="flex justify-end">
            <Button type="button" variant="outline" size="compact" onClick={() => setOpen(false)}>
              Sair
            </Button>
          </div>
        }
      >
        <p>Conteúdo rolável do modal</p>
        <button type="button">Ação Interna</button>
      </Modal>
    </div>
  );
}

describe('Isolamento de fundo, saída por botões e scroll leve em Modal e StopActionSheet', () => {
  it('Modal bloqueia segundo plano, ignora clique fora e Escape, e fecha apenas por botões', () => {
    const { container } = render(<ModalHarness />);

    expect(container.hasAttribute('inert')).toBe(false);
    expect(document.body.style.overflow).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Modal Teste' }));

    const dialog = screen.getByRole('dialog', { name: 'Modal Isolado' });
    expect(dialog).toBeInTheDocument();

    // Fundo totalmente isolado (inert + aria-hidden + pointer-events none + trava de scroll)
    expect(container.hasAttribute('inert')).toBe(true);
    expect(container.getAttribute('aria-hidden')).toBe('true');
    expect(container.style.pointerEvents).toBe('none');
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('hidden');

    // Área de scroll leve configurada dentro do modal (fora do cabeçalho fixo)
    const scrollBody = dialog.querySelector('[data-modal-scroll-body="true"]');
    expect(scrollBody).toBeTruthy();
    expect(scrollBody?.className).toContain('modal-scroll');

    // Clique fora da caixa (no backdrop/portal) NÃO fecha o modal
    const portalBackdrop = dialog.parentElement as HTMLElement;
    expect(portalBackdrop.dataset.modalPortal).toBe('true');
    fireEvent.mouseDown(portalBackdrop);
    fireEvent.click(portalBackdrop);
    expect(screen.getByRole('dialog', { name: 'Modal Isolado' })).toBeInTheDocument();

    // Tecla Escape NÃO fecha o modal (saída apenas via botões)
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Modal Isolado' })).toBeInTheDocument();

    // Saída explícita pelo botão de rodapé funciona e libera o segundo plano
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(screen.queryByRole('dialog', { name: 'Modal Isolado' })).not.toBeInTheDocument();
    expect(container.hasAttribute('inert')).toBe(false);
    expect(container.getAttribute('aria-hidden')).toBeNull();
    expect(container.style.pointerEvents).toBe('');
    expect(document.body.style.overflow).toBe('');
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('Modal fecha corretamente pelo botão Fechar do cabeçalho e mantém focus trap via Tab', () => {
    render(<ModalHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Modal Teste' }));

    const closeHeaderBtn = screen.getByRole('button', { name: /Fechar janela/i });
    const innerBtn = screen.getByRole('button', { name: 'Ação Interna' });
    const footerExitBtn = screen.getByRole('button', { name: 'Sair' });

    // Tab no último elemento focável volta ao primeiro (não escapa para o fundo)
    footerExitBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(closeHeaderBtn);

    // Shift+Tab no primeiro elemento volta ao último
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(footerExitBtn);

    expect(innerBtn).toBeInTheDocument();

    // Fecha pelo botão do cabeçalho
    fireEvent.click(closeHeaderBtn);
    expect(screen.queryByRole('dialog', { name: 'Modal Isolado' })).not.toBeInTheDocument();
  });

  it('StopActionSheet desativa interações em segundo plano, bloqueia clique fora e fecha apenas via botões', () => {
    const onClose = vi.fn();

    const { container, unmount } = render(
      <div>
        <button type="button">Botão da Rota no Fundo</button>
        <StopActionSheet
          stop={sampleStop}
          mode="complete"
          isSubmitting={false}
          errorMessage={null}
          onClose={onClose}
          onConfirmComplete={vi.fn()}
          onConfirmFail={vi.fn()}
          onConfirmRevert={vi.fn()}
        />
      </div>
    );

    const dialog = screen.getByRole('dialog', { name: /Confirmar entrega/i });
    expect(dialog).toBeInTheDocument();

    // Segundo plano bloqueado + scroll travado
    expect(container.hasAttribute('inert')).toBe(true);
    expect(container.getAttribute('aria-hidden')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');

    // Scroll leve aplicado no corpo interno do sheet
    const scrollBody = dialog.querySelector('[data-modal-scroll-body="true"]');
    expect(scrollBody?.className).toContain('modal-scroll');

    // Clique fora (backdrop) e Escape NÃO chamam onClose
    const portalBackdrop = dialog.parentElement as HTMLElement;
    fireEvent.mouseDown(portalBackdrop);
    fireEvent.click(portalBackdrop);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    // Botão Cancelar fecha explicitamente
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Botão Fechar do cabeçalho também funciona
    fireEvent.click(screen.getByRole('button', { name: /Fechar painel de ação/i }));
    expect(onClose).toHaveBeenCalledTimes(2);

    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});

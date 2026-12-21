import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ShopOrderPrint from './ShopOrderPrint';
import { setTrLang } from '@/lib/i18n/tr';
const m = vi.hoisted(() => ({ order: null as any, lines: [] as any[], fail: false, print: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/receiptPrint', () => ({ printOrderReceipt: m.print }));
vi.mock('sonner', () => ({ toast: { error: m.error } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (table: string) => {
  const q: any = { select: () => q, eq: () => q, single: async () => ({ data: m.order, error: null }), order: async () => ({ data: m.lines, error: m.fail ? new Error('failed') : null }) }; return q;
} } }));
beforeEach(() => { setTrLang('en'); m.print.mockReset(); m.error.mockReset(); m.fail = false;
  m.order = { id: 'order1', store_id: 'shop1', status: 'ready', total_amount: 1000, final_amount: 600, wallet_paid: 200, items: [{ name: 'Old item', quantity: 1, price: 1000 }] };
  m.lines = [{ name: 'Old item', substitute_name: 'Approved substitute', substitute_qty: 2, requested_qty: 1, final_line_total: 600, status: 'substituted' }];
});
describe('shop receipt refresh', () => {
  it('prints refreshed final packing quantities and approved line total, not original cart', async () => {
    render(<ShopOrderPrint orderId="order1" storeId="shop1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Print customer bill' }));
    await waitFor(() => expect(m.print).toHaveBeenCalledWith(expect.objectContaining({ final_amount: 600, wallet_paid: 200, items: [expect.objectContaining({ name: 'Approved substitute', quantity: 2, final_line_total: 600 })] }), 'bill', { service: 'shop' }));
  });
  it('does not print a stale bill when packing reads fail', async () => {
    m.fail = true; render(<ShopOrderPrint orderId="order1" storeId="shop1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Print customer bill' }));
    await waitFor(() => expect(m.error).toHaveBeenCalled()); expect(m.print).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Print customer bill' })).toBeEnabled();
  });
});

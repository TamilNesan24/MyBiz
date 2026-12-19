import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  Plus,
  Receipt,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { KhataTxType, Order } from '../../types/pos';
import { formatInr, roundPaise } from '../../utils/currency';

interface PartiesKhataViewProps {
  onOpenReceipt: (order: Order) => void;
}

export const PartiesKhataView: React.FC<PartiesKhataViewProps> = ({
  onOpenReceipt,
}) => {
  const {
    snapshot,
    upsertCustomer,
    recordKhataTransaction,
    isMutating,
    showToast,
  } = usePos();

  const outlet = snapshot?.outlet;
  const tenant = snapshot?.tenant;
  const customers = snapshot?.customers ?? [];
  const orders = snapshot?.orders ?? [];
  const khataTransactions = snapshot?.khata_transactions ?? [];

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');

  // Add Party modal
  const [addPartyOpen, setAddPartyOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newOpeningBalance, setNewOpeningBalance] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Record Khata Tx modal
  const [txModalType, setTxModalType] = useState<KhataTxType | null>(null);
  const [txAmount, setTxAmount] = useState('');
  const [txNote, setTxNote] = useState('');

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.notes && c.notes.toLowerCase().includes(q))
    );
  }, [customers, searchQuery]);

  const activeCustomer = useMemo(() => {
    if (customers.length === 0) return null;
    return (
      customers.find((c) => c.customer_id === selectedCustomerId) ??
      filteredCustomers[0] ??
      customers[0]
    );
  }, [customers, filteredCustomers, selectedCustomerId]);

  const partyStats = useMemo(() => {
    const totalReceivable = roundPaise(
      customers.reduce((sum, c) => sum + c.khata_balance, 0)
    );
    const pendingCount = customers.filter((c) => c.khata_balance > 0).length;
    return {
      totalParties: customers.length,
      totalReceivable,
      pendingCount,
    };
  }, [customers]);

  const customerOrderStats = useMemo(() => {
    const map = new Map<string, { count: number; totalSpend: number }>();
    for (const o of orders) {
      if (!o.customer_id || o.status === 'voided') continue;
      const prev = map.get(o.customer_id) ?? { count: 0, totalSpend: 0 };
      map.set(o.customer_id, {
        count: prev.count + 1,
        totalSpend: roundPaise(prev.totalSpend + o.grand_total),
      });
    }
    return map;
  }, [orders]);

  const activeCustomerOrders = useMemo(() => {
    if (!activeCustomer) return [];
    return orders.filter((o) => o.customer_id === activeCustomer.customer_id);
  }, [activeCustomer, orders]);

  const activeCustomerLedger = useMemo(() => {
    if (!activeCustomer) return [];
    return khataTransactions.filter(
      (tx) => tx.customer_id === activeCustomer.customer_id
    );
  }, [activeCustomer, khataTransactions]);

  const handleAddParty = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newPhone.replace(/\D/g, '').trim();
    if (!newName.trim() || cleaned.length < 7) {
      showToast('error', 'Enter a party name and valid phone number.');
      return;
    }
    try {
      const created = await upsertCustomer(
        newName,
        cleaned,
        parseFloat(newOpeningBalance) || 0,
        newNotes
      );
      setSelectedCustomerId(created.customer_id);
      setAddPartyOpen(false);
      setNewName('');
      setNewPhone('');
      setNewOpeningBalance('');
      setNewNotes('');
      showToast('success', `Saved party: ${created.name}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save party.');
    }
  };

  const handleRecordKhata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer || !txModalType) return;
    const amt = parseFloat(txAmount) || 0;
    if (amt <= 0) {
      showToast('error', 'Enter an amount greater than ₹0.');
      return;
    }
    try {
      await recordKhataTransaction({
        customer_id: activeCustomer.customer_id,
        type: txModalType,
        amount: amt,
        note: txNote,
      });
      setTxModalType(null);
      setTxAmount('');
      setTxNote('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to record Khata entry.');
    }
  };

  if (!outlet || !tenant) return null;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {tenant.name} · {outlet.name} · Scoped Party Ledger
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Parties & Customer Khata
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setAddPartyOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-primary text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          Add Party
        </button>
      </div>

      {/* 3-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Total Registered Parties</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {partyStats.totalParties}
          </div>
          <div className="text-xs text-slate-500">Isolated to {tenant.name}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Total Khata Receivable</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700">
            {formatInr(partyStats.totalReceivable)}
          </div>
          <div className="text-xs text-slate-500">Pending credit across parties</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Accounts With Balance Due</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {partyStats.pendingCount}
          </div>
          <div className="text-xs text-slate-500">Active udhar accounts</div>
        </div>
      </div>

      {/* Split Parties Directory & Detail Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Party List */}
        <section
          aria-label="Customer directory"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3"
        >
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search party name or phone..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:bg-white focus:border-brand-primary min-h-[42px]"
            />
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No matching parties found.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {filteredCustomers.map((c) => {
                const isSelected = activeCustomer?.customer_id === c.customer_id;
                const stats = customerOrderStats.get(c.customer_id) ?? {
                  count: 0,
                  totalSpend: 0,
                };
                return (
                  <button
                    key={c.customer_id}
                    type="button"
                    onClick={() => setSelectedCustomerId(c.customer_id)}
                    className={`w-full text-left p-3 rounded-lg transition-colors flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-brand-soft border border-brand-soft'
                        : 'hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {c.name}
                      </div>
                      <div className="text-xs font-mono text-slate-500 flex items-center gap-1.5">
                        <Phone className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{c.phone}</span>
                        <span aria-hidden="true">·</span>
                        <span>{stats.count} bills</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-mono tabular-nums font-bold ${
                          c.khata_balance > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {c.khata_balance > 0 ? formatInr(c.khata_balance) : 'Settled'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {c.khata_balance > 0 ? 'To Collect' : `${c.loyalty_points} pts`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Selected Party Khata & Orders */}
        <section
          aria-label="Selected party ledger"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5"
        >
          {!activeCustomer ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a party on the left to inspect Khata balance and bill history.
            </div>
          ) : (
            <>
              {/* Party Summary Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900">
                    {activeCustomer.name}
                  </h2>
                  <div className="text-xs text-slate-500 font-mono">
                    {activeCustomer.phone} · {activeCustomer.loyalty_points} loyalty pts
                    {activeCustomer.notes ? ` · ${activeCustomer.notes}` : ''}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-500">Khata Balance</div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      activeCustomer.khata_balance > 0
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {formatInr(activeCustomer.khata_balance)}
                  </div>
                </div>
              </div>

              {/* Khata Quick Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTxModalType('payment_received');
                    setTxAmount(
                      activeCustomer.khata_balance > 0
                        ? String(activeCustomer.khata_balance)
                        : ''
                    );
                    setTxNote('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-primary text-xs font-semibold min-h-[42px]"
                >
                  <ArrowDownLeft className="w-4 h-4" aria-hidden="true" />
                  Record Payment (Jama)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTxModalType('credit_given');
                    setTxAmount('');
                    setTxNote('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold min-h-[42px]"
                >
                  <ArrowUpRight className="w-4 h-4 text-amber-700" aria-hidden="true" />
                  Add Credit (Udhar)
                </button>
              </div>

              {/* Khata Transactions */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  Khata Ledger ({activeCustomerLedger.length})
                </h3>
                {activeCustomerLedger.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 border border-dashed border-slate-200 rounded-lg text-center">
                    No Khata credit or payment entries recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3">Date & Time</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Notes</th>
                          <th className="py-2 pl-3 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeCustomerLedger.map((tx) => (
                          <tr key={tx.tx_id}>
                            <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                              {new Date(tx.created_at).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="py-2.5 px-3 font-semibold">
                              <span
                                className={
                                  tx.type === 'payment_received'
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                                }
                              >
                                {tx.type === 'payment_received'
                                  ? 'Payment Received'
                                  : 'Credit Given'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              {tx.note || '—'}
                            </td>
                            <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-bold text-slate-900">
                              {tx.type === 'payment_received' ? '-' : '+'}
                              {formatInr(tx.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Linked Customer Bills */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  Recent Bills ({activeCustomerOrders.length})
                </h3>
                {activeCustomerOrders.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No POS invoices linked to this party yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeCustomerOrders.map((ord) => (
                      <div
                        key={ord.order_id}
                        className="py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-slate-900">
                            {ord.order_number}
                          </div>
                          <div className="text-slate-500">
                            {new Date(ord.created_at).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {ord.payments.map((p) => p.mode.toUpperCase()).join(' + ')}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-mono tabular-nums font-bold text-slate-900">
                            {formatInr(ord.grand_total)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(ord)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-700"
                          >
                            <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                            Bill
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Add Party Modal */}
      {addPartyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-party-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={handleAddParty}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="add-party-title" className="text-base font-bold text-slate-900">
                Add Customer / Party
              </h2>
              <button
                type="button"
                onClick={() => setAddPartyOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Party Name</span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Ananya Sharma"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Phone Number</span>
              <input
                type="tel"
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">
                Opening Khata Balance (₹, Optional)
              </span>
              <input
                type="number"
                min="0"
                step="1"
                value={newOpeningBalance}
                onChange={(e) => setNewOpeningBalance(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Notes (Optional)</span>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="e.g. Regular wholesale account"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddPartyOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-xs font-semibold min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Save Party
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Khata Credit / Payment Modal */}
      {txModalType && activeCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="khata-tx-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={handleRecordKhata}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="khata-tx-title" className="text-base font-bold text-slate-900">
                {txModalType === 'payment_received'
                  ? `Receive Payment — ${activeCustomer.name}`
                  : `Add Credit — ${activeCustomer.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setTxModalType(null)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Amount (₹)</span>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                className="w-full px-3 py-2 text-lg font-mono tabular-nums font-bold border border-slate-300 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Note / Reference</span>
              <input
                type="text"
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                placeholder={
                  txModalType === 'payment_received'
                    ? 'e.g. UPI settlement / Cash received'
                    : 'e.g. Weekly crate credit'
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTxModalType(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-4 py-2 rounded-lg bg-brand-primary text-xs font-semibold min-h-[40px]"
              >
                {isMutating ? 'Saving...' : 'Confirm Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

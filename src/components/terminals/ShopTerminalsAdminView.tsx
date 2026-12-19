import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Store,
  UserPlus,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { Outlet, OutletTerminal, TerminalModule, User, UserRole } from '../../types/pos';

export const ShopTerminalsAdminView: React.FC = () => {
  const {
    snapshot,
    outlets,
    activeSubdomain,
    isMutating,
    showToast,
    buildShopTerminalUrl,
    listTenantTerminals,
    saveOutletTerminal,
    rotateTerminalToken,
    saveStaffMember,
  } = usePos();

  const tenant = snapshot?.tenant;

  const [terminals, setTerminals] = useState<OutletTerminal[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState<boolean>(true);
  const [copiedOutletId, setCopiedOutletId] = useState<string | null>(null);
  const [copiedKeyOutletId, setCopiedKeyOutletId] = useState<string | null>(null);
  const [confirmRotateOutletId, setConfirmRotateOutletId] = useState<string | null>(null);
  const [revealedKeyOutletIds, setRevealedKeyOutletIds] = useState<Record<string, boolean>>({});
  const [revealedPinIds, setRevealedPinIds] = useState<Record<string, boolean>>({});
  const [editingLabelOutletId, setEditingLabelOutletId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState<string>('');

  // Add / Edit Cashier Modal
  const [staffModalOutlet, setStaffModalOutlet] = useState<Outlet | null>(null);
  const [editingStaffId, setEditingStaffId] = useState<string | undefined>(undefined);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('cashier');
  const [staffPin, setStaffPin] = useState('');
  const [staffActive, setStaffActive] = useState(true);

  const tenantOutlets = useMemo(() => {
    if (!tenant) return [];
    return outlets.filter((o) => o.tenant_id === tenant.tenant_id);
  }, [outlets, tenant]);

  const refreshDirectory = useCallback(async () => {
    if (!tenant) return;
    setLoadingDirectory(true);
    try {
      const data = await listTenantTerminals();
      setTerminals(data.terminals);
      setStaff(data.staff);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to load terminal directory.');
    } finally {
      setLoadingDirectory(false);
    }
  }, [listTenantTerminals, showToast, tenant]);

  useEffect(() => {
    void refreshDirectory();
  }, [refreshDirectory]);

  const terminalByOutletId = useMemo(() => {
    const map = new Map<string, OutletTerminal>();
    for (const term of terminals) {
      map.set(term.outlet_id, term);
    }
    return map;
  }, [terminals]);

  const summaryStats = useMemo(() => {
    const enabledCount = tenantOutlets.filter(
      (o) => terminalByOutletId.get(o.outlet_id)?.is_enabled
    ).length;
    const activeStaffCount = staff.filter((u) => u.is_active ?? true).length;
    return {
      totalOutlets: tenantOutlets.length,
      enabledCount,
      activeStaffCount,
    };
  }, [staff, tenantOutlets, terminalByOutletId]);

  if (!tenant) return null;

  const handleCopyUrl = async (outletId: string, url: string, outletName: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedOutletId(outletId);
      showToast('success', `Copied unique POS link for ${outletName}`);
      window.setTimeout(() => {
        setCopiedOutletId((curr) => (curr === outletId ? null : curr));
      }, 2200);
    } catch {
      showToast('info', `Shareable URL: ${url}`);
    }
  };

  const handleCopyKey = async (outletId: string, accessKey: string, outletName: string) => {
    try {
      await navigator.clipboard.writeText(accessKey);
      setCopiedKeyOutletId(outletId);
      showToast('success', `Copied 6-digit POS key for ${outletName}`);
      window.setTimeout(() => {
        setCopiedKeyOutletId((curr) => (curr === outletId ? null : curr));
      }, 2200);
    } catch {
      showToast('info', `6-Digit Access Key: ${accessKey}`);
    }
  };

  const handleToggleEnabled = async (outlet: Outlet, term?: OutletTerminal) => {
    await saveOutletTerminal(outlet.outlet_id, {
      terminal_label: term?.terminal_label ?? `${outlet.name} Counter`,
      is_enabled: !(term?.is_enabled ?? true),
      require_pin: term?.require_pin ?? true,
      allowed_modules: term?.allowed_modules ?? ['pos', 'orders', 'items'],
    });
    await refreshDirectory();
  };

  const handleToggleRequirePin = async (outlet: Outlet, term: OutletTerminal) => {
    await saveOutletTerminal(outlet.outlet_id, {
      terminal_label: term.terminal_label,
      is_enabled: term.is_enabled,
      require_pin: !term.require_pin,
      allowed_modules: term.allowed_modules,
    });
    await refreshDirectory();
  };

  const handleToggleModule = async (
    outlet: Outlet,
    term: OutletTerminal,
    moduleId: TerminalModule
  ) => {
    if (moduleId === 'pos') return; // Billing is always required
    const exists = term.allowed_modules.includes(moduleId);
    const nextModules: TerminalModule[] = exists
      ? term.allowed_modules.filter((m) => m !== moduleId)
      : [...term.allowed_modules, moduleId];
    await saveOutletTerminal(outlet.outlet_id, {
      terminal_label: term.terminal_label,
      is_enabled: term.is_enabled,
      require_pin: term.require_pin,
      allowed_modules: nextModules,
    });
    await refreshDirectory();
  };

  const handleSaveLabel = async (outlet: Outlet, term: OutletTerminal) => {
    await saveOutletTerminal(outlet.outlet_id, {
      terminal_label: labelDraft.trim() || term.terminal_label,
      is_enabled: term.is_enabled,
      require_pin: term.require_pin,
      allowed_modules: term.allowed_modules,
    });
    setEditingLabelOutletId(null);
    await refreshDirectory();
  };

  const handleRotateKey = async (outletId: string) => {
    await rotateTerminalToken(outletId);
    setConfirmRotateOutletId(null);
    await refreshDirectory();
  };

  const openAddStaffModal = (outlet: Outlet) => {
    setStaffModalOutlet(outlet);
    setEditingStaffId(undefined);
    setStaffName('');
    setStaffRole('cashier');
    setStaffPin(String(Math.floor(1000 + Math.random() * 9000)));
    setStaffActive(true);
  };

  const openEditStaffModal = (outlet: Outlet, member: User) => {
    setStaffModalOutlet(outlet);
    setEditingStaffId(member.user_id);
    setStaffName(member.name);
    setStaffRole(member.role);
    setStaffPin(member.terminal_pin);
    setStaffActive(member.is_active ?? true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffModalOutlet) return;
    if (!/^\d{4}$/.test(staffPin.trim())) {
      showToast('error', 'Cashier PIN must be exactly 4 digits (0000–9999).');
      return;
    }
    try {
      await saveStaffMember(staffModalOutlet.outlet_id, {
        user_id: editingStaffId,
        name: staffName,
        role: staffRole,
        terminal_pin: staffPin.trim(),
        is_active: staffActive,
      });
      setStaffModalOutlet(null);
      await refreshDirectory();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not save staff member.');
    }
  };

  const handleToggleStaffActive = async (outlet: Outlet, member: User) => {
    await saveStaffMember(outlet.outlet_id, {
      user_id: member.user_id,
      name: member.name,
      role: member.role,
      terminal_pin: member.terminal_pin,
      is_active: !(member.is_active ?? true),
    });
    await refreshDirectory();
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="text-xs text-slate-500">
            {tenant.name} · Owner Admin Portal · {activeSubdomain}
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Shop POS Endpoints &amp; 6-Digit Access Keys
          </h1>
          <p className="text-sm text-slate-600">
            Each shop branch has a clean shareable POS link ({activeSubdomain}/&#123;shopid&#125;/pos).
            Cashiers first authenticate the link with your 6-digit Shop Access Key (plus optional
            4-digit cashier PIN) and are locked exclusively to that shop&apos;s billing terminal.
          </p>
        </div>
      </div>

      {/* 4-Column Summary Metric Strip */}
      <section
        aria-label="Shop terminal endpoints overview"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
      >
        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500">Active Shop Endpoints</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {summaryStats.enabledCount} / {summaryStats.totalOutlets}
          </div>
          <div className="text-xs text-slate-500">1 unique POS site per shop</div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500">Active Counter Staff</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {summaryStats.activeStaffCount}
          </div>
          <div className="text-xs text-slate-500">Protected by 4-digit PIN</div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500">Cashier Terminal Scope</div>
          <div className="text-sm font-bold text-slate-900 pt-1">
            Billing · Receipts · Shift · Stock
          </div>
          <div className="text-xs text-slate-500">Owner portal strictly blocked</div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500">Owner Kill-Switch &amp; Rotation</div>
          <div className="text-sm font-bold text-slate-900 pt-1">
            Instant Revoke &amp; Pause
          </div>
          <div className="text-xs text-slate-500">Old links stop working immediately</div>
        </div>
      </section>

      {/* Per-Shop Terminal Cards */}
      {loadingDirectory ? (
        <div className="space-y-4">
          <div className="h-56 bg-slate-200/70 rounded-xl animate-pulse" />
          <div className="h-56 bg-slate-200/70 rounded-xl animate-pulse" />
        </div>
      ) : (
        <div className="space-y-6">
          {tenantOutlets.map((outlet) => {
            const term = terminalByOutletId.get(outlet.outlet_id);
            const outletStaff = staff.filter((u) => u.outlet_id === outlet.outlet_id);
            const urls = term
              ? buildShopTerminalUrl(tenant.slug, term.outlet_slug)
              : null;
            const isCopied = copiedOutletId === outlet.outlet_id;
            const isKeyCopied = copiedKeyOutletId === outlet.outlet_id;
            const isKeyRevealed = Boolean(revealedKeyOutletIds[outlet.outlet_id]);
            const isConfirmingRotate = confirmRotateOutletId === outlet.outlet_id;
            const isEditingLabel = editingLabelOutletId === outlet.outlet_id;

            return (
              <section
                key={outlet.outlet_id}
                aria-label={`${outlet.name} POS endpoint`}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                {/* Shop Endpoint Header */}
                <div className="p-5 border-b border-slate-100 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: outlet.ui_config.primaryColor }}
                        aria-hidden="true"
                      />
                      <span className="font-mono font-semibold text-slate-700">
                        {outlet.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {outlet.profile === 'restaurant'
                          ? 'Restaurant POS'
                          : 'Retail Weight POS'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          term?.is_enabled ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {term?.is_enabled ? 'Endpoint Active' : 'Endpoint Paused'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900">{outlet.name}</h2>
                      {term && !isEditingLabel && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLabelOutletId(outlet.outlet_id);
                            setLabelDraft(term.terminal_label);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
                          title="Rename terminal counter label"
                        >
                          <span>· {term.terminal_label}</span>
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {isEditingLabel && term && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={labelDraft}
                          onChange={(e) => setLabelDraft(e.target.value)}
                          placeholder="Counter label..."
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                        />
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => void handleSaveLabel(outlet, term)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold min-h-[34px]"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingLabelOutletId(null)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-600 min-h-[34px]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    <p className="text-xs text-slate-500">
                      {outlet.address}
                      {term?.last_cashier_name && (
                        <>
                          {' · '}Last unlock by{' '}
                          <span className="font-medium text-slate-700">
                            {term.last_cashier_name}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  {/* Endpoint Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => void handleToggleEnabled(outlet, term)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 transition-colors ${
                        term?.is_enabled
                          ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                          : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {term?.is_enabled ? (
                        <>
                          <PauseCircle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                          Pause Terminal
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                          Resume Terminal
                        </>
                      )}
                    </button>

                    {!isConfirmingRotate ? (
                      <button
                        type="button"
                        disabled={isMutating || !term}
                        onClick={() => setConfirmRotateOutletId(outlet.outlet_id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 min-h-[40px] whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        New 6-Digit Key
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => void handleRotateKey(outlet.outlet_id)}
                          className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold min-h-[40px] whitespace-nowrap"
                        >
                          Revoke Old &amp; Issue 6-Digit Key
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRotateOutletId(null)}
                          className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs text-slate-600 min-h-[40px]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Shareable Endpoint URL & Module Permissions */}
                {term && urls && (
                  <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-100 space-y-4">
                    {/* Shareable URL Row */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <Store className="w-3.5 h-3.5 text-brand-primary shrink-0" aria-hidden="true" />
                          <span>Shareable Shop POS Endpoint</span>
                          <span className="text-slate-400 font-normal">
                            · Shop ID: <span className="font-mono text-slate-600">{term.outlet_slug}</span>
                          </span>
                        </div>
                        <div className="font-mono text-xs text-slate-900 bg-white border border-slate-200 rounded-lg px-3 py-2 truncate select-all">
                          {urls.brandedUrl}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          Live Preview Path: {urls.liveUrl}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(outlet.outlet_id, urls.liveUrl, outlet.name)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 min-h-[42px] whitespace-nowrap shrink-0"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                              Copied Link
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              Copy POS Link
                            </>
                          )}
                        </button>

                        <a
                          href={urls.liveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          Open POS Terminal
                        </a>
                      </div>
                    </div>

                    {/* 6-Digit Shop Access Key Box */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <KeyRound className="w-3.5 h-3.5 text-brand-primary shrink-0" aria-hidden="true" />
                          <span>6-Digit Shop Access Key</span>
                          <span className="text-slate-400 font-normal">
                            · Last rotated{' '}
                            {new Date(term.last_rotated_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Employees must enter this 6-digit key first when opening the POS link.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-mono tabular-nums text-sm font-bold tracking-[0.22em] text-slate-900 min-h-[38px]">
                          <span>{isKeyRevealed ? term.access_token : '••••••'}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedKeyOutletIds((prev) => ({
                                ...prev,
                                [outlet.outlet_id]: !prev[outlet.outlet_id],
                              }))
                            }
                            aria-label={isKeyRevealed ? 'Hide 6-digit key' : 'Show 6-digit key'}
                            className="p-1 rounded text-slate-400 hover:text-slate-800"
                          >
                            {isKeyRevealed ? (
                              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyKey(outlet.outlet_id, term.access_token, outlet.name)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 min-h-[38px] whitespace-nowrap"
                        >
                          {isKeyCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                              Copied Key
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              Copy 6-Digit Key
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Counter Modules & Auth Flow Allowed on This Endpoint */}
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                      <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        Terminal Rules:
                      </span>

                      <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={term.require_pin}
                          disabled={isMutating}
                          onChange={() => void handleToggleRequirePin(outlet, term)}
                          className="rounded border-slate-300 accent-slate-900"
                        />
                        <span>Require 4-Digit Cashier PIN after 6-Digit Key</span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 text-slate-700">
                        <input
                          type="checkbox"
                          checked
                          disabled
                          className="rounded border-slate-300"
                        />
                        <span>POS Billing &amp; Receipts (Always On)</span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={term.allowed_modules.includes('orders')}
                          disabled={isMutating}
                          onChange={() => void handleToggleModule(outlet, term, 'orders')}
                          className="rounded border-slate-300 accent-slate-900"
                        />
                        <span>Orders &amp; Shift Close</span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={term.allowed_modules.includes('items')}
                          disabled={isMutating}
                          onChange={() => void handleToggleModule(outlet, term, 'items')}
                          className="rounded border-slate-300 accent-slate-900"
                        />
                        <span>Stock View (Read-Only Catalog + Wastage)</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Branch Cashiers & 4-Digit PIN Roster */}
                <div className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Branch Cashiers &amp; 4-Digit Terminal PINs
                      </h3>
                      <p className="text-xs text-slate-500">
                        Only staff listed here (plus the store owner) can unlock{' '}
                        <span className="font-medium text-slate-700">{outlet.name}</span>.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openAddStaffModal(outlet)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 min-h-[40px] whitespace-nowrap shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add Branch Cashier
                    </button>
                  </div>

                  {outletStaff.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                      No cashiers assigned to this branch yet. Add a cashier with a 4-digit PIN above.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                            <th className="py-2 pr-3">Staff Name</th>
                            <th className="py-2 px-3">Role</th>
                            <th className="py-2 px-3">4-Digit PIN</th>
                            <th className="py-2 px-3">Access</th>
                            <th className="py-2 pl-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {outletStaff.map((member) => {
                            const isPinVisible = Boolean(revealedPinIds[member.user_id]);
                            const active = member.is_active ?? true;
                            return (
                              <tr key={member.user_id} className="hover:bg-slate-50/70">
                                <td className="py-2.5 pr-3 font-medium text-slate-900">
                                  {member.name}
                                </td>
                                <td className="py-2.5 px-3 text-xs capitalize text-slate-600">
                                  {member.role}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="inline-flex items-center gap-2 font-mono tabular-nums text-xs text-slate-800">
                                    <span>
                                      {isPinVisible ? member.terminal_pin : '••••'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRevealedPinIds((prev) => ({
                                          ...prev,
                                          [member.user_id]: !prev[member.user_id],
                                        }))
                                      }
                                      aria-label={isPinVisible ? 'Hide PIN' : 'Show PIN'}
                                      className="p-1 rounded text-slate-400 hover:text-slate-700"
                                    >
                                      {isPinVisible ? (
                                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                      ) : (
                                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                      )}
                                    </button>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-xs">
                                  <span
                                    className={
                                      active
                                        ? 'font-semibold text-emerald-700'
                                        : 'font-medium text-slate-400'
                                    }
                                  >
                                    {active ? 'Active' : 'Disabled'}
                                  </span>
                                </td>
                                <td className="py-2.5 pl-3 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openEditStaffModal(outlet, member)}
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 min-h-[34px]"
                                    >
                                      Edit PIN
                                    </button>
                                    {member.role !== 'owner' && (
                                      <button
                                        type="button"
                                        disabled={isMutating}
                                        onClick={() => void handleToggleStaffActive(outlet, member)}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-600 min-h-[34px]"
                                      >
                                        {active ? 'Disable' : 'Enable'}
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Add / Edit Staff PIN Modal */}
      {staffModalOutlet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-pin-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={handleSaveStaff}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500">{staffModalOutlet.name}</div>
                <h2 id="staff-pin-modal-title" className="text-base font-bold text-slate-900">
                  {editingStaffId ? 'Edit Staff PIN & Access' : 'Add Counter Cashier'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStaffModalOutlet(null)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Employee Name</span>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="e.g. Kareemulla"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Branch Role</span>
                  <select
                    value={staffRole}
                    disabled={staffRole === 'owner'}
                    onChange={(e) => setStaffRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500 disabled:bg-slate-100"
                  >
                    <option value="cashier">Cashier</option>
                    <option value="manager">Branch Manager</option>
                    {staffRole === 'owner' && <option value="owner">Owner</option>}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">4-Digit PIN</span>
                  <div className="relative">
                    <KeyRound
                      className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="\d{4}"
                      maxLength={4}
                      required
                      value={staffPin}
                      onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="1234"
                      className="w-full pl-8 pr-3 py-2 text-sm font-mono tabular-nums tracking-widest border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                    />
                  </div>
                </label>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={staffActive}
                  disabled={staffRole === 'owner'}
                  onChange={(e) => setStaffActive(e.target.checked)}
                  className="rounded border-slate-300 accent-slate-900"
                />
                <span>Allow this staff member to unlock the shop POS terminal</span>
              </label>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setStaffModalOutlet(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-xs font-semibold min-h-[40px]"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                {isMutating ? 'Saving...' : 'Save Cashier PIN'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

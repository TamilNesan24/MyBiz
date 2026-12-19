import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Building2, ChevronDown, ExternalLink, Globe, Lock, Menu, Plus, Store, Unlock } from 'lucide-react';
import { formatMyBizSubdomain, usePos } from '../context/PosContext';
import { AppView } from '../types/pos';

interface HeaderProps {
  onOpenMobileSidebar: () => void;
}

const VIEW_LABELS: Record<AppView, string> = {
  dashboard: 'Dashboard',
  pos: 'POS Billing / Sale',
  items: 'Items & Stock',
  orders: 'Orders & Shift Close',
  parties: 'Parties (Khata)',
  social: 'Social Media · Beta',
  terminals: 'Shop POS Terminals',
  settings: 'Outlet Settings',
};

export const Header: React.FC<HeaderProps> = ({ onOpenMobileSidebar }) => {
  const {
    tenants,
    outlets,
    snapshot,
    activeView,
    setActiveView,
    activeSubdomain,
    isSubdomainLocked,
    setIsSubdomainLocked,
    requestOutletSwitch,
  } = usePos();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeTenant = snapshot?.tenant;
  const activeOutlet = snapshot?.outlet;

  const outletsByTenant = useMemo(() => {
    const visibleTenants =
      isSubdomainLocked && activeTenant
        ? tenants.filter((t) => t.tenant_id === activeTenant.tenant_id)
        : tenants;

    return visibleTenants.map((tenant) => ({
      tenant,
      outlets: outlets.filter((o) => o.tenant_id === tenant.tenant_id),
    }));
  }, [activeTenant, isSubdomainLocked, outlets, tenants]);

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 h-16 shrink-0">
      <div className="h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: Mobile Sidebar Toggle + Subdomain Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <Globe className="w-3 h-3 text-brand-primary shrink-0" aria-hidden="true" />
              <span className="font-mono font-medium text-slate-700 truncate">
                {activeSubdomain}
              </span>
              <span className="mx-1 text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-mono text-slate-500">{activeOutlet?.code ?? '...'}</span>
            </div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {VIEW_LABELS[activeView]}
            </h2>
          </div>
        </div>

        {/* Right: Tenant & Outlet Switcher + Primary Quick Action */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setSwitcherOpen((prev) => !prev)}
              aria-expanded={switcherOpen}
              aria-haspopup="listbox"
              className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition-colors min-h-[42px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              <Store
                className="w-4 h-4 shrink-0 text-brand-primary"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate max-w-[140px] sm:max-w-[220px]">
                  {activeOutlet ? activeOutlet.name : 'Loading outlet...'}
                </div>
                {activeTenant && (
                  <div className="text-[11px] text-slate-500 truncate max-w-[140px] sm:max-w-[220px]">
                    {activeTenant.name} ·{' '}
                    {activeOutlet?.profile === 'restaurant' ? 'Restaurant' : 'Retail Weight'}
                  </div>
                )}
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                  switcherOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {switcherOpen && (
              <div
                role="listbox"
                aria-label="Switch Tenant and Outlet"
                className="absolute right-0 mt-2 w-84 max-w-[calc(100vw-2rem)] bg-white text-slate-900 rounded-xl border border-slate-200 shadow-xl py-2 z-50"
              >
                <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">
                      {isSubdomainLocked ? 'Client Store Branches' : 'All MyBiz Tenants'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {activeSubdomain}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {isSubdomainLocked ? 'Scoped' : 'Demo Admin'}
                  </span>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {outletsByTenant.map(({ tenant, outlets: tenantOutlets }) => (
                    <div key={tenant.tenant_id} className="py-1.5">
                      <div className="px-3.5 py-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                          <span className="truncate">{tenant.name}</span>
                        </span>
                        <span className="text-[10px] font-mono font-normal text-slate-400 truncate">
                          {formatMyBizSubdomain(tenant.slug)}
                        </span>
                      </div>
                      <div className="mt-0.5 space-y-0.5 px-1.5">
                        {tenantOutlets.map((outlet) => {
                          const isSelected =
                            outlet.outlet_id === activeOutlet?.outlet_id &&
                            outlet.tenant_id === activeTenant?.tenant_id;
                          return (
                            <button
                              key={outlet.outlet_id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSwitcherOpen(false);
                                requestOutletSwitch(tenant.tenant_id, outlet.outlet_id);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors min-h-[40px] ${
                                isSelected
                                  ? 'bg-brand-soft text-slate-900 font-semibold'
                                  : 'text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                                  style={{ backgroundColor: outlet.ui_config.primaryColor }}
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <div className="text-sm truncate">{outlet.name}</div>
                                  <div className="text-xs text-slate-500 truncate">
                                    {outlet.code} · {outlet.profile}
                                  </div>
                                </div>
                              </div>
                              {isSelected && (
                                <span className="text-xs font-semibold text-brand-primary whitespace-nowrap shrink-0">
                                  Active
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Toggle between Customer Subdomain View & Multi-Tenant Demo Switcher */}
                <div className="mt-1 pt-2 px-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsSubdomainLocked(!isSubdomainLocked)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      {isSubdomainLocked ? (
                        <Unlock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                      )}
                      {isSubdomainLocked
                        ? 'Switch to Another Client Subdomain'
                        : `Lock View to ${activeTenant?.name ?? 'Client'}`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {snapshot?.terminal?.outlet_slug && (
            <a
              href={`/${snapshot.terminal.outlet_slug}/pos`}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open Employee POS Terminal for ${activeOutlet?.name ?? 'shop'} (6-digit key: ${snapshot.terminal.access_token})`}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
              Employee POS
            </a>
          )}

          {activeView !== 'pos' && (
            <button
              type="button"
              onClick={() => setActiveView('pos')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-primary text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New Sale
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

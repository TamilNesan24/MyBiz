import React, { useMemo, useRef, useState, useEffect } from 'react';
import { ChevronDown, ExternalLink, Menu, ShoppingCart, Store } from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppView } from '../types/pos';

interface HeaderProps {
  onOpenMobileSidebar: () => void;
}

const VIEW_LABELS: Record<AppView, string> = {
  pos: 'Billing',
  sales: 'Sales & Bills',
  items: 'Items & Prices',
  social: 'Social Media',
  terminals: 'Shop Computer',
  shops: 'Shops & Plan',
};

export const Header: React.FC<HeaderProps> = ({ onOpenMobileSidebar }) => {
  const {
    tenants,
    outlets,
    snapshot,
    activeView,
    setActiveView,
    isSubdomainLocked,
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

  const visibleOutlets = useMemo(() => {
    if (isSubdomainLocked && activeTenant) {
      return outlets.filter((o) => o.tenant_id === activeTenant.tenant_id);
    }
    return outlets;
  }, [activeTenant, isSubdomainLocked, outlets]);

  const tenantById = useMemo(() => {
    return new Map(tenants.map((t) => [t.tenant_id, t]));
  }, [tenants]);

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 h-16 shrink-0">
      <div className="h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Menu toggle + Simple Page Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open menu"
            className="lg:hidden p-2 -ml-1 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 min-h-[42px] min-w-[42px] flex items-center justify-center"
          >
            <Menu className="w-5 h-5" />
          </button>

          <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate whitespace-nowrap">
            {VIEW_LABELS[activeView]}
          </h1>
        </div>

        {/* Zone 2: Active Shop Switcher + Open Counter Screen Button */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setSwitcherOpen((prev) => !prev)}
              aria-expanded={switcherOpen}
              aria-haspopup="listbox"
              className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition-colors min-h-[42px]"
            >
              <Store
                className="w-4 h-4 shrink-0 text-brand-primary"
                aria-hidden="true"
              />
              <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate max-w-[150px] sm:max-w-[260px]">
                {activeOutlet ? activeOutlet.name : 'Loading shop...'}
              </span>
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
                aria-label="Switch Shop"
                className="absolute right-0 mt-2 w-76 max-w-[calc(100vw-2rem)] bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-xl py-2 z-50"
              >
                <div className="px-4 py-2 border-b border-slate-100 text-xs font-bold text-slate-500">
                  Switch Shop
                </div>
                <div className="max-h-72 overflow-y-auto py-1 px-1.5 space-y-0.5">
                  {visibleOutlets.map((outlet) => {
                    const isSelected = outlet.outlet_id === activeOutlet?.outlet_id;
                    const parent = tenantById.get(outlet.tenant_id);
                    return (
                      <button
                        key={outlet.outlet_id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSwitcherOpen(false);
                          requestOutletSwitch(outlet.tenant_id, outlet.outlet_id);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left transition-colors min-h-[46px] ${
                          isSelected
                            ? 'bg-brand-soft text-slate-900 font-semibold'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: outlet.ui_config.primaryColor }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{outlet.name}</div>
                            {parent && (
                              <div className="text-xs text-slate-500 truncate">
                                {parent.name}
                              </div>
                            )}
                          </div>
                        </div>
                        {isSelected && (
                          <span className="text-xs font-bold text-brand-primary whitespace-nowrap shrink-0">
                            Open
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {snapshot?.terminal?.outlet_slug && (
            <a
              href={`/${snapshot.terminal.outlet_slug}/pos`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 min-h-[42px]"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
              Counter Screen
            </a>
          )}

          {activeView !== 'pos' && (
            <button
              type="button"
              onClick={() => setActiveView('pos')}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-xs font-bold whitespace-nowrap shrink-0 min-h-[42px]"
            >
              <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
              Billing
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

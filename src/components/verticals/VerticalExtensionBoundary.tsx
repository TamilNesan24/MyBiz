import React from 'react';
import { Puzzle, Scale, Trash2, UtensilsCrossed, ClipboardList } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { Outlet, OutletProfile, OutletSettings } from '../../types/pos';

export interface VerticalHookContext {
  tenant_id: string;
  outlet_id: string;
  profile: OutletProfile;
  settings: OutletSettings;
  cartLineCount: number;
  cartGrandTotal: number;
}

export interface VerticalModuleRegistration {
  profile: OutletProfile;
  slotId: string;
  title: string;
  description: string;
  renderHook?: (ctx: VerticalHookContext) => React.ReactNode;
}

const verticalRegistry = new Map<OutletProfile, VerticalModuleRegistration>();

export function registerVerticalModule(registration: VerticalModuleRegistration): void {
  verticalRegistry.set(registration.profile, registration);
}

interface VerticalExtensionBoundaryProps {
  outlet: Outlet;
  cartLineCount: number;
  cartGrandTotal: number;
  location: 'pos_toolbar' | 'dashboard_slot';
}

export const VerticalExtensionBoundary: React.FC<VerticalExtensionBoundaryProps> = ({
  outlet,
  cartLineCount,
  cartGrandTotal,
  location,
}) => {
  const { setActiveView } = usePos();

  const hookContext: VerticalHookContext = {
    tenant_id: outlet.tenant_id,
    outlet_id: outlet.outlet_id,
    profile: outlet.profile,
    settings: outlet.settings,
    cartLineCount,
    cartGrandTotal,
  };

  const registered = verticalRegistry.get(outlet.profile);
  if (registered?.renderHook) {
    return <>{registered.renderHook(hookContext)}</>;
  }

  const isRetailWeight = outlet.profile === 'retail_weight';
  const { enable_weight_units, enable_wastage_log, enable_kot, enable_tables } = outlet.settings;

  // Implemented vertical banner for retail_weight; clean placeholder boundary for restaurant
  if (isRetailWeight) {
    return (
      <section
        aria-label="Retail weight module status"
        data-vertical-profile={outlet.profile}
        data-slot-location={location}
        className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            <Scale className="w-3.5 h-3.5 text-brand-primary shrink-0" aria-hidden="true" />
            Retail Weight Module Active
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className={enable_weight_units ? 'text-brand-primary font-medium' : 'text-slate-400 line-through'}>
            Quick Weight/Price Pad (kg / g / ₹ worth)
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className={enable_wastage_log ? 'text-brand-primary font-medium' : 'text-slate-400 line-through'}>
            Perishable Stock & Wastage Tracking
          </span>
        </div>

        {enable_wastage_log && (
          <button
            type="button"
            onClick={() => setActiveView('items')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary hover:opacity-80 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Open Stock & Wastage →
          </button>
        )}
      </section>
    );
  }

  const restaurantCapabilities = [
    {
      label: 'Table Floorplan Hook',
      enabled: enable_tables,
      icon: <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    {
      label: 'Kitchen KOT Routing',
      enabled: enable_kot,
      icon: <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />,
    },
  ];

  const anyEnabled = restaurantCapabilities.some((cap) => cap.enabled);

  return (
    <section
      aria-label="Vertical module extension boundary"
      data-vertical-profile={outlet.profile}
      data-slot-location={location}
      className="bg-slate-50 border border-dashed border-slate-300 rounded-lg px-3.5 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-700">
          <Puzzle className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
          <span className="font-medium text-slate-900">
            Restaurant Service Module Slot
          </span>
          <span aria-hidden="true" className="text-slate-400">
            ·
          </span>
          <span className="text-slate-500">
            {anyEnabled ? 'Hook boundary ready' : 'All vertical flags disabled in Settings'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {restaurantCapabilities.map((cap) => (
            <span
              key={cap.label}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
                cap.enabled ? 'text-brand-primary font-medium' : 'text-slate-400 line-through'
              }`}
            >
              {cap.icon}
              <span>{cap.label}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};

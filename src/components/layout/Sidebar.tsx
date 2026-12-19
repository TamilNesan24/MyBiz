import React, { useMemo } from 'react';
import {
  LayoutDashboard,
  MonitorSmartphone,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Settings,
  ShoppingCart,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { AppView } from '../../types/pos';

const SocialMediaLogo: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <circle cx="18" cy="5.5" r="2.75" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="6" cy="12" r="2.75" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="18" cy="18.5" r="2.75" stroke="currentColor" strokeWidth="1.9" />
    <path
      d="M8.45 10.65L15.55 6.85M8.45 13.35L15.55 17.15"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
  </svg>
);

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { snapshot, activeUser, activeView, setActiveView, cartLines, activeSubdomain } =
    usePos();

  const outlet = snapshot?.outlet;
  const uiConfig = outlet?.ui_config ?? snapshot?.tenant.ui_config;
  const showBadges = uiConfig?.showSidebarBadges ?? true;

  const lowStockCount = useMemo(() => {
    if (!snapshot) return 0;
    return snapshot.products.filter(
      (p) => p.is_active && p.stock_qty <= p.low_stock_threshold
    ).length;
  }, [snapshot]);

  const navItems: {
    id: AppView;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    tag?: string;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'pos',
      label: 'POS Billing / Sale',
      icon: <ShoppingCart className="w-4 h-4 shrink-0" aria-hidden="true" />,
      badge: cartLines.length > 0 ? cartLines.length : undefined,
    },
    {
      id: 'items',
      label: 'Items & Stock',
      icon: <Package className="w-4 h-4 shrink-0" aria-hidden="true" />,
      badge: lowStockCount > 0 ? lowStockCount : undefined,
    },
    {
      id: 'orders',
      label: 'Orders & Shift',
      icon: <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'parties',
      label: 'Parties (Khata)',
      icon: <Users className="w-4 h-4 shrink-0" aria-hidden="true" />,
      badge: snapshot && snapshot.customers.length > 0 ? snapshot.customers.length : undefined,
    },
    {
      id: 'social',
      label: 'Social Media',
      icon: <SocialMediaLogo className="w-4 h-4 shrink-0" />,
      tag: 'BETA',
    },
    {
      id: 'terminals',
      label: 'Shop Terminals',
      icon: <MonitorSmartphone className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
  ];

  const handleSelectView = (view: AppView) => {
    setActiveView(view);
    onCloseMobile();
  };

  const brandInitials = useMemo(() => {
    const label = uiConfig?.brandBadgeText || snapshot?.tenant.name || 'MP';
    return label
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }, [snapshot?.tenant.name, uiConfig?.brandBadgeText]);

  const sidebarContent = (isDrawer: boolean) => {
    const isCollapsed = !isDrawer && collapsed;
    return (
      <div className="h-full flex flex-col bg-slate-900 text-slate-100 border-r border-slate-800 select-none">
        {/* Brand Lockup */}
        <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 bg-brand-primary"
              aria-hidden="true"
            >
              {brandInitials}
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-white truncate">
                  MyBiz
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {activeSubdomain}
                </div>
              </div>
            )}
          </div>

          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Workspace sidebar navigation" className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectView(item.id)}
                title={
                  isCollapsed
                    ? item.tag
                      ? `${item.label} (${item.tag})`
                      : item.label
                    : undefined
                }
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                  isActive
                    ? 'bg-brand-primary font-semibold shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  {item.icon}
                  {!isCollapsed && (
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  )}
                </span>

                {!isCollapsed && item.tag && (
                  <span
                    className={`font-mono text-[10px] font-semibold tracking-wider shrink-0 ${
                      isActive ? 'text-white/90' : 'text-amber-400'
                    }`}
                  >
                    {item.tag}
                  </span>
                )}

                {!isCollapsed && showBadges && item.badge !== undefined && (
                  <span
                    className={`font-mono tabular-nums text-xs px-1.5 py-0.5 rounded ${
                      isActive
                        ? 'bg-black/20 text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Cashier & Outlet Context */}
        <div className="p-3 border-t border-slate-800 space-y-1.5 shrink-0">
          {!isCollapsed && outlet && (
            <div className="px-2 py-1.5 rounded-lg bg-slate-800/60 border border-slate-800">
              <div className="text-[11px] font-mono text-slate-400 truncate">
                {outlet.code} · {outlet.profile === 'restaurant' ? 'Restaurant' : 'Retail Weight'}
              </div>
              <div className="text-xs font-medium text-slate-200 truncate">
                {outlet.name}
              </div>
            </div>
          )}

          {activeUser && (
            <div
              className={`flex items-center gap-2 px-2 py-1.5 text-xs text-slate-300 ${
                isCollapsed ? 'justify-center' : ''
              }`}
            >
              <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              {!isCollapsed && (
                <div className="min-w-0 truncate">
                  <span className="font-medium text-slate-100">{activeUser.name}</span>
                  <span className="text-slate-500"> · {activeUser.role}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Tablet/Mobile Slide-Over Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[82vw] h-full z-10">
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};

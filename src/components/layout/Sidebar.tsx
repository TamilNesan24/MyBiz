import React, { useMemo } from 'react';
import {
  CalendarDays,
  LogOut,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingCart,
  Store,
  Tag,
  User as UserIcon,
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
  const { snapshot, activeUser, activeView, setActiveView, cartLines, signOutOwner } =
    usePos();

  const outlet = snapshot?.outlet;
  const uiConfig = outlet?.ui_config ?? snapshot?.tenant.ui_config;
  const showBadges = uiConfig?.showSidebarBadges ?? true;

  const pendingDeviceCount = snapshot?.terminal?.pending_device_requests?.length ?? 0;

  const SHOW_SHOPS_AND_PLAN = false;

  const navItems: {
    id: AppView;
    label: string;
    helper: string;
    icon: React.ReactNode;
    badge?: number;
    tag?: string;
  }[] = [
    {
      id: 'pos',
      label: 'Billing',
      helper: 'Select items & pay',
      icon: <ShoppingCart className="w-5 h-5 shrink-0" aria-hidden="true" />,
      badge: cartLines.length > 0 ? cartLines.length : undefined,
    },
    {
      id: 'sales',
      label: 'Sales & Bills',
      helper: 'Daily sales & analytics',
      icon: <CalendarDays className="w-5 h-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'items',
      label: 'Items & Prices',
      helper: 'Add or change rates',
      icon: <Tag className="w-5 h-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'social',
      label: 'Social Media',
      helper: 'WhatsApp & offers',
      icon: <SocialMediaLogo className="w-5 h-5 shrink-0" />,
      tag: 'BETA',
    },
    {
      id: 'terminals',
      label: 'Shop Computer',
      helper: 'POS link & device lock',
      icon: <Monitor className="w-5 h-5 shrink-0" aria-hidden="true" />,
      badge: pendingDeviceCount > 0 ? pendingDeviceCount : undefined,
    },
    ...(SHOW_SHOPS_AND_PLAN
      ? [
          {
            id: 'shops' as AppView,
            label: 'Shops & Plan',
            helper: 'Branches & subscription',
            icon: <Store className="w-5 h-5 shrink-0" aria-hidden="true" />,
          },
        ]
      : []),
  ];

  const handleSelectView = (view: AppView) => {
    setActiveView(view);
    onCloseMobile();
  };

  const brandInitials = useMemo(() => {
    const label = uiConfig?.brandBadgeText || snapshot?.tenant.name || 'MB';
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
              className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 bg-brand-primary"
              aria-hidden="true"
            >
              {brandInitials}
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-white truncate">
                  {snapshot?.tenant.name || 'MyBiz'}
                </div>
                <div className="text-xs text-slate-400 truncate">
                  Shop Billing
                </div>
              </div>
            )}
          </div>

          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close menu"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isCollapsed ? 'Expand menu' : 'Collapse menu'}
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

        {/* Simple Plain-English Navigation */}
        <nav aria-label="Main menu" className="flex-1 px-2.5 py-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectView(item.id)}
                title={isCollapsed ? `${item.label} — ${item.helper}` : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-3 rounded-xl text-left transition-colors min-h-[52px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                  isActive
                    ? 'bg-brand-primary font-semibold shadow-sm'
                    : 'text-slate-200 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  {item.icon}
                  {!isCollapsed && (
                    <span className="min-w-0">
                      <span className="block text-sm font-bold leading-tight truncate">
                        {item.label}
                      </span>
                      <span
                        className={`block text-[11px] leading-tight mt-0.5 truncate ${
                          isActive ? 'opacity-85' : 'text-slate-400'
                        }`}
                      >
                        {item.helper}
                      </span>
                    </span>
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
                    className={`font-mono tabular-nums text-xs font-bold px-2 py-0.5 rounded-lg ${
                      isActive
                        ? 'bg-black/20 text-white'
                        : item.id === 'terminals'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Shop Footer */}
        <div className="p-3 border-t border-slate-800 space-y-2 shrink-0">
          {!isCollapsed && outlet && (
            <div className="px-3 py-2 rounded-xl bg-slate-800/70">
              <div className="text-[11px] text-slate-400">Open Shop</div>
              <div className="text-xs font-semibold text-white truncate">
                {outlet.name}
              </div>
            </div>
          )}

          {activeUser && (
            <div
              className={`flex items-center justify-between gap-2 px-2 py-1 text-xs text-slate-300 ${
                isCollapsed ? 'flex-col' : ''
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <UserIcon className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                {!isCollapsed && (
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white leading-tight">
                      {activeUser.name}
                    </div>
                    <div className="text-[11px] capitalize text-slate-400 leading-tight">
                      {activeUser.role}
                      {activeUser.phone ? ` · ${activeUser.phone}` : ''}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={signOutOwner}
                title="Sign out"
                aria-label="Sign out"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[74px]' : 'w-[252px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-68 max-w-[84vw] h-full z-10">
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};

import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  TrendingUp,
  Landmark,
  Receipt,
  BookOpen,
  FileSpreadsheet,
  History,
  Settings,
  X,
  Building2,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../context/AuthContext';
import { useCompanyProfile } from '../../context/CompanyProfileContext';
import { formatRole } from '../../utils/formatters';
import { PWAInstallButton } from '../common/PWAInstallButton';

export const navigationItems = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard, section: 'Overview' },
  { name: 'Clients', href: '/clients', icon: Users, section: 'Business' },
  { name: 'Finance Deals', href: '/deals', icon: Briefcase, section: 'Business' },
  { name: 'Repayments', href: '/repayments', icon: Receipt, section: 'Business' },
  { name: 'Partners', href: '/partners', icon: Landmark, section: 'Business' },
  { name: 'Investors', href: '/investors', icon: TrendingUp, section: 'Business' },
  { name: 'Ledger Journal', href: '/ledger', icon: BookOpen, section: 'Accounts' },
  { name: 'Financial Reports', href: '/reports', icon: FileSpreadsheet, section: 'Accounts' },
  { name: 'Audit Logs', href: '/audit-logs', icon: History, roles: ['SUPER_ADMIN', 'ADMIN'], section: 'Administration' },
  { name: 'Settings', href: '/settings', icon: Settings, section: 'Administration' },
];

interface SidebarProps {
  onCloseMobile?: () => void;
  isMobile?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({ onCloseMobile, isMobile = false }) => {
  const { user } = useAuth();
  const { company, isLoading } = useCompanyProfile();

  return (
    <aside
      className={clsx(
        'bg-[#671010] text-white border-r border-[#8B1A1A]/60 flex flex-col shrink-0 min-h-screen select-none',
        isMobile ? 'w-full max-w-xs' : 'w-[260px] hidden lg:flex'
      )}
    >
      {/* Brand Accent Top Bar */}
      <div className="h-1 w-full bg-gradient-to-r from-[#B7791F] via-[#D6A84F] to-[#B7791F]" />

      {/* Brand Header */}
      <div className="p-4 border-b border-[#8B1A1A]/60 bg-[#671010] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl overflow-hidden shadow-sm shrink-0 flex items-center justify-center border border-[#B7791F]/50 bg-white">
              <img
                src="/brand/finflow-logo.svg"
                alt="FinFlow Official Logo"
                className="h-full w-full object-contain"
                onError={(e) => {
                  const target = e.currentTarget as HTMLImageElement;
                  if (target.src.endsWith('.svg')) {
                    target.src = '/brand/pwa-192x192.png';
                  }
                }}
              />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-bold text-white text-lg tracking-tight leading-tight">
                FinFlow
              </h1>
              <p className="text-xs font-semibold text-[#D6A84F] leading-tight">
                Private Finance Management
              </p>
            </div>
          </div>

          {isMobile && onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              aria-label="Close menu"
            >
              <X className="h-5 w-5 stroke-[2]" />
            </button>
          )}
        </div>

        {/* Dynamic Client Company Profile Box */}
        <div className="p-2.5 rounded-xl bg-[#8B1A1A]/60 border border-[#B7791F]/30">
          <div className="flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-[#D6A84F] shrink-0" />
            <span className="text-[11px] font-semibold text-amber-100/90 block uppercase tracking-wider">
              Operating Company
            </span>
          </div>
          <p
            className="text-xs sm:text-sm font-bold text-white mt-0.5 leading-snug break-words"
            title={company?.name || (isLoading ? 'Loading company...' : 'Company Not Configured')}
          >
            {company?.name || (isLoading ? 'Loading company...' : 'Company Not Configured')}
          </p>
        </div>
      </div>

      {/* Nav List */}
      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto" aria-label="Main Navigation">
        <div className="px-3 pb-1.5 text-[11px] font-bold text-amber-200/70 uppercase tracking-wider">
          Main Navigation
        </div>

        {navigationItems.map((item) => {
          if (item.roles && user && !item.roles.includes(user.role)) return null;

          return (
            <NavLink
              key={item.name}
              to={item.href}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-150 group min-h-[44px]',
                  isActive
                    ? 'bg-[#8B1A1A] text-white border border-[#B7791F]/50 shadow-sm font-semibold'
                    : 'text-stone-200/90 hover:bg-[#8B1A1A]/50 hover:text-white'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className={clsx(
                      'h-4.5 w-4.5 shrink-0 transition-colors stroke-[2]',
                      isActive ? 'text-[#D6A84F]' : 'text-stone-300/80 group-hover:text-white'
                    )}
                    aria-hidden="true"
                  />
                  <span>{item.name}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Product By MSR Solutions Footer & User Session */}
      <div className="border-t border-[#8B1A1A]/60 bg-[#520C0C]/60 p-3 space-y-2">
        <PWAInstallButton variant="full" />

        {user && (
          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[#8B1A1A]/50 border border-[#B7791F]/30 shadow-sm">
            <div className="h-8 w-8 rounded-lg bg-[#B7791F] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
              {user.fullName.slice(0, 2).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-bold text-white leading-tight truncate">{user.fullName}</p>
              <p className="text-[11px] text-[#D6A84F] font-semibold leading-tight">{formatRole(user.role)}</p>
            </div>
          </div>
        )}

        <div className="text-center pt-0.5">
          <p className="text-[11px] font-medium text-stone-300/70">
            Product by <span className="text-white font-bold">MSR Solutions</span>
          </p>
        </div>
      </div>
    </aside>
  );
};

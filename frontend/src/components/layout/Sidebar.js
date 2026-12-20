'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  DoorOpen,
  FileText,
  LayoutDashboard,
  Receipt,
  Users,
  X,
  Zap,
} from 'lucide-react';

const MENU_GROUPS = [
  {
    label: 'Quản lý chung',
    items: [
      { href: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
      { href: '/properties', label: 'Khu trọ', icon: Building2 },
      { href: '/rooms', label: 'Phòng trọ', icon: DoorOpen },
      { href: '/tenants', label: 'Người thuê', icon: Users },
    ],
  },
  {
    label: 'Hợp đồng & Thu phí',
    items: [
      { href: '/contracts', label: 'Hợp đồng', icon: FileText },
      { href: '/utilities', label: 'Điện nước', icon: Zap },
      { href: '/invoices', label: 'Hóa đơn', icon: Receipt },
    ],
  },
];

export default function Sidebar({ isOpen, onClose }) {
  const pathname = usePathname();

  const isActive = (href) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 font-bold text-slate-900"
            onClick={onClose}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <span className="text-lg tracking-tight">RoomFlow</span>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Đóng menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {MENU_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onClose}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                          active
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 ${
                            active ? 'text-indigo-600' : 'text-slate-400'
                          }`}
                        />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-400">
          RoomFlow Management v1.0
        </div>
      </aside>
    </>
  );
}

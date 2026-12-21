'use client';

import { useRouter } from 'next/navigation';
import { LogOut, Menu, UserCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export default function Navbar({ onOpenMenu }) {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const roleLabel = user?.role === 'TENANT' ? 'Người thuê' : 'Chủ trọ';

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        aria-label="Mở menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="hidden text-sm font-medium text-slate-500 lg:block">
        Hệ thống quản lý nhà trọ & căn hộ
      </div>

      <div className="ml-auto flex items-center gap-3">
        <div className="flex items-center gap-2.5 text-right">
          <div className="hidden sm:block">
            <p className="text-sm font-semibold leading-tight text-slate-900">
              {user?.fullName || 'Người dùng'}
            </p>
            <p className="text-xs text-slate-500">{roleLabel}</p>
          </div>
          <UserCircle className="h-8 w-8 text-slate-400" />
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-red-50 hover:border-red-200 hover:text-red-600"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Đăng xuất</span>
        </button>
      </div>
    </header>
  );
}

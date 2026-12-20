'use client';

import { Building2, DoorOpen, FileText, Receipt } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const STAT_CARDS = [
  { label: 'Khu trọ', value: '--', icon: Building2, color: 'bg-indigo-50 text-indigo-600' },
  { label: 'Phòng trọ', value: '--', icon: DoorOpen, color: 'bg-emerald-50 text-emerald-600' },
  { label: 'Hợp đồng hiệu lực', value: '--', icon: FileText, color: 'bg-amber-50 text-amber-600' },
  { label: 'Hóa đơn chưa thu', value: '--', icon: Receipt, color: 'bg-rose-50 text-rose-600' },
];

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Xin chào, {user?.fullName}!
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Tổng quan nhanh hệ thống RoomFlow (số liệu sẽ được ghép ở Nhịp 3).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAT_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className={`flex h-11 w-11 items-center justify-center rounded-lg ${card.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm text-slate-500">{card.label}</p>
                <p className="text-2xl font-bold text-slate-900">{card.value}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

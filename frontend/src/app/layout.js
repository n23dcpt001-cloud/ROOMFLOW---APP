import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';

const inter = Inter({ subsets: ['latin', 'vietnamese'] });

export const metadata = {
  title: 'RoomFlow - Quản lý nhà trọ & căn hộ',
  description: 'Hệ thống quản lý khu trọ, phòng, hợp đồng, điện nước và hóa đơn',
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body className={inter.className}>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}

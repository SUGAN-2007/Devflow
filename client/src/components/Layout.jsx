import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

export default function Layout() {
  return (
    <div className="flex min-h-screen bg-[#0D0D0F] text-[#e2e8f0]">
      <Sidebar />
      <main className="flex-1 ml-[236px] overflow-x-hidden">
        <div className="h-screen overflow-y-auto overflow-x-hidden">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

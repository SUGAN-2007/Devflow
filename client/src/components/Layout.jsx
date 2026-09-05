import { useState, createContext, useContext } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

export const LayoutContext = createContext({
  mobileMenuOpen: false,
  setMobileMenuOpen: () => {},
  toggleMobileMenu: () => {},
});

export const useLayout = () => useContext(LayoutContext);

export default function Layout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const toggleMobileMenu = () => setMobileMenuOpen((p) => !p);

  return (
    <LayoutContext.Provider value={{ mobileMenuOpen, setMobileMenuOpen, toggleMobileMenu }}>
      <div className="flex min-h-screen bg-[#000000] text-[#e2e8f0]">
        <Sidebar isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
        <main className="flex-1 ml-0 lg:ml-[236px] w-full min-w-0 overflow-x-hidden">
          <div className="h-screen overflow-y-auto overflow-x-hidden flex flex-col">
            <Outlet context={{ toggleMobileMenu }} />
          </div>
        </main>
      </div>
    </LayoutContext.Provider>
  );
}

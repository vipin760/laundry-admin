import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sidebar } from '../components/Sidebar';
import { Navbar } from '../components/Navbar';
import { motion } from 'framer-motion';
import { useResponsiveTables } from '../hooks/useResponsiveTables';

interface AdminLayoutProps {
  children: React.ReactNode;
  /** Spacing around the page content; pages may tighten the default. */
  contentPadding?: string;
  /** Stretch the content to the bottom of the window when it is shorter than the screen. */
  fillHeight?: boolean;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children, contentPadding = 'p-3 sm:p-5 lg:p-8', fillHeight = false }) => {
  // The sidebar is permanent on large screens and a slide-in drawer below that.
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const mainRef = useRef<HTMLElement>(null);
  useResponsiveTables(mainRef);

  useEffect(() => {
    if (!menuOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMenu(); };
    const onResize = () => { if (desktop.matches) closeMenu(); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onResize);
    };
  }, [menuOpen, closeMenu]);

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0C0C0C] flex transition-colors duration-300">
      <Sidebar open={menuOpen} onClose={closeMenu} />
      {menuOpen && (
        <div className="fixed inset-0 z-45 bg-slate-900/50 backdrop-blur-sm lg:hidden" onClick={closeMenu} aria-hidden="true" />
      )}
      <div className="flex-1 min-w-0 lg:ml-64 flex flex-col min-h-screen">
        <Navbar onMenuClick={() => setMenuOpen(true)} />
        <main ref={mainRef} className={`flex-1 min-w-0 ${fillHeight ? 'flex flex-col' : ''}`}>
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className={`${contentPadding} max-w-[1600px] mx-auto ${fillHeight ? 'w-full flex-1 flex flex-col' : ''}`}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
};

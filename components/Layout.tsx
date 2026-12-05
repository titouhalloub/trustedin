import React from 'react';

interface LayoutProps {
  children: React.ReactNode;
}

// The main menu is drawn once for every signed-in page by AppShell (pages/_app.tsx).
export const Layout = ({ children }: LayoutProps) => (
  <main>
    <div className="container mx-auto p-4 sm:p-6 lg:p-8">{children}</div>
  </main>
);

export default Layout;

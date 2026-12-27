import React from 'react';

// The main menu is drawn once for every signed-in page by AppShell (pages/_app.tsx).
export const Layout = ({ children }: { children: React.ReactNode }) => <main className="page">{children}</main>;

export default Layout;

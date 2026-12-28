'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { PageScope } from '../context/LanguageContext';
import Header from './Header';
import Footer from './Footer';
import EmailPopup from './EmailPopup';
import CtaSection from './CtaSection';
import DatasheetRequest from './DatasheetRequest';

// The header, footer and forms around every page. The admin has its own screen without them.
export default function SiteShell({ children }) {
  if (usePathname()?.startsWith('/admin')) return children;
  return (
    <>
      <Header />
      <main id="main">
        <PageScope>{children}</PageScope>
      </main>
      <CtaSection />
      <Footer />
      <EmailPopup />
      <DatasheetRequest />
    </>
  );
}

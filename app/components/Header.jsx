'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '../context/LanguageContext';
import { LANGUAGES } from '../i18n/languages';

export default function Header() {
  const { lang, setLang, t } = useLanguage();
  const [isScrolled, setIsScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [prodDropdownOpen, setProdDropdownOpen] = useState(false);
  // After a product is picked, keep the menu shut (hover and focus would otherwise hold it open)
  // until the pointer leaves the Products item.
  const [menuSuppressed, setMenuSuppressed] = useState(false);
  const pickFromMenu = () => {
    setProdDropdownOpen(false);
    setMenuSuppressed(true);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const pathname = usePathname();
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on page change
  useEffect(() => {
    setMenuOpen(false);
    setProdDropdownOpen(false);
  }, [pathname]);

  // Click outside dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setProdDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, []);

  return (
    <>
      <a className="skip" href="#main">{t("Skip to content")}</a>

      {/* Main Header */}
      <header className={`header ${isScrolled ? 'is-scrolled' : ''}`}>
        <div className="wrap">
          <Link className="brand" href="/" aria-label={t("Remevia home")}>
            <img src={t('/assets/img/logo.png')} alt="Remevia, powered by nature" width="429" height="310" />
          </Link>

          <nav className={`nav ${menuOpen ? 'is-open' : ''}`} id="site-nav" aria-label={t("Main")}>
            <Link href="/" aria-current={pathname === '/' ? 'page' : undefined}>
              {t("Home")}
            </Link>

            <div
              className={`has-menu ${prodDropdownOpen ? 'is-open' : ''} ${menuSuppressed ? 'is-suppressed' : ''}`}
              ref={dropdownRef}
              onMouseLeave={() => setMenuSuppressed(false)}
            >
              <div style={{ display: 'inline-flex', alignItems: 'center' }}>
                <Link 
                  href="/products" 
                  aria-current={pathname.startsWith('/products') ? 'page' : undefined}
                  onClick={pickFromMenu}
                >
                  {t("Products")}
                </Link>
                <button 
                  className="nav__drop-toggle" 
                  type="button" 
                  aria-expanded={prodDropdownOpen}
                  aria-label={t("Toggle products dropdown")}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setMenuSuppressed(false);
                    setProdDropdownOpen(!prodDropdownOpen);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '8px 6px 8px 0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: 'inherit'
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ width: '16px', height: '16px' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </button>
              </div>
              
              <div className="menu" id="menu-products">
                <Link href="/products/tltreat" onClick={pickFromMenu}>
                  <span className="menu__swatch" style={{ background: '#B5692A' }}></span>
                  <span><b>TL TREAT</b><small>{t("Natural AGP replacer")}</small></span>
                </Link>
                <Link href="/products/curtect-crd" onClick={pickFromMenu}>
                  <span className="menu__swatch" style={{ background: '#1B7EC0' }}></span>
                  <span><b>CURTECT-CRD</b><small>{t("Respiratory support & post-vaccination")}</small></span>
                </Link>
                <Link href="/products/eksit-crd" onClick={pickFromMenu}>
                  <span className="menu__swatch" style={{ background: '#7B2CBF' }}></span>
                  <span><b>EKSIT-CRD</b><small>{t("Anti-Mycoplasma CRD control")}</small></span>
                </Link>
                <Link href="/products/tlegg" onClick={pickFromMenu}>
                  <span className="menu__swatch" style={{ background: '#7DBE3F' }}></span>
                  <span><b>TL EGG</b><small>{t("Egg yolk colour enhancer")}</small></span>
                </Link>
                <Link href="/products/tlrepeal" onClick={pickFromMenu}>
                  <span className="menu__swatch" style={{ background: '#D7262E' }}></span>
                  <span><b>TL REPEAL</b><small>{t("Avian red mite solution")}</small></span>
                </Link>
                <Link href="/products/tl-healer" onClick={pickFromMenu}>
                  <span className="menu__swatch" style={{ background: '#EE8A1C' }}></span>
                  <span><b>TL HEALER</b><small>{t("Wounds & tick bites")}</small></span>
                </Link>
                <Link className="menu__all" href="/products" onClick={pickFromMenu}>{t("View all products and dosing guide")}</Link>
              </div>
            </div>

            <Link href="/science" aria-current={pathname === '/science' ? 'page' : undefined}>
              {t("Science")}
            </Link>
            <Link href="/calculator" aria-current={pathname === '/calculator' ? 'page' : undefined}>
              {t("Calculator")}
            </Link>
            <Link href="/about" aria-current={pathname === '/about' ? 'page' : undefined}>
              {t("About")}
            </Link>
            <Link href="/contact" aria-current={pathname === '/contact' ? 'page' : undefined}>
              {t("Contact")}
            </Link>
            <Link className="btn nav__cta" href="/contact?type=trial">
              {t("Request a free trial")}
            </Link>
          </nav>

          <div className="header__tools">
            <label className="lang">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9"/>
                <path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/>
              </svg>
              <span className="sr-only">{t("Language")}</span>
              <select value={lang} onChange={(e) => setLang(e.target.value)} title={LANGUAGES.find((l) => l.code === lang)?.label}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} lang={l.code}>{l.label}</option>
                ))}
              </select>
            </label>

            <Link className="btn btn--sm" href="/contact?type=trial">
              {t("Request a free trial")}
            </Link>

            <button 
              className="burger" 
              type="button" 
              aria-expanded={menuOpen}
              aria-controls="site-nav" 
              aria-label={t("Open menu")}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16"/>
              </svg>
            </button>
          </div>
        </div>
      </header>
    </>
  );
}

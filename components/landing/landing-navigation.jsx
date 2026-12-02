"use client";

import { useState } from "react";
import Link from "next/link";
import { HeartHandshake, Menu, X } from "lucide-react";

const navigationLinks = [
  { label: "Home", href: "#home" },
  { label: "Services", href: "#services" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "About", href: "#about" },
];

function CampusCareBrand() {
  return (
    <Link
      className="inline-flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      href="/"
      aria-label="CampusCare home"
    >
      <span className="grid size-10 place-items-center rounded-xl bg-primary text-white">
        <HeartHandshake aria-hidden="true" size={21} strokeWidth={1.8} />
      </span>
      <span className="text-base font-bold tracking-tight text-text">
        CampusCare
      </span>
    </Link>
  );
}

function NavigationLinks({ onNavigate, className = "" }) {
  return (
    <ul className={className}>
      {navigationLinks.map(({ label, href }) => (
        <li key={href}>
          <a
            className="rounded-lg px-3 py-2 text-sm font-medium text-muted-text transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
            href={href}
            onClick={onNavigate}
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function LandingNavigation() {
  const [isOpen, setIsOpen] = useState(false);

  function closeMenu() {
    setIsOpen(false);
  }

  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-5 px-5 sm:px-8">
        <CampusCareBrand />

        <nav aria-label="Main navigation" className="hidden items-center md:flex">
          <NavigationLinks className="flex items-center gap-1" />
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            className="inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-text transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
            href="/login"
          >
            Sign In
          </Link>
          <Link
            className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-card transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
            href="/register"
          >
            Get Started
          </Link>
        </div>

        <button
          aria-controls="mobile-navigation"
          aria-expanded={isOpen}
          aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
          className="grid size-12 place-items-center rounded-xl border border-border bg-white text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          onClick={() => setIsOpen((open) => !open)}
          type="button"
        >
          {isOpen ? (
            <X aria-hidden="true" size={21} />
          ) : (
            <Menu aria-hidden="true" size={21} />
          )}
        </button>
      </div>

      <nav
        aria-label="Mobile navigation"
        className={`border-t border-border bg-white px-5 py-4 sm:px-8 md:hidden ${
          isOpen ? "block" : "hidden"
        }`}
        id="mobile-navigation"
        onKeyDown={(event) => {
          if (event.key === "Escape") closeMenu();
        }}
      >
        <NavigationLinks
          className="flex flex-col gap-1"
          onNavigate={closeMenu}
        />
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
          <Link
            className="inline-flex h-12 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            href="/login"
            onClick={closeMenu}
          >
            Sign In
          </Link>
          <Link
            className="inline-flex h-12 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            href="/register"
            onClick={closeMenu}
          >
            Get Started
          </Link>
        </div>
      </nav>
    </header>
  );
}

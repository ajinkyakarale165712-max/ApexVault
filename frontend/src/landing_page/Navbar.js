import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import "../styles/Navbar.css";
import {
  DASHBOARD_URL,
  getStoredUser,
  hasAuthToken,
  redirectToDashboard,
} from "../utils/appUtils";

const NAV_LINKS = [
  { label: "Login / Signup", path: "/signup", matchPaths: ["/signup", "/login"] },
  { label: "About", path: "/about" },
  { label: "Products", path: "/product" },
  { label: "Pricing", path: "/pricing" },
  { label: "Support", path: "/support" },
];

function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const hasSession = Boolean(hasAuthToken() && getStoredUser());

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const handleLaunchDashboard = (e) => {
    e.preventDefault();
    if (hasAuthToken()) {
      redirectToDashboard();
    } else {
      navigate("/login");
    }
  };

  const ctaLabel = hasSession
    ? "Launch Trading Dashboard ↗"
    : "Trading Dashboard ↗";

  return (
    <nav className="av-navbar" aria-label="Primary navigation">
      <div className="av-navbar-inner">
        {/* Anchored Left: ApexVault Brand */}
        <Link
          className="av-navbar-brand"
          to="/"
          aria-label="ApexVault Home"
        >
          <span className="av-brand-icon">
            <i className="fa-solid fa-chart-line" aria-hidden="true" />
          </span>
          <span className="av-brand-wordmark">
            Apex<span className="av-brand-accent">Vault</span>
          </span>
        </Link>

        {/* Centered Between Brand & Dashboard CTA: Navigation Links */}
        <ul className="av-navbar-center">
          {NAV_LINKS.map((item) => {
            const isActive = item.matchPaths
              ? item.matchPaths.includes(location.pathname)
              : location.pathname === item.path;
            return (
              <li key={item.path}>
                <Link
                  className={`av-nav-link ${isActive ? "active" : ""}`}
                  to={item.path}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Anchored Far-Right: Mobile Toggle (only <768px) + Launch Dashboard CTA */}
        <div className="av-navbar-right">
          <button
            type="button"
            className="av-menu-toggle"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            <i
              className={`fa-solid ${mobileMenuOpen ? "fa-xmark" : "fa-bars"}`}
              aria-hidden="true"
            />
          </button>
          <a
            href={DASHBOARD_URL}
            onClick={handleLaunchDashboard}
            className="av-nav-cta"
          >
            {ctaLabel}
          </a>
        </div>
      </div>

      {/* Collapsible Links Drawer (Only on Narrow/Mobile <768px) */}
      <div className={`av-mobile-drawer ${mobileMenuOpen ? "open" : ""}`}>
        <ul className="av-mobile-links">
          {NAV_LINKS.map((item) => {
            const isActive = item.matchPaths
              ? item.matchPaths.includes(location.pathname)
              : location.pathname === item.path;
            return (
              <li key={item.path}>
                <Link
                  className={`av-nav-link ${isActive ? "active" : ""}`}
                  to={item.path}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

export default Navbar;

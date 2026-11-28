import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  AccountBalanceWalletOutlined,
  AppsOutlined,
  DashboardOutlined,
  DeleteOutlined,
  HomeOutlined,
  KeyboardArrowDown,
  KeyOutlined,
  Logout,
  ReceiptLongOutlined,
  ShowChart,
  VerifiedUserOutlined,
  WorkOutlined,
} from "@mui/icons-material";
import "../styles/Menu.css";
import {
  APP_EVENTS,
  FRONTEND_URL,
  getErrorMessage,
  getStoredUser,
  redirectToSignup,
  subscribeAppEvents,
} from "../utils/appUtils";

const NAV_ITEMS = [
  { label: "Dashboard", path: "/", Icon: DashboardOutlined },
  { label: "Orders", path: "/orders", Icon: ReceiptLongOutlined },
  { label: "Holdings", path: "/holdings", Icon: WorkOutlined },
  { label: "Positions", path: "/positions", Icon: ShowChart },
  { label: "Funds", path: "/funds", Icon: AccountBalanceWalletOutlined },
  { label: "Apps", path: "/apps", Icon: AppsOutlined },
];

const buildUserProfile = () => {
  const parsed = getStoredUser();
  const name = String(parsed?.name || "").trim() || "ApexVault User";
  const email = String(parsed?.email || "").trim() || "USERID • DEMO ACCOUNT";
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "AV";
  const shortId = name.split(/\s+/)[0].toUpperCase();

  return {
    displayName: name,
    displayEmail: email,
    initials,
    shortId,
  };
};

const Menu = () => {
  const [profile, setProfile] = useState(buildUserProfile);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const location = useLocation();
  const navigate = useNavigate();
  const dropdownRef = useRef(null);
  const profileTriggerRef = useRef(null);
  const menuItemsRef = useRef([]);
  const cancelDeleteBtnRef = useRef(null);

  const closeDeleteModal = useCallback(() => {
    if (isDeleting) return;
    setShowDeleteModal(false);
    setTimeout(() => profileTriggerRef.current?.focus(), 0);
  }, [isDeleting]);

  useEffect(() => {
    const syncProfile = () => setProfile(buildUserProfile());
    return subscribeAppEvents(["storage", APP_EVENTS.USER_UPDATED], syncProfile);
  }, []);

  useEffect(() => {
    setIsProfileDropdownOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!showDeleteModal) return undefined;
    const focusTimer = setTimeout(() => {
      cancelDeleteBtnRef.current?.focus();
    }, 30);
    return () => clearTimeout(focusTimer);
  }, [showDeleteModal]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsProfileDropdownOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (isProfileDropdownOpen) {
        setIsProfileDropdownOpen(false);
        profileTriggerRef.current?.focus();
      } else if (showDeleteModal) {
        closeDeleteModal();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isProfileDropdownOpen, showDeleteModal, closeDeleteModal]);

  const handleTriggerKeyDown = (event) => {
    if (event.key === "ArrowDown" && !isProfileDropdownOpen) {
      event.preventDefault();
      setIsProfileDropdownOpen(true);
      setTimeout(() => menuItemsRef.current[0]?.focus(), 0);
    }
  };

  const handleDropdownKeyDown = (event) => {
    if (!isProfileDropdownOpen) return;
    const buttons = menuItemsRef.current.filter(Boolean);
    if (!buttons.length) return;

    const currentIndex = buttons.indexOf(document.activeElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const nextIndex =
        currentIndex < 0 ? 0 : (currentIndex + 1) % buttons.length;
      buttons[nextIndex]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prevIndex =
        currentIndex <= 0 ? buttons.length - 1 : currentIndex - 1;
      buttons[prevIndex]?.focus();
    }
  };

  const handleNavigate = useCallback(
    (path) => {
      setIsProfileDropdownOpen(false);
      navigate(path);
    },
    [navigate]
  );

  const handleGoToHomepage = () => {
    setIsProfileDropdownOpen(false);
    window.location.assign(FRONTEND_URL || "/");
  };

  const handleLogout = () => {
    setIsProfileDropdownOpen(false);
    redirectToSignup({ isLogout: true });
  };

  const openDeleteConfirmation = () => {
    setIsProfileDropdownOpen(false);
    setDeleteError("");
    setShowDeleteModal(true);
  };

  const handleDeleteAccount = async () => {
    if (isDeleting) return;
    try {
      setIsDeleting(true);
      setDeleteError("");
      await axios.delete("/account");
      redirectToSignup();
    } catch (err) {
      setDeleteError(
        getErrorMessage(err, "Failed to delete account. Try again.")
      );
      setIsDeleting(false);
    }
  };

  const { displayName, displayEmail, initials, shortId } = profile;

  return (
    <>
      <nav className="menu-container" aria-label="Main navigation">
        <div className="menu-brand-group">
          <Link to="/" className="menu-logo-link" aria-label="ApexDesk Home">
            <span className="menu-logo-badge" aria-hidden="true">
              <ShowChart className="menu-logo-icon" />
            </span>
            <span className="menu-brand-text">
              Apex<span className="menu-brand-accent">Desk</span>
            </span>
          </Link>
        </div>

        <div className="menus">
          <ul className="menu-list">
            {NAV_ITEMS.map(({ label, path, Icon }) => {
              const isSelected = location.pathname === path;
              return (
                <li key={path}>
                  <Link
                    to={path}
                    className={`menu-link ${isSelected ? "active" : ""}`}
                    aria-current={isSelected ? "page" : undefined}
                  >
                    <Icon
                      className={`menu-nav-icon ${isSelected ? "selected" : ""}`}
                      aria-hidden="true"
                    />
                    <span className={isSelected ? "menu selected" : "menu"}>
                      {label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="menu-divider" />

          <div className="menu-right-actions">
            <button
              type="button"
              className="menu-home-pill"
              onClick={handleGoToHomepage}
              title="Go to ApexVault Website Homepage"
            >
              <HomeOutlined className="menu-home-icon" aria-hidden="true" />
              <span>Home</span>
            </button>

            <div
              className="profile-wrapper"
              ref={dropdownRef}
              onKeyDown={handleDropdownKeyDown}
            >
            <button
              ref={profileTriggerRef}
              type="button"
              className={`profile ${isProfileDropdownOpen ? "active" : ""}`}
              aria-haspopup="menu"
              aria-expanded={isProfileDropdownOpen}
              onClick={() => setIsProfileDropdownOpen((prev) => !prev)}
              onKeyDown={handleTriggerKeyDown}
            >
              <span className="avatar">
                {initials}
                <span className="avatar-online-dot" aria-hidden="true" />
              </span>
              <span className="username">{shortId}</span>
              <KeyboardArrowDown
                className={`profile-caret ${
                  isProfileDropdownOpen ? "open" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {isProfileDropdownOpen && (
              <div className="profile-dropdown" role="menu">
                <div className="profile-dropdown-header">
                  <div className="profile-dropdown-avatar">{initials}</div>
                  <div className="profile-dropdown-meta">
                    <p className="profile-dropdown-name">{displayName}</p>
                    <p className="profile-dropdown-id">{displayEmail}</p>
                    <div className="profile-dropdown-tags">
                      <span className="profile-dropdown-segment">
                        NSE • BSE • CNC
                      </span>
                      <span className="profile-dropdown-token">
                        <KeyOutlined className="profile-token-icon" />
                        Session Active
                      </span>
                    </div>
                  </div>
                </div>

                <ul className="profile-dropdown-list">
                  <li>
                    <button
                      ref={(el) => {
                        menuItemsRef.current[0] = el;
                      }}
                      type="button"
                      role="menuitem"
                      className="profile-dropdown-item"
                      onClick={() => handleNavigate("/")}
                    >
                      <span className="profile-item-left">
                        <VerifiedUserOutlined className="profile-item-icon" />
                        Account Status
                      </span>
                      <span className="profile-dropdown-badge">Active</span>
                    </button>
                  </li>
                  <li>
                    <button
                      ref={(el) => {
                        menuItemsRef.current[1] = el;
                      }}
                      type="button"
                      role="menuitem"
                      className="profile-dropdown-item"
                      onClick={() => handleNavigate("/funds")}
                    >
                      <span className="profile-item-left">
                        <AccountBalanceWalletOutlined className="profile-item-icon" />
                        Funds &amp; Margin
                      </span>
                    </button>
                  </li>
                  <li>
                    <button
                      ref={(el) => {
                        menuItemsRef.current[2] = el;
                      }}
                      type="button"
                      role="menuitem"
                      className="profile-dropdown-item"
                      onClick={() => handleNavigate("/orders")}
                    >
                      <span className="profile-item-left">
                        <ReceiptLongOutlined className="profile-item-icon" />
                        Order Book
                      </span>
                    </button>
                  </li>
                  <li>
                    <button
                      ref={(el) => {
                        menuItemsRef.current[3] = el;
                      }}
                      type="button"
                      role="menuitem"
                      className="profile-dropdown-item"
                      onClick={handleGoToHomepage}
                    >
                      <span className="profile-item-left">
                        <HomeOutlined className="profile-item-icon" />
                        ApexVault Homepage
                      </span>
                      <span className="profile-ext-arrow">↗</span>
                    </button>
                  </li>

                  <li
                    className="profile-dropdown-divider"
                    role="separator"
                    aria-hidden="true"
                  />

                  <li>
                    <button
                      ref={(el) => {
                        menuItemsRef.current[4] = el;
                      }}
                      type="button"
                      role="menuitem"
                      className="profile-dropdown-item logout"
                      onClick={handleLogout}
                    >
                      <span className="profile-item-left">
                        <Logout className="profile-item-icon" />
                        Logout
                      </span>
                    </button>
                  </li>
                  <li>
                    <button
                      ref={(el) => {
                        menuItemsRef.current[5] = el;
                      }}
                      type="button"
                      role="menuitem"
                      className="profile-dropdown-item danger"
                      onClick={openDeleteConfirmation}
                    >
                      <span className="profile-item-left">
                        <DeleteOutlined className="profile-item-icon" />
                        Delete Account
                      </span>
                    </button>
                  </li>
                </ul>
              </div>
            )}
            </div>
          </div>
        </div>
      </nav>

      {showDeleteModal &&
        createPortal(
          <div className="delete-modal-backdrop" onClick={closeDeleteModal}>
            <div
              className="delete-modal-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-account-title"
              onClick={(e) => e.stopPropagation()}
            >
              <h4 id="delete-account-title" className="delete-modal-title">
                Delete your ApexVault account?
              </h4>
              <p className="delete-modal-text">
                This will permanently remove <strong>{displayEmail}</strong>{" "}
                along with all your holdings, orders, positions, watchlist
                items, and funds balance. This action cannot be undone.
              </p>

              {deleteError && (
                <p className="delete-modal-error" role="alert">
                  {deleteError}
                </p>
              )}

              <div className="delete-modal-actions">
                <button
                  ref={cancelDeleteBtnRef}
                  type="button"
                  className="delete-modal-cancel"
                  disabled={isDeleting}
                  onClick={closeDeleteModal}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="delete-modal-confirm"
                  disabled={isDeleting}
                  onClick={handleDeleteAccount}
                >
                  {isDeleting ? "Deleting..." : "Yes, Delete Account"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default Menu;

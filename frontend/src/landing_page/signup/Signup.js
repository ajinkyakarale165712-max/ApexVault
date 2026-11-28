import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import "../../styles/Signup.css";
import {
  clearAuthSession,
  consumeLogoutNotice,
  getErrorMessage,
  redirectToDashboard,
} from "../../utils/appUtils";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Signup({ initialMode = "signup" }) {
  const [isLogin, setIsLogin] = useState(initialMode === "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const submittingRef = useRef(false);
  const abortRef = useRef(null);

  useEffect(() => {
    setIsLogin(initialMode === "login");
    setError("");
  }, [initialMode]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasLogoutFlag = consumeLogoutNotice() || params.get("logout") === "1";

    if (hasLogoutFlag) {
      clearAuthSession();
      setIsLogin(true);
      setNotice("You have been signed out.");

      if (params.get("logout") === "1") {
        params.delete("logout");
        const remaining = params.toString();
        const cleanUrl = `${window.location.pathname}${
          remaining ? `?${remaining}` : ""
        }${window.location.hash || ""}`;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }

    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const switchMode = (loginMode) => {
    if (loading) return;
    setIsLogin(loginMode);
    setPassword("");
    setError("");
    setNotice("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    setError("");
    setNotice("");

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();

    if (!trimmedEmail || !password || (!isLogin && !trimmedName)) {
      setError("Please fill in all required fields.");
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!isLogin && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    const endpoint = isLogin ? "/login" : "/signup";
    const payload = isLogin
      ? { email: trimmedEmail, password }
      : { name: trimmedName, email: trimmedEmail, password };

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      submittingRef.current = true;
      setLoading(true);

      const res = await axios.post(endpoint, payload, {
        signal: controller.signal,
      });

      const token = String(res.data?.token || "").trim();
      if (!token) {
        setError("Authentication succeeded, but no session token was returned.");
        submittingRef.current = false;
        setLoading(false);
        return;
      }

      redirectToDashboard(token, res.data?.user);
    } catch (err) {
      if (
        controller.signal.aborted ||
        axios.isCancel(err) ||
        err?.name === "CanceledError"
      ) {
        return;
      }
      setError(
        getErrorMessage(
          err,
          isLogin ? "Invalid email or password." : "Could not create account."
        )
      );
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <section className="signup-page">
      <div className="signup-wrapper">
        {/* Left Visual & Value Props */}
        <div className="signup-visual">
          <div className="d-flex align-items-center gap-2 mb-3">
            <span
              className="d-inline-flex align-items-center justify-content-center rounded-2"
              style={{
                width: "36px",
                height: "36px",
                backgroundColor: "#eff6ff",
                color: "#2563eb",
                fontSize: "1.1rem",
              }}
            >
              <i className="fa-solid fa-chart-line" aria-hidden="true" />
            </span>
            <span
              style={{
                fontSize: "1.45rem",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: "#0f172a",
              }}
            >
              Apex<span style={{ color: "#2563eb" }}>Vault</span>
            </span>
          </div>
          <h2 className="signup-tagline">
            Access your cloud-native equity trading workspace
          </h2>
          <p className="signup-subcopy">
            Sign in or create an account to launch ApexDesk—complete with
            demo &amp; live market feeds, holdings analytics, and margin
            tracking.
          </p>
          <ul className="signup-highlights">
            <li>
              <span className="signup-dot" />
              Isolated Demo Stocks + on-demand Live NSE API quotes
            </li>
            <li>
              <span className="signup-dot" />
              Real-time holdings, weighted average cost, and P&amp;L tracking
            </li>
            <li>
              <span className="signup-dot" />
              Fault-tolerant API fallback with containerized persistence
            </li>
          </ul>
        </div>

        {/* Right Form Card */}
        <div className="signup-card">
          {notice && (
            <p className="signup-notice" role="status">
              {notice}
            </p>
          )}

          <div className="signup-card-header">
            <h3 className="signup-card-title">
              {isLogin ? "Login to ApexDesk" : "Create your ApexVault account"}
            </h3>
            <p className="signup-card-subtitle">
              {isLogin
                ? "Sign in with your registered email and password"
                : "Set up your account to launch the trading dashboard"}
            </p>
          </div>

          <div
            className="signup-tabs"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isLogin}
              disabled={loading}
              className={`signup-tab ${!isLogin ? "active" : ""}`}
              onClick={() => switchMode(false)}
            >
              Sign Up
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isLogin}
              disabled={loading}
              className={`signup-tab ${isLogin ? "active" : ""}`}
              onClick={() => switchMode(true)}
            >
              Login
            </button>
          </div>

          <form className="signup-form" onSubmit={handleSubmit} noValidate>
            {!isLogin && (
              <div className="signup-field">
                <label className="signup-label" htmlFor="signup-name">
                  Full Name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  disabled={loading}
                  className="signup-input"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}

            <div className="signup-field">
              <label className="signup-label" htmlFor="signup-email">
                Email Address
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                disabled={loading}
                className="signup-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="signup-field">
              <label className="signup-label" htmlFor="signup-password">
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                disabled={loading}
                className="signup-input"
                placeholder={
                  isLogin ? "Enter your password" : "Min. 6 characters"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <p className="signup-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="signup-submit-btn"
            >
              {loading
                ? isLogin
                  ? "Logging in..."
                  : "Creating account..."
                : isLogin
                ? "Login to Dashboard"
                : "Continue"}
            </button>
          </form>

          <p className="signup-terms">
            By proceeding, you agree to the ApexVault platform terms &amp;
            privacy notice.
          </p>
        </div>
      </div>
    </section>
  );
}

export default Signup;

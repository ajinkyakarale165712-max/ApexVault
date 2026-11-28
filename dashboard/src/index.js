import React, { useState, useEffect, useCallback, useRef } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import "./index.css";
import Home from "./components/Home";
import {
  getErrorMessage,
  redirectToSignup,
  setStoredUser,
  setupAxios,
  subscribeAppEvents,
} from "./utils/appUtils";

setupAxios();

const readStoredToken = () => {
  try {
    return localStorage.getItem("token")?.trim() || "";
  } catch {
    return "";
  }
};

const writeStoredToken = (token) => {
  try {
    localStorage.setItem("token", token);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
};

const extractAndCleanUrlToken = () => {
  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get("token")?.trim() || "";
  if (!urlToken) return "";

  writeStoredToken(urlToken);
  params.delete("token");

  const remainingQuery = params.toString();
  const cleanUrl = `${window.location.pathname}${
    remainingQuery ? `?${remainingQuery}` : ""
  }${window.location.hash || ""}`;

  window.history.replaceState({}, document.title, cleanUrl);
  return urlToken;
};

const ProtectedDashboard = () => {
  const [status, setStatus] = useState("CHECKING");
  const [bootError, setBootError] = useState("");
  const abortRef = useRef(null);
  const bootTokenRef = useRef("");

  const verifySession = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const urlToken = extractAndCleanUrlToken();
    if (urlToken) {
      bootTokenRef.current = urlToken;
    }

    const token = urlToken || readStoredToken() || bootTokenRef.current;

    if (!token) {
      redirectToSignup();
      return;
    }

    setStatus("CHECKING");
    setBootError("");

    axios
      .get("/me", {
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.data?.user) {
          setStoredUser(res.data.user);
        }
        setStatus("AUTHENTICATED");
      })
      .catch((err) => {
        if (
          controller.signal.aborted ||
          axios.isCancel(err) ||
          err?.name === "CanceledError"
        ) {
          return;
        }

        const statusCode = err?.response?.status;
        if (statusCode === 401 || statusCode === 403) {
          redirectToSignup();
          return;
        }

        setBootError(
          getErrorMessage(
            err,
            "Unable to verify your session. Please check your connection and try again."
          )
        );
        setStatus("ERROR");
      });
  }, []);

  useEffect(() => {
    verifySession();

    const unsubStorage = subscribeAppEvents("storage", (event) => {
      if (event?.key === "token" && !event.newValue) {
        redirectToSignup();
      }
    });

    return () => {
      abortRef.current?.abort();
      unsubStorage();
    };
  }, [verifySession]);

  if (status === "CHECKING") {
    return (
      <div className="apex-boot-screen" role="status" aria-live="polite">
        <div className="apex-boot-spinner" aria-hidden="true" />
        <span className="apex-boot-label">Loading ApexDesk terminal...</span>
      </div>
    );
  }

  if (status === "ERROR") {
    return (
      <div className="apex-boot-screen" role="alert">
        <div className="apex-boot-card">
          <h3 className="apex-boot-title">Connection issue</h3>
          <p className="apex-boot-error">{bootError}</p>
          <div className="apex-boot-actions">
            <button
              type="button"
              className="apex-boot-btn primary"
              onClick={verifySession}
            >
              Retry
            </button>
            <button
              type="button"
              className="apex-boot-btn secondary"
              onClick={redirectToSignup}
            >
              Sign in again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <Home />;
};

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <BrowserRouter basename={process.env.PUBLIC_URL || "/"}>
      <Routes>
        <Route path="/*" element={<ProtectedDashboard />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);

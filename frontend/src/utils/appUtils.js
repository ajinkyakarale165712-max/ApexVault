import axios from "axios";

const stripTrailingSlash = (url) => String(url || "").trim().replace(/\/+$/, "");

export const API_URL = stripTrailingSlash(
  process.env.REACT_APP_API_URL || "http://localhost:3002"
);

const getDefaultDashboardUrl = () => {
  if (typeof window !== "undefined" && window.location.port === "3000") {
    return "http://localhost:3001";
  }
  return "http://localhost:3000";
};

export const DASHBOARD_URL = stripTrailingSlash(
  process.env.REACT_APP_DASHBOARD_URL !== undefined
    ? process.env.REACT_APP_DASHBOARD_URL
    : getDefaultDashboardUrl()
);

const readStoredToken = () => {
  try {
    return localStorage.getItem("token")?.trim() || "";
  } catch {
    return "";
  }
};

export const hasAuthToken = () => Boolean(readStoredToken());

export const getStoredUser = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem("user") || "null");
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

export const clearAuthSession = () => {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch {
    // Ignore storage access errors
  }
};

export const redirectToDashboard = (token, user) => {
  const cleanToken = String(token || "").trim();

  try {
    if (cleanToken) {
      localStorage.setItem("token", cleanToken);
    }
    if (user && typeof user === "object") {
      localStorage.setItem("user", JSON.stringify(user));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }

  const activeToken = cleanToken || readStoredToken();
  const isSameOriginDashboard = DASHBOARD_URL.startsWith("/");
  const target =
    !isSameOriginDashboard && activeToken
      ? `${DASHBOARD_URL}/?token=${encodeURIComponent(activeToken)}`
      : `${DASHBOARD_URL}/`;

  window.location.replace(target);
};

export const getErrorMessage = (
  err,
  fallback = "Something went wrong. Please try again."
) => {
  if (!err) return fallback;
  if (err.code === "ECONNABORTED") {
    return "Request timed out. Please check your connection and try again.";
  }
  if (!err.response) {
    return "Unable to reach server. Make sure the backend is running.";
  }

  const serverMsg = err.response?.data?.message || err.response?.data?.error;
  return typeof serverMsg === "string" && serverMsg.trim()
    ? serverMsg.trim()
    : fallback;
};

let axiosConfigured = false;
let pendingLogoutNotice = false;

export const consumeLogoutNotice = () => {
  if (!pendingLogoutNotice) return false;
  pendingLogoutNotice = false;
  return true;
};

export const setupAxios = () => {
  if (axiosConfigured) return;
  axiosConfigured = true;

  const params = new URLSearchParams(window.location.search);
  if (params.get("logout") === "1") {
    clearAuthSession();
    pendingLogoutNotice = true;
    params.delete("logout");
    const remainingQuery = params.toString();
    const cleanUrl = `${window.location.pathname}${
      remainingQuery ? `?${remainingQuery}` : ""
    }${window.location.hash || ""}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  axios.defaults.baseURL = API_URL;
  axios.defaults.timeout = 15000;
  axios.defaults.headers.common.Accept = "application/json";

  axios.interceptors.request.use(
    (config) => {
      const token = readStoredToken();
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (
        !axios.isCancel(error) &&
        error?.name !== "CanceledError" &&
        error?.response?.status === 401 &&
        readStoredToken()
      ) {
        clearAuthSession();
      }
      return Promise.reject(error);
    }
  );
};

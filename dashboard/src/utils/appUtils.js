import axios from "axios";

const stripTrailingSlash = (url) => String(url || "").trim().replace(/\/+$/, "");

export const API_URL = stripTrailingSlash(
  process.env.REACT_APP_API_URL || "http://localhost:3002"
);

const getDefaultFrontendUrl = () => {
  if (typeof window !== "undefined" && window.location.port === "3001") {
    return "http://localhost:3000";
  }
  return "http://localhost:3001";
};

export const FRONTEND_URL = stripTrailingSlash(
  process.env.REACT_APP_FRONTEND_URL !== undefined
    ? process.env.REACT_APP_FRONTEND_URL
    : getDefaultFrontendUrl()
);

export const APP_EVENTS = Object.freeze({
  ORDER_PLACED: "orderPlaced",
  FUNDS_UPDATED: "fundsUpdated",
  USER_UPDATED: "userUpdated",
  MARKET_SYNCED: "marketSynced",
});

export const emitAppEvent = (eventName) => {
  if (!eventName) return;
  window.dispatchEvent(new Event(eventName));
};

export const subscribeAppEvents = (eventNames, handler) => {
  const events = (Array.isArray(eventNames) ? eventNames : [eventNames]).filter(
    Boolean
  );
  events.forEach((evt) => window.addEventListener(evt, handler));
  return () => {
    events.forEach((evt) => window.removeEventListener(evt, handler));
  };
};

export const getStoredUser = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem("user") || "null");
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

export const setStoredUser = (user) => {
  if (!user || typeof user !== "object") return;
  try {
    localStorage.setItem("user", JSON.stringify(user));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
  emitAppEvent(APP_EVENTS.USER_UPDATED);
};

export const clearAuthSession = () => {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch {
    // Ignore storage access errors
  }
};

export const redirectToSignup = (() => {
  let isRedirecting = false;
  return ({ isLogout = false } = {}) => {
    if (isRedirecting) return;
    isRedirecting = true;
    clearAuthSession();
    const target = isLogout
      ? `${FRONTEND_URL}/login?logout=1`
      : `${FRONTEND_URL}/login`;
    window.location.replace(target);
  };
})();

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

export const round2 = (num) => {
  const parsed = Number(num);
  if (!Number.isFinite(parsed)) return 0;
  const rounded =
    Math.sign(parsed) * Math.round((Math.abs(parsed) + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
};

export const formatIndianNumber = (val) => {
  const safeVal = round2(val);
  return safeVal.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export const formatINR = (val) => {
  const safeVal = round2(val);
  const absFormatted = Math.abs(safeVal).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return safeVal < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
};

let axiosConfigured = false;

export const setupAxios = () => {
  if (axiosConfigured) return;
  axiosConfigured = true;

  axios.defaults.baseURL = API_URL;
  axios.defaults.timeout = 15000;
  axios.defaults.headers.common.Accept = "application/json";

  axios.interceptors.request.use(
    (config) => {
      let token = "";
      try {
        token = localStorage.getItem("token")?.trim() || "";
      } catch {
        token = "";
      }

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
        error?.response?.status === 401
      ) {
        redirectToSignup();
      }
      return Promise.reject(error);
    }
  );
};

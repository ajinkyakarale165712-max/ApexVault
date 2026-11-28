import React, { useState } from "react";
import { Link } from "react-router-dom";

const HELP_ARTICLES = [
  {
    title: "How do Demo Stocks and Live Market (API) sections work?",
    category: "Market Data",
    answer:
      "Demo Stocks load by default for new accounts and can be deleted or restored anytime. Live Market (API) stays idle until you click Fetch Live Data, keeping API calls and storage minimal.",
  },
  {
    title: "Why was my equity buy or sell order rejected?",
    category: "Orders & Margins",
    answer:
      "Orders are rejected if your available equity margin in Funds is below the required order value, or if you attempt to sell more shares than you currently hold.",
  },
  {
    title: "How do I add funds or withdraw balance in ApexDesk?",
    category: "Funds",
    answer:
      "Open the Funds tab inside ApexDesk, click Add funds or Withdraw, enter an amount (or use quick presets), and confirm.",
  },
  {
    title: "How do I sign in or create an ApexVault account?",
    category: "Account Access",
    answer:
      "Click Login / Signup in the top navigation bar—new accounts are provisioned immediately with isolated holdings, funds, and demo watchlist access.",
  },
];

function Hero() {
  const [query, setQuery] = useState("");
  const [selectedArticle, setSelectedArticle] = useState(null);

  const filteredArticles = query.trim()
    ? HELP_ARTICLES.filter(
        (item) =>
          item.title.toLowerCase().includes(query.toLowerCase()) ||
          item.category.toLowerCase().includes(query.toLowerCase()) ||
          item.answer.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  return (
    <section className="container-fluid" id="supportHero">
      <div className="p-5" id="supportWrapper">
        <h4>ApexVault Support Portal</h4>
        <Link to="/login" style={{ fontSize: "18px" }}>
          Account Login
        </Link>
      </div>
      <div className="row p-5 m-3">
        <div className="col-md-6 p-3">
          <h1 className="fs-3">
            Search for an answer or browse help topics to create a ticket
          </h1>
          <br />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedArticle(null);
            }}
            placeholder="Eg. how do I fetch live NSE quotes, why was my order rejected..."
          />

          {filteredArticles.length > 0 && (
            <div
              style={{
                background: "#ffffff",
                color: "#0f172a",
                borderRadius: "6px",
                marginTop: "8px",
                padding: "10px 14px",
                boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
              }}
            >
              {filteredArticles.map((article) => (
                <div
                  key={article.title}
                  onClick={() => setSelectedArticle(article)}
                  style={{
                    padding: "8px 0",
                    borderBottom: "1px solid #f0f0f0",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 500, fontSize: "0.92rem" }}>
                    {article.title}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#2563eb" }}>
                    {article.category}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedArticle && (
            <div
              style={{
                background: "#f8fbff",
                color: "#1e293b",
                borderLeft: "4px solid #2563eb",
                borderRadius: "6px",
                marginTop: "10px",
                padding: "12px 14px",
              }}
            >
              <strong>{selectedArticle.title}</strong>
              <p className="mb-0 mt-1" style={{ fontSize: "0.88rem" }}>
                {selectedArticle.answer}
              </p>
            </div>
          )}

          <div className="mt-3" style={{ lineHeight: "2" }}>
            <Link to="/signup">Create account</Link>
            &nbsp;&nbsp;&nbsp;&nbsp;
            <a href="#create-ticket">Raise a support ticket</a>
            &nbsp;&nbsp;&nbsp;&nbsp;
            <Link to="/pricing">Fee schedule</Link>
            <br />
            <Link to="/product">ApexDesk overview</Link>
          </div>
        </div>

        <div className="col-md-6 p-3">
          <h1 className="fs-3">Featured Topics</h1>
          <ol style={{ lineHeight: "2.4" }}>
            <li>
              <a href="#create-ticket" style={{ fontSize: "18px" }}>
                Using Demo Stocks vs. Live Market API Sync
              </a>
            </li>
            <li>
              <Link to="/pricing" style={{ fontSize: "18px" }}>
                Equity Delivery Margin &amp; Settlement Rules
              </Link>
            </li>
          </ol>
        </div>
      </div>
    </section>
  );
}

export default Hero;

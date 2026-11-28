import React, { useState, useRef } from "react";
import "../../styles/CreateTicket.css";

const TICKET_CATEGORIES = [
  {
    title: "Account Onboarding",
    icon: "fa-solid fa-circle-plus",
    topics: [
      "Creating an ApexVault Account",
      "Email & Password Login Issues",
      "Managing Session Access",
      "Deleting Account Data",
    ],
  },
  {
    title: "Your ApexVault Profile",
    icon: "fa-solid fa-user",
    topics: [
      "Login Credentials",
      "JWT Session Security",
      "Profile & Display Details",
      "Account Data Privacy",
    ],
  },
  {
    title: "ApexDesk & Trading",
    icon: "fa-solid fa-chart-column",
    topics: [
      "Placing Buy & Sell Orders",
      "Margin Validation & CNC Delivery",
      "Weighted Average & Realized P&L",
      "Watchlist Pinning & Analytics",
    ],
  },
  {
    title: "VaultMargin & Funds",
    icon: "fa-solid fa-credit-card",
    topics: [
      "Adding Equity Margin",
      "Withdrawing Available Balance",
      "Understanding Used vs. Available Margin",
      "Realized P&L Settlement",
    ],
  },
  {
    title: "Portfolio & Order Book",
    icon: "fa-solid fa-circle-notch",
    topics: [
      "Holdings & Valuation Charts",
      "Open Positions Overview",
      "Filtering & Clearing Order History",
      "Portfolio Sync After Orders",
    ],
  },
  {
    title: "Live Market API",
    icon: "fa-solid fa-bolt",
    topics: [
      "Fetching On-Demand NSE Quotes",
      "Deleting & Restoring Demo Stocks",
      "Fallback Behavior During API Outages",
      "Health Check & Latency Diagnostics",
    ],
  },
];

function CreateTicket() {
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const composerRef = useRef(null);

  const handleSelectTopic = (categoryTitle, topic) => {
    setSelectedCategory(categoryTitle);
    setSelectedTopic(topic);
    setSubmittedTicket(null);

    requestAnimationFrame(() => {
      composerRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
  };

  const handleCloseComposer = () => {
    setSelectedTopic(null);
    setSelectedCategory("");
    setSubmittedTicket(null);
    setTicketMessage("");
  };

  const handleSubmitTicket = (e) => {
    e.preventDefault();
    if (!ticketMessage.trim()) return;

    const ticketId = `APX-${Math.floor(100000 + Math.random() * 900000)}`;
    setSubmittedTicket({
      id: ticketId,
      category: selectedCategory,
      topic: selectedTopic,
    });
    setTicketMessage("");
  };

  return (
    <section className="ticket-section" id="create-ticket">
      <div className="container">
        <div className="ticket-section-header">
          <h2 className="ticket-section-title">
            To create a ticket, select a relevant topic
          </h2>
          <p className="ticket-section-subtitle">
            Choose a category below to raise a support request with the
            ApexVault desk.
          </p>
        </div>

        {selectedTopic && (
          <div className="ticket-composer" ref={composerRef}>
            <div className="ticket-composer-top">
              <div>
                <span className="ticket-composer-badge">
                  {selectedCategory}
                </span>
                <h3 className="ticket-composer-heading">{selectedTopic}</h3>
              </div>
              <button
                type="button"
                className="btn-close"
                aria-label="Close ticket form"
                onClick={handleCloseComposer}
              />
            </div>

            {submittedTicket ? (
              <div className="ticket-success-box">
                <span>
                  Ticket <strong>{submittedTicket.id}</strong> logged under{" "}
                  <strong>{submittedTicket.topic}</strong>. Our support team
                  will respond shortly.
                </span>
                <button
                  type="button"
                  className="ticket-cancel-btn"
                  onClick={() => setSubmittedTicket(null)}
                >
                  Write another
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitTicket}>
                <textarea
                  className="ticket-textarea"
                  rows="3"
                  placeholder="Describe your query, order ID, or issue in detail..."
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  required
                />
                <div className="ticket-composer-actions">
                  <button type="submit" className="ticket-submit-btn">
                    Submit Ticket
                  </button>
                  <button
                    type="button"
                    className="ticket-cancel-btn"
                    onClick={handleCloseComposer}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        <div className="row g-4">
          {TICKET_CATEGORIES.map((category) => (
            <div className="col-lg-4 col-md-6" key={category.title}>
              <div className="ticket-category-card">
                <h3 className="ticket-category-title">
                  <i
                    className={`${category.icon} ticket-category-icon`}
                    aria-hidden="true"
                  />
                  <span>{category.title}</span>
                </h3>
                <ul className="ticket-topic-list">
                  {category.topics.map((topic) => (
                    <li key={topic}>
                      <button
                        type="button"
                        className={`ticket-topic-btn ${
                          selectedTopic === topic ? "active" : ""
                        }`}
                        onClick={() => handleSelectTopic(category.title, topic)}
                      >
                        <span>{topic}</span>
                        <span className="ticket-topic-arrow" aria-hidden="true">
                          ›
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default CreateTicket;

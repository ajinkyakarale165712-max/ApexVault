import React from "react";

import Hero from "./Hero";
import LeftSection from "./LeftSection";
import RightSection from "./RightSection";
import Universe from "./Universe";

function ProductsPage() {
  return (
    <>
      <Hero />

      <LeftSection
        icon="fa-solid fa-desktop"
        badge="TRADING TERMINAL"
        productName="ApexDesk Terminal"
        productDescription="Our fast web trading workspace featuring isolated demo watchlists, on-demand live NSE quotes, quick Buy/Sell execution windows, and live margin validation."
        highlights={[
          "Instant Buy & Sell modal with weighted-average cost preview",
          "Separated Demo Stocks and Live Market (API) sections",
          "Interactive allocation doughnut and holdings bar charts",
        ]}
        primaryLabel="Launch via Login / Signup"
        primaryTo="/signup"
        secondaryLabel="View Pricing"
        secondaryTo="/pricing"
      />

      <RightSection
        icon="fa-solid fa-chart-pie"
        badge="PORTFOLIO ANALYTICS"
        productName="ApexAnalytics Engine"
        productDescription="Real-time visibility into your equity holdings, open positions, realized P&L, and capital allocation—automatically synchronized after every executed trade."
        highlights={[
          "Sortable holdings table with current value vs. investment charts",
          "Live P&L computation across positions and delivery holdings",
          "Complete timestamped order book with search and filters",
        ]}
        linkLabel="Create Account to Explore"
        linkTo="/signup"
      />

      <LeftSection
        icon="fa-solid fa-bolt"
        badge="RESILIENT DATA PIPELINE"
        productName="ApexFeed Live & Fallback"
        productDescription="On-demand NSE market quote synchronization with persistent MongoDB caching—built so your trading workspace stays usable even when external APIs rate-limit or time out."
        highlights={[
          "Zero background polling—syncs live NSE quotes strictly on demand",
          "Upserts compact quote documents to keep database storage tiny",
          "Clean fallback to cached quotes or restorable demo instruments",
        ]}
        primaryLabel="Learn About Our Architecture"
        primaryTo="/about"
        secondaryLabel="Contact Support"
        secondaryTo="/support"
      />

      <RightSection
        icon="fa-solid fa-wallet"
        badge="MARGIN & FUNDS"
        productName="VaultMargin Ledger"
        productDescription="Per-user serialized margin accounting that tracks opening balance, UPI deposits, withdrawals, used delivery margin, and available trading balance safely."
        highlights={[
          "Concurrency-locked deposits, withdrawals, and trade settlements",
          "Real-time margin utilization indicator and quick-fill presets",
          "Automatic realized P&L settlement on sell executions",
        ]}
        linkLabel="View Transparent Charges"
        linkTo="/pricing"
      />

      <Universe />
    </>
  );
}

export default ProductsPage;

"use client";

import { useEffect, useRef } from "react";

const widgetScript =
  "https://widgets.tradingview-widget.com/w/en/tv-single-ticker.js";

export default function OilTicker() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!document.querySelector(`script[src="${widgetScript}"]`)) {
      const script = document.createElement("script");
      script.type = "module";
      script.src = widgetScript;
      script.async = true;
      document.head.appendChild(script);
    }

    const tickers = [
      { symbol: "TVC:USOIL", label: "WTI" },
      { symbol: "TVC:UKOIL", label: "布蘭特" },
    ].map(({ symbol, label }) => {
      const ticker = document.createElement("tv-single-ticker");
      ticker.setAttribute("symbol", symbol);
      ticker.setAttribute("force-theme", "dark");
      ticker.setAttribute("transparent-background", "");
      ticker.setAttribute(
        "aria-label",
        `${label} 原油即時參考報價，美元每桶`,
      );
      const placeholder = document.createElement("span");
      placeholder.className = "oil-widget-loading";
      placeholder.textContent = `${label} —`;
      ticker.appendChild(placeholder);
      return ticker;
    });
    host.current?.replaceChildren(...tickers);

    return () => {
      tickers.forEach((ticker) => ticker.remove());
    };
  }, []);

  return (
    <section className="oil-ticker" aria-label="即時原油價格">
      <div className="oil-ticker-heading">
        <span>WTI · BRENT</span>
        <small>即時 · USD／桶</small>
      </div>
      <div ref={host} className="oil-widget-host">
        <span className="oil-widget-loading">WTI —</span>
        <span className="oil-widget-loading">布蘭特 —</span>
      </div>
    </section>
  );
}

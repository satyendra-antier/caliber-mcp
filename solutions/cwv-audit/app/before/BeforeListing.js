/**
 * Shipped listing. Client root so hydration evaluates simulatedHeavyImportCost.
 * Promo is not in the first HTML — injected after paint (CLS).
 * Hero is an unsized JPEG with no fetchpriority (LCP).
 * lazyHero=true is the failed experiment: loading="lazy" on the LCP image.
 */
"use client";

import { useEffect, useState } from "react";
import { simulatedHeavyImportCost } from "../../lib/simulated-heavy-import";
import { HERO_ALT, PRODUCTS, PROMO, formatInr } from "../../lib/products";

export default function BeforeListing({ lazyHero = false }) {
  const [promo, setPromo] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setPromo(PROMO), 200);
    return () => clearTimeout(t);
  }, []);

  return (
    <main>
      {promo ? <div className="promo">{promo}</div> : null}
      <h1>Kumaon Trail Co.</h1>
      {lazyHero ? (
        <img src="/hero-unopt.jpg" alt={HERO_ALT} loading="lazy" />
      ) : (
        <img src="/hero-unopt.jpg" alt={HERO_ALT} />
      )}
      <p data-heavy={simulatedHeavyImportCost}>Poles for the Kumaon high routes.</p>
      <section className="grid">
        {PRODUCTS.map((p) => (
          <article key={p.sku}>
            <img src="/pole.jpg" alt="" />
            <h2>{p.name}</h2>
            <p>{formatInr(p.pricePaise)}</p>
          </article>
        ))}
      </section>
      <style>{`
        @import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=auto");
        main { font-family: Inter, serif; }
        .promo { background: #f3ead8; padding: 12px 16px; }
      `}</style>
    </main>
  );
}

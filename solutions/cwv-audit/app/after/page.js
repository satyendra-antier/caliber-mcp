/**
 * After: Server Component listing. No simulatedHeavyImportCost on this graph.
 * LCP: next/image priority + sized hero-opt.jpg.
 * CLS: Promo in first HTML with min-height; card aspect-ratio; next/font optional.
 * TBT: Reviews are a separate client chunk via next/dynamic.
 */
import dynamic from "next/dynamic";
import { PRODUCTS } from "../../lib/products";
import Hero from "./Hero";
import ProductCard from "./ProductCard";
import Promo from "./Promo";

const Reviews = dynamic(() => import("./Reviews"), {
  loading: () => <p>Loading trail notes…</p>,
  ssr: false,
});

export default function AfterListing() {
  return (
    <main>
      <Promo />
      <h1>Kumaon Trail Co.</h1>
      <Hero />
      <p>Poles for the Kumaon high routes.</p>
      <section className="grid">
        {PRODUCTS.map((p) => (
          <ProductCard key={p.sku} product={p} />
        ))}
      </section>
      <Reviews />
    </main>
  );
}

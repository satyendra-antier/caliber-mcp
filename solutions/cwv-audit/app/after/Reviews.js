"use client";

export default function Reviews() {
  return (
    <section aria-label="Trail notes">
      <p>Reviews load after first paint via next/dynamic — not on the LCP path.</p>
    </section>
  );
}

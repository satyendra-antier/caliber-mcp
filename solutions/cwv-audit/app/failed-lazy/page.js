import BeforeListing from "../before/BeforeListing";

/** Same listing as /before, but the hero is loading="lazy" — the failed LCP experiment. */
export default function FailedLazyPage() {
  return <BeforeListing lazyHero />;
}

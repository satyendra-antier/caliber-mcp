# Follow-ups — type these, do not paste

## LCP / CLS / TBT
LCP is when the hero paints. Ours was a 447KB unsized JPEG, 4.6s on Slow 4G. CLS is unexpected movement — the lazy-hero trial hit 0.448 when that image finally decoded. TBT is lab long-tasks after FCP; the listing hydrated a 650ms loop (moment/lodash stand-in) and Lighthouse's 4× CPU made that ~2.5s. INP is the field metric; FID is gone.

## What we changed
Server Component listing. next/image priority on a sized 800×480 hero. Promo in the first HTML with min-height. next/font display optional only on /after. Reviews behind next/dynamic. SKUs in one module.

## What failed
loading=lazy on the LCP hero. Route /failed-lazy: perf 35 (was 54), CLS 0.448 (was 0.054), LCP still 4.6s. Next stopped preloading the hero. Lazy is for below-fold thumbs only.

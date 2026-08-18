import Image from "next/image";
import hero from "../../public/hero-opt.jpg";
import { HERO_ALT } from "../../lib/products";

export default function Hero() {
  return (
    <div className="hero-slot">
      <Image
        src={hero}
        alt={HERO_ALT}
        priority
        sizes="(max-width: 800px) 100vw, 800px"
      />
    </div>
  );
}

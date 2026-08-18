import Image from "next/image";
import pole from "../../public/pole.jpg";
import { formatInr } from "../../lib/products";

export default function ProductCard({ product }) {
  return (
    <article>
      <Image
        className="card-img"
        src={pole}
        alt=""
        width={400}
        height={400}
        sizes="180px"
      />
      <h2>{product.name}</h2>
      <p>{formatInr(product.pricePaise)}</p>
    </article>
  );
}

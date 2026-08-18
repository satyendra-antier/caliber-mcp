import { Inter } from "next/font/google";
import "./after.css";

const inter = Inter({
  subsets: ["latin"],
  display: "optional",
  adjustFontFallback: true,
});

export default function AfterLayout({ children }) {
  return <div className={inter.className}>{children}</div>;
}

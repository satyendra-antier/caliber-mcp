import "./globals.css";

export const metadata = {
  title: "Kumaon Trail Co. — trekking poles",
  description: "Product listing audited for LCP, CLS, and TBT on /before vs /after",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

import "./globals.css";

export const metadata = {
  title: "Page Summarizer",
  description: "Paste a link and get a short AI summary of the page.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

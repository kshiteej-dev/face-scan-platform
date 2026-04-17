import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Find Your Photos", description: "Upload a selfie to find your event photos." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

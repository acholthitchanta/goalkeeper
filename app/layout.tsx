import "./globals.css";
export const metadata = { title: "Vision planner", description: "A year of small steps." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

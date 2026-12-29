import type { ReactNode } from "react";

export default function Footer({action}: {action?: ReactNode}) {
  return <footer className="site-footer">
    <span>© {new Date().getFullYear()} Goalkeeper</span>
    {action}
  </footer>;
}

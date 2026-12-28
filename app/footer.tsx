import type { ReactNode } from "react";

export default function Footer({action}: {action?: ReactNode}) {
  return <footer className="site-footer">
    <span>Goalkeeper © {new Date().getFullYear()} Faye Cholthitchanta</span>
    {action}
  </footer>;
}

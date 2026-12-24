import Link from "next/link";
import type { ReactNode } from "react";

import { DemoProviders } from "@/components/demo/DemoProviders";

import "./demo.css";

/**
 * The demo renders the exact same app shell, sidebar and screens as the
 * authenticated MoneyPilot — only the data layer is local and fictional,
 * so visitors explore the real design without a login or database.
 */
export default function DemoLayout({ children }: { children: ReactNode }) {
  return (
    <DemoProviders>
      {children}
      <Link href="/" className="demo-exit-pill" title="Demo with fictional data — continue to the presentation screen">
        Live demo · Continue →
      </Link>
    </DemoProviders>
  );
}

import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "MoneyPilot — Live Demo",
  description:
    "Try MoneyPilot with fictional data. No account, no database: everything runs locally in your browser.",
};

export default function DemoLayout({ children }: { children: ReactNode }) {
  return children;
}

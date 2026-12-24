import type { Metadata } from "next";
import { Bebas_Neue, Inter, Poppins, Roboto_Mono } from "next/font/google";
import Script from "next/script";

import { LanguageProvider } from "@/components/LanguageProvider";
import { FinanceDataProvider } from "@/components/FinanceDataProvider";
import { CurrencyProvider } from "@/components/CurrencyProvider";
import { AccountProfileProvider } from "@/components/profile/AccountProfileProvider";
import { ThemeProvider, themeBootstrapScript } from "@/components/ThemeProvider";
import DesktopSidebar, { SidebarLayoutProvider } from "@/components/navigation/DesktopSidebar";
import { AppShellFrame } from "@/components/layout/AppShellFrame";
import { getOptionalCurrentAccount } from "@/lib/auth/profile";
import { settleProfileLoad } from "@/lib/auth/profile-contract";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["500"],
});

const bebasNeue = Bebas_Neue({
  variable: "--font-bebas-neue",
  subsets: ["latin"],
  weight: "400",
});

const robotoMono = Roboto_Mono({
  variable: "--font-roboto-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://moneypilot-beige.vercel.app"),
  title: "MoneyPilot — Understand your money, plan your goals",
  description:
    "Import your bank statement (CSV/PDF, read locally in your browser), see where your salary goes and plan trips, car and home goals. No bank login required.",
  openGraph: {
    title: "MoneyPilot",
    description:
      "Understand your money, plan your goals and make better financial decisions. Try the live demo — no account needed.",
    url: "/",
    siteName: "MoneyPilot",
    type: "website",
    images: [{ url: "/moneypilot/auth-login-bg.jpg", alt: "MoneyPilot" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "MoneyPilot",
    description:
      "Understand your money, plan your goals and make better financial decisions.",
    images: ["/moneypilot/auth-login-bg.jpg"],
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const accountLoad = await settleProfileLoad(getOptionalCurrentAccount);
  const initialAccount = accountLoad.status === "success" ? accountLoad.data : null;

  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${inter.variable} ${poppins.variable} ${bebasNeue.variable} ${robotoMono.variable} antialiased`}
    >
      <head>
        <Script id="moneypilot-theme-bootstrap" strategy="beforeInteractive">
          {themeBootstrapScript}
        </Script>
      </head>
      <body>
        <ThemeProvider>
          <LanguageProvider>
            <CurrencyProvider>
              <AccountProfileProvider initialAccount={initialAccount}>
                <FinanceDataProvider>
                  <SidebarLayoutProvider>
                    <AppShellFrame sidebar={<DesktopSidebar />}>
                      {children}
                    </AppShellFrame>
                  </SidebarLayoutProvider>
                </FinanceDataProvider>
              </AccountProfileProvider>
            </CurrencyProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

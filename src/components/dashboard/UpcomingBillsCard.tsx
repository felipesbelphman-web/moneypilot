import Image from "next/image";
import { useMemo } from "react";
import { useCurrency } from "@/components/CurrencyProvider";
import { useLanguage } from "@/components/LanguageProvider";
import type { Transaction } from "@/components/transactions/transaction-model";
import { translations } from "@/i18n/translations";
import { predictUpcomingBills } from "./upcoming-bills";

const estimatedCopy: Record<string, string> = {
  en: "Estimated from your recurring expenses",
  pt: "Estimado a partir das suas despesas recorrentes",
  es: "Estimado a partir de tus gastos recurrentes",
  de: "Geschätzt aus deinen wiederkehrenden Ausgaben",
  fr: "Estimé à partir de vos dépenses récurrentes",
  nl: "Geschat op basis van je terugkerende uitgaven",
  it: "Stimato dalle tue spese ricorrenti",
};

export function UpcomingBillsCard({ transactions = [] }: { transactions?: readonly Transaction[] }) {
  const { language } = useLanguage();
  const { formatMoney: money } = useCurrency();
  const t = translations[language].appDashboard;
  const bills = useMemo(() => predictUpcomingBills(transactions), [transactions]);
  const total = bills.reduce((sum, bill) => sum + bill.amount, 0);
  const locale = language === "pt" ? "pt-PT" : language === "es" ? "es-ES" : language === "de" ? "de-DE" : language === "fr" ? "fr-FR" : language === "nl" ? "nl-NL" : language === "it" ? "it-IT" : "en-IE";
  const formatDate = (iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

  return <article className="flex min-h-[212px] w-full min-w-0 flex-col overflow-hidden rounded-[19.307px] border border-[#28313B] bg-[rgba(8,11,15,0.20)] p-[14px] box-border">
    <div className="flex w-full shrink-0 items-center gap-[7px]">
      <Image src="/moneypilot/dashboard-upcoming-bills-icon.svg" alt="" width={18} height={18} className="size-[18px]" />
      <h2 className="truncate text-[14.2px] font-semibold text-[#F5F7FA]">{t.upcomingBills}</h2>
      {bills.length > 0 && <span className="numeric-value ml-auto text-[13px] font-semibold text-[#F5F7FA]">{money(total)}</span>}
    </div>
    {bills.length === 0 ? (
      <div className="flex min-h-0 w-full flex-1 flex-col items-stretch justify-center gap-[8px] px-[10px]">
        <div className="flex w-full flex-col gap-[8px]" aria-label={t.noScheduledBills}>
          <strong className="text-center text-[13px] text-[#F5F7FA]">{t.noScheduledBills}</strong>
          <p className="text-center text-[10px] leading-[14px] text-[#9CA6B2]">{t.scheduledBillsUnavailable}</p>
        </div>
      </div>
    ) : (
      <>
        <ul className="mt-[10px] flex min-h-0 flex-1 flex-col gap-[8px]">
          {bills.map((bill) => (
            <li key={`${bill.description}-${bill.dueDateISO}`} className="flex items-center gap-[8px] rounded-[10px] bg-white/[0.04] px-[10px] py-[7px]">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11.5px] font-medium text-[#F5F7FA]">{bill.description}</span>
                <span className="block text-[9.5px] text-[#9CA6B2]">{formatDate(bill.dueDateISO)}{bill.category ? ` · ${bill.category}` : ""}</span>
              </span>
              <span className="numeric-value text-[12px] font-semibold text-[#F5F7FA]">{money(bill.amount)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-[8px] text-[9px] leading-[12px] text-[#7C8794]">{estimatedCopy[language] ?? estimatedCopy.en}</p>
      </>
    )}
  </article>;
}

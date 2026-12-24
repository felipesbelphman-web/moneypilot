"use client";

import Image from 'next/image';
import { useState } from 'react';
import { Save } from 'lucide-react';
import { changePassword, exportUserData, updateProfileIdentity } from './actions';
import { usePathname } from 'next/navigation';
import { useFinanceData } from '@/components/FinanceDataProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { useTheme } from '@/components/ThemeProvider';
import { useAccountProfile } from '@/components/profile/AccountProfileProvider';
import { AccountAvatar } from '@/components/profile/AccountAvatar';
import { ProfileIdentityModal, type ProfileIdentitySaveInput } from '@/components/profile/ProfileIdentityModal';
import { getSettingsCopy } from '@/i18n/settings-copy';
import { languageLocales } from '@/i18n/config';
import { useSettingsPreferences } from '@/components/settings/useSettingsPreferences';
import { createLocalNotifications } from '@/components/settings/settings-presentation';
import { SettingsSummary } from '@/components/settings/SettingsSummary';
import { SettingsPreferences } from '@/components/settings/SettingsPreferences';
import { SettingsNotifications } from '@/components/settings/SettingsNotifications';
import { SettingsBackground } from '@/components/settings/SettingsBackground';
import { SettingsDangerZone, SettingsSecurity, SettingsSupport } from '@/components/settings/SettingsAccountSections';
import { SettingsDialog } from '@/components/settings/SettingsDialog';
import { planLegacyCategoryRepair } from '@/components/transactions/import-planning';
import { planBalanceReconciliation } from '@/lib/domain/balance-reconciliation';
import { parseCsvAmountText } from '@/lib/domain/financial-input-adapters';
import { useCurrency } from '@/components/CurrencyProvider';
import { areFinanceResourcesReady } from '@/lib/persistence/finance-resource-status';
import './settings.css';

export default function SettingsPage() {
  const { language } = useLanguage();
  const { theme, setTheme } = useTheme();
  const { account, setAccount } = useAccountProfile();
  const preferences = useSettingsPreferences();
  const copy = getSettingsCopy(language);
  const [notifications, setNotifications] = useState(createLocalNotifications);
  const [profileIdentityOpen, setProfileIdentityOpen] = useState(false);
  const pathname = usePathname();
  const finance = useFinanceData();
  const isDemo = pathname?.startsWith('/demo') ?? false;
  const [isExporting, setIsExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<'error' | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<'changed' | 'mismatch' | 'error' | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isRepairing, setIsRepairing] = useState(false);
  const [repairFeedback, setRepairFeedback] = useState<{ kind: 'done'; count: number } | { kind: 'error' } | null>(null);
  const repairCount = finance.resourceStatuses && areFinanceResourcesReady(finance.resourceStatuses, ['transactions', 'categories'])
    ? planLegacyCategoryRepair(finance.transactions, finance.categories).totalCount
    : 0;
  const { formatMoney } = useCurrency();
  const balanceReady = Boolean(finance.resourceStatuses && areFinanceResourcesReady(finance.resourceStatuses, ['transactions', 'accountBalanceSettings']));
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [statementBalanceText, setStatementBalanceText] = useState('');
  const [statementDate, setStatementDate] = useState('');
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileFeedback, setReconcileFeedback] = useState<'done' | 'error' | null>(null);
  const parsedStatementBalance = statementBalanceText.trim() ? parseCsvAmountText(statementBalanceText) : null;
  const reconcilePlan = (() => {
    if (!reconcileOpen || parsedStatementBalance === null || !statementDate) return null;
    try {
      return planBalanceReconciliation({ settings: finance.accountBalanceSettings, transactions: finance.transactions, statementBalance: parsedStatementBalance, statementDate });
    } catch { return null; }
  })();

  function openReconcile() {
    const latestTransactionDate = finance.transactions.reduce<string | null>((latest, item) => latest === null || item.dateISO > latest ? item.dateISO : latest, null);
    setStatementDate(latestTransactionDate ?? new Date().toISOString().slice(0, 10));
    setStatementBalanceText('');
    setReconcileFeedback(null);
    setReconcileOpen(true);
  }

  async function handleReconcile() {
    if (!reconcilePlan || isReconciling) return;
    setIsReconciling(true); setReconcileFeedback(null);
    try {
      await finance.saveAccountBalanceSettings(reconcilePlan.nextSettings);
      setReconcileOpen(false);
      setReconcileFeedback('done');
    } catch { setReconcileFeedback('error'); }
    finally { setIsReconciling(false); }
  }

  async function handleRepair() {
    if (isRepairing) return;
    setIsRepairing(true); setRepairFeedback(null);
    try {
      const result = await finance.repairLegacyTransactionCategories();
      setRepairFeedback({ kind: 'done', count: result.linkedCount });
    } catch { setRepairFeedback({ kind: 'error' }); }
    finally { setIsRepairing(false); }
  }

  async function handleExport() {
    setIsExporting(true); setExportFeedback(null);
    try {
      const json = isDemo
        ? JSON.stringify({ exportedAt: new Date().toISOString(), demo: true, transactions: finance.transactions, budgets: finance.budgets, goals: finance.goals, investments: finance.investments, categories: finance.categories }, null, 2)
        : await exportUserData();
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `moneypilot-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch { setExportFeedback('error'); }
    finally { setIsExporting(false); }
  }

  async function handleChangePassword() {
    if (password !== confirmPassword) { setPasswordFeedback('mismatch'); return; }
    setIsChangingPassword(true); setPasswordFeedback(null);
    try {
      const result = await changePassword({ password, confirmPassword });
      if (result.ok) { setPassword(''); setConfirmPassword(''); setPasswordOpen(false); setPasswordFeedback('changed'); }
      else setPasswordFeedback(result.error === 'mismatch' ? 'mismatch' : 'error');
    } catch { setPasswordFeedback('error'); }
    finally { setIsChangingPassword(false); }
  }
  const [information, setInformation] = useState<{ kind: 'delete' } | { kind: 'unavailable'; index: number } | null>(null);
  const notificationSummary = copy.notificationSummary.replace('{count}', new Intl.NumberFormat(languageLocales[language]).format(Object.values(notifications).filter(Boolean).length));

  async function saveProfileIdentity(input: ProfileIdentitySaveInput) {
    const formData = new FormData();
    formData.set('displayName', input.displayName);
    formData.set('avatarMode', input.avatarMode);
    formData.set('removePhoto', String(input.removePhoto));
    if (input.avatarFile) formData.set('avatarFile', input.avatarFile);
    const result = await updateProfileIdentity(formData);
    setAccount(account ? { ...account, avatarUrl: result.avatarUrl, profile: { ...account.profile, display_name: result.displayName, avatar_mode: result.avatarMode, avatar_path: result.avatarPath } } : null);
    setProfileIdentityOpen(false);
  }

  return <div data-settings-page>
    <div className="settings-brand"><Image src="/moneypilot/dashboard/day/logomark.svg" alt="" width={37} height={37} /><span>MoneyPilot</span></div>
    <header className="settings-header"><div><h1>{copy.title}</h1><p>{copy.description}</p></div><div className="settings-header-actions"><button type="button" className="settings-primary" disabled={!preferences.canSave} aria-busy={preferences.isSaving} onClick={preferences.saveChanges}><Save size={17} aria-hidden="true" />{preferences.isSaving ? copy.saving : copy.save}</button><button type="button" className="settings-avatar" aria-label={copy.profile} onClick={() => setProfileIdentityOpen(true)}><AccountAvatar size={48} /><Image className="settings-avatar-badge" src="/moneypilot/settings/profile/camera-badge.svg" alt="" width={20} height={20} /></button></div></header>
    <div className="settings-feedback" aria-live="polite">{preferences.hasChanges && <span className="settings-badge">{copy.pending}</span>}{preferences.feedback === 'saved' && <p role="status">{copy.savedPreferences}</p>}{preferences.feedback === 'error' && <p role="alert">{copy.saveError}</p>}</div>
    <SettingsSummary copy={copy} currency={preferences.selectedCurrency} language={language} selectedLanguage={preferences.selectedLanguage} theme={theme} notificationSummary={notificationSummary} />
    <div className="settings-columns">
      <div className="settings-column"><SettingsPreferences copy={copy} language={language} currency={preferences.selectedCurrency} selectedLanguage={preferences.selectedLanguage} theme={theme} currencyDisabled={preferences.currencyDisabled} financialDataExists={preferences.financialDataExists} isSaving={preferences.isSaving} onCurrencyChange={preferences.changeCurrency} onLanguageChange={preferences.changeLanguage} onThemeChange={setTheme} /><SettingsBackground copy={copy} /><SettingsDangerZone copy={copy} onOpen={() => setInformation({ kind: 'delete' })} /></div>
      <div className="settings-column"><SettingsNotifications copy={copy} values={notifications} onToggle={id => setNotifications(current => ({ ...current, [id]: !current[id] }))} /><SettingsSecurity copy={copy} isExporting={isExporting} onExport={() => void handleExport()} onChangePassword={() => isDemo ? setInformation({ kind: 'unavailable', index: 2 }) : setPasswordOpen(true)} repairCount={repairCount} isRepairing={isRepairing} onRepair={() => void handleRepair()} onReconcile={balanceReady ? openReconcile : undefined} /><SettingsSupport copy={copy} /></div>
    </div>
    {information && <SettingsDialog label={copy.comingSoon} onClose={() => setInformation(null)}><h2>{copy.comingSoon}</h2><p>{information.kind === 'delete' ? copy.deleteUnavailable : copy.unavailableDescription.replace('{feature}', copy.securityItems[information.index])}</p><button type="button" className="settings-primary" onClick={() => setInformation(null)}>{copy.close}</button></SettingsDialog>}
{exportFeedback === 'error' && <p role="alert">{copy.exportError}</p>}
    {repairFeedback?.kind === 'done' && <p role="status">{copy.repairDone.replace('{count}', String(repairFeedback.count))}</p>}
    {repairFeedback?.kind === 'error' && <p role="alert">{copy.repairError}</p>}
    {reconcileFeedback === 'done' && <p role="status">{copy.reconcileDone}</p>}
    {reconcileFeedback === 'error' && <p role="alert">{copy.reconcileError}</p>}
    {reconcileOpen && <SettingsDialog label={copy.reconcileTitle} onClose={() => setReconcileOpen(false)}><h2>{copy.reconcileTitle}</h2>
      <p>{copy.reconcileDescription}</p>
      <label>{copy.statementBalance}<input inputMode="decimal" autoComplete="off" value={statementBalanceText} onChange={event => setStatementBalanceText(event.target.value)} className="settings-password-input" placeholder="0,00" /></label>
      <label>{copy.statementDate}<input type="date" value={statementDate} onChange={event => setStatementDate(event.target.value)} className="settings-password-input" /></label>
      {reconcilePlan && <div aria-live="polite">
        <p>{copy.appBalanceAtDate}: <strong>{reconcilePlan.appBalanceAtStatementDate === null ? copy.balanceNotSet : formatMoney(reconcilePlan.appBalanceAtStatementDate)}</strong></p>
        {reconcilePlan.difference !== null && <p>{copy.balanceDifference}: <strong>{formatMoney(reconcilePlan.difference)}</strong></p>}
        {reconcilePlan.difference === 0
          ? <p role="status">{copy.reconcileAlready}</p>
          : reconcilePlan.resultingCurrentBalance !== null && <p>{copy.resultingBalance}: <strong>{formatMoney(reconcilePlan.resultingCurrentBalance)}</strong></p>}
      </div>}
      <div className="settings-dialog-actions"><button type="button" className="settings-secondary" onClick={() => setReconcileOpen(false)}>{copy.cancel}</button><button type="button" className="settings-primary" disabled={!reconcilePlan || reconcilePlan.difference === 0 || isReconciling} aria-busy={isReconciling} onClick={() => void handleReconcile()}>{isReconciling ? copy.reconciling : copy.reconcileApply}</button></div>
    </SettingsDialog>}
    {passwordFeedback === 'changed' && <p role="status">{copy.passwordChanged}</p>}
    {passwordOpen && <SettingsDialog label={copy.securityItems[2]} onClose={() => setPasswordOpen(false)}><h2>{copy.securityItems[2]}</h2>
      <label>{copy.newPassword}<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={event => setPassword(event.target.value)} className="settings-password-input" /></label>
      <label>{copy.confirmPassword}<input type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} className="settings-password-input" /></label>
      {passwordFeedback === 'mismatch' && <p role="alert">{copy.passwordMismatch}</p>}
      {passwordFeedback === 'error' && <p role="alert">{copy.passwordError}</p>}
      <div className="settings-dialog-actions"><button type="button" className="settings-secondary" onClick={() => setPasswordOpen(false)}>{copy.cancel}</button><button type="button" className="settings-primary" disabled={isChangingPassword || password.length < 8} aria-busy={isChangingPassword} onClick={() => void handleChangePassword()}>{copy.changeAction}</button></div>
    </SettingsDialog>}
    {profileIdentityOpen && <ProfileIdentityModal open displayName={account?.profile.display_name ?? ''} email={account?.email ?? ''} avatarMode={account?.profile.avatar_mode ?? 'initials'} avatarPath={account?.profile.avatar_path ?? null} avatarUrl={account?.avatarUrl ?? null} onClose={() => setProfileIdentityOpen(false)} onSave={saveProfileIdentity} />}
  </div>;
}

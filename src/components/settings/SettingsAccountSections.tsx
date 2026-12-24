import Link from 'next/link';
import { ArrowUpRight, Download, Headphones, Link2, LockKeyhole, Tags, TriangleAlert, Wallet } from 'lucide-react';
import type { SettingsCopy } from '@/i18n/settings-copy';

export function SettingsSecurity({ copy, isExporting, onExport, onChangePassword, repairCount = 0, isRepairing = false, onRepair, onReconcile }: { copy: SettingsCopy; isExporting: boolean; onExport: () => void; onChangePassword: () => void; repairCount?: number; isRepairing?: boolean; onRepair?: () => void; onReconcile?: () => void }) {
  const rows = [
    { label: copy.securityItems[0], Icon: Download, action: <button className="settings-secondary" type="button" disabled={isExporting} aria-busy={isExporting} onClick={onExport}>{isExporting ? copy.exporting : copy.exportAction}</button> },
    { label: copy.securityItems[2], Icon: LockKeyhole, action: <button className="settings-secondary" type="button" aria-haspopup="dialog" onClick={onChangePassword}>{copy.changeAction}</button> },
    ...(repairCount > 0 && onRepair ? [{ label: copy.repairCategories.replace('{count}', String(repairCount)), Icon: Link2, action: <button className="settings-secondary" type="button" disabled={isRepairing} aria-busy={isRepairing} onClick={onRepair}>{isRepairing ? copy.repairing : copy.repairAction}</button> }] : []),
    ...(onReconcile ? [{ label: copy.reconcileRow, Icon: Wallet, action: <button className="settings-secondary" type="button" aria-haspopup="dialog" onClick={onReconcile}>{copy.reconcileAction}</button> }] : []),
    { label: copy.securityItems[4], Icon: Tags, action: <Link className="settings-secondary" href="/categories">{copy.open}<ArrowUpRight size={14} aria-hidden="true" /></Link> },
  ];
  return <section className="settings-card" aria-labelledby="settings-security-title"><h2 id="settings-security-title">{copy.accountSecurity}</h2>{rows.map(({ label, Icon, action }) => (
    <div className="settings-security-row" key={label}><Icon size={18} aria-hidden="true" /><span>{label}</span>{action}</div>
  ))}</section>;
}
export function SettingsDangerZone({ copy, onOpen }: { copy: SettingsCopy; onOpen: () => void }) {
  return <section className="settings-card settings-danger" aria-labelledby="settings-danger-title"><h2 id="settings-danger-title"><TriangleAlert size={19} aria-hidden="true" />{copy.dangerZone}</h2><p>{copy.dangerDescription}</p><button type="button" className="settings-secondary" aria-haspopup="dialog" onClick={onOpen}>{copy.deleteAccount}</button></section>;
}
export function SettingsSupport({ copy }: { copy: SettingsCopy }) {
  return <section className="settings-card settings-support" aria-labelledby="settings-support-title"><h2 id="settings-support-title"><Headphones size={19} aria-hidden="true" />{copy.support}</h2><p>{copy.supportDescription}</p><Link className="settings-primary" href="/help">{copy.support}<ArrowUpRight size={16} aria-hidden="true" /></Link></section>;
}

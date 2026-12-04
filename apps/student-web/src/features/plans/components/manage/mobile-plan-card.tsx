import { canCancel, canExtend, canUpgrade, isFree, type ActivePlan, type HistoryRow } from '../../manage-data';
import type { PlanCardProps } from './plan-card';

const dim = 'disabled:cursor-not-allowed disabled:opacity-40';

const upgradeLabel = (plan: ActivePlan) => {
  if (isFree(plan)) return 'Upgrade';
  return plan.groupKey === 'class' ? 'Upgrade to academic year' : `Upgrade to ${plan.scopeLabel}`;
};

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function MobileInvoiceRow({
  row,
  subtitle,
  onDownload,
}: {
  row: HistoryRow;
  subtitle: string;
  onDownload: (row: HistoryRow) => void;
}) {
  return (
    <div className="bg-account-soft flex w-full items-center gap-[10px] rounded-[12px] p-[12px]">
      <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <p className="text-account-ink m-0 text-[13px] leading-normal font-semibold">
          {[row.invoiceNo, row.amount].filter(Boolean).join(' · ')}
          {row.note && <span className="text-neutral-550 ml-[6px] text-[11px] font-medium">{row.note}</span>}
        </p>
        <p className="text-neutral-550 m-0 text-[11px] leading-normal">{subtitle}</p>
      </div>
      {row.invoiceUrl ? (
        <button
          type="button"
          onClick={() => onDownload(row)}
          className="text-brand-700 shrink-0 text-[12px] font-semibold"
        >
          Download
        </button>
      ) : (
        <span className="text-account-placeholder shrink-0 text-[11px]">No invoice</span>
      )}
    </div>
  );
}

export function MobilePlanCard({
  plan,
  isCurrent,
  expanded,
  offline,
  refundNote,
  onToggleHistory,
  onExtend,
  onCancel,
  onUpgrade,
  onDownload,
}: PlanCardProps & { refundNote: string; onDownload: (row: HistoryRow) => void }) {
  const free = isFree(plan);
  const pill = 'min-w-0 flex-1 rounded-full py-[10px] text-[13px] font-semibold text-brand-700 transition-colors';

  return (
    <div className="bg-surface border-account-line flex w-full flex-col gap-[12px] rounded-[16px] border p-[16px]">
      <div className="flex items-center gap-[12px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <div className="flex flex-wrap items-center gap-[6px]">
            <p className="text-account-ink m-0 text-[15px] leading-normal font-semibold">{plan.name}</p>
            {isCurrent && (
              <span className="bg-account-gold-soft text-account-gold rounded-full px-[8px] py-[3px] text-[10px] font-semibold">
                Current
              </span>
            )}
            {free && (
              <span className="bg-account-ok-soft text-account-ok-text rounded-full px-[8px] py-[3px] text-[10px] font-semibold">
                Free
              </span>
            )}
          </div>
          <p className="text-neutral-550 m-0 text-[12px] leading-normal">{plan.chip}</p>
        </div>
        <span className="bg-success-50 text-account-ok-text shrink-0 rounded-full px-[8px] py-[3px] text-[10px] font-semibold">
          Active
        </span>
      </div>

      <div className="border-account-line flex gap-[24px] border-t pt-[12px]">
        <div className="flex flex-col gap-[2px]">
          <p className="text-neutral-550 m-0 text-[10px] leading-normal font-semibold">START</p>
          <p className="text-account-ink m-0 text-[13px] leading-normal font-semibold">{plan.startDate || '—'}</p>
        </div>
        <div className="flex flex-col gap-[2px]">
          <p className="text-neutral-550 m-0 text-[10px] leading-normal font-semibold">ENDS</p>
          <p className="text-account-ink m-0 text-[13px] leading-normal font-semibold">{plan.endDate || '—'}</p>
        </div>
      </div>

      {free ? (
        canUpgrade(plan) && (
          <button
            type="button"
            onClick={onUpgrade}
            disabled={offline}
            className={`text-on-brand bg-brand-700 hover:bg-account-hover w-full rounded-full py-[10px] text-[13px] font-semibold transition-colors ${dim}`}
          >
            Upgrade
          </button>
        )
      ) : (
        <div className="flex gap-[10px]">
          {canExtend(plan) && (
            <button
              type="button"
              onClick={onExtend}
              disabled={offline}
              className={`${pill} bg-brand-75 hover:bg-manage-chip-hover ${dim}`}
            >
              Extend plan
            </button>
          )}
          <button
            type="button"
            onClick={onToggleHistory}
            disabled={offline}
            aria-expanded={expanded}
            className={`${pill} border-account-outline hover:bg-account-soft border ${dim}`}
          >
            {expanded ? 'Hide invoices' : 'Invoices'}
          </button>
        </div>
      )}

      {!free && canUpgrade(plan) && (
        <button
          type="button"
          onClick={onUpgrade}
          disabled={offline}
          className={`text-on-brand bg-brand-700 hover:bg-account-hover w-full rounded-full px-[20px] py-[10px] text-[14px] font-semibold transition-colors ${dim}`}
        >
          {upgradeLabel(plan)}
        </button>
      )}

      {canCancel(plan) && (
        <div className="flex justify-center pt-[2px]">
          <button
            type="button"
            onClick={onCancel}
            disabled={offline}
            className={`text-danger-600 text-[13px] font-semibold ${dim}`}
          >
            Cancel plan
          </button>
        </div>
      )}

      {free && (
        <div className="bg-account-soft rounded-[14px] px-[16px] py-[14px]">
          <p className="text-neutral-550 m-0 text-[12px] leading-[1.5]">No invoices yet. {plan.name} is free.</p>
        </div>
      )}

      {!free && expanded && (
        <>
          {plan.history.length === 0 && (
            <p className="text-neutral-550 m-0 text-[12px] leading-normal">No invoices for this plan yet.</p>
          )}
          {plan.history.map((row) => (
            <MobileInvoiceRow key={row.key} row={row} subtitle={row.date} onDownload={onDownload} />
          ))}
          <p className="text-neutral-550 m-0 text-[11px] leading-normal">{refundNote}</p>
        </>
      )}

      {plan.hasPendingPlan && plan.pendingStartDate && (
        <div className="border-account-ok-line bg-success-50 rounded-[12px] border px-[14px] py-[10px]">
          <p className="text-account-ok-text m-0 text-[12px] leading-normal font-medium">
            ✓&nbsp; Plan will be renewed on {shortDate(plan.pendingStartDate)}.
          </p>
        </div>
      )}
    </div>
  );
}

export function MobileExpiredHistory({
  rows,
  onDownload,
}: {
  rows: HistoryRow[];
  onDownload: (row: HistoryRow) => void;
}) {
  return (
    <div className="bg-surface border-account-line flex w-full flex-col gap-[10px] rounded-[16px] border px-[17px] py-[16px]">
      <p className="text-account-ink m-0 text-[14px] leading-normal font-semibold">Billing history · expired plans</p>
      {rows.map((row) => (
        <MobileInvoiceRow key={row.key} row={row} subtitle={row.plan} onDownload={onDownload} />
      ))}
      <p className="text-neutral-550 m-0 text-[12px] leading-[1.5]">
        Plans that have ended stay here with their invoices. Buy again from View plans.
      </p>
    </div>
  );
}

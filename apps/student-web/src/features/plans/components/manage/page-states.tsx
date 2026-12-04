import { StateIcon } from './state-icon';

const Bar = ({ className }: { className: string }) => <div className={`bg-account-bone rounded-[6px] ${className}`} />;

function CardSkeleton() {
  return (
    <div className="bg-surface border-manage-card-line flex flex-col gap-[16px] rounded-[20px] border p-[24px] shadow-[0px_6px_18px_0px_rgba(36,29,82,0.05)] lg:flex-row lg:items-center lg:gap-[30px]">
      <div className="flex flex-col gap-[10px] lg:w-[290px]">
        <Bar className="h-[15px] w-[200px]" />
        <div className="flex gap-[6px]">
          <Bar className="h-[18px] w-[110px]" />
          <Bar className="h-[18px] w-[45px]" />
        </div>
      </div>
      <div className="flex w-[130px] flex-col gap-[10px]">
        <Bar className="h-[8px] w-[65px]" />
        <Bar className="h-[14px] w-[92px]" />
      </div>
      <div className="flex w-[264px] items-center gap-[12px]">
        <div className="flex flex-col gap-[10px]">
          <Bar className="h-[8px] w-[53px]" />
          <Bar className="h-[14px] w-[99px]" />
        </div>
        <Bar className="h-[36px] w-[90px] rounded-[11px]" />
      </div>
      <div className="flex w-[110px] flex-col gap-[10px]">
        <Bar className="h-[8px] w-[41px]" />
        <div className="bg-account-bone flex h-[28px] w-[58px] items-center rounded-full pl-[10px]">
          <span className="bg-manage-active size-[6px] rounded-full" />
        </div>
      </div>
      <span className="flex-1" />
      <Bar className="h-[10px] w-[86px]" />
      <Bar className="size-[40px] rounded-full" />
    </div>
  );
}

function MobileCardSkeleton() {
  return (
    <div className="bg-surface border-account-line flex flex-col gap-[12px] rounded-[16px] border p-[16px]">
      <div className="flex items-center gap-[12px]">
        <div className="flex flex-1 flex-col gap-[8px]">
          <Bar className="h-[14px] w-[170px]" />
          <Bar className="h-[9px] w-[110px]" />
        </div>
        <Bar className="h-[18px] w-[48px] rounded-full" />
      </div>
      <div className="border-account-line flex gap-[24px] border-t pt-[12px]">
        <div className="flex flex-col gap-[6px]">
          <Bar className="h-[7px] w-[32px]" />
          <Bar className="h-[11px] w-[70px]" />
        </div>
        <div className="flex flex-col gap-[6px]">
          <Bar className="h-[7px] w-[28px]" />
          <Bar className="h-[11px] w-[74px]" />
        </div>
      </div>
      <div className="flex gap-[10px]">
        <Bar className="h-[40px] flex-1 rounded-full" />
        <Bar className="h-[40px] flex-1 rounded-full" />
      </div>
      <div className="flex justify-center">
        <Bar className="h-[9px] w-[80px]" />
      </div>
    </div>
  );
}

export function PlansSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-[16px] lg:hidden" aria-busy="true" aria-label="Loading your plans">
        <div className="flex gap-[8px]">
          <Bar className="h-[32px] w-[95px] rounded-full" />
          <div className="border-account-outline h-[32px] w-[61px] rounded-full border" />
          <div className="border-account-outline h-[32px] w-[83px] rounded-full border" />
        </div>
        <Bar className="h-[8px] w-[92px]" />
        <MobileCardSkeleton />
        <MobileCardSkeleton />
      </div>
      <div className="hidden flex-col gap-[24px] lg:flex" aria-busy="true" aria-label="Loading your plans">
        <div className="flex items-center gap-[8px]">
          <Bar className="h-[30px] w-[95px] rounded-full" />
          <div className="border-account-outline flex h-[30px] w-[60px] items-center justify-center rounded-full border">
            <Bar className="h-[6px] w-[30px]" />
          </div>
          <div className="border-account-outline flex h-[30px] w-[80px] items-center justify-center rounded-full border">
            <Bar className="h-[6px] w-[50px]" />
          </div>
          <span className="flex-1" />
          <Bar className="h-[34px] w-[105px] rounded-full" />
        </div>
        <Bar className="h-[8px] w-[92px]" />
        <CardSkeleton />
        <div className="bg-surface border-manage-card-line flex flex-col gap-[20px] rounded-[20px] border p-[24px]">
          <Bar className="h-[14px] w-[257px]" />
          <div className="flex gap-[20%]">
            <Bar className="h-[8px] w-[45px]" />
            <Bar className="h-[8px] w-[27px]" />
            <Bar className="h-[8px] w-[29px]" />
          </div>
          <Bar className="h-[11px] w-full" />
          <Bar className="h-[9px] w-[417px] max-w-full" />
        </div>
        <CardSkeleton />
      </div>
    </>
  );
}

export function OfflineBanner({ savedAt, onRetry }: { savedAt: string | null; onRetry: () => void }) {
  return (
    <div
      role="status"
      className="border-account-offline-line bg-warning-50 flex items-center gap-[10px] border-b px-[16px] py-[14px] md:px-[40px] lg:px-[60px]"
    >
      <StateIcon name="offline" size={18} />
      <p className="text-account-offline-text m-0 min-w-0 flex-1 text-[13px] leading-[1.5] font-medium">
        You’re offline.{savedAt ? ` Showing plans as saved at ${savedAt}.` : ''} Extend, buy and cancel need internet.
      </p>
      <button type="button" onClick={onRetry} className="text-brand-700 shrink-0 text-[13px] font-semibold">
        Retry
      </button>
    </div>
  );
}

export function PlansErrorState({ onRetry, onSupport }: { onRetry: () => void; onSupport: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-[480px] flex-col items-center gap-[14px] py-[60px] text-center">
      <div className="bg-danger-50 flex size-[56px] items-center justify-center rounded-full">
        <StateIcon name="error" size={26} />
      </div>
      <p className="text-account-ink m-0 text-[20px] leading-[1.5] font-bold">We couldn’t load your plans</p>
      <p className="text-neutral-550 m-0 text-[14px] leading-[1.5]">
        This is on our side. Your plans and invoices are safe.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="text-on-brand bg-brand-700 hover:bg-account-hover flex items-center gap-[8px] rounded-full px-[26px] py-[13px] text-[14px] font-semibold transition-colors"
      >
        <StateIcon name="retry" size={16} />
        Try again
      </button>
      <button type="button" onClick={onSupport} className="text-brand-700 text-[13px] font-semibold hover:underline">
        Contact support
      </button>
    </div>
  );
}

export interface InvoiceToastState {
  kind: 'loading' | 'done' | 'error';
  invoiceNo: string | null;
}

export function InvoiceToast({
  toast,
  onOpen,
  onRetry,
}: {
  toast: InvoiceToastState;
  onOpen: () => void;
  onRetry: () => void;
}) {
  const label = toast.invoiceNo ? `invoice ${toast.invoiceNo}` : 'invoice';
  const icon = toast.kind === 'loading' ? 'loader-toast' : toast.kind === 'done' ? 'toast-ok' : 'toast-error';
  return (
    <div
      className="fixed bottom-[24px] left-1/2 z-[1200] w-[calc(100%-40px)] max-w-[400px] -translate-x-1/2 leading-normal lg:top-[88px] lg:bottom-auto lg:max-w-[468px]"
      role="status"
      aria-live="polite"
    >
      <div className="bg-account-ink flex items-center gap-[10px] rounded-[14px] py-[14px] pr-[18px] pl-[16px] shadow-[0px_16px_44px_0px_rgba(31,26,56,0.18)]">
        <StateIcon name={icon} size={18} className={toast.kind === 'loading' ? 'animate-spin' : ''} />
        <p className="text-on-brand m-0 min-w-0 flex-1 text-[13px] leading-[1.5] font-medium">
          {toast.kind === 'loading' && `Downloading ${label}…`}
          {toast.kind === 'done' && (
            <>
              <span className="lg:hidden">Invoice saved to Downloads</span>
              <span className="hidden lg:inline">{`${label.charAt(0).toUpperCase()}${label.slice(1)} downloaded`}</span>
            </>
          )}
          {toast.kind === 'error' && (
            <>
              <span className="lg:hidden">Couldn’t download. Check your connection.</span>
              <span className="hidden lg:inline">Couldn’t download the invoice. Check your connection.</span>
            </>
          )}
        </p>
        {toast.kind === 'done' && (
          <button
            type="button"
            onClick={onOpen}
            className="text-account-toast-action shrink-0 text-[13px] font-semibold"
          >
            Open
          </button>
        )}
        {toast.kind === 'error' && (
          <button
            type="button"
            onClick={onRetry}
            className="text-account-toast-action shrink-0 text-[13px] font-semibold"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

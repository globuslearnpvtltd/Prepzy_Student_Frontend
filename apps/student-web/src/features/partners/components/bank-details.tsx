'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Clock,
  DollarSign,
  EyeOff,
  Info,
  Lock,
  RefreshCw,
  Shield,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import type { BankDetails, KycStatus } from '../api';
import { longDate } from '../format';
import { useBankDetails, usePartnerProfile, useSaveBankDetails } from '../hooks';
import { bankDetailsSchema, type BankDetailsFormValues, type BankDetailsValues } from '../schemas';
import { errorText } from './chrome';
import { bankLabel } from './payouts';
import { PartnerLoadError, PartnerLoading, PartnerShell } from './shell';

const CONTACT_EMAIL = 'contact@prepzy.ai';

const TONES: Record<KycStatus, { icon: LucideIcon; box: string; text: string }> = {
  pending: { icon: Info, box: 'bg-brand-50 border-partner-border', text: 'text-brand-700' },
  submitted: { icon: Clock, box: 'bg-partner-amber-soft border-partner-amber-line', text: 'text-brand-950' },
  verified: { icon: CheckCircle2, box: 'bg-partner-ok-soft border-partner-ok-line', text: 'text-partner-ok' },
  rejected: { icon: TriangleAlert, box: 'bg-partner-red-soft border-partner-red-line', text: 'text-partner-red' },
};

/** The banner's title and line for each KYC state. */
function banner(status: KycStatus, details: BankDetails | null): { title: string; desc: string } {
  switch (status) {
    case 'submitted':
      return {
        title: `Under review${details?.updatedAt ? ` · submitted ${longDate(details.updatedAt)}` : ''}`,
        desc: 'We usually verify within 2 working days. Your earnings keep adding up, and you can request a payout once you are verified.',
      };
    case 'verified': {
      const bank = bankLabel(details);
      return {
        title: details?.verifiedAt ? `Verified on ${longDate(details.verifiedAt)}` : 'Verified',
        desc: bank ? `Payout requests are paid to ${bank}.` : 'Payouts are enabled.',
      };
    }
    case 'rejected':
      return {
        title: 'Resubmission needed',
        desc: "Something didn't check out. Please review your details and submit them again.",
      };
    default:
      return {
        title: 'Add your PAN and bank account',
        desc: 'You need verified PAN and bank details to request a payout. Your earnings keep adding up meanwhile.',
      };
  }
}

const inputClass =
  'w-full rounded-[12px] border border-partner-field-line bg-neutral-0 px-3.5 py-3 text-[14px] text-brand-950 outline-none transition-colors focus:border-brand-700 focus:shadow-focus-ring read-only:bg-partner-canvas read-only:text-partner-grey';

/** Each field in its own card, with its icon (as in the design). */
const FIELD_ICON: Record<string, LucideIcon> = {
  'partner-holder': Shield,
  'partner-pan': Lock,
  'partner-account': DollarSign,
  'partner-ifsc': Info,
};

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  const Icon = FIELD_ICON[id] ?? Info;
  return (
    <div className="border-partner-border bg-neutral-0 rounded-[16px] border p-4">
      <label htmlFor={id} className="text-brand-950 mb-2 flex items-center gap-2 text-[13px] font-semibold">
        <Icon size={14} className="text-partner-icon shrink-0" aria-hidden />
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-partner-grey mt-1 mb-0 text-[12px]">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-partner-red mt-1 mb-0 text-[12px]">
          {error}
        </p>
      )}
    </div>
  );
}

/** The saved details, masked, read-only (under review and verified). */
function SavedDetails({ details }: { details: BankDetails | null }) {
  const rows: Array<[string, string, string]> = [
    ['partner-holder', 'Full legal name', details?.accountHolderName ?? ''],
    ['partner-pan', 'PAN', details?.panMasked ?? ''],
    ['partner-account', 'Bank account number', details?.accountNumberMasked ?? ''],
    ['partner-ifsc', 'IFSC', details?.ifscCode ?? ''],
  ];
  return (
    <div className="flex flex-col gap-3">
      {rows.map(([id, label, value]) => (
        <Field key={id} id={id} label={label}>
          <input id={id} type="text" value={value || '—'} readOnly className={inputClass} />
        </Field>
      ))}
    </div>
  );
}

function BankForm({ details, onSaved }: { details: BankDetails | null; onSaved: () => void }) {
  const save = useSaveBankDetails();
  const [ownName, setOwnName] = useState(false);
  const [ownNameError, setOwnNameError] = useState('');
  const [success, setSuccess] = useState('');
  const form = useForm<BankDetailsFormValues, unknown, BankDetailsValues>({
    resolver: zodResolver(bankDetailsSchema),
    defaultValues: {
      accountHolderName: details?.accountHolderName ?? '',
      bankAccountNumber: '',
      ifscCode: details?.ifscCode ?? '',
      pan: '',
    },
  });
  const { errors } = form.formState;
  const pan = form.watch('pan');
  const accountNumber = form.watch('bankAccountNumber');

  // Saved details arrive after the first render on a cold load; fill the fields that can be shown.
  useEffect(() => {
    if (!details) return;
    if (!form.getValues('accountHolderName')) form.setValue('accountHolderName', details.accountHolderName);
    if (!form.getValues('ifscCode')) form.setValue('ifscCode', details.ifscCode);
  }, [details, form]);

  const submit = form.handleSubmit(async (values) => {
    setSuccess('');
    if (!ownName) {
      setOwnNameError('Please confirm the PAN and bank account are in your own name.');
      return;
    }
    try {
      await save.mutateAsync(values);
      form.reset({ ...form.getValues(), bankAccountNumber: '', pan: '' });
      setSuccess('Bank details saved and sent for review.');
      onSaved();
    } catch {
      // shown from save.error below
    }
  });

  const describedBy = (id: string, hasError: boolean) => (hasError ? `${id}-error` : undefined);
  const upper = (max: number) => ({
    onChange: (event: { target: { value: string } }) => {
      event.target.value = event.target.value.toUpperCase().slice(0, max);
    },
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <Field id="partner-holder" label="Full legal name" error={errors.accountHolderName?.message}>
          <input
            id="partner-holder"
            type="text"
            autoComplete="name"
            placeholder="As per your PAN and bank account"
            aria-invalid={!!errors.accountHolderName}
            aria-describedby={describedBy('partner-holder', !!errors.accountHolderName)}
            className={inputClass}
            {...form.register('accountHolderName')}
          />
        </Field>
        <Field
          id="partner-pan"
          label="PAN"
          error={errors.pan?.message}
          hint={details?.panMasked && !pan ? `On file: ${details.panMasked}. Enter a new PAN to change it.` : undefined}
        >
          <input
            id="partner-pan"
            type="text"
            autoComplete="off"
            maxLength={10}
            placeholder={details?.panMasked || 'ABCPV1234X'}
            aria-invalid={!!errors.pan}
            aria-describedby={describedBy('partner-pan', !!errors.pan)}
            className={`${inputClass} uppercase`}
            {...form.register('pan', upper(10))}
          />
        </Field>
        <Field
          id="partner-account"
          label="Bank account number"
          error={errors.bankAccountNumber?.message}
          hint={
            details?.accountNumberMasked && !accountNumber
              ? `On file: ${details.accountNumberMasked}. Enter a new number to change it.`
              : undefined
          }
        >
          <input
            id="partner-account"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder={details?.accountNumberMasked || 'Account number'}
            aria-invalid={!!errors.bankAccountNumber}
            aria-describedby={describedBy('partner-account', !!errors.bankAccountNumber)}
            className={inputClass}
            {...form.register('bankAccountNumber', {
              onChange: (event: { target: { value: string } }) => {
                event.target.value = event.target.value.replace(/\D/g, '').slice(0, 18);
              },
            })}
          />
        </Field>
        <Field id="partner-ifsc" label="IFSC" error={errors.ifscCode?.message}>
          <input
            id="partner-ifsc"
            type="text"
            autoComplete="off"
            maxLength={11}
            placeholder="HDFC0000123"
            aria-invalid={!!errors.ifscCode}
            aria-describedby={describedBy('partner-ifsc', !!errors.ifscCode)}
            className={`${inputClass} uppercase`}
            {...form.register('ifscCode', upper(11))}
          />
        </Field>
      </div>

      <div>
        <label className="text-brand-950 flex cursor-pointer items-start gap-2.5 text-[14px] leading-[20px]">
          <input
            type="checkbox"
            checked={ownName}
            onChange={(event) => {
              setOwnName(event.target.checked);
              setOwnNameError('');
            }}
            aria-invalid={!!ownNameError}
            aria-describedby={ownNameError ? 'partner-own-name-error' : undefined}
            className="accent-brand-700 mt-[2px] h-[18px] w-[18px] shrink-0"
          />
          <span>
            This PAN and bank account are in my own name. If I joined on behalf of my child, these are my details as the
            parent.
          </span>
        </label>
        {ownNameError && (
          <p id="partner-own-name-error" className="text-partner-red mt-1 mb-0 pl-7 text-[12px]">
            {ownNameError}
          </p>
        )}
      </div>

      {save.isError && (
        <p role="alert" className="text-partner-red m-0 text-[13px]">
          {errorText(save.error, 'Something went wrong. Please try again.')}
        </p>
      )}

      {success && <p className="text-partner-ok m-0 text-[13px]">{success}</p>}

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={form.formState.isSubmitting}
          className="bg-brand-700 text-neutral-0 hover:bg-partner-hover min-h-12 rounded-[12px] px-6 text-[14px] font-semibold transition-colors disabled:opacity-50"
        >
          {form.formState.isSubmitting ? 'Saving…' : 'Save details'}
        </button>
        <span className="text-partner-grey text-[13px]">We verify within 2 working days.</span>
      </div>
    </form>
  );
}

const PROTECTIONS: { icon: LucideIcon; text: string }[] = [
  { icon: Lock, text: 'Bank-grade AES-256 encryption at rest' },
  { icon: EyeOff, text: 'Only visible to you and the Prepzy finance team' },
  { icon: RefreshCw, text: 'Update anytime; re-verification only when it changes' },
];

/** KYC status, the PAN / bank form (or the saved details, masked) and how the data is protected. */
export function PartnerBankDetails() {
  const profile = usePartnerProfile();
  const bank = useBankDetails();
  const [editing, setEditing] = useState(false);

  if (profile.isPending || bank.isPending) return <PartnerLoading />;
  if (profile.isError || bank.isError) {
    return (
      <PartnerLoadError
        onRetry={() => {
          void profile.refetch();
          void bank.refetch();
        }}
      />
    );
  }

  const status = profile.data.kycStatus;
  const tone = TONES[status];
  const text = banner(status, bank.data);
  const StatusIcon = tone.icon;
  const showForm = status === 'pending' || status === 'rejected' || (status === 'verified' && editing);

  return (
    <PartnerShell profile={profile.data} active="kyc">
      <div className="flex flex-col gap-6">
        <h1 className="text-brand-950 m-0 text-[24px] leading-tight font-bold sm:text-[28px]">
          KYC &amp; bank details
        </h1>

        <section role="status" className={`flex items-start gap-3.5 rounded-[16px] border p-5 ${tone.box}`}>
          <StatusIcon size={22} className={`mt-0.5 shrink-0 ${tone.text}`} aria-hidden />
          <div>
            <div className={`text-[15px] font-bold ${tone.text}`}>{text.title}</div>
            <div className="text-partner-grey mt-0.5 text-[13px] leading-[19px]">{text.desc}</div>
          </div>
        </section>

        <div className="flex flex-wrap items-start gap-6">
          <div className="flex min-w-0 flex-[2_1_420px] flex-col gap-5">
            {showForm ? (
              <BankForm details={bank.data} onSaved={() => setEditing(false)} />
            ) : (
              <>
                <SavedDetails details={bank.data} />
                {status === 'submitted' ? (
                  <p className="text-partner-grey m-0 text-[13px]">
                    Need to fix something? Contact{' '}
                    <a href={`mailto:${CONTACT_EMAIL}`} className="text-brand-700 font-semibold">
                      {CONTACT_EMAIL}
                    </a>{' '}
                    while your details are under review.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="border-brand-700 text-brand-700 min-h-12 rounded-[12px] border px-5 text-[14px] font-semibold"
                    >
                      Change bank details
                    </button>
                    <span className="text-partner-grey text-[13px] leading-[19px]">
                      Changing verified details sends your account back for review. You cannot request payouts until it
                      is verified again.
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          <section
            aria-label="Your data is protected"
            className="border-partner-border bg-neutral-0 flex-[1_1_260px] rounded-[20px] border p-6"
          >
            <div className="mb-3.5 flex items-center gap-2">
              <span className="bg-partner-tile text-brand-700 grid h-8 w-8 place-items-center rounded-[8px]">
                <Shield size={15} aria-hidden />
              </span>
              <strong className="text-brand-950 text-[14px]">Your data is protected</strong>
            </div>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {PROTECTIONS.map(({ icon: Icon, text: line }) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Icon size={14} className="text-partner-icon mt-0.5 shrink-0" aria-hidden />
                  <span className="text-partner-body-soft text-[13px] leading-[18px]">{line}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </PartnerShell>
  );
}

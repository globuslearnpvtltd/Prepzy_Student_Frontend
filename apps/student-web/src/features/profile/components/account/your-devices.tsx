'use client';

import { cx } from '@prepzy/design-system';
import { Monitor, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { isApiError, userMessage } from '@/shared/lib/errors';
import { notify } from '@/shared/ui/toast';
import type { DeviceSession } from '../../api';
import { useDeviceSessions, useEndDeviceSession } from '../../hooks';
import { Bone, dangerButton, formatDay, Line, outlineButton, Sheet, sheetText, sheetTitle, StateIcon } from '../kit';
import { SettingsGroup, SettingsRow } from './settings-parts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Signed in 5 minutes ago" for the last week, then "Signed in on 3 Dec 2026". */
export function signedInLabel(createdAt: string | null, now = Date.now()): string {
  const time = createdAt ? new Date(createdAt).getTime() : NaN;
  if (Number.isNaN(time)) return 'Signed in';
  const ago = Math.max(now - time, 0);
  const count = (value: number, unit: string) => `${value} ${unit}${value === 1 ? '' : 's'} ago`;
  if (ago < MINUTE) return 'Signed in just now';
  if (ago < HOUR) return `Signed in ${count(Math.floor(ago / MINUTE), 'minute')}`;
  if (ago < DAY) return `Signed in ${count(Math.floor(ago / HOUR), 'hour')}`;
  if (ago < 7 * DAY) return `Signed in ${count(Math.floor(ago / DAY), 'day')}`;
  return `Signed in on ${formatDay(new Date(time))}`;
}

const PHONE = /android|iphone|ipad|ios|mobile/i;

function DeviceGlyph({ browser }: { browser: string }) {
  const Glyph = PHONE.test(browser) ? Smartphone : Monitor;
  return <Glyph aria-hidden className="text-brand size-[18px]" strokeWidth={1.75} />;
}

const pill = 'shrink-0 rounded-full px-[16px] py-[7px] text-[12px] font-semibold';

/**
 * "YOUR DEVICES" on My Account: every browser signed in to the account, newest first. The current one is tagged
 * "This device"; the others have Log out (confirmed first), which ends that device's session.
 */
export function YourDevices({ offline }: { offline: boolean }) {
  const sessions = useDeviceSessions();
  const endSession = useEndDeviceSession();
  const [confirming, setConfirming] = useState<DeviceSession | null>(null);

  const logOut = (device: DeviceSession) =>
    endSession.mutate(device.id, {
      onSuccess: () => {
        setConfirming(null);
        notify.success('Device logged out');
      },
      onError: (error) => {
        setConfirming(null);
        // Already gone (it logged out or expired meanwhile): the list reloads without it.
        if (isApiError(error) && error.code === 'SESSION_NOT_FOUND') notify.success('Device logged out');
        else notify.error(userMessage(error, 'We couldn’t log that device out. Please try again.'));
      },
    });

  const list = sessions.data ?? [];

  return (
    <SettingsGroup title="YOUR DEVICES">
      {sessions.isPending ? (
        <div className="flex items-center gap-[14px] py-[14px]" aria-label="Loading your devices">
          <Bone className="size-[36px] shrink-0 rounded-[10px]" />
          <div className="flex flex-1 flex-col gap-[2px]">
            <Line height={21}>
              <Bone className="h-[12px]" width={140} />
            </Line>
            <Line height={18}>
              <Bone className="h-[10px]" width={100} />
            </Line>
          </div>
        </div>
      ) : sessions.isError ? (
        <SettingsRow
          glyph={<StateIcon name="alert" size={18} />}
          title="We couldn’t load your devices"
          subtitle="Check your connection and try again."
          last
          action={
            <button
              type="button"
              onClick={() => sessions.refetch()}
              disabled={offline || sessions.isFetching}
              className={cx(
                pill,
                'border-account-outline bg-surface text-account-ink hover:bg-account-soft border transition-colors disabled:cursor-not-allowed disabled:opacity-40',
              )}
            >
              Retry
            </button>
          }
        />
      ) : (
        <ul aria-label="Signed-in devices">
          {list.map((device, index) => (
            <li key={device.id}>
              <SettingsRow
                glyph={<DeviceGlyph browser={device.browser} />}
                title={device.browser}
                subtitle={signedInLabel(device.createdAt)}
                last={index === list.length - 1}
                action={
                  device.current ? (
                    <span className="text-brand bg-brand-75 shrink-0 rounded-full px-[10px] py-[4px] text-[11px] font-semibold">
                      This device
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirming(device)}
                      disabled={offline}
                      aria-label={`Log out ${device.browser}`}
                      className={cx(
                        pill,
                        'border-account-outline bg-surface text-account-logout hover:bg-account-logout-soft border transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                      )}
                    >
                      Log out
                    </button>
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}

      {confirming && (
        <Sheet
          role="alertdialog"
          label="Log out this device?"
          onClose={() => !endSession.isPending && setConfirming(null)}
        >
          <p className={sheetTitle}>Log out this device?</p>
          <p className={sheetText}>It will need to log in again.</p>
          <div className="flex gap-[12px] lg:justify-end">
            <button
              type="button"
              onClick={() => setConfirming(null)}
              disabled={endSession.isPending}
              className={cx(outlineButton, 'flex-1 lg:w-auto lg:flex-none lg:px-[20px]')}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => logOut(confirming)}
              disabled={endSession.isPending}
              className={cx(dangerButton, 'flex-1 lg:w-auto lg:flex-none lg:px-[20px]')}
            >
              {endSession.isPending && <StateIcon name="loader-button" size={16} className="animate-spin" />}
              {endSession.isPending ? 'Logging out…' : 'Log out'}
            </button>
          </div>
        </Sheet>
      )}
    </SettingsGroup>
  );
}

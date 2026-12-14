import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { notify } from '@/shared/ui/toast';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { toDeviceSession } from '../../api';
import { signedInLabel, YourDevices } from './your-devices';

vi.mock('@/shared/ui/toast', () => ({ notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }));

const SESSIONS = `${API}/api/v4/student/account/sessions`;
const NOW = Date.now();
const ago = (ms: number) => new Date(NOW - ms).toISOString();

function listOf(sessions: { id: string; browser: string; created_at: string; current: boolean }[]) {
  return http.get(SESSIONS, () => HttpResponse.json({ success: true, message: 'Sessions fetched', data: { sessions } }));
}

const twoDevices = [
  { id: 'a1', browser: 'Chrome on macOS', created_at: ago(5 * 60_000), current: true },
  { id: 'b2', browser: 'Safari on iPhone', created_at: ago(3 * 86_400_000), current: false },
];

describe('signedInLabel', () => {
  it('is relative for the last week, then a date', () => {
    expect(signedInLabel(new Date(NOW - 10_000).toISOString(), NOW)).toBe('Signed in just now');
    expect(signedInLabel(new Date(NOW - 60_000).toISOString(), NOW)).toBe('Signed in 1 minute ago');
    expect(signedInLabel(new Date(NOW - 2 * 3_600_000).toISOString(), NOW)).toBe('Signed in 2 hours ago');
    expect(signedInLabel(new Date(NOW - 86_400_000).toISOString(), NOW)).toBe('Signed in 1 day ago');
    expect(signedInLabel('2026-01-03T10:00:00Z', Date.parse('2026-02-01T00:00:00Z'))).toBe('Signed in on 3 Jan 2026');
    expect(signedInLabel(null)).toBe('Signed in');
    expect(signedInLabel('nonsense')).toBe('Signed in');
  });
});

describe('toDeviceSession', () => {
  it('maps rows and drops ones without an id', () => {
    expect(toDeviceSession({ id: 7, browser: ' Edge on Windows ', created_at: '2026-12-01T00:00:00Z', current: true })).toEqual({
      id: '7',
      browser: 'Edge on Windows',
      createdAt: '2026-12-01T00:00:00Z',
      current: true,
    });
    expect(toDeviceSession({ id: 'x', browser: '', created_at: null })).toEqual({
      id: 'x',
      browser: 'Unknown browser',
      createdAt: null,
      current: false,
    });
    expect(toDeviceSession({ browser: 'Chrome' })).toBeNull();
    expect(toDeviceSession(null)).toBeNull();
  });
});

describe('YourDevices', () => {
  it('lists the devices, tags this one and has Log out only on the others', async () => {
    server.use(listOf(twoDevices));
    renderWithProviders(<YourDevices offline={false} />);
    const list = await screen.findByRole('list', { name: 'Signed-in devices' });
    const [mine, other] = within(list).getAllByRole('listitem');
    expect(mine).toHaveTextContent('Chrome on macOS');
    expect(mine).toHaveTextContent('Signed in 5 minutes ago');
    expect(within(mine!).getByText('This device')).toBeInTheDocument();
    expect(within(mine!).queryByRole('button')).not.toBeInTheDocument();
    expect(other).toHaveTextContent('Safari on iPhone');
    expect(other).toHaveTextContent('Signed in 3 days ago');
    expect(within(other!).getByRole('button', { name: 'Log out Safari on iPhone' })).toBeEnabled();
  });

  it('asks first, then logs the device out, reloads the list and confirms', async () => {
    let sessions = twoDevices;
    const deleted: string[] = [];
    server.use(
      http.get(SESSIONS, () => HttpResponse.json({ success: true, message: 'ok', data: { sessions } })),
      http.delete(`${SESSIONS}/:id`, ({ params }) => {
        deleted.push(String(params.id));
        sessions = sessions.filter((s) => s.id !== params.id);
        return HttpResponse.json({ success: true, message: 'Device logged out', data: null });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<YourDevices offline={false} />);
    await user.click(await screen.findByRole('button', { name: 'Log out Safari on iPhone' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Log out this device?' });
    expect(dialog).toHaveTextContent('It will need to log in again.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleted).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Log out Safari on iPhone' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Device logged out'));
    expect(deleted).toEqual(['b2']);
    await waitFor(() => expect(screen.queryByText('Safari on iPhone')).not.toBeInTheDocument());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('treats a device that is already gone (404 SESSION_NOT_FOUND) as logged out', async () => {
    server.use(
      listOf(twoDevices),
      http.delete(`${SESSIONS}/:id`, () =>
        HttpResponse.json({ success: false, message: 'Session not found', code: 'SESSION_NOT_FOUND', data: null }, { status: 404 }),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<YourDevices offline={false} />);
    await user.click(await screen.findByRole('button', { name: 'Log out Safari on iPhone' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Device logged out'));
  });

  it('shows other errors as an error toast', async () => {
    server.use(
      listOf(twoDevices),
      http.delete(`${SESSIONS}/:id`, () =>
        HttpResponse.json(
          { success: false, message: 'Use Log out to sign out of this device.', code: 'CURRENT_SESSION', data: null },
          { status: 400 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<YourDevices offline={false} />);
    await user.click(await screen.findByRole('button', { name: 'Log out Safari on iPhone' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Use Log out to sign out of this device.'));
  });

  it('disables Log out offline', async () => {
    server.use(listOf(twoDevices));
    renderWithProviders(<YourDevices offline />);
    expect(await screen.findByRole('button', { name: 'Log out Safari on iPhone' })).toBeDisabled();
  });

  it('shows an error row with Retry when the list fails', async () => {
    let calls = 0;
    server.use(
      http.get(SESSIONS, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ success: false, message: 'Down', code: 'INTERNAL', data: null }, { status: 500 })
          : HttpResponse.json({ success: true, message: 'ok', data: { sessions: twoDevices } });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<YourDevices offline={false} />);
    expect(screen.getByLabelText('Loading your devices')).toBeInTheDocument();
    expect(await screen.findByText('We couldn’t load your devices')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Safari on iPhone')).toBeInTheDocument();
  });
});

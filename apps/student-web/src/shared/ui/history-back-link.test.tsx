import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useGoBack } from '@/shared/hooks/use-history-back';
import { navigation } from '@/test/setup';
import { HistoryBackLink } from './history-back-link';

const nav = window as { navigation?: unknown };

function GoBackButton() {
  const goBack = useGoBack();
  return (
    <button type="button" onClick={() => goBack('/neet/dashboard')}>
      Back
    </button>
  );
}

describe('Back controls go to the previous page', () => {
  afterEach(() => {
    delete nav.navigation;
  });

  it('a Back link goes back in history when the tab has an earlier page of the app', async () => {
    nav.navigation = { canGoBack: true };
    render(<HistoryBackLink href="/neet/dashboard">Back</HistoryBackLink>);
    await userEvent.click(screen.getByRole('link', { name: 'Back' }));
    expect(navigation.back).toHaveBeenCalled();
  });

  it('a Back link follows its href when opened directly or with a modifier key', () => {
    render(<HistoryBackLink href="/neet/dashboard">Back</HistoryBackLink>);
    const link = screen.getByRole('link', { name: 'Back' });
    expect(link).toHaveAttribute('href', '/neet/dashboard');
    fireEvent.click(link);
    expect(navigation.back).not.toHaveBeenCalled();

    nav.navigation = { canGoBack: true };
    fireEvent.click(link, { metaKey: true });
    expect(navigation.back).not.toHaveBeenCalled();
  });

  it('a Back button goes back, else to its fallback page', async () => {
    nav.navigation = { canGoBack: true };
    const { unmount } = render(<GoBackButton />);
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(navigation.back).toHaveBeenCalled();
    expect(navigation.push).not.toHaveBeenCalled();
    unmount();

    delete nav.navigation;
    render(<GoBackButton />);
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(navigation.push).toHaveBeenCalledWith('/neet/dashboard');
  });
});

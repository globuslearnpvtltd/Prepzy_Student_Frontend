import { render } from '@testing-library/react';
import { act } from 'react';
import { renderHook } from '@testing-library/react';
import { useScrollToTopOn } from '@/shared/hooks/use-scroll-to-top';
import { ScrollToTop } from './scroll-to-top';

const path = vi.hoisted(() => ({ current: '/cbse/diagnostic' }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => path.current,
}));

describe('scroll to top', () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    path.current = '/cbse/diagnostic';
  });

  it('opens a new page at its top, but leaves the first load and Back / Forward alone', () => {
    const { rerender } = render(<ScrollToTop />);
    expect(scrollTo).not.toHaveBeenCalled();

    path.current = '/cbse/study-plan';
    rerender(<ScrollToTop />);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));

    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    path.current = '/cbse/diagnostic';
    rerender(<ScrollToTop />);
    expect(scrollTo).toHaveBeenCalledTimes(1);

    rerender(<ScrollToTop />);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('scrolls a step change inside a page to the top', () => {
    const { rerender } = renderHook(({ step }) => useScrollToTopOn(step), { initialProps: { step: 1 } });
    expect(scrollTo).not.toHaveBeenCalled();
    rerender({ step: 2 });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    rerender({ step: 2 });
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});

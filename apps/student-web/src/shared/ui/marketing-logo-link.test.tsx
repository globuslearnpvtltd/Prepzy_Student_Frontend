import { render, screen } from '@testing-library/react';
import { MarketingLogoLink } from './marketing-logo-link';

const marketing = vi.hoisted(() => ({ url: undefined as string | undefined }));
vi.mock('@/shared/config/env', async (importOriginal) => {
  const actual = await importOriginal<{ env: Record<string, unknown> }>();
  return {
    env: new Proxy(actual.env, {
      get: (target, key) => (key === 'marketingUrl' ? marketing.url : target[key as string]),
    }),
  };
});

describe('MarketingLogoLink', () => {
  afterEach(() => {
    marketing.url = undefined;
  });

  it('opens the marketing website when one is configured', () => {
    marketing.url = 'https://prepzy.ai';
    render(<MarketingLogoLink fallback="/parents/dashboard">Logo</MarketingLogoLink>);
    expect(screen.getByRole('link', { name: 'Prepzy website' })).toHaveAttribute('href', 'https://prepzy.ai');
  });

  it('links to the fallback without one, or is not a link without either', () => {
    const { rerender } = render(<MarketingLogoLink fallback="/parents/dashboard">Logo</MarketingLogoLink>);
    expect(screen.getByRole('link', { name: 'Prepzy home' })).toHaveAttribute('href', '/parents/dashboard');
    rerender(<MarketingLogoLink>Logo</MarketingLogoLink>);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Logo')).toBeInTheDocument();
  });
});

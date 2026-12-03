import { fireEvent, render } from '@testing-library/react';
import { BookImage, DEFAULT_BOOK_IMAGE } from './components/book-image';

const img = (container: HTMLElement) => container.querySelector('img')!;

describe('BookImage', () => {
  it('shows the default book image when the book has none', () => {
    const { container } = render(<BookImage src={null} className="size-full" />);
    expect(img(container)).toHaveAttribute('src', DEFAULT_BOOK_IMAGE);
    expect(DEFAULT_BOOK_IMAGE).toBe('/illustrations/subjects/bookImage.webp');
  });

  it("shows the book's cover, and the default one if the cover fails to load", () => {
    const { container, rerender } = render(<BookImage src="https://cdn.example/cover.png" />);
    expect(img(container)).toHaveAttribute('src', 'https://cdn.example/cover.png');
    fireEvent.error(img(container));
    expect(img(container)).toHaveAttribute('src', DEFAULT_BOOK_IMAGE);
    // Another cover is tried again.
    rerender(<BookImage src="https://cdn.example/other.png" />);
    expect(img(container)).toHaveAttribute('src', 'https://cdn.example/other.png');
  });
});

import { redirect } from 'next/navigation';
import { PREPZY_ADVANTAGE_SLUG } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';

/** Old "Reference books" placeholder: reference books are now Prepzy Advantage, so old links open its My Books. */
export default function ReferenceBooksPage() {
  redirect(routes.myBooks(PREPZY_ADVANTAGE_SLUG));
}

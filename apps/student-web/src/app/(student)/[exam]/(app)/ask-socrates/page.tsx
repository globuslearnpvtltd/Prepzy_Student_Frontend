import { redirect } from 'next/navigation';
import { routes } from '@/shared/config/routes';

/** Old Prepzy Advantage "Ask Socrates" page: Ask Socrates is now the doubt solver (as on CBSE), so old links open it. */
export default async function AskSocratesPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam } = await params;
  redirect(routes.doubtSolver(exam));
}

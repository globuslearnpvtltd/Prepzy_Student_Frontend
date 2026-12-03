'use client';

import { cx } from '@prepzy/design-system';
import { useExam } from '@/shared/hooks/use-exam';
import { AppHeader } from '@/shared/layout/app-header';
import { CompetitiveSidebar } from '@/shared/layout/competitive-navigation';

/**
 * Frame of the account pages, as in the previous app: the header only, full width on white, no sidebar or
 * bottom bar. Competitive exams keep the header's mobile menu drawer (no desktop rail).
 */
export function ProfileChrome({ children }: { children: React.ReactNode }) {
  const exam = useExam();
  return (
    <div className="bg-surface min-h-dvh">
      <AppHeader exam={exam} category={exam.category} />
      {exam.category === 'competitive' && <CompetitiveSidebar exam={exam} rail={false} />}
      {/* Prepzy Advantage: the same centred 1440px page width as its other pages (other exams stay full width). */}
      <main
        id="main"
        className={cx('bg-surface w-full min-w-0', exam.category === 'prepzy-advantage' && 'mx-auto max-w-[1440px]')}
      >
        {children}
      </main>
    </div>
  );
}

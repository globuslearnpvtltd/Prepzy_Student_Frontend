'use client';

import { useState } from 'react';
import { routes } from '@/shared/config/routes';
import { testTarget } from '../format';
import { useCrash } from '../hooks';
import { BeforeYouStart } from './before-you-start';
import { ItemFrame, PrevNextCards, type ItemProps } from './item-screen';
import { sessionBack } from './session-screen';
import { TestStartCard } from './test-start';

/**
 * Mock exam (chapter test) / full length mock / PYQ paper: the task page is "Before you start" (design 2026-12-03,
 * user 2026-12-03: shown straight away, inside the crash shell), with the attempts since joining in its "Your
 * attempts" drawer. A test with no paper yet keeps the plain start card's "ready very soon".
 */
export function TestIntro({ session, item }: ItemProps) {
  const { exam } = useCrash();
  const [attemptsOpen, setAttemptsOpen] = useState(false);
  const target = testTarget(item);
  const isTest = item.itemType === 'chapter_test';
  const kicker = isTest ? 'Mock exam' : item.itemType === 'mock_paper' ? 'Full length mock' : 'Previous year exam';
  // Older answers (no `attempts` list) still show the latest result.
  const attempts = item.attempts.length
    ? item.attempts
    : item.result
      ? [{ ...item.result, attemptNumber: 1, attemptDate: null }]
      : [];

  if (target) {
    return (
      <ItemFrame session={session} item={item} taskBar={false}>
        <BeforeYouStart
          session={session}
          item={item}
          kicker={kicker}
          target={target}
          playerHref={routes.testPlayer(exam.slug, target.type, target.id)}
          backHref={sessionBack(exam.slug, session).href}
          attempts={attempts}
          reviewHref={(attemptId) => routes.testResult(exam.slug, target.type, attemptId)}
          attemptsOpen={attemptsOpen}
          onAttemptsOpenChange={setAttemptsOpen}
        />
      </ItemFrame>
    );
  }
  return (
    <ItemFrame session={session} item={item}>
      <TestStartCard
        eyebrow={`${session.subject.name} · ${kicker}`}
        title={isTest && session.chapter ? session.chapter.name : item.title}
        line={item.subtitle}
        rules={[]}
        start={null}
        attempts={attempts}
        reviewHref={(attemptId) => routes.testResult(exam.slug, 'quiz', attemptId)}
        attemptsOpen={attemptsOpen}
        onAttemptsOpenChange={setAttemptsOpen}
        empty={<p className="text-crash-muted m-0">This {isTest ? 'test' : 'paper'} will be ready very soon.</p>}
      />
      <PrevNextCards session={session} item={item} />
    </ItemFrame>
  );
}

import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { BASE, CRASH_EXAM, item, LEARN_ITEMS, ok, PROGRAM, rawSession, rawToday } from '@/test/crash-course';
import { API, server } from '@/test/server';
import { crashApi, isNotEnrolled, isNotReady, toItem, toQuestionSet, toSessionDetail, toToday } from './api';
import {
  aboutTime,
  dateRange,
  dayAndDate,
  duration,
  itemAction,
  longDate,
  mondayIndex,
  sessionDetail,
  subjectsToday,
  testTarget,
  videoNumber,
} from './format';
import { HttpResponse } from 'msw';

describe('crash course mapping', () => {
  it('maps today', () => {
    const today = toToday(rawToday());
    expect(today.plan).toMatchObject({
      dayNumber: 20,
      totalDays: 65,
      brand: 'Final Over 2027',
      phases: { chaptersEndDay: 52, papersStartDay: 53 },
    });
    expect(today.todaySessions).toHaveLength(3);
    expect(today.todaySessions[1]).toMatchObject({
      subject: { name: 'Science', short: 'Sc' },
      step: 'learn',
      chapter: { planChapterId: 44, marks: 7 },
      nextItemId: 903,
    });
    expect(today.catchUp).toMatchObject({ count: 8, joinedDay: 10, pickedBeforeJoin: 6, missedSinceJoin: 2 });
    expect(today.streak.week[6]).toEqual({ date: '2026-12-20', weekday: 'S', done: false, isToday: true });
    expect(today.subscription).toEqual({ tier: 'basic', topperPrice: 999, accessEndDate: '2027-04-30' });
    expect(today.tomorrow?.sessions[1]?.title).toBe('बालगोबिन भगत');
  });

  it('falls back safely on odd values', () => {
    const raw = item({
      item_type: 'something',
      state: 'weird',
      content: null,
      result: { marks_obtained: '31', total_marks: 40, attempt_id: 5 },
    });
    expect(toItem(raw)).toMatchObject({
      itemType: 'chapter_notes',
      state: 'upcoming',
      content: { lectureId: null },
      result: { marksObtained: 31 },
    });
    expect(toToday({}).todaySessions).toEqual([]);
    expect(toToday({}).tomorrow).toBeNull();
  });

  it('maps a session with its Today bar', () => {
    const session = toSessionDetail(rawSession());
    expect(session.items.map((i) => i.itemId)).toEqual([901, 902, 903, 904, 905]);
    expect(session.todayBar).toEqual({
      index: 2,
      total: 3,
      prev: { sessionId: 201, subjectName: 'Maths' },
      next: { sessionId: 203, subjectName: 'Social Science' },
    });
    expect(toSessionDetail(rawSession({ today_bar: null })).todayBar).toBeNull();
  });

  it('maps a question set', () => {
    const set = toQuestionSet({
      item: item({ item_type: 'ncert_questions' }),
      timed_minutes: null,
      questions: [
        {
          question_id: 1,
          number: 1,
          question_type: 'short',
          is_mcq: false,
          text: '<p>Q</p>',
          options: [],
          mark: 'got_it',
          solution: { sample_answer: 'A' },
        },
      ],
      counts: { total: 24, got_it: 22, not_yet: 2, right: 0, wrong: 0 },
    });
    expect(set.questions[0]).toMatchObject({ mark: 'got_it', solution: { sampleAnswer: 'A', correctOptionId: null } });
    expect(set.counts).toEqual({ total: 24, gotIt: 22, notYet: 2, right: 0, wrong: 0 });
  });
});

describe('crash course calls', () => {
  it('reads programs and enrols', async () => {
    let enrolled: unknown = null;
    server.use(
      http.get(`${API}/api/v4/crash-course/crash-course/9/programs`, () =>
        ok({ programs: [{ class_id: 31, class_name: 'Class 10 Crash Course', enrolled: true }] }),
      ),
      http.post(`${BASE}/enrol`, async ({ request }) => {
        enrolled = await request.json();
        return ok({ enrollment: { duration_months: 2, plan_id: 1, joined_on: '2026-12-20', joined_day: 20 } });
      }),
    );
    expect(await crashApi.programs(CRASH_EXAM)).toEqual([
      { classId: 31, className: 'Class 10 Crash Course', enrolled: true },
    ]);
    expect(await crashApi.enrol(CRASH_EXAM, PROGRAM, 2)).toMatchObject({ joinedDay: 20 });
    expect(enrolled).toEqual({ duration_months: 2 });
    // Without a duration the backend picks the plan on sale today.
    await crashApi.enrol(CRASH_EXAM, PROGRAM);
    expect(enrolled).toEqual({});
  });

  it('posts progress and answers', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(`${BASE}/items/903/progress`, async ({ request }) => {
        bodies.push(await request.json());
        return ok({
          item: item({ item_id: 903 }),
          session_done: false,
          day_done: false,
          next: { item_id: 904 },
          next_session: null,
        });
      }),
      http.put(`${BASE}/items/931/questions/5`, async ({ request }) => {
        bodies.push(await request.json());
        return ok({
          mark: 'wrong',
          solution: { correct_option_id: 2 },
          counts: { total: 3, wrong: 1 },
          item: item(),
          session_done: true,
          day_done: false,
          next_session: rawSession(),
        });
      }),
      http.put(`${BASE}/items/903/quick-check`, async ({ request }) => {
        bodies.push(await request.json());
        return ok({ correct: true, correct_option_id: 2, explanation: 'Ethene has a double bond.' });
      }),
    );
    expect(await crashApi.progress(CRASH_EXAM, PROGRAM, 903, 'completed')).toMatchObject({
      next: { itemId: 904 },
      sessionDone: false,
      nextSession: null,
    });
    const answer = await crashApi.answer(CRASH_EXAM, PROGRAM, 931, 5, { selectedOptionId: 3 });
    expect(answer).toMatchObject({
      mark: 'wrong',
      sessionDone: true,
      solution: { correctOptionId: 2 },
      nextSession: { sessionId: 202 },
    });
    await crashApi.answer(CRASH_EXAM, PROGRAM, 931, 5, { mark: 'not_yet' });
    expect(await crashApi.answerQuickCheck(CRASH_EXAM, PROGRAM, 903, 1, 2)).toEqual({
      correct: true,
      correctOptionId: 2,
      explanation: 'Ethene has a double bond.',
    });
    expect(bodies).toEqual([
      { status: 'completed' },
      { selected_option_id: 3 },
      { mark: 'not_yet' },
      { question_id: 1, selected_option_id: 2 },
    ]);
  });

  it('reads the lists', async () => {
    server.use(
      http.get(`${BASE}/catch-up`, () =>
        ok({
          count: 1,
          joined_day: 1,
          picked_before_join: 0,
          missed_since_join: 1,
          groups: [{ day_number: 3, plan_date: '2026-12-03', sessions: [rawSession()] }],
        }),
      ),
      http.get(`${BASE}/chapter-tests`, () =>
        ok({
          taken: 0,
          tests: [
            {
              ...item({ item_type: 'chapter_test' }),
              chapter_name: 'AP',
              subject: { name: 'Maths' },
              day_number: 4,
              open_until_day: 61,
            },
          ],
        }),
      ),
      http.get(`${BASE}/papers`, () =>
        ok({
          papers_start_day: 53,
          papers: [{ ...rawSession(), items: [item({ item_type: 'mock_paper', content: { mock_set_id: 8 } })] }],
        }),
      ),
      http.get(`${BASE}/left-out`, () =>
        ok({
          marks_in_plan: 330,
          total_marks: 400,
          chapters: [{ subject: { name: 'Maths' }, name: 'Probability', chapter_number: 14, marks: 3 }],
        }),
      ),
      http.get(`${BASE}/days/22`, () =>
        ok({
          day_number: 22,
          plan_date: '2026-12-22',
          day_type: 'chapter',
          state: 'upcoming',
          locked: true,
          opens_in_days: 2,
          minutes: 65,
          sessions: [rawSession()],
        }),
      ),
      http.get(`${BASE}/items/903/quick-check`, () => ok({ question: null })),
    );
    expect((await crashApi.catchUp(CRASH_EXAM, PROGRAM)).groups[0]?.sessions[0]).not.toHaveProperty('items');
    expect((await crashApi.chapterTests(CRASH_EXAM, PROGRAM)).tests[0]).toMatchObject({
      chapterName: 'AP',
      openUntilDay: 61,
      itemType: 'chapter_test',
    });
    expect((await crashApi.leftOut(CRASH_EXAM, PROGRAM)).chapters[0]).toMatchObject({ name: 'Probability', marks: 3 });
    expect(await crashApi.day(CRASH_EXAM, PROGRAM, 22)).toMatchObject({ locked: true, opensInDays: 2, minutes: 65 });
    expect(await crashApi.quickCheck(CRASH_EXAM, PROGRAM, 903)).toBeNull();
  });

  it('recognises the enrolment and readiness errors', async () => {
    server.use(
      http.get(`${BASE}/today`, () =>
        HttpResponse.json(
          { success: false, code: 'NOT_ENROLLED', message: 'Not enrolled', data: null },
          { status: 404 },
        ),
      ),
      http.get(`${BASE}/plan`, () =>
        HttpResponse.json(
          { success: false, code: 'CRASH_COURSE_NOT_READY', message: 'Not ready', data: null },
          { status: 503 },
        ),
      ),
    );
    const notEnrolled = await crashApi.today(CRASH_EXAM, PROGRAM).catch((error: unknown) => error);
    const notReady = await crashApi.plan(CRASH_EXAM, PROGRAM).catch((error: unknown) => error);
    expect(isNotEnrolled(notEnrolled)).toBe(true);
    expect(isNotReady(notReady)).toBe(true);
    expect(isNotEnrolled(notReady)).toBe(false);
  });
});

describe('crash course words', () => {
  it('prints plan dates as calendar days', () => {
    expect(longDate('2026-12-20')).toBe('Sunday, 20 Dec');
    expect(dayAndDate('2026-12-22')).toBe('Tue 22 Dec');
    expect(dateRange('2026-12-14', '2026-12-20')).toBe('14 to 20 Dec');
    expect(dateRange('2026-12-28', '2027-01-03')).toBe('28 Dec to 3 Jan');
    expect(mondayIndex('2026-12-21')).toBe(0);
    expect(mondayIndex('2026-12-20')).toBe(6);
    expect(longDate('nope')).toBe('');
  });

  it('prints times and counts', () => {
    expect(duration(118)).toBe('1 hr 58 min');
    expect(duration(45)).toBe('45 min');
    expect(duration(120)).toBe('2 hr');
    expect(duration(null)).toBe('');
    expect(aboutTime(120)).toBe('About 2 hours');
    expect(aboutTime(60)).toBe('About 1 hour');
    expect(aboutTime(40)).toBe('About 40 min');
    expect(subjectsToday(3)).toBe('Three subjects today');
    expect(subjectsToday(1)).toBe('One subject today');
    expect(sessionDetail({ summary: '38 previous-year questions', durationMinutes: 40 })).toBe(
      '38 previous-year questions · about 40 min',
    );
  });

  it('names items and their players', () => {
    const items = LEARN_ITEMS.map(toItem);
    expect(videoNumber(items, 903)).toBe(3);
    expect(itemAction(items[2]!, items)).toBe('Play video 3');
    expect(itemAction(items[4]!, items)).toBe('Read the notes');
    // A lone video has no number, and a summary video says so (it isn't counted among the lecture videos).
    const summary = toItem(item({ item_id: 950, item_type: 'summary_video' }));
    const notes = items[4]!;
    expect(itemAction(summary, [summary, notes])).toBe('Play summary video');
    expect(itemAction(items[0]!, [items[0]!, notes])).toBe('Play video');
    expect(itemAction(items[1]!, [summary, ...items])).toBe('Play video 2');
    expect(testTarget(toItem(item({ item_type: 'chapter_test', content: { assessment_id: 12 } })))).toEqual({
      type: 'quiz',
      id: 12,
    });
    expect(testTarget(toItem(item({ item_type: 'pyq_paper', content: { pyq_paper_id: 4 } })))).toEqual({
      type: 'pyq',
      id: 4,
    });
    expect(testTarget(toItem(item({ item_type: 'mock_paper', content: {} })))).toBeNull();
  });
});

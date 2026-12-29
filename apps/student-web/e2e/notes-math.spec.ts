import { expect, signIn, test } from './fixtures';
import { mockStudentApi } from './student-mocks';

// Chapter notes with LaTeX (inline \( … \) and display $$ … $$) are typeset by MathJax, not shown as source.
const notesHtml =
  '<div class="content-card"><h2 id="t1">Fundamental Theorem of Arithmetic</h2>' +
  '<p>Prime factors can repeat; for example, \\(4=2\\times2\\) and \\(253=11\\times23\\).</p>' +
  '<p>$$x=p_1^{a_1}p_2^{a_2}\\cdots p_k^{a_k},\\quad p_1&lt;p_2&lt;\\cdots&lt;p_k$$</p></div>';

const note = {
  course_name: 'Real Numbers',
  module_id: 2,
  module_name: 'Real Numbers',
  module_order: 1,
  description: 'Key ideas.',
  note_id: 40,
  notes_pdf: null,
  student_note_active: 1,
  student_video_active: 0,
  video_thumbnail: null,
};

const sections = {
  note_id: 40,
  content_version: '40-1',
  version_changed: false,
  document: { head: '', wrapper_class: null },
  index: [{ id: 't1', title: 'Fundamental Theorem of Arithmetic', section: 0 }],
  sections: [{ index: 0, anchor_id: 't1', title: 'Fundamental Theorem of Arithmetic', html: notesHtml }],
  total_sections: 1,
  has_more: false,
  next_offset: null,
};

test('chapter notes render their LaTeX with MathJax', async ({ page, context }) => {
  await signIn(context, 'cbse');
  await mockStudentApi(page, 'board', {
    'GET /api/v4/notes/courses/5/chapters': { success: true, message: 'ok', data: { chapters: [note] } },
    'GET /api/v4/notes/40/sections': { success: true, message: 'ok', data: sections },
  });
  await page.goto('/cbse/notes/5?module_id=2');
  await expect(page.getByRole('heading', { name: 'Fundamental Theorem of Arithmetic' }).first()).toBeVisible();
  await expect(page.locator('mjx-container').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('mjx-container')).toHaveCount(3);
  await expect(page.locator('[data-notes-doc]').getByText('\\times', { exact: false })).toHaveCount(0);
});

test('long notes load as the student scrolls, and jump to a section further down', async ({ page, context }) => {
  const all = Array.from({ length: 20 }, (_, n) => ({
    index: n,
    anchor_id: `s${n}`,
    title: `Topic ${n}`,
    html:
      `<h2 id="s${n}">Topic ${n}</h2>` + `<p>Here \\(x_{${n}}=2\\) is used. ${'Long text. '.repeat(120)}</p>`.repeat(4),
  }));
  const offsets: number[] = [];
  await signIn(context, 'cbse');
  await mockStudentApi(page, 'board', {
    'GET /api/v4/notes/courses/5/chapters': { success: true, message: 'ok', data: { chapters: [note] } },
  });
  await page.route('**/api/v4/notes/40/sections**', (route) => {
    const query = new URL(route.request().url()).searchParams;
    const offset = Number(query.get('offset'));
    const next = offset + Number(query.get('limit'));
    offsets.push(offset);
    const data = {
      ...sections,
      document: offset === 0 ? sections.document : null,
      index: offset === 0 ? all.map(({ anchor_id, title, index }) => ({ id: anchor_id, title, section: index })) : null,
      sections: all.slice(offset, next),
      total_sections: all.length,
      has_more: next < all.length,
      next_offset: next < all.length ? next : null,
    };
    return route.fulfill({
      json: { success: true, message: 'ok', data },
      headers: {
        'access-control-allow-origin': new URL(page.url()).origin,
        'access-control-allow-credentials': 'true',
      },
    });
  });

  await page.goto('/cbse/notes/5?module_id=2');
  await expect(page.locator('#s2')).toBeVisible();
  await expect(page.locator('mjx-container').first()).toBeVisible({ timeout: 20_000 });
  // Only what the student is about to read: the end of the chapter isn't requested yet.
  await page.waitForTimeout(1_000);
  expect(Math.max(...offsets)).toBeLessThan(18);
  await expect(page.locator('#s19')).toHaveCount(0);

  // The contents list has every section; picking the last one loads the rest and goes there.
  if (await page.getByRole('button', { name: /Contents/ }).isVisible()) {
    await page.getByRole('button', { name: /Contents/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Topic 19' }).click();
  } else {
    await page.getByRole('navigation', { name: 'Chapter contents' }).getByRole('button', { name: 'Topic 19' }).click();
  }
  await expect(page.locator('#s19')).toBeInViewport({ timeout: 10_000 });
  expect(offsets).toEqual([0, 3, 8, 13, 18]);
  await expect(page.getByText('Loading more notes…')).toHaveCount(0);
});

test('notes with maths are readable before MathJax arrives, without LaTeX source', async ({ page, context }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/tex-mml-chtml.js', async (route) => {
    await held;
    await route.continue();
  });
  await signIn(context, 'cbse');
  await mockStudentApi(page, 'board', {
    'GET /api/v4/notes/courses/5/chapters': {
      success: true,
      message: 'ok',
      data: { chapters: [note], first: sections },
    },
  });
  await page.goto('/cbse/notes/5?module_id=2');
  await expect(page.getByText('Prime factors can repeat')).toBeVisible();
  await expect(page.locator('tex-math').first()).toHaveCSS('visibility', 'hidden');
  release();
  await expect(page.locator('mjx-container')).toHaveCount(3, { timeout: 20_000 });
  await expect(page.locator('mjx-container').first()).toBeVisible();
});

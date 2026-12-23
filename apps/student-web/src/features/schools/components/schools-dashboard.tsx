'use client';

import { cx, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@prepzy/design-system';
import { ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useState, type ComponentType } from 'react';
import type { ClassQuery, FeatureUsage, School, SchoolClass } from '../api';
import { useClassStats, useClassStudents, useFeatureUsage, useSchool } from '../hooks';
import { className, formatMinutes, schoolsRoutes, studentName } from '../model';
import { ClockIcon, DoubtIcon, ExamIcon, StudentsIcon, ThunderIcon, VideoIcon } from './icons';
import { LoadError, Panel, PanelTitle } from './schools-kit';

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const show = (value: number | undefined) => (value === undefined ? '' : value);

function SchoolBanner({ school }: { school: School | undefined | null }) {
  return (
    <div className="bg-brand-700 border-schools-line shadow-schools-card flex flex-col gap-3 rounded-[10px] border p-[16px] md:flex-row md:items-center md:justify-between">
      <h1 className="text-neutral-0 m-0 text-[24px] leading-[36px] font-bold">
        {school ? [school.name, school.address].filter(Boolean).join(', ') : ' '}
      </h1>
      {school && (
        <div className="flex shrink-0 items-center gap-[10px]">
          <p className="bg-schools-peach text-brand-700 border-schools-line m-0 rounded-[16px] border px-[10px] py-[6px] text-[12px] leading-[18px] font-medium">
            {plural(school.studentCount, 'Student')}
          </p>
          <p className="bg-brand-700 text-neutral-0 border-schools-line m-0 rounded-[16px] border px-[10px] py-[6px] text-[12px] leading-[18px] font-medium">
            {plural(school.classCount, 'Class', 'Classes')}
          </p>
        </div>
      )}
    </div>
  );
}

function ClassPicker({
  classes,
  selected,
  onSelect,
}: {
  classes: SchoolClass[];
  selected: SchoolClass | null;
  onSelect: (c: SchoolClass) => void;
}) {
  if (classes.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-[10px]" role="group" aria-label="Classes">
      {classes.map((c) => {
        const active = selected?.id === c.id && selected.examId === c.examId;
        return (
          <button
            key={`${c.examId}-${c.id}`}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(c)}
            className={cx(
              'border-schools-line m-0 rounded-[16px] border px-[10px] py-[6px] text-[12px] leading-[18px] font-medium',
              active ? 'bg-brand-700 text-neutral-0' : 'bg-neutral-0 text-brand-700',
            )}
          >
            {className(c)}
          </button>
        );
      })}
    </div>
  );
}

function StatCard({
  title,
  value,
  valueClass,
  caption,
  Icon,
}: {
  title: string;
  value: string | number;
  valueClass: string;
  caption: string;
  Icon: ComponentType<{ className?: string }>;
}) {
  return (
    <Panel className="flex h-full items-center justify-between p-[20px]">
      <div className="flex flex-col gap-[10px]">
        <PanelTitle as="h3">{title}</PanelTitle>
        <p className={cx('m-0 text-[24px] leading-[24px] font-bold', valueClass)}>{value}</p>
        <p className="text-brand-700 m-0 text-[12px] leading-[12px] font-medium">{caption}</p>
      </div>
      <Icon className="h-[40px] w-[40px] shrink-0" />
    </Panel>
  );
}

function ClassStats({ query, selected }: { query: ClassQuery; selected: SchoolClass }) {
  const { data, error } = useClassStats(query);
  if (error) return <LoadError error={error} label="class activity" />;
  return (
    <section aria-label="Class activity" className="grid gap-[20px] md:grid-cols-2 xl:grid-cols-4">
      <StatCard
        title="TOTAL STUDENTS"
        value={show(data?.studentCount)}
        valueClass="text-schools-green"
        caption={`with a Prepzy plan for ${className(selected)}`}
        Icon={StudentsIcon}
      />
      <StatCard
        title="ACTIVE THIS WEEK"
        value={data ? `${data.activeStudents} of ${data.studentCount}` : ''}
        valueClass="text-brand-700"
        caption="students used Prepzy since Monday"
        Icon={ThunderIcon}
      />
      <StatCard
        title="TIME SPENT THIS WEEK"
        value={data ? formatMinutes(data.totalHours * 60) : ''}
        valueClass="text-schools-hours"
        caption="by the whole class together, since Monday"
        Icon={ClockIcon}
      />
      <StatCard
        title="TOTAL TIME ON PREPZY"
        value={data ? formatMinutes(data.allTimeMinutes) : ''}
        valueClass="text-schools-hours"
        caption="by the whole class together, since joining"
        Icon={ClockIcon}
      />
    </section>
  );
}

const FEATURES = [
  {
    key: 'exams',
    label: 'Tests taken',
    detail: 'Quizzes, unit tests, mock, previous year, mid-term and final exams',
    Icon: ExamIcon,
    tone: 'text-schools-green',
  },
  {
    key: 'customExams',
    label: 'Custom tests taken',
    detail: 'Tests students made for themselves',
    Icon: ExamIcon,
    tone: 'text-schools-green',
  },
  {
    key: 'lectures',
    label: 'Video lectures completed',
    detail: 'Counted when the student clicks Next',
    Icon: VideoIcon,
    tone: 'text-schools-green',
  },
  {
    key: 'doubts',
    label: 'Questions to the AI tutor',
    detail: 'Asked in Atlas and in lecture chat',
    Icon: DoubtIcon,
    tone: 'text-schools-hours',
  },
  {
    key: 'doubtSolverChats',
    label: 'Doubts taken to Socrates',
    detail: 'Worked through step by step',
    Icon: DoubtIcon,
    tone: 'text-schools-hours',
  },
  {
    key: 'postAssessmentChats',
    label: 'Questions about test answers',
    detail: 'Asked to Vedica after a test',
    Icon: DoubtIcon,
    tone: 'text-schools-hours',
  },
] as const;

type Feature = (typeof FEATURES)[number];

/** Who is behind one number: the class's students who did it this week, most first, each opening their page. */
function FeatureStudentsDialog({
  feature,
  usage,
  query,
  onClose,
}: {
  feature: Feature;
  usage: FeatureUsage;
  query: ClassQuery;
  onClose: () => void;
}) {
  const { data: classStudents, error } = useClassStudents(query);
  const rows = (usage.students ?? [])
    .filter((student) => student[feature.key] > 0)
    .map((student) => ({
      id: student.id,
      count: student[feature.key],
      name: studentName(classStudents?.find((s) => s.id === student.id) ?? { firstName: '', lastName: '' }),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[80dvh] flex-col">
        <div className="flex items-start justify-between gap-3">
          <div>
            <DialogTitle className="text-brand-700 m-0 text-[16px] leading-[24px] font-bold">
              {feature.label}
            </DialogTitle>
            <DialogDescription className="text-neutral-550 m-0 text-[12px] leading-[16px]">
              {plural(rows.length, 'student')}, Monday to today
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close" className="text-neutral-550 shrink-0 p-1">
            <X className="size-5" />
          </DialogClose>
        </div>
        {error ? (
          <LoadError error={error} label="student names" />
        ) : !classStudents ? (
          <p className="text-neutral-550 m-0 text-[12px]">Loading students…</p>
        ) : (
          <ul className="m-0 mt-[10px] flex min-h-0 flex-col gap-[10px] overflow-y-auto p-0">
            {rows.map((row) => (
              <li key={row.id}>
                <Link
                  href={schoolsRoutes.student(row.id, query.classId, query.examId)}
                  className="bg-brand-50 flex items-center gap-[10px] rounded-[10px] p-[12px]"
                >
                  <span className="min-w-0 flex-1 text-[13px] leading-[20px] font-semibold break-words text-neutral-900">
                    {row.name}
                  </span>
                  <span className={cx('text-[16px] leading-[20px] font-bold', feature.tone)}>{row.count}</span>
                  <ChevronRight aria-hidden className="text-brand-700 size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FeatureUsagePanel({ query }: { query: ClassQuery | null }) {
  const { data, error } = useFeatureUsage(query);
  const [opened, setOpened] = useState<Feature | null>(null);
  return (
    <Panel className="h-full p-[20px]">
      <PanelTitle>WHAT THE CLASS DID THIS WEEK</PanelTitle>
      <p className="text-neutral-550 m-0 mt-[6px] text-[12px] leading-[16px]">
        Total for all students, Monday to today. Tap a number to see which students.
      </p>
      {error ? (
        <div className="mt-[20px]">
          <LoadError error={error} label="feature usage" />
        </div>
      ) : (
        <ul className="border-schools-line mt-[20px] grid grid-cols-2 gap-[20px] border-b-2 pb-[20px]">
          {FEATURES.map((feature) => {
            const { key, label, detail, Icon, tone } = feature;
            const tile = (
              <>
                <Icon className="h-[30px] w-[30px] shrink-0" />
                <span className="flex min-w-0 flex-1 flex-col gap-[1px]">
                  <span className={cx('text-[20px] leading-[24px] font-bold', tone)}>{show(data?.[key])}</span>
                  <span className="text-brand-700 text-[10px] leading-[12px] font-medium">{label}</span>
                  <span className="text-neutral-550 text-[10px] leading-[12px]">{detail}</span>
                </span>
              </>
            );
            const box =
              'bg-brand-50 shadow-schools-card flex h-full w-full items-center gap-[10px] rounded-[10px] p-[10px] text-left';
            return (
              <li key={key}>
                {data?.students && data[key] > 0 ? (
                  <button type="button" aria-haspopup="dialog" onClick={() => setOpened(feature)} className={box}>
                    {tile}
                    <ChevronRight aria-hidden className="text-brand-700 size-4 shrink-0" />
                  </button>
                ) : (
                  <div className={box}>{tile}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {opened && query && data && (
        <FeatureStudentsDialog feature={opened} usage={data} query={query} onClose={() => setOpened(null)} />
      )}
    </Panel>
  );
}

function StudentList({ query }: { query: ClassQuery }) {
  const { data, error, isPending } = useClassStudents(query);
  return (
    <Panel className="h-full p-[20px]">
      <PanelTitle>STUDENTS</PanelTitle>
      <p className="text-neutral-550 m-0 mt-[6px] text-[12px] leading-[16px]">
        With each student&apos;s total time on Prepzy
      </p>
      {error ? (
        <div className="mt-[20px]">
          <LoadError error={error} label="students" />
        </div>
      ) : !isPending && data?.length === 0 ? (
        <p className="text-neutral-550 mt-[20px] text-[12px]">No students in this class yet.</p>
      ) : (
        <ul className="mt-[20px] grid grid-cols-2 gap-[20px] sm:grid-cols-3 lg:grid-cols-5">
          {(data ?? []).map((student) => (
            <li key={student.id}>
              <Link
                href={schoolsRoutes.student(student.id, query.classId, query.examId)}
                className="border-success-500/27 bg-schools-chip shadow-schools-card flex h-full flex-col items-center justify-center rounded-[10px] border p-[10px]"
              >
                <span className="m-0 w-full truncate text-center text-[12px] leading-[24px] font-semibold text-neutral-900">
                  {studentName(student)}
                </span>
                <span className="text-neutral-550 text-center text-[11px] leading-[16px]">
                  {formatMinutes(student.totalMinutes)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Teacher home: school banner, class picker, the class's weekly activity, feature usage and student list. */
export function SchoolsDashboard() {
  const school = useSchool();
  const [picked, setPicked] = useState<SchoolClass | null>(null);
  const classes = school.data?.classes ?? [];
  const selected =
    (picked && classes.find((c) => c.id === picked.id && c.examId === picked.examId)) ?? classes[0] ?? null;
  const query =
    selected && school.data?.id
      ? { classId: selected.id, examId: selected.examId, institutionId: school.data.id }
      : null;

  return (
    <main className="mx-auto mt-[40px] mb-[40px] flex max-w-[1440px] flex-col gap-[20px] px-4 md:px-0">
      {school.error ? <LoadError error={school.error} label="your school" /> : <SchoolBanner school={school.data} />}
      <ClassPicker classes={classes} selected={selected} onSelect={setPicked} />
      {query && selected && <ClassStats query={query} selected={selected} />}
      <div className="grid gap-[20px] md:grid-cols-2">
        <FeatureUsagePanel query={query} />
        {query && <StudentList query={query} />}
      </div>
      {school.isSuccess && classes.length === 0 && (
        <p className="text-neutral-550 text-[12px]">
          None of your school&apos;s students have a class plan on Prepzy yet.
        </p>
      )}
    </main>
  );
}

import Link from "next/link";
import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { CheckIcon } from "@/components/icons";
import { Tag } from "@/components/tag";
import type { TeamQuestionRow, TeamSprintWorkspace } from "@/data/submissions";
import { AnswerEditor } from "./answer-editor";

const typeLabel = { short: "Short answer", long: "Long answer", list: "List answer", file: "File", link: "Link" } as const;

export function Answer({ workspace, current }: { workspace: TeamSprintWorkspace; current: TeamQuestionRow }) {
  const { questions, sprint, submission, editState } = workspace;
  const previous = questions.find((q) => q.number === current.number - 1);
  const next = questions.find((q) => q.number === current.number + 1);

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-1 flex flex-wrap items-center gap-x-1 text-sm text-muted">
        <Link href="/team" className="inline-flex min-h-11 items-center text-forest underline">This sprint</Link> / Question {current.number} of {questions.length}
      </nav>
      <div className="grid gap-4 md:grid-cols-[280px_1fr] md:items-start md:gap-6">
        <aside className="rounded-2xl border border-line bg-surface p-2 shadow-card md:p-3">
          <ol aria-label="Questions" className="flex flex-wrap gap-1.5 md:flex-col md:gap-0">
            {questions.map((question) => {
              const isCurrent = question.number === current.number;
              const done = question.value.trim() !== "";
              return (
                <li key={question.id}>
                  <Link
                    href={`/team?question=${question.number}`}
                    aria-current={isCurrent ? "step" : undefined}
                    aria-label={`${question.label} ${question.text}`}
                    className={`flex h-11 items-center justify-center gap-3 rounded-xl md:justify-start md:px-2 ${isCurrent ? "border border-sage-bd bg-sage" : "border border-transparent hover:bg-mist"}`}
                  >
                    <Tag tone={done ? "ok" : "quiet"} className="gap-0.5! px-1.5! md:px-3!">
                      {question.number}
                      {done && <span className="md:hidden"><CheckIcon size={14} /></span>}
                    </Tag>
                    <span className={`hidden flex-1 truncate md:block ${isCurrent ? "font-medium" : ""}`}>{question.label}</span>
                    {done && <span className="hidden text-ok-fg md:block"><CheckIcon /></span>}
                  </Link>
                </li>
              );
            })}
          </ol>
        </aside>

        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <Tag tone="sage">{current.label}</Tag>
            <span className="text-sm text-muted">{typeLabel[current.answerType]}, {current.points} points</span>
          </div>
          <h1 className="mb-4 mt-3 text-2xl font-semibold leading-8">{current.text}</h1>

          <AnswerEditor
            key={current.id}
            teamId={workspace.teamId}
            sprintId={sprint.id}
            submissionId={submission?.id ?? null}
            submissionUpdatedAt={submission?.updatedAt ?? null}
            questionId={current.id}
            answerType={current.answerType}
            initialValue={current.value}
            initialAnswerUpdatedAt={current.updatedAt}
            canEdit={editState.canEdit}
            readOnlyReason={editState.reason}
          />

          <div className="mt-5 flex flex-col-reverse gap-3 md:flex-row">
            {previous && <Button variant="ghost" href={`/team?question=${previous.number}`}>Previous question</Button>}
            {next ? <Button href={`/team?question=${next.number}`}>Next question</Button> : <Button href="/team">Back to review &amp; send</Button>}
          </div>
        </Card>
      </div>
    </>
  );
}

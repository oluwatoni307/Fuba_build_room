import Link from "next/link";
import { Button } from "@/components/button";
import { Card, CardTitle } from "@/components/card";
import { ProgressBar } from "@/components/progress-bar";
import { Tag } from "@/components/tag";
import type { TeamSprintWorkspace } from "@/data/submissions";
import { formatWatDateTime } from "@/data/time";
import { SendPanel } from "./send-panel";

function questionStatus(value: string): { text: string; tone: "ok" | "quiet" } {
  return value.trim() !== "" ? { text: "Answered", tone: "ok" } : { text: "Not started", tone: "quiet" };
}

export function Overview({ workspace }: { workspace: TeamSprintWorkspace }) {
  const { sprint, submission, editState, questions, videoSummary, materials, earlier } = workspace;
  const answered = questions.filter((q) => q.value.trim() !== "").length;
  const emptyCount = questions.length - answered;
  const next = questions.find((q) => q.value.trim() === "") ?? questions[0];
  const dueText = formatWatDateTime(sprint.dueOnIso);
  const sentText = submission?.sentAtIso ? formatWatDateTime(submission.sentAtIso) : null;

  return (
    <>
      <h1 className="text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">
        Sprint {sprint.number}: {sprint.name}
      </h1>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
        Due {dueText}
        {sprint.stage === "open" ? (
          <Tag tone={editState.willBeLate ? "late" : "sage"}>{editState.willBeLate ? "Past deadline" : "Open"}</Tag>
        ) : (
          <Tag tone={sprint.stage === "published" ? "ok" : "quiet"}>
            {sprint.stage === "published" ? "Published" : "Marking"}
          </Tag>
        )}
      </p>

      <div className="mt-4 grid gap-4 md:mt-6 md:grid-cols-3 md:items-start md:gap-6">
        <div className="md:col-span-2">
          <Card>
            <CardTitle>Your submission</CardTitle>
            <ProgressBar done={answered} total={questions.length} />
            {next && (
              <div className="mt-3">
                <Button href={`/team?question=${next.number}`}>
                  {answered === 0 ? "Start your submission" : "Continue your submission"}
                </Button>
              </div>
            )}

            <ul className="mt-4">
              {questions.map((question) => {
                const st = questionStatus(question.value);
                return (
                  <li key={question.id} className="border-t border-line first:border-t-0">
                    <Link href={`/team?question=${question.number}`} className="flex min-h-14 items-center gap-3 py-2 hover:bg-mist">
                      <Tag tone="sage" className="min-w-14 justify-center">{question.label}</Tag>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{question.text}</span>
                        <span className="text-sm text-muted">{question.points} points</span>
                      </span>
                      <Tag tone={st.tone}>{st.text}</Tag>
                    </Link>
                  </li>
                );
              })}
            </ul>

            {sprint.videoBrief && (
              <div className="mt-4 rounded-xl border border-line bg-mist p-4">
                <p className="text-sm font-medium text-ink">
                  Video brief ({videoSummary.itemCount} {videoSummary.itemCount === 1 ? "item" : "items"}, {videoSummary.totalPoints} points)
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{sprint.videoBrief}</p>
              </div>
            )}

            <SendPanel
              teamId={workspace.teamId}
              sprintId={sprint.id}
              submissionId={submission?.id ?? null}
              submissionUpdatedAt={submission?.updatedAt ?? null}
              initialVideoLink={submission?.videoLink ?? ""}
              initialState={submission?.state ?? "draft"}
              initialSentText={sentText}
              initialMarkedLate={submission?.markedLate ?? false}
              emptyQuestionCount={emptyCount}
              canEdit={editState.canEdit}
              willBeLate={editState.willBeLate}
              lateReason={editState.reason}
            />
          </Card>
        </div>

        <div className="flex flex-col gap-4 md:gap-6">
          <Card>
            <CardTitle>Teaching materials</CardTitle>
            {materials.length === 0 ? (
              <p className="text-sm text-muted">No teaching materials attached to this sprint.</p>
            ) : (
              <ul>
                {materials.map((material) => (
                  <li key={material.id} className="flex min-h-12 items-center gap-3 border-t border-line py-2 first:border-t-0">
                    {material.link ? (
                      <a href={material.link} target="_blank" rel="noreferrer" className="flex-1 font-medium text-forest underline">{material.title}</a>
                    ) : (
                      <span className="flex-1 font-medium">{material.title}</span>
                    )}
                    <span className="text-sm text-muted">{material.link ? "Link" : "File"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardTitle>All sprints</CardTitle>
            {earlier.length === 0 ? (
              <p className="text-sm text-muted">Earlier sprints will appear here once opened.</p>
            ) : (
              <ul>
                {earlier.map((item) => (
                  <li key={item.id} className="flex min-h-12 items-center gap-3 border-t border-line py-2 first:border-t-0">
                    <span className="flex-1">Sprint {item.number}: {item.name}</span>
                    <Tag tone={item.stage === "published" ? "ok" : "quiet"}>{item.stage}</Tag>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

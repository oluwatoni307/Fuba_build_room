import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createDb } from "@/data/supabase-server";
import { buildMarksCsv, type ExportMarkRow } from "@/rules/marks-import";

export async function GET(request: NextRequest) {
  const sprintId = request.nextUrl.searchParams.get("sprint") ?? "";
  if (!z.uuid().safeParse(sprintId).success) {
    return NextResponse.json({ error: "Invalid sprint id." }, { status: 400 });
  }

  const db = await createDb();
  const { data: userData } = await db.auth.getUser();
  if (!userData.user || userData.user.app_metadata?.role !== "organiser") {
    return NextResponse.json({ error: "Only organisers can export marks." }, { status: 403 });
  }

  const [sprintRes, teamsRes, qRes, vRes, subsRes] = await Promise.all([
    db.from("sprints").select("number").eq("id", sprintId).maybeSingle(),
    db.from("teams").select("id, name").order("name"),
    db.from("questions").select("id, label, question_text, points, position").eq("sprint_id", sprintId).order("position"),
    db.from("video_items").select("id, label, what_to_look_for, points").eq("sprint_id", sprintId).order("label"),
    db.from("submissions").select("id, team_id, video_link").eq("sprint_id", sprintId),
  ]);
  for (const r of [sprintRes, teamsRes, qRes, vRes, subsRes]) {
    if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 });
  }
  if (!sprintRes.data) return NextResponse.json({ error: "Sprint not found." }, { status: 404 });

  const subIds = (subsRes.data ?? []).map((s) => s.id);
  const subByTeam = new Map((subsRes.data ?? []).map((s) => [s.team_id, s]));
  const ansRes = subIds.length > 0
    ? await db.from("answers").select("submission_id, question_id, text_answer, link, file_path").in("submission_id", subIds)
    : { data: [], error: null };
  if (ansRes.error) return NextResponse.json({ error: ansRes.error.message }, { status: 500 });

  const ansMap = new Map<string, string>();
  for (const a of ansRes.data ?? []) {
    ansMap.set(`${a.submission_id}:${a.question_id}`, a.text_answer ?? a.link ?? a.file_path ?? "");
  }

  const qIds = (qRes.data ?? []).map((q) => q.id);
  const vIds = (vRes.data ?? []).map((v) => v.id);
  const [qmRes, vmRes] = await Promise.all([
    qIds.length > 0 ? db.from("marks").select("team_id, question_id, points, feedback").in("question_id", qIds) : Promise.resolve({ data: [], error: null }),
    vIds.length > 0 ? db.from("marks").select("team_id, video_item_id, points, feedback").in("video_item_id", vIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (qmRes.error) return NextResponse.json({ error: qmRes.error.message }, { status: 500 });
  if (vmRes.error) return NextResponse.json({ error: vmRes.error.message }, { status: 500 });
  const qMarks = new Map((qmRes.data ?? []).map((m) => [`${m.team_id}:${m.question_id}`, m]));
  const vMarks = new Map((vmRes.data ?? []).map((m) => [`${m.team_id}:${m.video_item_id}`, m]));

  const rows: ExportMarkRow[] = [];
  for (const team of teamsRes.data ?? []) {
    const sub = subByTeam.get(team.id);
    for (const q of qRes.data ?? []) {
      const m = qMarks.get(`${team.id}:${q.id}`);
      rows.push({
        teamId: team.id,
        teamName: team.name,
        item: q.label,
        question: q.question_text,
        answer: sub ? (ansMap.get(`${sub.id}:${q.id}`) ?? "") : "",
        maxPoints: q.points,
        score: m ? String(m.points) : "",
        feedback: m?.feedback ?? "",
      });
    }
    for (const v of vRes.data ?? []) {
      const m = vMarks.get(`${team.id}:${v.id}`);
      rows.push({
        teamId: team.id,
        teamName: team.name,
        item: v.label,
        question: v.what_to_look_for,
        answer: sub?.video_link ?? "",
        maxPoints: v.points,
        score: m ? String(m.points) : "",
        feedback: m?.feedback ?? "",
      });
    }
  }

  return new NextResponse(buildMarksCsv(rows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sprint-${sprintRes.data.number}-marks.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

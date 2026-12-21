import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin";
import { getDatabase } from "@/lib/mongodb";
import { deletePostWithRelations } from "@/lib/posts";

type ReportDocument = {
  _id: string;
  postId: string;
  status: string;
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to review reports." }, { status: 401 });
  }
  if (!isAdminEmail(session.user.email)) {
    return Response.json({ error: "Moderator access is required." }, { status: 403 });
  }

  const { id } = await context.params;
  let action: unknown;
  try {
    action = ((await request.json()) as { action?: unknown }).action;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (action !== "dismiss" && action !== "remove") {
    return Response.json({ error: "Choose dismiss or remove." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const reports = db.collection<ReportDocument>("content_reports");
    const report = await reports.findOne({ _id: id });
    if (!report || report.status !== "open") {
      return Response.json({ error: "Open report not found." }, { status: 404 });
    }

    if (action === "remove") {
      await deletePostWithRelations(db, report.postId);
    }

    const status = action === "remove" ? "removed" : "dismissed";
    await reports.updateOne(
      { _id: id, status: "open" },
      {
        $set: {
          status,
          moderatedAt: new Date(),
          moderatedBy: session.user.email ?? session.user.id,
        },
      },
    );
    return Response.json({ status });
  } catch (error) {
    console.error("PATCH /api/admin/reports/[id] failed", error);
    return Response.json({ error: "Could not resolve this report." }, { status: 503 });
  }
}

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getHostSession } from "@/lib/auth";
import { ensureDatabase, getSql } from "@/lib/db";
import {
  invalidateQuizQuestionsCache,
  invalidateQuizzesListCache,
} from "@/lib/room-cache";
import {
  cleanPgText,
  normalizeIncomingQuestions,
  sanitizeBannerUrl,
} from "@/lib/quiz-validation";
import type { QuestionType } from "@/lib/types";

/**
 * Allows an authenticated host to upload, replace, or remove a quiz's event banner directly.
 */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getHostSession();
    if (!session) {
      return NextResponse.json(
        { error: "Organiser login required to update event banners." },
        { status: 401 }
      );
    }

    await ensureDatabase();
    const { id } = await ctx.params;
    const body = (await req.json()) as { bannerUrl?: unknown };

    const rawBanner =
      typeof body.bannerUrl === "string" ? body.bannerUrl.trim() : "";
    const bannerUrl = sanitizeBannerUrl(body.bannerUrl);
    if (rawBanner.length > 0 && !bannerUrl) {
      return NextResponse.json(
        {
          error:
            "Unsupported or oversized banner image. Upload PNG/JPG/WebP/GIF or use an https:// image URL.",
        },
        { status: 400 }
      );
    }

    const sql = getSql();
    const rows = await sql`
      UPDATE quizzes
      SET
        banner_url = ${bannerUrl},
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, banner_url, updated_at
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
    }

    invalidateQuizzesListCache();
    return NextResponse.json({
      ok: true,
      id: String(rows[0].id),
      bannerUrl: String(rows[0].banner_url ?? ""),
      updatedAt: new Date(String(rows[0].updated_at)).toISOString(),
    });
  } catch (err) {
    console.error("PATCH /api/quizzes/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update event banner." },
      { status: 500 }
    );
  }
}

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getHostSession();
    if (!session) {
      return NextResponse.json(
        { error: "Organiser login required to access quiz questions." },
        { status: 401 }
      );
    }
    await ensureDatabase();
    const { id } = await ctx.params;
    const sql = getSql();

    const qzRows = await sql`
      SELECT id, title, description, category, banner_url, is_default, updated_at
      FROM quizzes
      WHERE id = ${id}
    `;
    if (qzRows.length === 0) {
      return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
    }
    const qz = qzRows[0];
    const qRows = await sql`
      SELECT
        id, order_idx, prompt, question_type, options_json,
        correct_index, time_limit_sec, points, double_points, explanation
      FROM questions
      WHERE quiz_id = ${id}
      ORDER BY order_idx ASC
    `;

    return NextResponse.json({
      quiz: {
        id: String(qz.id),
        title: String(qz.title),
        description: String(qz.description ?? ""),
        category: String(qz.category ?? "General"),
        bannerUrl: String(qz.banner_url ?? ""),
        isDefault: Boolean(qz.is_default),
        questionCount: qRows.length,
        updatedAt: new Date(String(qz.updated_at)).toISOString(),
        questions: qRows.map((q) => ({
          id: String(q.id),
          orderIndex: Number(q.order_idx),
          prompt: String(q.prompt),
          questionType: q.question_type as QuestionType,
          options: Array.isArray(q.options_json)
            ? (q.options_json as string[])
            : (JSON.parse(String(q.options_json)) as string[]),
          correctIndex: Number(q.correct_index),
          timeLimitSec: Number(q.time_limit_sec),
          points: Number(q.points),
          doublePoints: Boolean(q.double_points),
          explanation: String(q.explanation ?? ""),
        })),
      },
    });
  } catch (err) {
    console.error("GET /api/quizzes/[id] error:", err);
    return NextResponse.json({ error: "Failed to load quiz." }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getHostSession();
    if (!session) {
      return NextResponse.json(
        { error: "Organiser login required to update quizzes." },
        { status: 401 }
      );
    }
    await ensureDatabase();
    const { id } = await ctx.params;
    const body = (await req.json()) as {
      title?: string;
      description?: string;
      category?: string;
      bannerUrl?: unknown;
      questions?: unknown;
    };

    const hasBannerField = Object.prototype.hasOwnProperty.call(
      body,
      "bannerUrl"
    );
    const rawBanner =
      typeof body.bannerUrl === "string" ? body.bannerUrl.trim() : "";
    const sanitizedBanner = sanitizeBannerUrl(body.bannerUrl);
    if (hasBannerField && rawBanner.length > 0 && !sanitizedBanner) {
      return NextResponse.json(
        {
          error:
            "Unsupported or oversized banner image. Upload PNG/JPG/WebP/GIF or use an https:// image URL.",
        },
        { status: 400 }
      );
    }
    const nextBannerUrl: string | null = hasBannerField
      ? sanitizedBanner
      : null;

    const sql = getSql();
    const exists = await sql`SELECT id FROM quizzes WHERE id = ${id}`;
    if (exists.length === 0) {
      return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
    }

    const title = cleanPgText(body.title);
    if (!title) {
      return NextResponse.json(
        { error: "Title and at least 1 question are required." },
        { status: 400 }
      );
    }

    const validated = normalizeIncomingQuestions(body.questions);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }
    const questions = validated.questions;

    await sql`
      UPDATE quizzes
      SET
        title = ${title},
        description = ${cleanPgText(body.description)},
        category = ${cleanPgText(body.category) || "General"},
        banner_url = COALESCE(${nextBannerUrl}::text, banner_url),
        updated_at = NOW()
      WHERE id = ${id}
    `;

    await sql`DELETE FROM questions WHERE quiz_id = ${id}`;

    for (const q of questions) {
      const qId = `${id}-q${q.orderIndex}-${crypto.randomBytes(3).toString("hex")}`;
      await sql`
        INSERT INTO questions (
          id, quiz_id, order_idx, prompt, question_type,
          options_json, correct_index, time_limit_sec, points,
          double_points, explanation
        )
        VALUES (
          ${qId}, ${id}, ${q.orderIndex}, ${q.prompt}, ${q.questionType},
          ${JSON.stringify(q.options)}::jsonb,
          ${q.correctIndex},
          ${q.timeLimitSec},
          ${q.points},
          ${q.doublePoints},
          ${q.explanation}
        )
      `;
    }

    invalidateQuizQuestionsCache(id);
    invalidateQuizzesListCache();
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("PUT /api/quizzes/[id] error:", err);
    return NextResponse.json({ error: "Failed to update quiz." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getHostSession();
    if (!session) {
      return NextResponse.json(
        { error: "Organiser login required to delete quizzes." },
        { status: 401 }
      );
    }
    await ensureDatabase();
    const { id } = await ctx.params;
    const sql = getSql();
    await sql`DELETE FROM quizzes WHERE id = ${id}`;
    invalidateQuizQuestionsCache(id);
    invalidateQuizzesListCache();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/quizzes/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete quiz." }, { status: 500 });
  }
}


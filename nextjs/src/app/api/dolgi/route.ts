import { NextRequest, NextResponse } from "next/server";
import { DATE_RE } from "@/lib/validation";
import { createDebtSchema, updateDebtSchema } from "@/dto/dolgi.dto";
import { checkEditPassword } from "@/lib/editAuth";
import { BadRequestError } from "@/lib/errors";
import { authorFromReq } from "@/lib/managerAuth";
import * as dolgiService from "@/services/dolgi.service";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;

  const clientIdParam = sp.get("clientId");
  if (clientIdParam) {
    const id = Number(clientIdParam);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "clientId неверный" }, { status: 400 });
    }
    return NextResponse.json(await dolgiService.getClientHistory(id));
  }

  // История долгов за один день (все клиенты).
  const day = sp.get("day");
  if (day) {
    if (!DATE_RE.test(day)) {
      return NextResponse.json({ error: "day неверный" }, { status: 400 });
    }
    return NextResponse.json(await dolgiService.getDayHistory(day));
  }

  // История долгов за период (все клиенты) — блок «История за период».
  const dayFrom = sp.get("dayFrom");
  const dayTo = sp.get("dayTo");
  if (dayFrom && dayTo) {
    if (!DATE_RE.test(dayFrom) || !DATE_RE.test(dayTo)) {
      return NextResponse.json({ error: "dayFrom/dayTo неверные" }, { status: 400 });
    }
    return NextResponse.json(await dolgiService.getPeriodHistory(dayFrom, dayTo));
  }

  // Анализ остатков: период опционален; today приходит с клиента (локальная дата).
  const from = sp.get("from");
  const to = sp.get("to");
  const today =
    sp.get("today") && DATE_RE.test(sp.get("today")!)
      ? sp.get("today")!
      : new Date().toISOString().slice(0, 10);
  const period =
    from && to && DATE_RE.test(from) && DATE_RE.test(to) ? { from, to } : {};
  return NextResponse.json(await dolgiService.getAnalysis({ ...period, today }));
}

export async function POST(req: NextRequest) {
  const parsed = createDebtSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  try {
    return NextResponse.json(await dolgiService.createEntry(parsed.data, authorFromReq(req)));
  } catch (e) {
    if (e instanceof BadRequestError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    throw e;
  }
}

export async function PATCH(req: NextRequest) {
  const parsed = updateDebtSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  if (!(await checkEditPassword(parsed.data.password))) {
    return NextResponse.json({ error: "Неверный пароль" }, { status: 403 });
  }
  return NextResponse.json(await dolgiService.updateEntry(parsed.data));
}

export async function DELETE(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "id обязателен" }, { status: 400 });
  }
  return NextResponse.json(await dolgiService.deleteEntry(id));
}

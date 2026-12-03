import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { companyAudit, companyDepartments, companyEmployees, companyMessages, companySettings, technicalReviewReports, users } from "../drizzle/schema";
import type { Department, Employee } from "../shared/company";
import type { TechnicalReviewPayload } from "../shared/technical-review";
import { getDb } from "./db";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Company database unavailable");
  return db;
}
export async function getCompanySettings() {
  const db = await requireDb();
  const [settings] = await db.select().from(companySettings).where(eq(companySettings.id, 1)).limit(1);
  if (!settings) throw new Error("Company preparation incomplete");
  return settings;
}
export async function getCompanyDirectory(): Promise<{ employees: Employee[]; departments: Department[] }> {
  const db = await requireDb();
  const [employeeRows, departmentRows] = await Promise.all([
    db.select().from(companyEmployees).orderBy(asc(companyEmployees.sortOrder)),
    db.select().from(companyDepartments).orderBy(asc(companyDepartments.sortOrder)),
  ]);
  return {
    employees: employeeRows.map(({ sortOrder: _sortOrder, ...employee }) => employee),
    departments: departmentRows.map(({ sortOrder: _sortOrder, ...department }) => department),
  };
}
function messageContext(userId: number, employeeId?: string) {
  return and(eq(companyMessages.userId, userId), employeeId ? eq(companyMessages.employeeId, employeeId) : isNull(companyMessages.employeeId));
}
export async function getCompanyMessages(userId: number, employeeId?: string, limit = 200) {
  const db = await requireDb();
  const rows = await db.select().from(companyMessages).where(messageContext(userId, employeeId))
    .orderBy(desc(companyMessages.createdAt), desc(companyMessages.id)).limit(limit);
  return rows.reverse().map(({ userId: _userId, employeeId: context, ...message }) => ({ ...message, ...(context ? { employeeId: context } : {}) }));
}
export async function saveCompanyConversation(userId: number, employeeId: string | undefined, message: string, answer: string) {
  const db = await requireDb();
  const now = Date.now();
  await db.transaction(async tx => {
    await tx.insert(companyMessages).values([
      { id: randomUUID(), userId, employeeId: employeeId ?? null, role: "user", content: message, createdAt: new Date(now) },
      { id: randomUUID(), userId, employeeId: employeeId ?? null, role: "assistant", content: answer, createdAt: new Date(now + 1) },
    ]);
    await tx.insert(companyAudit).values({ id: randomUUID(), userId, action: "CHAT_RESPONSE", details: `تم الرد في سياق ${employeeId ?? "مساعد الشركة"}؛ التحليل يدوي مستند إلى بيانات الخادم، ولا يوجد تنفيذ تداول.` });
  });
}
export async function getCompanyAudit(userId: number) {
  const db = await requireDb();
  return db.select({ id: companyAudit.id, action: companyAudit.action, details: companyAudit.details, createdAt: companyAudit.createdAt })
    .from(companyAudit).where(eq(companyAudit.userId, userId)).orderBy(desc(companyAudit.createdAt), desc(companyAudit.id)).limit(200);
}
export async function saveTechnicalReviewReport(userId: number, payload: TechnicalReviewPayload) {
  const db = await requireDb();
  const id = randomUUID();
  await db.transaction(async tx => {
    await tx.insert(technicalReviewReports).values({
      id,
      ownerUserId: userId,
      symbol: "XAUUSD",
      reviewerEmployeeId: "risk",
      source: payload.source,
      sourceTime: payload.sourceTime,
      receivedAt: payload.receivedAt === null ? null : new Date(payload.receivedAt),
      payload,
      status: "pending_review",
    });
    await tx.insert(companyAudit).values({
      id: randomUUID(),
      userId,
      action: "TECHNICAL_REPORT_SUBMITTED",
      details: `أرسل المالك تقرير سياق فني لـXAUUSD إلى قائمة مراجعة مدير المخاطر. التقرير ${id}؛ التقرير وصفي فقط ولا يصدر أو ينفذ أمراً تداولياً.`,
    });
  });
  return id;
}
export async function listTechnicalReviewReports(userId: number) {
  const db = await requireDb();
  return db.select({
    id: technicalReviewReports.id,
    symbol: technicalReviewReports.symbol,
    reviewerEmployeeId: technicalReviewReports.reviewerEmployeeId,
    source: technicalReviewReports.source,
    sourceTime: technicalReviewReports.sourceTime,
    receivedAt: technicalReviewReports.receivedAt,
    payload: technicalReviewReports.payload,
    status: technicalReviewReports.status,
    reviewedAt: technicalReviewReports.reviewedAt,
    createdAt: technicalReviewReports.createdAt,
  }).from(technicalReviewReports)
    .where(eq(technicalReviewReports.ownerUserId, userId))
    .orderBy(desc(technicalReviewReports.createdAt), desc(technicalReviewReports.id))
    .limit(50);
}
export async function markTechnicalReviewReportReviewed(userId: number, reportId: string) {
  const db = await requireDb();
  const updatedAt = new Date();
  return db.transaction(async tx => {
    const [result] = await tx.update(technicalReviewReports)
      .set({ status: "reviewed", reviewedByUserId: userId, reviewedAt: updatedAt })
      .where(and(
        eq(technicalReviewReports.id, reportId),
        eq(technicalReviewReports.ownerUserId, userId),
        eq(technicalReviewReports.status, "pending_review"),
      ));
    if (result.affectedRows !== 1) return false;
    await tx.insert(companyAudit).values({
      id: randomUUID(),
      userId,
      action: "TECHNICAL_REPORT_REVIEWED",
      details: `سجّل المالك مراجعة تقرير XAUUSD ${reportId}. لا يعني ذلك اعتماد توصية أو تنفيذ صفقة.`,
    });
    return true;
  });
}
export async function stopCompany(userId: number) {
  const db = await requireDb();
  await db.transaction(async tx => {
    await tx.update(companySettings).set({ stopped: true, gatewayEnabled: false }).where(eq(companySettings.id, 1));
    await tx.insert(companyAudit).values({ id: randomUUID(), userId, action: "STOP_ALL", details: "طلب المالك STOP ALL: تم حفظ الإيقاف وإبقاء البوابة معطلة. لا اتصال MT4 ولا أوامر أو إغلاق صفقات." });
  });
  return { stopped: true, gatewayEnabled: false } as const;
}
export async function logCompanyProfileOpened(userId: number, employeeId: string) {
  const db = await requireDb();
  await db.insert(companyAudit).values({ id: randomUUID(), userId, action: "PROFILE_OPENED", details: `فتح المالك ملف الشخصية الافتراضية: ${employeeId}.` });
  return { success: true } as const;
}

/** Conditional update is atomic even if two authenticated users know the code. */
export async function claimCompanyOwner(userId: number, openId: string, activationHash: string) {
  const db = await requireDb();
  return db.transaction(async tx => {
    const [result] = await tx.update(companySettings).set({ ownerOpenId: openId, activationHash: null })
      .where(and(eq(companySettings.id, 1), isNull(companySettings.ownerOpenId), eq(companySettings.activationHash, activationHash)));
    if (result.affectedRows !== 1) return false;
    await tx.update(users).set({ role: "admin" }).where(and(eq(users.id, userId), eq(users.openId, openId)));
    await tx.insert(companyAudit).values({ id: randomUUID(), userId, action: "OWNER_ACTIVATED", details: "تم تفعيل ملكية الشركة باستخدام رمز سري لمرة واحدة بعد تسجيل الدخول الموثق." });
    return true;
  });
}

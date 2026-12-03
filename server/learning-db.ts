import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { companyAudit, companyEmployees, learningAssignments, learningMaterials } from "../drizzle/schema";
import type { LearningAssignmentStatus, LearningLesson } from "../shared/learning";
import { getDb } from "./db";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Learning database unavailable");
  return db;
}

export async function listLearningData(ownerId: number) {
  const db = await requireDb();
  const [materials, assignments, employees] = await Promise.all([
    db.select().from(learningMaterials).where(eq(learningMaterials.ownerUserId, ownerId)).orderBy(desc(learningMaterials.createdAt)).limit(100),
    db.select().from(learningAssignments).where(eq(learningAssignments.ownerUserId, ownerId)).orderBy(desc(learningAssignments.updatedAt)).limit(300),
    db.select({ id: companyEmployees.id, name: companyEmployees.name }).from(companyEmployees),
  ]);
  const names = new Map(employees.map(employee => [employee.id, employee.name]));
  return {
    materials: materials.map(({ ownerUserId: _owner, ...material }) => material),
    assignments: assignments.map(({ ownerUserId: _owner, ...assignment }) => ({ ...assignment, employeeName: names.get(assignment.employeeId) ?? "موظف افتراضي" })),
  };
}

export async function getLearningMaterial(ownerId: number, materialId: string) {
  const db = await requireDb();
  const [material] = await db.select().from(learningMaterials).where(and(eq(learningMaterials.ownerUserId, ownerId), eq(learningMaterials.id, materialId))).limit(1);
  return material ?? null;
}

export async function saveLearningMaterial(ownerId: number, data: {
  sourceUrl: string; videoId: string; title: string; transcript: string; transcriptSource: "captions" | "provided"; summary: string; lessons: LearningLesson[];
}) {
  const db = await requireDb();
  const id = randomUUID();
  await db.transaction(async tx => {
    await tx.insert(learningMaterials).values({ id, ownerUserId: ownerId, ...data });
    await tx.insert(companyAudit).values({ id: randomUUID(), userId: ownerId, action: "LEARNING_MATERIAL_SAVED", details: `حُفظت مادة تعلم نصية من YouTube: ${data.title.slice(0, 160)}؛ لا يحتفظ الموقع بالفيديو الأصلي.` });
  });
  return id;
}

export async function assignLearningLesson(ownerId: number, materialId: string, lessonIndex: number, lesson: LearningLesson, employeeIds: string[]) {
  const db = await requireDb();
  const existing = await db.select({ employeeId: learningAssignments.employeeId }).from(learningAssignments).where(and(
    eq(learningAssignments.ownerUserId, ownerId), eq(learningAssignments.materialId, materialId), eq(learningAssignments.lessonIndex, lessonIndex),
  ));
  const existingIds = new Set(existing.map(item => item.employeeId));
  const newIds = [...new Set(employeeIds)].filter(id => !existingIds.has(id));
  if (!newIds.length) return { created: 0, alreadyAssigned: employeeIds.length };
  await db.transaction(async tx => {
    await tx.insert(learningAssignments).values(newIds.map(employeeId => ({ id: randomUUID(), ownerUserId: ownerId, materialId, lessonIndex, lessonTitle: lesson.title, goal: lesson.goal, practice: lesson.practice, evidence: lesson.evidence, employeeId, status: "assigned" as const, ownerNote: "" })));
    await tx.insert(companyAudit).values({ id: randomUUID(), userId: ownerId, action: "LEARNING_ASSIGNED", details: `أُسند الدرس «${lesson.title.slice(0, 120)}» إلى ${newIds.length} موظف افتراضي.` });
  });
  return { created: newIds.length, alreadyAssigned: employeeIds.length - newIds.length };
}

export async function updateLearningAssignment(ownerId: number, assignmentId: string, status: LearningAssignmentStatus, ownerNote: string) {
  const db = await requireDb();
  const [result] = await db.update(learningAssignments).set({ status, ownerNote, updatedAt: new Date() }).where(and(eq(learningAssignments.id, assignmentId), eq(learningAssignments.ownerUserId, ownerId)));
  if (result.affectedRows !== 1) return false;
  await db.insert(companyAudit).values({ id: randomUUID(), userId: ownerId, action: "LEARNING_PROGRESS_UPDATED", details: `تحديث متابعة التدريب ${assignmentId.slice(0, 12)} إلى ${status}.` });
  return true;
}

export async function getEmployeeLearningContext(ownerId: number, employeeId: string) {
  const db = await requireDb();
  const rows = await db.select({ lessonTitle: learningAssignments.lessonTitle, goal: learningAssignments.goal, practice: learningAssignments.practice, evidence: learningAssignments.evidence, status: learningAssignments.status, ownerNote: learningAssignments.ownerNote })
    .from(learningAssignments)
    .where(and(eq(learningAssignments.ownerUserId, ownerId), eq(learningAssignments.employeeId, employeeId)))
    .orderBy(asc(learningAssignments.updatedAt)).limit(30);
  return rows;
}

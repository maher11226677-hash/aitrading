import { createHash, randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { chmod, open } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { COMPANY_SEED_VERSION, departments, employees } from "../shared/company";
import { companyDepartments, companyEmployees, companySeedVersions, companySettings } from "../drizzle/schema";
import { ENV } from "./_core/env";

// Deliberately outside the repo, never an asset or a console value.
export const ACTIVATION_FILE = "/home/ubuntu/aitrading-owner-activation.txt";
const oldIdle = "شخصية افتراضية خيالية؛ غير نشطة وبانتظار بيانات السوق. لم تُنفِّذ أي تحليل أو تداول.";
// Version 2 upgrades only exact original defaults, never later edits or user state.
const originalDefaults: Record<string, { role: string; specialty: string; personality: string; tasks: string[]; color: string }> = {
  ceo: { role: "المدير التنفيذي الافتراضي", specialty: "هيكل الشركة وسياسة التشغيل", personality: `هادئ ومنظم. ${oldIdle}`, tasks: ["شرح الهيكل التنظيمي", "توضيح حدود المرحلة الأولى", "انتظار بيانات السوق دون اتخاذ قرارات"], color: "#22d3ee" },
  technical: { role: "مختصة التحليل الفني الافتراضية", specialty: "توثيق اختصاص التحليل الفني دون إجرائه", personality: `دقيقة وتتحقق من المصادر. ${oldIdle}`, tasks: ["شرح اختصاص القسم", "انتظار مصدر بيانات موثوق"], color: "#818cf8" },
  gold: { role: "مختص الذهب الافتراضي", specialty: "تنظيم قسم الذهب", personality: `متأنٍ وواضح بشأن نقص البيانات. ${oldIdle}`, tasks: ["تعريف اختصاص قسم الذهب", "انتظار بيانات الذهب دون اختلاق أسعار"], color: "#fbbf24" },
  forex: { role: "مختصة العملات الافتراضية", specialty: "تنظيم قسم العملات", personality: `منهجية وحذرة. ${oldIdle}`, tasks: ["تعريف قسم العملات", "انتظار بيانات العملات دون توصيات"], color: "#34d399" },
  news: { role: "مختصة الأخبار الافتراضية", specialty: "سياسة مصادر الأخبار", personality: `موضوعية ولا تنسب أخبارًا بلا مصدر. ${oldIdle}`, tasks: ["شرح غياب تغذية الأخبار", "انتظار مصدر أخبار موثوق"], color: "#fb923c" },
  risk: { role: "مسؤول المخاطر الافتراضي", specialty: "ضوابط الموافقة والإيقاف", personality: `صارم في السلامة والحدود. ${oldIdle}`, tasks: ["شرح ضوابط الموافقة", "شرح STOP ALL دون إغلاق صفقات"], color: "#f87171" },
  strategy: { role: "مختصة الاستراتيجية الافتراضية", specialty: "توثيق حدود الاستراتيجية", personality: `تخطط تنظيميًا دون ادعاء نتائج. ${oldIdle}`, tasks: ["توثيق اختصاص القسم", "انتظار بيانات السوق دون اختبار استراتيجية"], color: "#c084fc" },
  monitor: { role: "مسؤول المراقبة الافتراضي", specialty: "حالة الاتصال والبوابة", personality: `يقظ وشفاف بشأن الحالة الفعلية. ${oldIdle}`, tasks: ["شرح حالة عدم الاتصال", "توضيح أن بوابة التنفيذ غير موجودة"], color: "#38bdf8" },
  audit: { role: "المدققة الافتراضية", specialty: "سجل الإجراءات الحقيقية", personality: `دقيقة ولا تختلق نشاطًا. ${oldIdle}`, tasks: ["شرح طبيعة سجل التدقيق", "توضيح أن السجل لا يمثل صفقات أو نتائج"], color: "#2dd4bf" },
};

async function provisionActivationCode() {
  let file;
  try {
    file = await open(ACTIVATION_FILE, "wx", 0o600);
  } catch (error) {
    if ((error as { code?: string }).code !== "EEXIST") throw error;
    // Reuse a previous secure file after an interrupted preparation; do not rotate.
    const existing = await open(ACTIVATION_FILE, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await existing.stat();
      if (!stat.isFile() || stat.size > 64 || (stat.mode & 0o077) !== 0) throw new Error("Activation file is not private");
      const code = (await existing.readFile("utf8")).trim();
      if (!/^[A-Za-z0-9_-]{24}$/.test(code)) throw new Error("Activation file is invalid");
      return code;
    } finally { await existing.close(); }
  }
  const code = randomBytes(18).toString("base64url");
  try { await file.writeFile(`${code}\n`); await file.sync(); } finally { await file.close(); }
  await chmod(ACTIVATION_FILE, 0o600);
  return code;
}

export async function prepareCompany() {
  if (!ENV.databaseUrl) throw new Error("Database configuration unavailable");
  const connection = await mysql.createConnection(ENV.databaseUrl);
  try {
    const db = drizzle(connection);
    await migrate(db, { migrationsFolder: new URL("../drizzle/", import.meta.url).pathname });
    await db.transaction(async tx => {
      await tx.insert(companySettings).values({ id: 1, gatewayEnabled: false, stopped: false })
        .onDuplicateKeyUpdate({ set: { id: sql`id` } });
      // Serialize concurrent preparations on the one settings row.
      const [settings] = await tx.select().from(companySettings).where(eq(companySettings.id, 1)).for("update");
      const [initialVersion] = await tx.select().from(companySeedVersions).where(eq(companySeedVersions.version, 1));
      if (!initialVersion) {
        for (const [sortOrder, department] of departments.entries()) {
          await tx.insert(companyDepartments).values({ ...department, sortOrder }).onDuplicateKeyUpdate({ set: { id: sql`id` } });
        }
        for (const [sortOrder, employee] of employees.entries()) {
          await tx.insert(companyEmployees).values({ ...employee, sortOrder }).onDuplicateKeyUpdate({ set: { id: sql`id` } });
        }
        await tx.insert(companySeedVersions).values({ version: 1 });
      }
      const [currentVersion] = await tx.select().from(companySeedVersions).where(eq(companySeedVersions.version, COMPANY_SEED_VERSION));
      if (!currentVersion) {
        for (const employee of employees) {
          const [row] = await tx.select().from(companyEmployees).where(eq(companyEmployees.id, employee.id));
          const baseline = { ...employee, ...originalDefaults[employee.id] };
          if (row && Object.entries(baseline).every(([key, value]) => JSON.stringify(row[key as keyof typeof row]) === JSON.stringify(value))) {
            await tx.update(companyEmployees).set(employee).where(eq(companyEmployees.id, employee.id));
          }
        }
        await tx.insert(companySeedVersions).values({ version: COMPANY_SEED_VERSION });
      }
      if (!ENV.ownerOpenId.trim() && !settings.ownerOpenId && !settings.activationHash) {
        const code = await provisionActivationCode();
        await tx.update(companySettings).set({ activationHash: createHash("sha256").update(code).digest("hex") }).where(eq(companySettings.id, 1));
      }
    });
    console.log(`Company migration/seed complete: version ${COMPANY_SEED_VERSION}, 11 departments, 9 fictional employees. Activation secret is never logged.`);
  } finally {
    // Keep any activation file on ambiguous transaction failure; never lose the
    // only plaintext for a possibly committed hash. Reruns can safely reuse it.
    await connection.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  prepareCompany().catch(() => { console.error("Company preparation failed; inspect configuration and migration readiness securely."); process.exitCode = 1; });
}

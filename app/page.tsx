import { redirect } from "next/navigation";
import { getSessionOwner } from "@/lib/auth";
import { isSetupComplete } from "@/lib/data";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const db = getDb();
  if (!isSetupComplete(db)) redirect("/setup");
  const session = await getSessionOwner(db);
  redirect(session ? "/dashboard" : "/login");
}

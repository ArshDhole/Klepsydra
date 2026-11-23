"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "../auth";
import { addEvent } from "../data";
import { getDb } from "../db";

export async function clearOutboxAction(): Promise<void> {
  await requireOwner();
  const db = getDb();
  db.prepare("DELETE FROM emails").run();
  addEvent(db, {
    switchId: null,
    type: "outbox.cleared",
  });
  revalidatePath("/outbox");
  redirect("/outbox?cleared=1");
}

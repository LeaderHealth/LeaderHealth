import { getStorage } from "firebase-admin/storage";
import { normalizeAffiliateCode } from "./code";
import { affiliateFirebaseConfigured, affiliateFirestore } from "./firebase";
import {
  MESSAGE_COUNT_LIMIT,
  MESSAGE_LIMIT,
  OPEN_TICKET_LIMIT,
  SUPPORT_PRIORITIES,
  supportAfterClose,
  supportAfterMessage,
  supportAfterReopen,
  supportCategory,
  supportFileFrom,
  supportFileName,
  supportFilePath,
  supportFilesIssue,
  supportPriority,
  supportSubject,
  supportText,
  supportTicketFrom,
  type SupportFile,
  type SupportMessage,
  type SupportSide,
  type SupportTicket,
} from "./support-rules";

const COLLECTION = "supportTickets";

export class SupportError extends Error {
  constructor(public code: "invalid" | "subject" | "message" | "category" | "priority" | "missing" | "limit" | "full" | "status" | "file" | "storage") {
    super(code);
  }
}

function requireDb() {
  if (!affiliateFirebaseConfigured()) throw new SupportError("invalid");
  return affiliateFirestore();
}

function ticketId(value: unknown) {
  return typeof value === "string" && /^[A-Za-z0-9]{10,40}$/.test(value) ? value : null;
}

function storageBucket() {
  return process.env.FIREBASE_STORAGE_BUCKET?.trim() ?? "";
}

export async function listSupportTickets(filter: { code?: string } = {}) {
  if (!affiliateFirebaseConfigured()) return [];
  const db = affiliateFirestore();
  const code = filter.code ? normalizeAffiliateCode(filter.code) : null;
  if (filter.code && !code) return [];
  const query = code ? db.collection(COLLECTION).where("code", "==", code) : db.collection(COLLECTION);
  const snap = await query.get();
  return snap.docs.flatMap((doc) => supportTicketFrom(doc.id, doc.data()) ?? []);
}

/** Reads one ticket. Pass the affiliate code to read only that affiliate's tickets. */
export async function readSupportTicket(idInput: unknown, code?: string) {
  const id = ticketId(idInput);
  if (!id || !affiliateFirebaseConfigured()) return null;
  const doc = await affiliateFirestore().collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  const ticket = supportTicketFrom(doc.id, doc.data() ?? {});
  if (!ticket || (code && ticket.code !== code)) return null;
  return ticket;
}

function message(id: string, from: SupportSide, author: string, text: string, at: string, files: SupportFile[]): SupportMessage {
  return { id, from, author: author.trim().slice(0, 120) || (from === "admin" ? "Leader Health" : "Affiliate"), text, at, files };
}

/** Message text is optional when files are attached. */
function messageText(value: unknown, files: File[]) {
  const text = supportText(value, MESSAGE_LIMIT) ?? "";
  if (!text && files.length === 0) throw new SupportError("message");
  return text;
}

function checkFiles(files: File[]) {
  if (supportFilesIssue(files)) throw new SupportError("file");
}

/** Stores the original bytes, the same way content approval does, so photos and videos keep full quality. */
async function saveSupportFiles(code: string, ticket: string, messageId: string, files: File[]) {
  if (files.length === 0) return [];
  const bucketName = storageBucket();
  if (!bucketName) throw new SupportError("storage");
  affiliateFirestore();
  const bucket = getStorage().bucket(bucketName);
  const saved: SupportFile[] = [];
  try {
    for (const [index, file] of files.entries()) {
      const kind = supportFileFrom(file);
      if (!kind) throw new SupportError("file");
      const bytes = Buffer.from(await file.arrayBuffer());
      if (bytes.length === 0) throw new SupportError("file");
      const path = `support/${code}/${ticket}/${messageId}-${index + 1}.${kind.ext}`;
      if (!supportFilePath(path)) throw new SupportError("storage");
      await bucket.file(path).save(bytes, { contentType: kind.contentType, resumable: false, metadata: { contentType: kind.contentType } });
      saved.push({ path, contentType: kind.contentType, name: supportFileName(file.name, path.split("/").pop() ?? "file"), size: bytes.length, video: kind.video });
    }
  } catch (error) {
    await removeSupportFiles(saved);
    throw error;
  }
  return saved;
}

async function removeSupportFiles(files: SupportFile[]) {
  const bucketName = storageBucket();
  if (!bucketName || files.length === 0) return;
  const bucket = getStorage().bucket(bucketName);
  await Promise.all(
    files.map((file) =>
      bucket
        .file(file.path)
        .delete({ ignoreNotFound: true })
        .catch((error) => console.error("[affiliate] support file cleanup failed", error instanceof Error ? error.message : "unknown")),
    ),
  );
}

export async function createSupportTicket(input: { code: string; name: string; subject: unknown; category: unknown; priority: unknown; text: unknown; files?: File[] }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new SupportError("invalid");
  const subject = supportSubject(input.subject);
  if (!subject) throw new SupportError("subject");
  const category = supportCategory(input.category);
  if (!category) throw new SupportError("category");
  const priority = supportPriority(input.priority);
  if (!priority) throw new SupportError("priority");
  const uploads = input.files ?? [];
  const text = messageText(input.text, uploads);
  checkFiles(uploads);
  const db = requireDb();
  const existing = await db.collection(COLLECTION).where("code", "==", code).get();
  const open = existing.docs.filter((doc) => doc.data().status !== "closed").length;
  if (open >= OPEN_TICKET_LIMIT) throw new SupportError("limit");
  const ref = db.collection(COLLECTION).doc();
  const messageId = db.collection(COLLECTION).doc().id;
  const files = await saveSupportFiles(code, ref.id, messageId, uploads);
  const now = new Date().toISOString();
  const stored = {
    code,
    affiliateName: input.name.trim() || code,
    subject,
    category,
    priority,
    messages: [message(messageId, "affiliate", input.name, text, now, files)],
    createdAt: now,
    updatedAt: now,
    ...supportAfterMessage("affiliate"),
  };
  try {
    await ref.set(stored);
  } catch (error) {
    await removeSupportFiles(files);
    throw error;
  }
  return { id: ref.id, ...stored } satisfies SupportTicket;
}

/** Adds a message from either side. Admins can close the ticket with the same reply. */
export async function addSupportMessage(input: { id: unknown; from: SupportSide; author: string; text: unknown; files?: File[]; code?: string; closeAfter?: boolean }) {
  const id = ticketId(input.id);
  if (!id) throw new SupportError("missing");
  const uploads = input.files ?? [];
  const text = messageText(input.text, uploads);
  checkFiles(uploads);
  const db = requireDb();
  const ref = db.collection(COLLECTION).doc(id);
  const messageId = db.collection(COLLECTION).doc().id;
  let files: SupportFile[] = [];
  if (uploads.length) {
    const current = await readSupportTicket(id, input.code);
    if (!current) throw new SupportError("missing");
    if (current.messages.length >= MESSAGE_COUNT_LIMIT) throw new SupportError("full");
    files = await saveSupportFiles(current.code, id, messageId, uploads);
  }
  try {
    return await db.runTransaction(async (transaction) => {
      const doc = await transaction.get(ref);
      const ticket = doc.exists ? supportTicketFrom(doc.id, doc.data() ?? {}) : null;
      if (!ticket || (input.code && ticket.code !== input.code)) throw new SupportError("missing");
      if (ticket.messages.length >= MESSAGE_COUNT_LIMIT) throw new SupportError("full");
      const now = new Date().toISOString();
      const next = message(messageId, input.from, input.author, text, now, files);
      const change = supportAfterMessage(input.from, input.from === "admin" && input.closeAfter === true);
      transaction.update(ref, { messages: [...ticket.messages, next], updatedAt: now, ...change });
      return { ...ticket, ...change, messages: [...ticket.messages, next], updatedAt: now } satisfies SupportTicket;
    });
  } catch (error) {
    await removeSupportFiles(files);
    throw error;
  }
}

export async function setSupportTicketClosed(input: { id: unknown; by: SupportSide; closed: boolean; code?: string }) {
  const id = ticketId(input.id);
  if (!id) throw new SupportError("missing");
  const db = requireDb();
  const ref = db.collection(COLLECTION).doc(id);
  return db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    const ticket = doc.exists ? supportTicketFrom(doc.id, doc.data() ?? {}) : null;
    if (!ticket || (input.code && ticket.code !== input.code)) throw new SupportError("missing");
    if ((ticket.status === "closed") === input.closed) throw new SupportError("status");
    const now = new Date().toISOString();
    const change = input.closed ? supportAfterClose(input.by) : supportAfterReopen(input.by, ticket.messages[ticket.messages.length - 1].from);
    transaction.update(ref, { updatedAt: now, ...change });
    return { ...ticket, ...change, updatedAt: now } as SupportTicket;
  });
}

/** Changes how urgent an open ticket is. Only the affiliate who opened it can change it. */
export async function setSupportPriority(input: { id: unknown; code: string; priority: unknown }) {
  const id = ticketId(input.id);
  if (!id) throw new SupportError("missing");
  const priority = supportPriority(input.priority);
  if (!priority) throw new SupportError("priority");
  const db = requireDb();
  const ref = db.collection(COLLECTION).doc(id);
  return db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    const ticket = doc.exists ? supportTicketFrom(doc.id, doc.data() ?? {}) : null;
    if (!ticket || ticket.code !== input.code) throw new SupportError("missing");
    if (ticket.status === "closed") throw new SupportError("status");
    if (ticket.priority === priority) return { ticket, raised: false };
    transaction.update(ref, { priority });
    const raised = SUPPORT_PRIORITIES.indexOf(priority) > SUPPORT_PRIORITIES.indexOf(ticket.priority);
    return { ticket: { ...ticket, priority } satisfies SupportTicket, raised };
  });
}

/** Clears the unread flag for the side that just opened the ticket. */
export async function markSupportTicketRead(ticket: SupportTicket, side: SupportSide) {
  const field = side === "admin" ? "adminUnread" : "affiliateUnread";
  if (!ticket[field] || !affiliateFirebaseConfigured()) return;
  await affiliateFirestore().collection(COLLECTION).doc(ticket.id).update({ [field]: false });
}

/** A one-hour link to an attachment. Pass the affiliate code to limit it to that affiliate's tickets. */
export async function signedSupportFileUrl(input: { ticket: unknown; message: unknown; file: unknown; code?: string; download?: boolean }) {
  const ticket = await readSupportTicket(input.ticket, input.code);
  const index = Number(input.file);
  const stored = ticket?.messages.find((item) => item.id === input.message)?.files[index];
  const bucketName = storageBucket();
  if (!stored || !Number.isInteger(index) || !bucketName) return null;
  const file = getStorage().bucket(bucketName).file(stored.path);
  const [exists] = await file.exists();
  if (!exists) return null;
  const safeName = stored.name.replace(/[^\w.\-]+/g, "") || "attachment";
  const [url] = await file.getSignedUrl({
    version: "v4",
    action: "read",
    expires: Date.now() + 60 * 60 * 1000,
    responseDisposition: `${input.download ? "attachment" : "inline"}; filename="${safeName}"`,
  });
  return url;
}

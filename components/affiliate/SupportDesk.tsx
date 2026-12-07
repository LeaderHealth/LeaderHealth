"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { POST_FILE_ACCEPT } from "@/lib/affiliate/post-files";
import {
  SUPPORT_FILE_LIMIT,
  SUPPORT_PRIORITIES,
  supportFileFrom,
  supportFilesIssue,
  supportPriorityDetail,
  supportPriorityLabel,
  type SupportPriority,
} from "@/lib/affiliate/support-rules";
import { Dropdown } from "./Dropdown";
import { MediaExpand, MediaPreview } from "./MediaExpand";
import { QueryLink } from "./QuerySwitch";

const ease = [0.22, 1, 0.36, 1] as const;
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
export const supportPrimaryButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-brown disabled:cursor-wait disabled:opacity-70 ${focusRing}`;
export const supportSecondaryButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 text-sm font-medium text-ink transition-colors hover:bg-background disabled:cursor-wait disabled:opacity-70 ${focusRing}`;
const fieldClass = `w-full rounded-2xl border border-ink/15 bg-white px-4 py-3 text-[15px] text-ink placeholder:text-brown/70 ${focusRing}`;

export type SupportTone = "action" | "waiting" | "closed";

export type SupportFileView = {
  url: string;
  name: string;
  size: number;
  video: boolean;
};

export type SupportMessageView = {
  id: string;
  mine: boolean;
  author: string;
  text: string;
  when: string;
  files: SupportFileView[];
};

const TONES: Record<SupportTone, string> = {
  action: "bg-white text-accent ring-1 ring-inset ring-accent/60",
  waiting: "bg-[#F4EEDC] text-[#6B4E12]",
  closed: "bg-background text-brown",
};

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function SupportStatusPill({ label, tone }: { label: string; tone: SupportTone }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]}`}>{label}</span>;
}

const PRIORITY_STYLES: Record<SupportPriority, { pill: string; bar: string }> = {
  urgent: { pill: "bg-[#e33d4d] text-white", bar: "bg-white" },
  high: { pill: "bg-[#FBE3D3] text-[#8A3B12]", bar: "bg-[#C2571A]" },
  normal: { pill: "bg-background text-ink", bar: "bg-ink/70" },
  low: { pill: "bg-white text-brown ring-1 ring-ink/10", bar: "bg-brown/70" },
};

function PriorityBars({ priority, filled }: { priority: SupportPriority; filled: string }) {
  const level = SUPPORT_PRIORITIES.indexOf(priority) + 1;
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden>
      {SUPPORT_PRIORITIES.map((item, index) => (
        <span key={item} className={`w-[3px] rounded-full ${index < level ? filled : "bg-current opacity-20"}`} style={{ height: `${4 + index * 2.5}px` }} />
      ))}
    </span>
  );
}

export function SupportPriorityBadge({ priority }: { priority: SupportPriority }) {
  const style = PRIORITY_STYLES[priority];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${style.pill}`}>
      <PriorityBars priority={priority} filled={style.bar} />
      {supportPriorityLabel(priority)}
    </span>
  );
}

function PriorityOptions({ name, defaultValue }: { name: string; defaultValue: SupportPriority }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium text-ink">How urgent is it?</legend>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {SUPPORT_PRIORITIES.map((item) => (
          <label
            key={item}
            className="flex cursor-pointer flex-col gap-1.5 rounded-2xl border border-ink/15 bg-white p-3.5 transition-colors duration-200 hover:bg-background/60 has-[:checked]:border-ink has-[:checked]:bg-background has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
          >
            <span className="flex items-center justify-between gap-2">
              <SupportPriorityBadge priority={item} />
              <input type="radio" name={name} value={item} defaultChecked={item === defaultValue} required className="size-4 accent-ink" />
            </span>
            <span className="text-[13px] leading-snug text-brown">{supportPriorityDetail(item)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PriorityPickerField({ value }: { value: SupportPriority }) {
  const { pending } = useFormStatus();
  return (
    <Dropdown
      label="Change urgency"
      name="priority"
      defaultValue={value}
      disabled={pending}
      busy={pending}
      options={[...SUPPORT_PRIORITIES].reverse().map((item) => ({ value: item, label: supportPriorityLabel(item), content: <SupportPriorityBadge priority={item} /> }))}
      onChange={(_, element) => element.closest("form")?.requestSubmit()}
      renderValue={(option) => <span className="whitespace-nowrap">Urgency: {option?.label}</span>}
      triggerClassName="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 bg-white py-2 pr-3.5 pl-4 text-sm font-medium text-ink transition-colors hover:bg-background disabled:cursor-wait disabled:opacity-70"
    />
  );
}

/** Lets the affiliate raise or lower urgency on an open ticket. Saves as soon as a level is picked. */
export function SupportPriorityPicker({ action, hidden, value }: { action: (formData: FormData) => void | Promise<void>; hidden: Record<string, string>; value: SupportPriority }) {
  return (
    <form action={action}>
      {Object.entries(hidden).map(([name, field]) => (
        <input key={name} type="hidden" name={name} value={field} />
      ))}
      <PriorityPickerField key={value} value={value} />
    </form>
  );
}

function PlayBadge() {
  return (
    <span className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
      <span className="grid size-11 place-items-center rounded-full bg-ink/60 text-white backdrop-blur-sm">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
          <path d="M8 5.5v13l11-6.5-11-6.5z" />
        </svg>
      </span>
    </span>
  );
}

function MessageFiles({ files, mine }: { files: SupportFileView[]; mine: boolean }) {
  return (
    <ul className={`flex max-w-[min(36rem,90%)] flex-wrap gap-2 ${mine ? "justify-end" : ""}`} aria-label="Attachments">
      {files.map((file) => (
        <li key={file.url} className="relative">
          <MediaExpand
            src={file.url}
            media={file.video ? "video" : "photo"}
            label={file.name}
            missing="This file couldn’t be loaded. Try again in a moment."
            className={`relative block cursor-zoom-in overflow-hidden rounded-2xl bg-ink/5 ring-1 ring-ink/10 ${focusRing}`}
          >
            <MediaPreview src={file.url} media={file.video ? "video" : "photo"} className="size-36 object-cover sm:size-44" />
            {file.video ? <PlayBadge /> : null}
          </MediaExpand>
          <a
            href={`${file.url}&download=1`}
            aria-label={`Download ${file.name}${file.size ? `, ${formatBytes(file.size)}` : ""}`}
            title={`Download original${file.size ? ` · ${formatBytes(file.size)}` : ""}`}
            className={`absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-white/90 text-ink shadow-sm transition-colors hover:bg-white ${focusRing}`}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SupportThread({ messages, freshId }: { messages: SupportMessageView[]; freshId?: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const last = messages[messages.length - 1]?.id;
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [last]);
  return (
    <div ref={scrollRef} className="max-h-[min(60vh,40rem)] overflow-y-auto overscroll-contain px-1 py-2" tabIndex={0} aria-label="Messages">
      <ol className="flex flex-col gap-4">
        {messages.map((message) => (
          <motion.li
            key={message.id}
            initial={message.id === freshId && !reduce ? { opacity: 0, y: 10 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease }}
            className={`flex flex-col gap-1.5 ${message.mine ? "items-end" : "items-start"}`}
          >
            <span className="px-1 text-xs text-brown">
              {message.author} · {message.when}
            </span>
            {message.text ? (
              <p
                className={`max-w-[min(36rem,90%)] whitespace-pre-wrap break-words rounded-[20px] px-4 py-3 text-[15px] leading-relaxed ${
                  message.mine ? "rounded-br-md bg-ink text-white" : "rounded-bl-md bg-background text-ink"
                }`}
              >
                {message.text}
              </p>
            ) : null}
            {message.files.length ? <MessageFiles files={message.files} mine={message.mine} /> : null}
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

export function SupportSubmit({ children, pendingLabel, name, value, secondary = false }: { children: ReactNode; pendingLabel: string; name?: string; value?: string; secondary?: boolean }) {
  const { pending, data } = useFormStatus();
  const mine = pending && (name ? data?.get(name) === value : !data?.get("close"));
  const uploading = mine && Boolean(data?.getAll("files").some((item) => item instanceof File && item.size > 0));
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-busy={mine || undefined} className={secondary ? supportSecondaryButton : supportPrimaryButton}>
      {mine ? <Spinner /> : null}
      {mine ? (uploading ? "Uploading…" : pendingLabel) : children}
    </button>
  );
}

function Spinner() {
  return <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden />;
}

function submitOnShortcut(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
}

function grow(area: HTMLTextAreaElement) {
  area.style.height = "auto";
  area.style.height = `${Math.min(area.scrollHeight, 320)}px`;
}

type Picked = { key: string; file: File };

let pickedCount = 0;

/** Copies the chosen files into the form's named file input so the form sends the original bytes. */
function fillFileField(form: HTMLFormElement, list: Picked[]) {
  const field = form.querySelector<HTMLInputElement>('input[type="file"][name="files"]');
  if (!field) return;
  const transfer = new DataTransfer();
  for (const item of list) transfer.items.add(item.file);
  field.files = transfer.files;
}

function useSupportFiles() {
  const [items, setItems] = useState<Picked[]>([]);
  const [dragging, setDragging] = useState(false);
  const pickerId = useId();
  const issue = supportFilesIssue(items.map((item) => item.file));

  function add(files: FileList | File[] | null) {
    const list = Array.from(files ?? []).map((file) => {
      pickedCount += 1;
      return { key: `file-${pickedCount}`, file };
    });
    if (list.length) setItems((current) => [...current, ...list]);
  }

  function remove(key: string) {
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    fillFileField(event.currentTarget, items);
    if (issue) event.preventDefault();
  }

  const dropProps = {
    onDragOver(event: DragEvent<HTMLElement>) {
      if (!Array.from(event.dataTransfer.types).includes("Files")) return;
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave(event: DragEvent<HTMLElement>) {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop(event: DragEvent<HTMLElement>) {
      if (!event.dataTransfer.files.length) return;
      event.preventDefault();
      setDragging(false);
      add(event.dataTransfer.files);
    },
  };

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (event.clipboardData.files.length) add(event.clipboardData.files);
  }

  return { items, issue, dragging, pickerId, add, remove, onSubmit, onPaste, dropProps };
}

type SupportFiles = ReturnType<typeof useSupportFiles>;

function FileThumb({ file }: { file: File }) {
  const video = supportFileFrom(file)?.video ?? false;
  const attach = (element: HTMLImageElement | HTMLVideoElement | null) => {
    if (!element) return;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  };
  if (video) return <video ref={attach} muted playsInline preload="metadata" className="size-full object-cover" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={attach} alt="" className="size-full object-cover" />;
}

function FileTray({ files }: { files: SupportFiles }) {
  const { pending } = useFormStatus();
  const reduce = useReducedMotion();
  const total = files.items.reduce((sum, item) => sum + item.file.size, 0);
  return (
    <>
      <input type="file" name="files" multiple hidden tabIndex={-1} aria-hidden />
      <input
        id={files.pickerId}
        type="file"
        multiple
        accept={POST_FILE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          files.add(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <AnimatePresence initial={false}>
        {files.items.length ? (
          <motion.div
            key="tray"
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease }}
            className="overflow-hidden"
          >
            <ul className="relative flex flex-wrap gap-2 pt-1" aria-label="Files to send">
              <AnimatePresence initial={false} mode="popLayout">
                {files.items.map((item) => {
                  const bad = Boolean(supportFilesIssue([item.file]));
                  return (
                    <motion.li
                      key={item.key}
                      layout={!reduce}
                      initial={reduce ? false : { opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.2, ease }}
                      className={`relative flex w-28 flex-col gap-1 ${pending ? "opacity-70" : ""}`}
                    >
                      <span className={`relative block size-28 overflow-hidden rounded-2xl bg-ink/5 ring-1 ${bad ? "ring-2 ring-[#e33d4d]" : "ring-ink/10"}`}>
                        <FileThumb file={item.file} />
                        {supportFileFrom(item.file)?.video ? <PlayBadge /> : null}
                      </span>
                      <span className="truncate text-xs text-ink" title={item.file.name}>
                        {item.file.name}
                      </span>
                      <span className="text-[11px] text-brown">{formatBytes(item.file.size)}</span>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => files.remove(item.key)}
                        aria-label={`Remove ${item.file.name}`}
                        className={`absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-white/95 text-ink shadow-sm transition-colors hover:bg-white disabled:opacity-0 ${focusRing}`}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                          <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            <p className="pt-2 text-xs text-brown" aria-live="polite">
              {files.issue ? (
                <span className="text-[#B4232F]">{files.issue}</span>
              ) : pending ? (
                "Uploading at full quality. Keep this page open until it finishes."
              ) : (
                `${files.items.length} of ${SUPPORT_FILE_LIMIT} files · ${formatBytes(total)} of 200 MB · Sent at full quality`
              )}
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

function AttachButton({ files }: { files: SupportFiles }) {
  const { pending } = useFormStatus();
  const full = files.items.length >= SUPPORT_FILE_LIMIT;
  return (
    <button
      type="button"
      disabled={pending || full}
      onClick={() => document.getElementById(files.pickerId)?.click()}
      className={`inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-ink transition-colors hover:bg-background disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
    >
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.8 1.8 0 01-2.6-2.6l7.9-7.9" />
      </svg>
      {full ? `${SUPPORT_FILE_LIMIT} files attached` : "Attach photo or video"}
    </button>
  );
}

function DropOverlay({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[24px] border-2 border-dashed border-ink/40 bg-white/90 text-sm font-medium text-ink"
        >
          Drop photos or videos to attach
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function SupportComposer({
  action,
  hidden,
  label,
  placeholder,
  submitLabel,
  extra,
  note,
}: {
  action: (formData: FormData) => void | Promise<void>;
  hidden: Record<string, string>;
  label: string;
  placeholder: string;
  submitLabel: string;
  extra?: ReactNode;
  note?: string;
}) {
  const files = useSupportFiles();
  const id = `support-reply-${hidden.id ?? "new"}`;
  return (
    <form action={action} onSubmit={files.onSubmit} {...files.dropProps} className="relative flex flex-col gap-3">
      <DropOverlay show={files.dragging} />
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        name="text"
        required={files.items.length === 0}
        rows={3}
        maxLength={4000}
        placeholder={placeholder}
        onKeyDown={submitOnShortcut}
        onPaste={files.onPaste}
        onInput={(event) => grow(event.currentTarget)}
        className={`${fieldClass} min-h-24 resize-none leading-relaxed`}
      />
      <FileTray files={files} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <AttachButton files={files} />
          <span className="text-xs text-brown">{note ?? "Press Ctrl + Enter to send."}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {extra}
          <SupportSubmit pendingLabel="Sending…">{submitLabel}</SupportSubmit>
        </div>
      </div>
    </form>
  );
}

export function SupportNewTicket({
  action,
  categories,
  note,
  cancelHref,
  hidden = {},
  blocked,
}: {
  action: (formData: FormData) => void | Promise<void>;
  categories: { value: string; label: string }[];
  note: string;
  cancelHref?: string;
  hidden?: Record<string, string>;
  /** Shown in place of the form when a new ticket can't be sent, so nothing typed is lost. */
  blocked?: string;
}) {
  const files = useSupportFiles();
  const topicId = useId();
  if (blocked) {
    return (
      <section aria-labelledby="support-new-title" className="flex flex-col gap-4 rounded-[28px] bg-white p-4 sm:p-6">
        <h3 id="support-new-title" className="text-xl font-medium">
          New ticket
        </h3>
        <p role="status" className="rounded-2xl bg-[#F4EEDC] px-4 py-3 text-sm text-[#6B4E12]">
          {blocked}
        </p>
        {cancelHref ? (
          <QueryLink href={cancelHref} className={`${supportPrimaryButton} self-start`}>
            Go to your open tickets
          </QueryLink>
        ) : null}
      </section>
    );
  }
  return (
    <section aria-labelledby="support-new-title" className="flex flex-col gap-4 rounded-[28px] bg-white p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-4">
        <div className="flex flex-col gap-1">
          <h3 id="support-new-title" className="text-xl font-medium">
            New ticket
          </h3>
          <p className="text-sm text-brown">Tell Leader Health what’s going on. Add screenshots or videos if they help.</p>
        </div>
        {cancelHref ? (
          <QueryLink href={cancelHref} className={`${supportSecondaryButton} min-h-10 px-4`}>
            Cancel
          </QueryLink>
        ) : null}
      </header>
      <form action={action} onSubmit={files.onSubmit} {...files.dropProps} className="relative flex flex-col gap-4">
        <DropOverlay show={files.dragging} />
        {Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-2 text-sm font-medium text-ink">
            <span id={topicId}>Topic</span>
            <Dropdown
              className="flex w-full flex-col gap-1.5"
              labelledBy={topicId}
              name="category"
              required
              requiredMessage="Choose a topic."
              placeholder="Choose a topic"
              options={categories}
              triggerClassName={`${fieldClass} flex w-full items-center gap-2 text-left font-normal transition-colors hover:bg-background/60`}
            />
          </div>
          <label className="flex flex-col gap-2 text-sm font-medium text-ink">
            Subject
            <input name="subject" required maxLength={120} autoComplete="off" placeholder="A short summary" className={fieldClass} />
          </label>
        </div>
        <PriorityOptions name="priority" defaultValue="normal" />
        <label className="flex flex-col gap-2 text-sm font-medium text-ink">
          How can we help?
          <textarea
            name="text"
            required={files.items.length === 0}
            rows={5}
            maxLength={4000}
            placeholder="Share the details, like the month, post, or order it’s about. You can attach screenshots or videos too."
            onKeyDown={submitOnShortcut}
            onPaste={files.onPaste}
            onInput={(event) => grow(event.currentTarget)}
            className={`${fieldClass} min-h-32 resize-none leading-relaxed`}
          />
        </label>
        <FileTray files={files} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <AttachButton files={files} />
            <span className="text-xs text-brown">{note}</span>
          </div>
          <SupportSubmit pendingLabel="Sending…">Send ticket</SupportSubmit>
        </div>
      </form>
    </section>
  );
}

/** Replaces the reply box on a ticket that can't take more messages. */
export function SupportFullNotice({ limit, createHref }: { limit: number; createHref: string }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F4EEDC] px-4 py-3 text-sm text-[#6B4E12]">
      <span>This ticket has reached {limit} messages. Open a new ticket to keep the conversation going.</span>
      <QueryLink href={createHref} className={`${supportPrimaryButton} min-h-10 px-4`}>
        Create support ticket
      </QueryLink>
    </div>
  );
}

/** Refreshes the layout once so the menu badge drops the ticket that was just read. */
export function SupportReadSync() {
  const router = useRouter();
  useEffect(() => {
    router.refresh();
  }, [router]);
  return null;
}

/** Mobile only by default. `always` keeps it on large screens where the list isn't beside the ticket. */
export function SupportBackLink({ href, always = false }: { href: string; always?: boolean }) {
  return (
    <QueryLink href={href} className={`inline-flex min-h-10 items-center gap-1.5 self-start rounded-full px-1 text-sm font-medium text-ink ${always ? "" : "lg:hidden"} ${focusRing}`}>
      <span aria-hidden>←</span> All tickets
    </QueryLink>
  );
}

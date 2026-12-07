import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { environmentAdminProfile } from "@/lib/affiliate/admin-profile";
import { Dropdown } from "@/components/affiliate/Dropdown";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { listSubAdmins, type SubAdminRecord } from "@/lib/affiliate/admins";
import { browserLabelFromAgent } from "@/lib/affiliate/browser-label";
import { listOpenDashboardSessions, type DashboardSessionRecord } from "@/lib/affiliate/dashboard-sessions";
import { reportHandledAffiliateError } from "@/lib/affiliate/report";
import { adminHasFullAccess, adminSessionActor, currentAdminSessionId } from "@/lib/affiliate/session";
import { getAffiliate } from "@/lib/affiliate/store";
import { inviteSubAdminAction, removeSubAdminAction, resendSubAdminInvitationAction, revokeDashboardSessionAction, setSubAdminActiveAction } from "../../actions";
import { ADMIN_ERRORS } from "../../messages";

export const metadata: Metadata = {
  title: "Team",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const buttonClass =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-white hover:bg-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const actionClass =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-ink/20 bg-white px-4 text-sm font-medium text-ink hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const fieldClass =
  "mt-2 w-full min-h-12 rounded-2xl border border-ink/15 bg-white px-4 py-3 text-sm font-normal text-ink placeholder:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function statusLabel(admin: SubAdminRecord) {
  if (!admin.active) return "Inactive";
  if (admin.invitePending) return "Invited";
  return "Active";
}

function statusClass(admin: SubAdminRecord) {
  return admin.active && !admin.invitePending ? "bg-accent text-white" : "border border-ink/20 text-brown";
}

function roleLabel(role: DashboardSessionRecord["role"]) {
  if (role === "owner") return "Main admin";
  if (role === "admin") return "Admin";
  if (role === "sub") return "Sub admin";
  return "Affiliate";
}

function formatSignedIn(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function AdminRow({ admin, self, role }: { admin: SubAdminRecord; self: boolean; role?: string }) {
  return (
    <li className="flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium text-ink">{admin.name || "Invitation sent"}</p>
          {role ? <span className="inline-flex rounded-full border border-ink/20 px-2.5 py-1 text-xs text-brown">{role}</span> : null}
          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs ${statusClass(admin)}`}>{statusLabel(admin)}</span>
        </div>
        <p className="mt-1 break-all text-sm text-brown">{admin.email}</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={`Actions for ${admin.name || admin.email}`}>
        {self ? null : (
          <form action={setSubAdminActiveAction}>
            <input type="hidden" name="id" value={admin.id} />
            <input type="hidden" name="active" value={admin.active ? "false" : "true"} />
            <button type="submit" className={actionClass}>
              {admin.active ? "Deactivate" : "Activate"}
            </button>
          </form>
        )}
        {admin.invitePending && admin.active ? (
          <form action={resendSubAdminInvitationAction}>
            <input type="hidden" name="id" value={admin.id} />
            <button type="submit" className={actionClass}>
              Resend invitation
            </button>
          </form>
        ) : null}
        {self ? null : (
          <form action={removeSubAdminAction}>
            <input type="hidden" name="id" value={admin.id} />
            <button type="submit" className={actionClass}>
              Remove
            </button>
          </form>
        )}
      </div>
    </li>
  );
}

function sessionPerson(
  session: DashboardSessionRecord,
  owner: { name: string; email: string } | null,
  admins: SubAdminRecord[],
  affiliates: Map<string, { name: string; email: string }>,
) {
  if (session.role === "owner") {
    const admin = admins.find((entry) => entry.id === session.subject);
    if (admin) return { name: admin.name || "Main admin", detail: admin.email || "Main admin" };
    return { name: owner?.name || "Main admin", detail: session.subject };
  }
  if (session.role === "admin" || session.role === "sub") {
    const admin = admins.find((entry) => entry.id === session.subject);
    const label = session.role === "admin" ? "Admin" : "Sub admin";
    return { name: admin?.name || label, detail: admin?.email || label };
  }
  const affiliate = affiliates.get(session.subject);
  return { name: affiliate?.name || session.subject, detail: affiliate?.email || session.subject };
}

function BrowserGroup({
  title,
  empty,
  sessions,
  currentSessionId,
  owner,
  admins,
  affiliates,
  hidden,
}: {
  title: string;
  empty: string;
  sessions: DashboardSessionRecord[];
  currentSessionId: string | null;
  owner: { name: string; email: string } | null;
  admins: SubAdminRecord[];
  affiliates: Map<string, { name: string; email: string }>;
  hidden: boolean;
}) {
  if (hidden) return null;
  return (
    <div className="mt-6">
      <h3 className="text-lg font-medium">{title}</h3>
      {sessions.length === 0 ? <p className="mt-3 text-sm text-brown">{empty}</p> : null}
      {sessions.length > 0 ? (
        <ul className="mt-2 divide-y divide-ink/10">
          {sessions.map((session) => {
            const person = sessionPerson(session, owner, admins, affiliates);
            const current = session.id === currentSessionId;
            return (
              <li key={session.id} className="flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-ink">{person.name}</p>
                    <span className="inline-flex rounded-full border border-ink/20 px-2.5 py-1 text-xs text-brown">{roleLabel(session.role)}</span>
                    {current ? <span className="inline-flex rounded-full bg-accent px-2.5 py-1 text-xs text-white">This browser</span> : null}
                  </div>
                  <p className="mt-1 break-all text-sm text-brown">{person.detail}</p>
                  <p className="mt-1 text-sm text-brown">{browserLabelFromAgent(session.userAgent)}</p>
                  <p className="mt-1 text-sm text-brown">Signed in {formatSignedIn(session.createdAt)}</p>
                </div>
                <form action={revokeDashboardSessionAction}>
                  <input type="hidden" name="id" value={session.id} />
                  <button type="submit" className={actionClass}>
                    Sign out
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export default async function AdminTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string; resent?: string; updated?: string; removed?: string; signedout?: string }>;
}) {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");

  const query = await searchParams;
  const error = query.error ? ADMIN_ERRORS[query.error] : "";
  const [owner, adminResult, sessionResult] = await Promise.all([
    environmentAdminProfile(),
    listSubAdmins().then(
      (value) => ({ ok: true as const, value }),
      (caught: unknown) => ({ ok: false as const, caught }),
    ),
    Promise.all([listOpenDashboardSessions(), currentAdminSessionId()]).then(
      (value) => ({ ok: true as const, value }),
      (caught: unknown) => ({ ok: false as const, caught }),
    ),
  ]);
  let admins: SubAdminRecord[] = [];
  let loadError = "";
  let sessions: DashboardSessionRecord[] = [];
  let sessionError = "";
  let currentSessionId: string | null = null;
  if (adminResult.ok) admins = adminResult.value;
  else {
    reportHandledAffiliateError("[affiliate] sub-admin list failed", adminResult.caught);
    loadError = "The team list is unavailable right now.";
  }
  if (sessionResult.ok) {
    [sessions, currentSessionId] = sessionResult.value;
  } else {
    reportHandledAffiliateError("[affiliate] session list failed", sessionResult.caught);
    sessionError = "Signed-in browsers are unavailable right now.";
  }
  const affiliateSessions = [...new Set(sessions.filter((session) => session.role === "affiliate").map((session) => session.subject))];
  const lookedUp = await Promise.all(
    affiliateSessions.map(async (code) => {
      try {
        const affiliate = await getAffiliate(code);
        return affiliate ? ([code, { name: affiliate.name, email: affiliate.email }] as const) : null;
      } catch (caught) {
        reportHandledAffiliateError("[affiliate] session affiliate lookup failed", caught);
        return null;
      }
    }),
  );
  const affiliates = new Map(lookedUp.filter((row): row is readonly [string, { name: string; email: string }] => row != null));

  const teamNotice =
    query.sent === "1"
      ? { query: "sent", message: "Invitation sent. They choose their name, email, and password from that link." }
      : query.resent === "1"
        ? { query: "resent", message: "A new invitation was sent. The previous unused link no longer works." }
        : query.updated === "1"
          ? { query: "updated", message: "That admin's access was updated." }
          : query.removed === "1"
            ? { query: "removed", message: "That admin was removed." }
            : query.signedout === "1"
              ? { query: "signedout", message: "That browser was signed out. Other sign-ins still work." }
              : null;

  return (
    <div className="space-y-6">
      {error ? <TimedNotice message={error} tone="warn" query="error" /> : null}
      {teamNotice ? <TimedNotice message={teamNotice.message} tone="plain" query={teamNotice.query} /> : null}
      <section className="rounded-[28px] bg-white p-4 sm:p-8">
        <h2 className="text-4xl font-medium">Invite an admin</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-taupe">
          Send a link to their inbox. They choose the name, email, and password they will use to sign in. Admins have full access. Sub admins can view the dashboard, but they cannot pay affiliates, invite admins, or invite affiliates.
        </p>
        <form action={inviteSubAdminAction} className="mt-6 grid max-w-xl gap-4">
          <label className="block text-sm font-medium text-ink" htmlFor="team-email">
            Send invitation to
            <input
              id="team-email"
              name="email"
              type="email"
              required
              maxLength={120}
              autoComplete="email"
              placeholder="name@example.com"
              className={fieldClass}
            />
          </label>
          <div className="flex flex-col">
            <span id="team-role-label" className="text-sm font-medium text-ink">
              Access
            </span>
            <Dropdown
              labelledBy="team-role-label"
              name="role"
              defaultValue="sub"
              className="mt-2 flex w-full"
              triggerClassName="flex w-full min-h-12 items-center gap-3 rounded-2xl border border-ink/15 bg-white px-4 py-3 text-left text-sm font-normal text-ink transition-colors hover:bg-background/60"
              options={[
                { value: "admin", label: "Admin" },
                { value: "sub", label: "Sub admin" },
              ]}
            />
          </div>
          <button type="submit" className={`${buttonClass} w-fit`}>
            Send invitation
          </button>
        </form>
      </section>
      <section className="rounded-[28px] bg-white p-4 sm:p-8">
        <h2 className="text-2xl font-medium">Admins</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-taupe">Main admins and admins have the same access. The site account stays a main admin.</p>
        {loadError ? <p className="mt-4 text-sm text-ink">{loadError}</p> : null}
        <ul className="mt-6 divide-y divide-ink/10">
          {owner ? (
            <li className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium text-ink">{owner.name}</p>
                <p className="mt-1 break-all text-sm text-brown">{owner.email}</p>
              </div>
              <p className="text-sm text-brown">Main admin</p>
            </li>
          ) : null}
          {admins
            .filter((admin) => admin.role === "owner" || admin.role === "admin")
            .map((admin) => (
              <AdminRow
                key={admin.id}
                admin={admin}
                self={"id" in actor && actor.id === admin.id}
                role={admin.role === "owner" ? "Main admin" : "Admin"}
              />
            ))}
        </ul>
      </section>
      <section className="rounded-[28px] bg-white p-4 sm:p-8">
        <h2 className="text-2xl font-medium">Sub admins</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-taupe">Sub admins can view the dashboard. They cannot pay affiliates, invite admins, or invite affiliates.</p>
        {loadError ? <p className="mt-4 text-sm text-ink">{loadError}</p> : null}
        <ul className="mt-6 divide-y divide-ink/10">
          {admins
            .filter((admin) => admin.role === "sub")
            .map((admin) => (
              <AdminRow key={admin.id} admin={admin} self={"id" in actor && actor.id === admin.id} />
            ))}
        </ul>
        {admins.filter((admin) => admin.role === "sub").length === 0 && !loadError ? <p className="text-sm text-brown">No sub admins yet.</p> : null}
      </section>
      <section className="rounded-[28px] bg-white p-4 sm:p-8">
        <h2 className="text-2xl font-medium">Signed-in browsers</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-taupe">
          Admin browsers and affiliate browsers are listed separately. Signing one out leaves every other browser and account signed in.
        </p>
        {sessionError ? <p className="mt-4 text-sm text-ink">{sessionError}</p> : null}
        {sessions.length === 0 && !sessionError ? <p className="mt-6 text-sm text-brown">No browsers are signed in.</p> : null}
        <BrowserGroup
          title="Admin browsers"
          empty="No admin browsers are signed in."
          sessions={sessions.filter((session) => session.role !== "affiliate")}
          currentSessionId={currentSessionId}
          owner={owner}
          admins={admins}
          affiliates={affiliates}
          hidden={Boolean(sessionError) || sessions.length === 0}
        />
        <BrowserGroup
          title="Affiliate browsers"
          empty="No affiliate browsers are signed in."
          sessions={sessions.filter((session) => session.role === "affiliate")}
          currentSessionId={currentSessionId}
          owner={owner}
          admins={admins}
          affiliates={affiliates}
          hidden={Boolean(sessionError) || sessions.length === 0}
        />
      </section>
    </div>
  );
}

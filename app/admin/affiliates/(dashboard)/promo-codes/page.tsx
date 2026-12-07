import type { Metadata } from "next";
import { AssignPromoCode, type AssignableAffiliate } from "@/components/affiliate/AssignPromoCode";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { RemovePromoAffiliate } from "@/components/affiliate/RemovePromoAffiliate";
import { LAB_COMMISSIONS_ENABLED } from "@/lib/affiliate/code";
import { formatCents } from "@/lib/affiliate/format";
import { loadRemovedPromoRows, type RemovedPromoRow } from "@/lib/affiliate/removed-promos";
import { memo } from "@/lib/affiliate/memo";
import { AffiliateStoreError, loadAffiliateOverview } from "@/lib/affiliate/store";
import { listPromoCodes, personalPromoForAffiliate, type PromoCodeRow } from "@/lib/genhealth/promocodes";
import { ADMIN_ERRORS } from "../../messages";

export const metadata: Metadata = {
  title: "Promo codes",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function statusClass(label: PromoCodeRow["statusLabel"]) {
  if (label === "Active") return "bg-accent text-white";
  return "border border-ink/30 text-brown";
}

function affiliateName(slug: string, accounts: AssignableAffiliate[]) {
  const account = accounts.find((entry) => entry.code.toLowerCase() === slug.trim().toLowerCase());
  return account?.name || slug;
}

function lockedWithoutAffiliate(promo: PromoCodeRow) {
  return promo.mode === "Locked" && promo.affiliates.length === 0;
}

function AssignmentStatus({ promo, accounts }: { promo: PromoCodeRow; accounts: AssignableAffiliate[] }) {
  const assigned = promo.affiliates.length > 0;
  const label = assigned ? "Assigned" : lockedWithoutAffiliate(promo) ? "No affiliate" : "Available";
  return (
    <div className="mt-3">
      <span
        className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
          assigned ? "bg-accent text-white" : "border border-ink/20 text-brown"
        }`}
      >
        {label}
      </span>
      {assigned ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`Affiliates on ${promo.code}`}>
          {promo.affiliates.map((item) => {
            const name = affiliateName(item.utmSlug, accounts);
            return (
              <li key={item.utmSlug} className="inline-flex max-w-full items-center rounded-full bg-background py-0.5 pr-0.5 pl-2.5 text-xs font-medium text-ink">
                <span className="truncate">{name}</span>
                <RemovePromoAffiliate code={promo.code} affiliate={item.utmSlug} name={name} />
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function lockedHolderLine(promo: PromoCodeRow) {
  if (promo.mode === "Shared" || promo.affiliates.length > 1) {
    return "This code is not locked to one affiliate, so it does not pay anyone.";
  }
  if (promo.mode === "Locked" && promo.affiliates.length === 0) return "Locked, with no affiliate listed.";
  return "";
}

function noticeCode(value: string | undefined) {
  if (!value) return "";
  const code = value.trim();
  if (!code || code.length > 80 || /[\u0000-\u001f]/.test(code)) return "";
  return code;
}

export default async function PromoCodesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; assigned?: string; removed?: string }>;
}) {
  const query = await searchParams;
  const error = query.error ? ADMIN_ERRORS[query.error] : "";
  const assigned = noticeCode(query.assigned);
  const removed = noticeCode(query.removed);

  let codes: PromoCodeRow[] = [];
  let accounts: AssignableAffiliate[] = [];
  let accountsError = "";
  try {
    const [catalog, overviewResult] = await Promise.all([
      memo("promo-codes", () => listPromoCodes()),
      memo("admin-overview", () => loadAffiliateOverview()).then(
        (value) => ({ ok: true as const, value }),
        (caught: unknown) => ({ ok: false as const, caught }),
      ),
    ]);
    codes = catalog.filter((promo) => promo.statusLabel !== "Inactive");
    if (overviewResult.ok) {
      accounts = overviewResult.value.affiliates
        .map((affiliate) => ({
          code: affiliate.code,
          name: affiliate.name,
          promoCode: personalPromoForAffiliate(codes, affiliate.code)?.code ?? "",
        }))
        .sort((left, right) => left.name.localeCompare(right.name));
    } else {
      accountsError = overviewResult.caught instanceof AffiliateStoreError ? overviewResult.caught.message : "Affiliate accounts are unavailable right now.";
    }
  } catch {
    return (
      <p className="rounded-[28px] bg-white px-8 py-6 text-sm text-ink">Promo codes are unavailable right now.</p>
    );
  }

  const ordered = [...codes].sort((left, right) => {
    const leftAssigned = left.affiliates.length > 0 ? 0 : 1;
    const rightAssigned = right.affiliates.length > 0 ? 0 : 1;
    if (leftAssigned !== rightAssigned) return leftAssigned - rightAssigned;
    return left.code.localeCompare(right.code);
  });
  const assignedCount = codes.filter((promo) => promo.affiliates.length > 0).length;
  const lockedEmptyCount = codes.filter(lockedWithoutAffiliate).length;
  const availableCount = codes.length - assignedCount - lockedEmptyCount;
  let removedPromos: RemovedPromoRow[] = [];
  let removedError = "";
  try {
    removedPromos = await loadRemovedPromoRows(codes.map((promo) => promo.code));
  } catch {
    removedError = "Saved promo history is unavailable right now.";
  }

  return (
    <div className="space-y-6">
      {error ? <TimedNotice message={error} tone="warn" query="error" /> : null}
      {assigned ? (
        <TimedNotice message={`Assigned ${assigned}.`} tone="plain" query="assigned">
          <span className="break-all">Assigned <span className="font-medium">{assigned}</span>.</span>
        </TimedNotice>
      ) : null}
      {removed ? (
        <TimedNotice message={`Removed ${removed} from the assigned affiliate.`} tone="plain" query="removed">
          <span className="break-all">Removed <span className="font-medium">{removed}</span> from the assigned affiliate.</span>
        </TimedNotice>
      ) : null}
      {accountsError ? <p className="text-ink">{accountsError}</p> : null}
    <div className="min-w-0 rounded-[28px] bg-white">
      <div className="px-4 pt-4 pb-5">
        <h2 id="promo-codes-title" className="text-2xl font-medium">
          Promo codes
        </h2>
        {codes.length === 0 ? null : (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Promo code totals">
            <li className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1.5 text-sm text-white">
              <span className="font-semibold tabular-nums">{assignedCount}</span>
              Assigned
            </li>
            <li className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-background px-3 py-1.5 text-sm text-ink">
              <span className="font-semibold tabular-nums">{availableCount}</span>
              Available
            </li>
            {lockedEmptyCount > 0 ? (
              <li className="inline-flex items-center gap-2 rounded-full border border-ink/15 px-3 py-1.5 text-sm text-brown">
                <span className="font-semibold tabular-nums text-ink">{lockedEmptyCount}</span>
                {lockedEmptyCount === 1 ? "Needs an affiliate" : "Need an affiliate"}
              </li>
            ) : null}
          </ul>
        )}
        <p className="mt-3 text-sm text-brown">Each code belongs to one affiliate.</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          <li className="rounded-2xl bg-background px-4 py-3">
            <p className="text-sm font-medium text-ink">For customers</p>
            <p className="mt-1 text-sm leading-6 text-brown">The discount applies to the products this code covers.</p>
          </li>
          <li className="rounded-2xl bg-background px-4 py-3">
            <p className="text-sm font-medium text-ink">For affiliates</p>
            <p className="mt-1 text-sm leading-6 text-brown">Commission is paid on lab orders only.</p>
          </li>
          <li className="rounded-2xl bg-background px-4 py-3">
            <p className="text-sm font-medium text-ink">From Gen Health</p>
            <p className="mt-1 text-sm leading-6 text-brown">Codes are created there. Turn one off and it leaves this list. Past sales and clicks stay under Removed.</p>
          </li>
        </ul>
      </div>
      {codes.length === 0 ? (
        <p className="px-4 py-6 text-sm text-brown">No promo codes yet.</p>
      ) : (
        <ul className="mt-2 xl:hidden" aria-labelledby="promo-codes-title">
          {ordered.map((promo) => (
            <li key={promo.code} className="border-t border-ink/10 px-4 py-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="break-all font-medium">{promo.code}</div>
                  <AssignmentStatus promo={promo} accounts={accounts} />
                  {lockedHolderLine(promo) ? <p className="mt-2 text-sm text-brown">{lockedHolderLine(promo)}</p> : null}
                </div>
                <span className={`inline-flex shrink-0 rounded-full px-3 py-1 text-xs font-medium ${statusClass(promo.statusLabel)}`}>
                  {promo.statusLabel}
                </span>
              </div>
              {promo.activeInGenHealth ? <p className="mt-2 text-xs text-brown">Active in Gen Health</p> : null}
              <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 text-sm leading-6">
                <div>
                  <dt className="text-xs text-brown">Mode</dt>
                  <dd className="mt-1">{promo.mode}</dd>
                </div>
                <div>
                  <dt className="text-xs text-brown">Discount</dt>
                  <dd className="mt-1">
                    {promo.discount.kind === "price" ? `Set price ${promo.discount.amount}` : promo.discount.label}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-brown">Scope</dt>
                  <dd className="mt-1">{promo.scope}</dd>
                </div>
                <div>
                  <dt className="text-xs text-brown">Usage</dt>
                  <dd className="mt-1">{promo.usage}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-brown">Valid until</dt>
                  <dd className="mt-1">{promo.validUntil}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-brown">Assign</dt>
                  <dd className="mt-2">
                    <AssignPromoCode
                      code={promo.code}
                      mode={promo.mode}
                      affiliates={promo.affiliates}
                      accounts={accounts}
                    />
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
      {codes.length > 0 ? (
      <table className="mt-4 hidden w-full max-w-full table-fixed border-collapse text-left text-sm leading-6 xl:table" aria-labelledby="promo-codes-title">
        <colgroup>
          <col className="w-[26%]" />
          <col className="w-[8%]" />
          <col className="w-[11%]" />
          <col className="w-[10%]" />
          <col className="w-[12%]" />
          <col className="w-[11%]" />
          <col className="w-[12%]" />
          <col className="w-[10%]" />
        </colgroup>
        <thead className="text-brown">
          <tr>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Promo code</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Mode</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Discount</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Scope</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Usage</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Valid until</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Status</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Assign</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((promo) => (
              <tr key={promo.code} className="border-t border-ink/10">
                <td className="px-4 py-5 align-top">
                  <div className="break-all font-medium">{promo.code}</div>
                  <AssignmentStatus promo={promo} accounts={accounts} />
                  {lockedHolderLine(promo) ? <p className="mt-2 text-sm text-brown">{lockedHolderLine(promo)}</p> : null}
                </td>
                <td className="px-4 py-5 align-top">{promo.mode}</td>
                <td className="break-words px-4 py-5 align-top">
                  {promo.discount.kind === "price" ? (
                    <>
                      <div>Set price</div>
                      <div className="mt-1">{promo.discount.amount}</div>
                    </>
                  ) : (
                    promo.discount.label
                  )}
                </td>
                <td className="break-words px-4 py-5 align-top">{promo.scope}</td>
                <td className="break-words px-4 py-5 align-top">{promo.usage}</td>
                <td className="break-words px-4 py-5 align-top">{promo.validUntil}</td>
                <td className="px-4 py-5 align-top">
                  <span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${statusClass(promo.statusLabel)}`}>
                    {promo.statusLabel}
                  </span>
                  {promo.activeInGenHealth ? <div className="mt-2 leading-5 text-brown">Active in Gen Health</div> : null}
                </td>
                <td className="px-4 py-5 align-top">
                  <AssignPromoCode
                    code={promo.code}
                    mode={promo.mode}
                    affiliates={promo.affiliates}
                    accounts={accounts}
                  />
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      ) : null}
    </div>
    {removedError ? <p className="text-ink">{removedError}</p> : null}
    <RemovedPromoCodes rows={removedPromos} accounts={accounts} />
    </div>
  );
}

function affiliateLabels(codes: string[], accounts: AssignableAffiliate[]) {
  if (codes.length === 0) return "—";
  return codes.map((code) => affiliateName(code, accounts)).join(", ");
}

function RemovedPromoCodes({ rows, accounts }: { rows: RemovedPromoRow[]; accounts: AssignableAffiliate[] }) {
  const empty = rows.length === 0;
  return (
    <div className="min-w-0 rounded-[28px] bg-white">
      <h2 id="removed-promo-codes-title" className="px-4 pt-4 text-2xl font-medium">
        Removed
      </h2>
      <p className="px-4 pt-2 text-sm text-brown">
        {empty
          ? "No recorded orders or clicks for a removed code yet."
          : "These codes are no longer active in Gen Health. Orders, commission, and clicks were recorded on this site. Gen Health usage is not available after a code is removed."}
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-ink/10 px-4 py-5 text-sm leading-6 xl:hidden" aria-labelledby="removed-promo-codes-title">
        {empty ? (
          <>
            <div className="col-span-2">
              <dt className="text-xs text-brown">Promo code</dt>
              <dd className="mt-1">—</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-brown">Affiliate</dt>
              <dd className="mt-1">—</dd>
            </div>
            <div>
              <dt className="text-xs text-brown">Orders</dt>
              <dd className="mt-1">—</dd>
            </div>
            <div>
              <dt className="text-xs text-brown">Commission</dt>
              <dd className="mt-1">—</dd>
            </div>
            <div>
              <dt className="text-xs text-brown">Clicks</dt>
              <dd className="mt-1">—</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-brown">Usage</dt>
              <dd className="mt-1">—</dd>
            </div>
          </>
        ) : (
          rows.map((promo) => (
            <div key={promo.code} className="col-span-2 border-t border-ink/10 pt-5 first:border-t-0 first:pt-0">
              <div className="break-all font-medium">{promo.code}</div>
              <p className="mt-2 text-sm text-brown">{affiliateLabels(promo.affiliateCodes, accounts)}</p>
              <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
                <div>
                  <dt className="text-xs text-brown">Orders</dt>
                  <dd className="mt-1">{promo.orders}</dd>
                </div>
                <div>
                  <dt className="text-xs text-brown">Lab commission</dt>
                  <dd className="mt-1">{LAB_COMMISSIONS_ENABLED ? formatCents(promo.commissionCents) : "Not active"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-brown">Clicks</dt>
                  <dd className="mt-1">{promo.clicks}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-brown">Usage</dt>
                  <dd className="mt-1">—</dd>
                </div>
              </dl>
            </div>
          ))
        )}
      </dl>
      <table className="mt-4 hidden w-full table-fixed border-collapse text-left text-sm leading-6 xl:table" aria-labelledby="removed-promo-codes-title">
        <thead className="text-brown">
          <tr>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Promo code</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Affiliate</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Orders</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Commission</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Clicks</th>
            <th scope="col" className="px-4 py-4 align-bottom font-medium leading-snug">Usage</th>
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr className="border-t border-ink/10">
              <td className="px-4 py-5 align-top">—</td>
              <td className="px-4 py-5 align-top">—</td>
              <td className="px-4 py-5 align-top">—</td>
              <td className="px-4 py-5 align-top">—</td>
              <td className="px-4 py-5 align-top">—</td>
              <td className="px-4 py-5 align-top">—</td>
            </tr>
          ) : (
            rows.map((promo) => (
              <tr key={promo.code} className="border-t border-ink/10">
                <td className="break-all px-4 py-5 align-top font-medium">{promo.code}</td>
                <td className="px-4 py-5 align-top">{affiliateLabels(promo.affiliateCodes, accounts)}</td>
                <td className="px-4 py-5 align-top">{promo.orders}</td>
                <td className="px-4 py-5 align-top">{LAB_COMMISSIONS_ENABLED ? formatCents(promo.commissionCents) : "Not active"}</td>
                <td className="px-4 py-5 align-top">{promo.clicks}</td>
                <td className="px-4 py-5 align-top">—</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

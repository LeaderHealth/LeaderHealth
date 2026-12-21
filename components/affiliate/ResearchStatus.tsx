export function ResearchStatus({ notice, error }: { notice?: string; error?: string }) {
  const message = notice === "saved"
    ? "Saved on this page."
    : notice === "connected"
      ? "DarkUGC is connected."
      : error === "note"
        ? "Save a length, face or faceless, the shape, and a darkugc.com link."
        : error === "creator"
          ? "Save a name and a profile link."
          : error === "darkugc"
            ? "DarkUGC sign-in did not finish. Connect again."
            : error === "search"
              ? "Search for a niche, without a patient name, an order id, or a medication tied to a person."
              : error === "trybe"
                ? "Trybe did not respond. The list stays empty."
                : "";
  if (!message) return null;
  return <p role={error ? "alert" : "status"} className="text-sm text-[#4A3A37]">{message}</p>;
}

const qrHref = "/affiliates/marketing/qr";
const logoPackHref = "/affiliate/share-kit/leaderhealth-logo-pack.zip";
const lightLogo = "/affiliate/share-kit/leaderhealth-wordmark-light.png";
const darkLogo = "/affiliate/share-kit/leaderhealth-wordmark-dark.png";

const outlineButton =
  "inline-flex h-9 items-center justify-center rounded-full border border-[#E4D8D6] bg-white px-4 text-sm font-medium text-ink hover:bg-[#F7F3F2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const darkButton =
  "inline-flex h-9 items-center justify-center rounded-full bg-[#2A1210] px-4 text-sm font-medium text-white hover:bg-[#1C0C0A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

export function ShareKit({ acknowledged }: { acknowledged: boolean }) {
  return (
    <section className="rounded-[24px] bg-white px-5 py-5" aria-labelledby="share-kit-title">
      <h3 id="share-kit-title" className="text-base font-semibold">
        Share kit
      </h3>
      <p className="mt-0.5 text-sm text-[#6B5A57]">Brand files you can use in your posts and stories.</p>
      <div className="mt-4 grid items-stretch gap-4 lg:grid-cols-2">
        <div className="flex items-center rounded-2xl bg-[#F7F3F2] p-4 sm:p-5">
          <div className="flex w-full items-center gap-4">
            {acknowledged ? (
              // The code is personal and served with the portal session, so the image optimizer must not fetch it.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrHref} alt="QR code that opens your tracking link" width={112} height={112} className="size-28 shrink-0 rounded-lg bg-white p-1.5" />
            ) : (
              <div className="flex size-28 shrink-0 items-center justify-center rounded-lg bg-white p-3 text-center text-xs leading-4 text-[#6B5A57]">
                Opens once you accept your agreement.
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold">QR code</p>
              <p className="mt-1 max-w-[16rem] text-sm leading-5 text-[#6B5A57]">Opens your tracking link. Good for stories and print.</p>
              {acknowledged ? (
                <a href={qrHref} download="leaderhealth-tracking-qr.png" className={`mt-3 ${outlineButton}`}>
                  Download PNG
                </a>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-center rounded-2xl bg-[#F7F3F2] p-4 sm:p-5">
          <p className="text-sm font-semibold">Logos</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="flex items-center justify-center rounded-2xl bg-white px-4 py-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={lightLogo} alt="Leader Health logo for light backgrounds" width={1024} height={70} className="h-auto w-full" />
            </div>
            <div className="flex items-center justify-center rounded-2xl bg-[#2A1210] px-4 py-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={darkLogo} alt="Leader Health logo for dark backgrounds" width={1024} height={70} className="h-auto w-full" />
            </div>
          </div>
          <p className="mt-3 text-sm leading-5 text-[#6B5A57]">Light and dark versions, PNG and SVG. Don&apos;t stretch or recolor them.</p>
          <a href={logoPackHref} download className={`mt-3 self-start ${darkButton}`}>
            Download logo pack
          </a>
        </div>
      </div>
    </section>
  );
}

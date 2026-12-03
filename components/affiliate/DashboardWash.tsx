const washes = [
  "radial-gradient(ellipse 46rem 34rem at 14% -6%, rgba(242,198,195,0.95), transparent 70%)",
  "radial-gradient(ellipse 30rem 26rem at 100% 10%, rgba(227,61,77,0.18), transparent 68%)",
  "radial-gradient(ellipse 36rem 30rem at -8% 42%, rgba(201,168,171,0.62), transparent 70%)",
  "radial-gradient(ellipse 32rem 28rem at 92% 54%, rgba(242,198,195,0.78), transparent 70%)",
  "radial-gradient(ellipse 38rem 30rem at 16% 100%, rgba(227,61,77,0.12), transparent 68%)",
  "radial-gradient(ellipse 28rem 24rem at 72% 104%, rgba(201,168,171,0.5), transparent 70%)",
].join(",");

export function DashboardWash() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 bg-background"
      style={{ backgroundImage: washes }}
    />
  );
}

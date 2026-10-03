import "./_group.css";
import {
    ArrowRight,
    Check,
    ChevronDown,
    Clock3,
    ExternalLink,
    Info,
    ShieldCheck,
} from "lucide-react";

const OFFER_URL = "https://widgetaccept.com/offers/widgetpilot-tools";

const steps = [
    {
        number: "01",
        title: "Check that it fits",
        text: "WidgetAccept is for ARCOS Quick Slip callouts only. It can answer and accept the call on your behalf, but can’t guarantee you’ll be awarded the trip.",
    },
    {
        number: "02",
        title: "Check eligibility & start",
        text: "Follow the offer link to WidgetAccept. If eligible, checkout includes a 7-day free trial; a payment method is required. Existing trial eligibility checks still apply.",
    },
    {
        number: "03",
        title: "Finish setup, then choose coverage",
        text: "Complete account setup with WidgetAccept, then decide when to turn coverage on. The service is separate from Widget Pilot Tools’ existing anonymous tools.",
    },
];

const terms = [
    {
        title: "What happens after the free trial?",
        text: "Unless you cancel before the 7-day trial ends, your subscription renews at $30/month. A payment method is required to start the trial.",
    },
    {
        title: "How long is the community rate around?",
        text: "Enrollment is temporary, but there’s no announced end date. WidgetAccept shows current availability before checkout. If you enroll, your $30/month rate continues while that subscription stays active, even if new enrollment closes. This isn’t a lifetime discount per person; a later new subscription isn’t guaranteed the same rate. Existing active subscribers aren’t automatically repriced.",
    },
    {
        title: "How do I cancel?",
        text: "Cancel in WidgetAccept’s Stripe billing portal. Cancel before the 7-day trial ends to avoid the first charge. The portal shows your effective cancellation date.",
    },
];

export function SetupFirst() {
    return (
        <div className="wa-setup-first min-h-[100dvh] bg-[#f4f8f5] text-[#263d3d]">
            <style>{`
                .wa-setup-first {
                    --setup-ink: #183b3c;
                    --setup-teal: #087d70;
                    --setup-line: #dce9e2;
                    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
                }
                .wa-setup-first summary::-webkit-details-marker { display: none; }
                .wa-setup-first .setup-rise { animation: setup-rise .55s both; }
                .wa-setup-first .setup-delay { animation-delay: .1s; }
                @keyframes setup-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
                @media (prefers-reduced-motion: reduce) { .wa-setup-first .setup-rise { animation: none; } }
            `}</style>
            <main className="mx-auto max-w-5xl px-4 py-7 sm:px-8 sm:py-12">
                <header className="mb-7 flex items-center justify-between gap-4">
                    <img
                        src="/__mockup/images/widgetaccept-logo.png"
                        alt="WidgetAccept phone-call logo and wordmark"
                        className="h-auto w-[220px] max-w-[68vw] object-contain"
                    />
                    <span className="hidden rounded-full border border-[#d6e6df] bg-white/80 px-4 py-2 text-xs font-semibold tracking-wide text-[#52706a] sm:inline-flex">
                        A Widget Pilot Tools community offer
                    </span>
                </header>

                <section className="setup-rise overflow-hidden rounded-[28px] border border-[#dbe9e3] bg-white shadow-[0_16px_50px_rgba(25,66,58,0.06)]">
                    <div className="px-6 pb-7 pt-8 sm:px-10 sm:pb-9 sm:pt-11 lg:px-14">
                        <p className="mb-3 text-xs font-bold uppercase tracking-[0.15em] text-[#638078]">
                            A quick setup guide
                        </p>
                        <h1 className="max-w-3xl text-[2.35rem] font-bold leading-[1.08] tracking-[-0.045em] text-[#183b3c] sm:text-5xl">
                            Let Quick Slips reach you—even while you sleep.
                        </h1>
                        <p className="mt-5 max-w-3xl text-base leading-7 text-[#526765] sm:text-lg sm:leading-8">
                            WidgetAccept answers the ARCOS Quick Slip call and accepts it on your behalf. Here’s what to check before getting started.
                        </p>
                    </div>

                    <section className="border-y border-[#dcebe5] bg-[#f7faf7] px-6 py-7 sm:px-10 sm:py-9 lg:px-14" aria-labelledby="setup-heading">
                        <div className="mb-5 flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e4f1eb] text-[#087d70]">
                                <Check className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <div>
                                <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#638078]">Before you begin</p>
                                <h2 id="setup-heading" className="text-xl font-bold tracking-tight text-[#183b3c] sm:text-2xl">Three steps. Your call on when to cover.</h2>
                            </div>
                        </div>

                        <div className="grid gap-3">
                            {steps.map((step) => (
                                <article key={step.number} className="grid gap-3 rounded-2xl border border-[#dce9e2] bg-white p-4 sm:grid-cols-[48px_1fr] sm:gap-4 sm:p-5">
                                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e8f4ef] font-mono text-sm font-bold text-[#087d70]">
                                        {step.number}
                                    </span>
                                    <div>
                                        <h3 className="font-bold text-[#294844]">{step.title}</h3>
                                        <p className="mt-1 text-sm leading-6 text-[#61736e]">{step.text}</p>
                                    </div>
                                </article>
                            ))}
                        </div>
                        <p className="mt-4 flex items-start gap-2 rounded-xl border border-[#e1e9e3] bg-white px-4 py-3 text-sm leading-6 text-[#61736e]">
                            <Info className="mt-1 h-4 w-4 shrink-0 text-[#638078]" aria-hidden="true" />
                            Quick Slips only—not other callout types. An accepted call does not guarantee you’ll be awarded the trip.
                        </p>
                    </section>

                    <section className="bg-[#eaf5ef] px-6 py-8 sm:px-10 sm:py-10 lg:px-14" aria-labelledby="offer-heading">
                        <div className="grid gap-7 lg:grid-cols-[1fr_310px] lg:items-center">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#47716a]">Widget Pilot Tools special price</p>
                                <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                    <h2 id="offer-heading" className="text-4xl font-bold tracking-[-0.05em] text-[#183b3c] sm:text-5xl">
                                        $30<span className="ml-1 text-xl font-semibold tracking-normal text-[#627570]">/ month</span>
                                    </h2>
                                    <span className="text-sm font-semibold text-[#087d70]">40% below the standard $50/month</span>
                                </div>
                                <p className="mt-4 max-w-2xl text-sm leading-6 text-[#526765]">
                                    If eligible, get 7 days free. A payment method is required; after the trial, it renews at $30/month unless you cancel.
                                </p>
                            </div>
                            <div className="rounded-2xl border border-[#cfe2da] bg-white p-5">
                                <div className="flex items-center gap-2 text-sm font-bold text-[#244d47]">
                                    <ShieldCheck className="h-4 w-4 text-[#087d70]" aria-hidden="true" />
                                    The important bits, up front
                                </div>
                                <ul className="mt-4 space-y-2.5 text-sm leading-5 text-[#526765]">
                                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087d70]" aria-hidden="true" />Cancel before trial ends to avoid the first charge</li>
                                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087d70]" aria-hidden="true" />Keep $30/month while your subscription continues</li>
                                </ul>
                            </div>
                        </div>
                        <div className="mt-7 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
                            <a
                                href={OFFER_URL}
                                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#087d70] px-6 py-3 text-center text-base font-bold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-[#066a60] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#9bd4c5] sm:w-auto"
                            >
                                See the $30/month offer
                                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </a>
                            <p className="max-w-md text-xs leading-5 text-[#687b76]">If you have already signed up or used a free trial, you are not eligible for this offer.</p>
                        </div>
                    </section>
                </section>

                <section className="setup-rise setup-delay mx-auto mt-8 max-w-4xl px-1 pb-8" aria-labelledby="details-heading">
                    <div className="mb-4 flex items-center gap-2">
                        <Clock3 className="h-4 w-4 text-[#568078]" aria-hidden="true" />
                        <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#638078]">Good to know before checkout</p>
                    </div>
                    <h2 id="details-heading" className="text-2xl font-bold tracking-tight text-[#183b3c]">Trial, rate & cancellation</h2>
                    <div className="mt-4 divide-y divide-[#dce8e2] rounded-2xl border border-[#dce8e2] bg-white px-5 sm:px-7">
                        {terms.map((term) => (
                            <details key={term.title} className="group py-4">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#294844] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#64a99b]">
                                    {term.title}
                                    <ChevronDown className="h-4 w-4 shrink-0 text-[#52877d] transition-transform group-open:rotate-180" aria-hidden="true" />
                                </summary>
                                <p className="mt-3 max-w-3xl text-sm leading-6 text-[#61736e]">{term.text}</p>
                            </details>
                        ))}
                    </div>
                    <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-[#75847f]">
                        <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        WidgetAccept handles account setup, trial eligibility, billing, and confirmation of the current offer.
                    </p>
                </section>
            </main>
        </div>
    );
}
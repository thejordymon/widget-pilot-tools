import "./_group.css";
import {
    ArrowRight,
    Check,
    ChevronDown,
    Clock3,
    ExternalLink,
    Info,
    PhoneCall,
    ShieldCheck,
} from "lucide-react";

const OFFER_URL = "https://widgetaccept.com/offers/widgetpilot-tools";

const setupSteps = [
    {
        title: "Start your account",
        text: "Create a WidgetAccept account and start the 7-day trial if you’re eligible.",
    },
    {
        title: "Claim your private number",
        text: "Activate the plan to get the number WidgetAccept will use for Quick Slip calls.",
    },
    {
        title: "Add it to ARCOS",
        text: "Follow WidgetAccept’s setup guide, then turn coverage on whenever you want it.",
    },
];

const terms = [
    {
        title: "Who can try it?",
        text: "Eligible customers get a 7-day free trial. A payment method is required. WidgetAccept’s existing trial eligibility checks still apply, and this offer link can’t bypass them.",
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

export function Friendly() {
    return (
        <div className="wa-friendly min-h-[100dvh] bg-[#f5f9f7] text-[#263d3d]">
            <style>{`
                .wa-friendly {
                    --wa-ink: #183b3c;
                    --wa-teal: #087d70;
                    --wa-soft: #e8f4ef;
                    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
                }
                .wa-friendly summary::-webkit-details-marker { display: none; }
                .wa-friendly .wa-fade { animation: wa-rise .55s both; }
                .wa-friendly .wa-fade-delay { animation-delay: .1s; }
                @keyframes wa-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
                @media (prefers-reduced-motion: reduce) { .wa-friendly .wa-fade { animation: none; } }
            `}</style>
            <main className="mx-auto max-w-5xl px-4 py-7 sm:px-8 sm:py-12">
                <div className="mb-7 flex items-center justify-between gap-4">
                    <img
                        src="/__mockup/images/widgetaccept-logo.png"
                        alt="WidgetAccept phone-call logo and wordmark"
                        className="h-auto w-[220px] max-w-[68vw] object-contain"
                    />
                    <span className="hidden rounded-full border border-[#d6e6df] bg-white/80 px-4 py-2 text-xs font-semibold tracking-wide text-[#52706a] sm:inline-flex">
                        A Widget Pilot Tools community offer
                    </span>
                </div>

                <section className="wa-fade overflow-hidden rounded-[28px] border border-[#dbe9e3] bg-white shadow-[0_16px_50px_rgba(25,66,58,0.06)]">
                    <div className="px-6 py-8 sm:px-10 sm:py-11 lg:px-14">
                        <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-[#e7f4ef] px-3.5 py-2 text-xs font-bold text-[#176a5e]">
                            <PhoneCall className="h-4 w-4" aria-hidden="true" />
                            A separate, optional service
                        </div>
                        <h1 className="max-w-3xl text-[2.35rem] font-bold leading-[1.08] tracking-[-0.045em] text-[#183b3c] sm:text-5xl">
                            Auto Accept for Quick Slips
                        </h1>
                        <p className="mb-3 mt-5 text-xs font-bold uppercase tracking-[0.13em] text-[#638078]">
                            Why I built it
                        </p>
                        <p className="max-w-3xl text-base leading-7 text-[#526765] sm:text-lg sm:leading-8">
                            Did you know that about 40% of Quick Slips are
                            covered between 10 p.m. and 6 a.m.? Have you ever woken
                            up to 15 missed ARCOS calls, even though you were
                            ready to fly and only missed them because you were
                            asleep? Sometimes, the trip doesn’t even report
                            until the afternoon.
                        </p>
                        <p className="mt-4 max-w-3xl text-base leading-7 text-[#526765] sm:text-lg sm:leading-8">
                            That’s the problem I wanted to solve, so I built
                            WidgetAccept. With coverage on, it answers ARCOS
                            Quick Slip callouts on a private WidgetAccept
                            number and accepts on your behalf. It can’t
                            guarantee you’ll be awarded the trip, but you
                            don’t have to stay awake just to answer the call.
                        </p>
                        <p className="mt-3 text-sm leading-6 text-[#71817c]">
                            It’s its own subscription. Widget Pilot Tools still
                            works anonymously, with no WidgetAccept account.
                        </p>
                    </div>

                    <div className="border-y border-[#dcebe5] bg-[#f1f8f5] px-6 py-7 sm:px-10 sm:py-9 lg:px-14">
                        <div className="grid gap-7 lg:grid-cols-[1fr_310px] lg:items-center">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#47716a]">
                                    Community price
                                </p>
                                <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                    <h2 className="text-4xl font-bold tracking-[-0.05em] text-[#183b3c] sm:text-5xl">
                                        $30
                                        <span className="ml-1 text-xl font-semibold tracking-normal text-[#627570]">
                                            / month
                                        </span>
                                    </h2>
                                    <span className="text-sm font-semibold text-[#087d70]">
                                        40% below the standard $50/month
                                    </span>
                                </div>
                                <p className="mt-4 max-w-2xl text-sm leading-6 text-[#526765]">
                                    If eligible, you’ll get 7 days free. A payment
                                    method is required; after the trial, it renews
                                    at $30/month unless you cancel.
                                </p>
                            </div>
                            <div className="rounded-2xl border border-[#cfe2da] bg-white p-5">
                                <div className="flex items-center gap-2 text-sm font-bold text-[#244d47]">
                                    <ShieldCheck className="h-4 w-4 text-[#087d70]" aria-hidden="true" />
                                    The important bits, up front
                                </div>
                                <ul className="mt-4 space-y-2.5 text-sm leading-5 text-[#526765]">
                                    <li className="flex gap-2">
                                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087d70]" aria-hidden="true" />
                                        Cancel before trial ends to avoid the first charge
                                    </li>
                                    <li className="flex gap-2">
                                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087d70]" aria-hidden="true" />
                                        Keep $30/month while your subscription continues
                                    </li>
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
                            <p className="max-w-md text-xs leading-5 text-[#687b76]">
                                No code needed—WidgetAccept approves the price
                                automatically. You’ll continue there to create an
                                account and confirm current availability.
                            </p>
                        </div>
                    </div>

                    <div className="grid gap-0 lg:grid-cols-[1.08fr_.92fr]">
                        <section className="border-b border-[#e3ece8] px-6 py-8 sm:px-10 lg:border-b-0 lg:border-r lg:px-12 lg:py-10" aria-labelledby="setup-heading">
                            <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#638078]">Getting started</p>
                            <h2 id="setup-heading" className="mt-2 text-2xl font-bold tracking-tight text-[#183b3c]">Three simple steps</h2>
                            <ol className="mt-6 space-y-5">
                                {setupSteps.map((step, index) => (
                                    <li key={step.title} className="flex gap-4">
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e6f2ed] text-sm font-bold text-[#087d70]">
                                            {index + 1}
                                        </span>
                                        <div>
                                            <h3 className="text-sm font-bold text-[#294844]">{step.title}</h3>
                                            <p className="mt-1 text-sm leading-6 text-[#61736e]">{step.text}</p>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </section>
                        <section className="bg-[#fbfcfa] px-6 py-8 sm:px-10 lg:px-10 lg:py-10" aria-labelledby="scope-heading">
                            <div className="flex items-start gap-3">
                                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#edf3ed] text-[#607963]">
                                    <Info className="h-5 w-5" aria-hidden="true" />
                                </span>
                                <div>
                                    <h2 id="scope-heading" className="text-lg font-bold text-[#294844]">Just so it’s clear</h2>
                                    <p className="mt-2 text-sm leading-6 text-[#61736e]">
                                        WidgetAccept handles ARCOS Quick Slip callouts only—not other callout types. It doesn’t guarantee you’ll be awarded a trip.
                                    </p>
                                </div>
                            </div>
                            <div className="mt-6 rounded-xl border border-[#e1e9e3] bg-white px-4 py-3 text-sm leading-6 text-[#61736e]">
                                You decide when to turn coverage on. The service is separate from the existing anonymous tools.
                            </div>
                        </section>
                    </div>
                </section>

                <section className="wa-fade wa-fade-delay mx-auto mt-8 max-w-4xl px-1 pb-8" aria-labelledby="terms-heading">
                    <div className="mb-4 flex items-center gap-2">
                        <Clock3 className="h-4 w-4 text-[#568078]" aria-hidden="true" />
                        <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#638078]">A few details worth knowing</p>
                    </div>
                    <h2 id="terms-heading" className="text-2xl font-bold tracking-tight text-[#183b3c]">Before you decide</h2>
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
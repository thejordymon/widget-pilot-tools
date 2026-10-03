import "./_group.css";
import {
    ArrowUpRight,
    Check,
    ChevronDown,
    PhoneCall,
    ShieldCheck,
} from "lucide-react";

const WIDGETACCEPT_OFFER_URL =
    "https://widgetaccept.com/offers/widgetpilot-tools";

const steps = [
    "Create your WidgetAccept account and start the trial if eligible.",
    "Activate your plan and claim your private WidgetAccept number.",
    "Add that number to ARCOS following WidgetAccept's setup guide, then turn coverage on when you want it.",
];

const faqs = [
    {
        question: "Is this included with Widget Pilot Tools?",
        answer: "No. WidgetAccept is a separate optional subscription. The existing tools remain available without a WidgetAccept account.",
    },
    {
        question: "Does it accept every ARCOS call?",
        answer: "No. It handles Quick Slip callouts only, not all coverage types.",
    },
    {
        question: "Do I need a discount code?",
        answer: "No. Use the offer link; WidgetAccept confirms the approved price and applies it automatically when you subscribe.",
    },
    {
        question: "Can I get another free trial if I had one before?",
        answer: "The existing introductory-trial checks apply. Eligibility is confirmed by WidgetAccept; using this referral link does not bypass them.",
    },
    {
        question: "What happens when the offer closes?",
        answer: "New discounted enrollment stops. Existing enrolled subscriptions keep their $30/month rate while they continue. WidgetAccept shows current availability before checkout.",
    },
    {
        question: "Can I cancel?",
        answer: "Yes, from WidgetAccept's Stripe billing portal. WidgetAccept shows the effective cancellation date. A later new subscription is subject to offers then available.",
    },
];

function WidgetAcceptPage() {
    return (
        <article className="mx-auto max-w-5xl space-y-8">
            <header className="overflow-hidden rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 via-white to-indigo-50">
                <div className="grid gap-8 p-6 sm:p-9 md:grid-cols-[1fr_auto] md:items-center md:p-12">
                    <div>
                        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white/80 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-blue-800">
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            Separate, optional subscription
                        </div>
                        <h1 className="max-w-2xl text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl md:text-5xl">
                            Sleep through the Quick Slip call.
                        </h1>
                        <p className="mt-5 max-w-2xl text-base leading-7 text-slate-700 sm:text-lg">
                            WidgetAccept answers ARCOS Quick Slip callouts on a
                            private phone number and handles the acceptance
                            steps for you. It is a separate subscription
                            service; using Widget Pilot Tools does not require a
                            WidgetAccept account.
                        </p>
                    </div>
                    <div className="hidden h-36 w-36 items-center justify-center rounded-[2rem] border border-blue-100 bg-white/80 text-blue-700 shadow-sm md:flex">
                        <PhoneCall
                            className="h-16 w-16"
                            strokeWidth={1.4}
                            aria-hidden="true"
                        />
                    </div>
                </div>
            </header>

            <section
                aria-labelledby="how-it-works"
                className="grid gap-6 md:grid-cols-[0.85fr_1.15fr]"
            >
                <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">
                        A few simple steps
                    </p>
                    <h2
                        id="how-it-works"
                        className="mt-2 text-2xl font-bold text-slate-900"
                    >
                        How it works
                    </h2>
                    <ol className="mt-6 space-y-5">
                        {steps.map((step, index) => (
                            <li key={step} className="flex gap-4">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-800">
                                    {index + 1}
                                </span>
                                <p className="pt-1 text-sm leading-6 text-slate-700">
                                    {step}
                                </p>
                            </li>
                        ))}
                    </ol>
                </div>
                <aside
                    className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-amber-50/80 p-6 sm:p-8"
                    aria-label="Service scope"
                >
                    <div>
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-amber-800">
                            Know the scope
                        </p>
                        <h2 className="mt-2 text-2xl font-bold text-slate-900">
                            Quick Slip callouts only.
                        </h2>
                        <p className="mt-4 text-sm leading-6 text-slate-700">
                            Other callout types are not accepted. WidgetAccept
                            does not guarantee that you will be awarded a trip.
                        </p>
                    </div>
                    <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200/80 bg-white/70 p-4 text-sm leading-6 text-slate-700">
                        <Check
                            className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                            aria-hidden="true"
                        />
                        You decide when to turn coverage on.
                    </div>
                </aside>
            </section>

            <section
                aria-labelledby="community-offer"
                className="overflow-hidden rounded-2xl border-2 border-blue-200 bg-blue-50/70"
            >
                <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-800">
                            Widget Pilot Tools community rate
                        </p>
                        <h2
                            id="community-offer"
                            className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900"
                        >
                            $30
                            <span className="text-lg font-semibold text-slate-600">
                                /month
                            </span>
                        </h2>
                        <p className="mt-1 text-sm font-semibold text-blue-800">
                            40% below WidgetAccept's standard $50/month rate.
                        </p>
                        <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-700">
                            Eligible customers receive a 7-day free trial.
                            After the trial, the subscription renews at
                            $30/month unless canceled. A payment method is
                            required.
                        </p>
                    </div>
                    <div className="w-full rounded-xl border border-blue-200 bg-white p-5 lg:max-w-xs">
                        <p className="text-sm font-bold text-slate-900">
                            Keep the rate while you continue
                        </p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">
                            Keep the $30/month rate for as long as your
                            subscription continues, even after new enrollment
                            closes.
                        </p>
                    </div>
                </div>
                <div className="border-t border-blue-200 bg-white/65 px-6 py-5 sm:px-8">
                    <ul className="grid gap-x-8 gap-y-3 text-sm leading-6 text-slate-700 md:grid-cols-2">
                        <li>
                            Enrollment is temporary, with no announced end
                            date.
                        </li>
                        <li>
                            This is not a lifetime discount per person, and a
                            new subscription after the previous one ends is not
                            guaranteed the same rate.
                        </li>
                        <li>
                            Existing active subscribers are not automatically
                            repriced by this link.
                        </li>
                        <li>
                            Cancel through WidgetAccept's Stripe billing portal.
                            Cancel before the trial ends to avoid the first
                            subscription charge.
                        </li>
                    </ul>
                    <div className="mt-6">
                        <a
                            href={WIDGETACCEPT_OFFER_URL}
                            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-center text-base font-bold text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-blue-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 sm:w-auto"
                        >
                            Get the $30/month community offer
                            <ArrowUpRight
                                className="h-5 w-5"
                                aria-hidden="true"
                            />
                        </a>
                        <p className="mt-3 max-w-xl text-xs leading-5 text-slate-600">
                            You'll continue to WidgetAccept to create an
                            account and confirm the current offer before
                            checkout.
                        </p>
                    </div>
                </div>
            </section>

            <section
                aria-labelledby="widgetaccept-faq"
                className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
            >
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">
                    Good to know
                </p>
                <h2
                    id="widgetaccept-faq"
                    className="mt-2 text-2xl font-bold text-slate-900"
                >
                    Questions, answered.
                </h2>
                <div className="mt-5 divide-y divide-slate-200">
                    {faqs.map(({ question, answer }) => (
                        <details key={question} className="group py-4">
                            <summary className="cursor-pointer list-none pr-8 text-sm font-semibold text-slate-900 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">
                                <span className="flex items-center justify-between gap-4">
                                    {question}
                                    <ChevronDown
                                        className="h-4 w-4 shrink-0 text-blue-600 transition-transform group-open:rotate-180"
                                        aria-hidden="true"
                                    />
                                </span>
                            </summary>
                            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                                {answer}
                            </p>
                        </details>
                    ))}
                </div>
            </section>
        </article>
    );
}

export function Current() {
    return (
        <div className="widgetaccept-current-page min-h-screen bg-gray-50 font-sans">
            <main className="p-4 sm:p-8">
                <div className="mx-auto max-w-7xl">
                    <WidgetAcceptPage />
                </div>
            </main>
        </div>
    );
}
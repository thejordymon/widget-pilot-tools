import {
    ArrowRight,
    Check,
} from "lucide-react";

const OFFER_URL = "https://widgetaccept.com/offers/widgetpilot-tools";

export default function WidgetAcceptPage() {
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
            <article className="mx-auto max-w-5xl px-4 py-7 sm:px-8 sm:py-12">
                <div className="mb-7 flex items-center justify-between gap-4">
                    <img
                        src="/widgetaccept-logo.png"
                        alt="WidgetAccept phone-call logo and wordmark"
                        className="h-auto w-[220px] max-w-[68vw] object-contain"
                    />
                    <span className="hidden rounded-full border border-[#d6e6df] bg-white/80 px-4 py-2 text-xs font-semibold tracking-wide text-[#52706a] sm:inline-flex">
                        A Widget Pilot Tools community offer
                    </span>
                </div>

                <section className="wa-fade overflow-hidden rounded-[28px] border border-[#dbe9e3] bg-white shadow-[0_16px_50px_rgba(25,66,58,0.06)]">
                    <div className="px-6 py-8 sm:px-10 sm:py-11 lg:px-14">
                        <h1 className="max-w-3xl text-[2.35rem] font-bold leading-[1.08] tracking-[-0.045em] text-[#183b3c] sm:text-5xl">Widget Accept: Auto Accept for Quick Slips</h1>
                        <p className="mb-3 mt-5 text-xs font-bold uppercase tracking-[0.13em] text-[#638078]">
                            Why I built it
                        </p>
                        <p className="max-w-3xl text-base leading-7 text-[#526765] sm:text-lg sm:leading-8">Did you know that ~40% of Quick Slips are covered between 10 p.m. and 6 a.m.? Have you ever woken up to 15 missed ARCOS calls that you would have accepted but you were asleep? Often, the trip doesn’t even report until the afternoon!</p>
                        <p className="mt-4 max-w-3xl text-base leading-7 text-[#526765] sm:text-lg sm:leading-8 font-semibold">That’s why I built WidgetAccept. It answers the ARCOS Quick Slip call and accepts it on your behalf. It can’t guarantee you’ll be awarded the trip, but you don’t have to wake up every 20 minutes during the night just to respond to the callout. Here comes QS#2, #3...#8!</p>
                        <p className="mt-3 text-[#71817c] text-[18px]">Due to the complexity of the problem, I couldn't build it into Widget Pilot Tools directly. It requires user credentials (Don't worry, I don't require any personal info beyond an email) - and yes, it does cost money because it costs me money to run. Keep in mind, its not simply a useful tool - it will make you money. The first extra QS you fly will pay for this tool many times over.</p>
                        <p className="mt-4 max-w-3xl text-base leading-7 text-[#526765] sm:text-lg sm:leading-8 font-semibold">As a thank-you for being part of Widget Pilot Tools, I am offering WidgetAccept for $10/month, 80% off its standard $50/month price by using the link below.</p>
                    </div>

                    <section className="border-y border-[#dcebe5] bg-[#fbfcfa] px-6 py-8 sm:px-10 sm:py-9 lg:px-14" aria-labelledby="how-it-works-heading">
                        <div className="mb-5">
                            <h2 id="how-it-works-heading" className="mt-2 text-2xl font-bold tracking-tight text-[#183b3c]">
                                How Widget Accept works
                            </h2>
                        </div>
                        <p className="mb-3 text-sm leading-6 text-[#61736e]">
                            Enter your Quick Slip in iCrew with your desired rotation parameters.
                        </p>
                        <ol className="grid gap-3 md:grid-cols-3">
                            <li className="rounded-2xl border border-[#dce9e2] bg-white p-5">
                                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8f4ef] font-mono text-sm font-bold text-[#087d70]">1</span>
                                <h3 className="mt-4 font-bold text-[#294844]">ARCOS calls your personal WidgetAccept number</h3>
                                <p className="mt-2 text-sm leading-6 text-[#61736e]">The QS call comes to us instead of waking you.</p>
                            </li>
                            <li className="rounded-2xl border border-[#dce9e2] bg-white p-5">
                                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8f4ef] font-mono text-sm font-bold text-[#087d70]">2</span>
                                <h3 className="mt-4 font-bold text-[#294844]">We accept the Quick Slip on your behalf</h3>
                                <p className="mt-2 text-sm leading-6 text-[#61736e]">WidgetAccept listens and responds affirmatively to the callout.</p>
                            </li>
                            <li className="rounded-2xl border border-[#dce9e2] bg-white p-5">
                                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8f4ef] font-mono text-sm font-bold text-[#087d70]">3</span>
                                <h3 className="mt-4 font-bold text-[#294844]">You sleep uninterrupted</h3>
                                <p className="mt-2 text-sm leading-6 text-[#61736e]">Wake up rested with the Quick Slip you wanted.</p>
                            </li>
                        </ol>
                        <p className="mt-4 rounded-xl border border-[#e1e9e3] bg-white px-4 py-3 text-sm leading-6 text-[#61736e]">
                            Quick Slip only. Other coverage types are logged and ended. Use your iCrew filters to target trips you actually want and are able to fly. You are responsible for any awarded trips.
                        </p>
                    </section>

                    <div className="border-y border-[#dcebe5] bg-[#f1f8f5] px-6 py-7 sm:px-10 sm:py-9 lg:px-14">
                        <div className="grid gap-7 lg:grid-cols-[1fr_310px] lg:items-center">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#47716a]">Widget Pilot Tools Special Price</p>
                                <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                    <h2 className="whitespace-nowrap text-4xl font-bold tracking-[-0.05em] text-[#183b3c] sm:text-5xl">
                                        $10
                                        <span className="ml-1 text-xl font-semibold tracking-normal text-[#627570]">
                                            / month
                                        </span>
                                    </h2>
                                    <span className="text-sm font-semibold text-[#087d70]">
                                        80% below the standard $50/month
                                    </span>
                                </div>
                                <p className="mt-4 max-w-2xl text-sm leading-6 text-[#526765]">The link below will take you to WidgetAccept to create your account. The offer will apply automatically.</p>
                            </div>
                            <div className="rounded-2xl border border-[#cfe2da] bg-white p-5 pt-[6px] pb-[6px]">
                                <ul className="mt-4 space-y-2.5 text-sm leading-5 text-[#526765]">
                                    <li className="flex gap-2">
                                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087d70]" aria-hidden="true" />
                                        Start with a 30-day free trial, if eligible
                                    </li>
                                    <li className="flex gap-2">
                                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087d70]" aria-hidden="true" />
                                        Cancel before trial ends to avoid the first charge
                                    </li>
                                    <li className="flex gap-2">
                                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087d70]" aria-hidden="true" />
                                        Keep $10/month while your subscription continues
                                    </li>
                                </ul>
                            </div>
                        </div>
                        <div className="mt-7 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
                            <a
                                href={OFFER_URL}
                                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#087d70] px-6 py-3 text-center text-base font-bold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-[#066a60] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#9bd4c5] sm:w-auto"
                            >
                                Get the $10/month offer
                                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </a>
                            <p className="max-w-md text-xs leading-5 text-[#687b76]">If you have already signed up or used a free trial, you are not eligible for this offer.</p>
                        </div>
                    </div>

                    <section className="bg-[#fbfcfa] px-6 py-7 sm:px-10 sm:py-8" aria-labelledby="more-info-heading">
                        <h2 id="more-info-heading" className="text-lg font-bold text-[#294844]">
                            Want more info?
                        </h2>
                        <p className="mt-2 text-sm leading-6 text-[#61736e]">
                            Visit WidgetAccept or read the frequently asked questions.
                        </p>
                        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                            <a
                                href="https://widgetaccept.com"
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#cfe2da] bg-white px-5 py-2.5 text-sm font-semibold text-[#245b52] transition hover:bg-[#f5f9f7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#9bd4c5]"
                            >
                                WidgetAccept.com
                                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </a>
                            <a
                                href="https://widgetaccept.com/faq"
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#cfe2da] bg-white px-5 py-2.5 text-sm font-semibold text-[#245b52] transition hover:bg-[#f5f9f7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#9bd4c5]"
                            >
                                Frequently asked questions
                                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </a>
                        </div>
                    </section>
                </section>

            </article>
        </div>
    );
}
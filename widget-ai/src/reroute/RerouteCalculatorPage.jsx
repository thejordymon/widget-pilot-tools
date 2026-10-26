import React, { useRef, useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Check,
    ChevronDown,
    Clipboard,
} from "lucide-react";
import { REROUTE_SYSTEM_PROMPT } from "./archivedPrompt";

const RerouteCalculatorPage = ({ onBack }) => {
    const [copyState, setCopyState] = useState("idle");
    const promptRef = useRef(null);
    const promptDetailsRef = useRef(null);

    const copyPrompt = async () => {
        try {
            if (!navigator.clipboard?.writeText) {
                throw new Error("Clipboard API unavailable");
            }
            await navigator.clipboard.writeText(REROUTE_SYSTEM_PROMPT);
            setCopyState("copied");
        } catch {
            if (promptDetailsRef.current) promptDetailsRef.current.open = true;
            setCopyState("manual");
            window.setTimeout(() => {
                promptRef.current?.focus();
                promptRef.current?.select();
            }, 0);
        }
    };

    const selectPrompt = () => {
        if (promptDetailsRef.current) promptDetailsRef.current.open = true;
        promptRef.current?.focus();
        promptRef.current?.select();
        setCopyState("manual");
    };

    return (
        <main className="min-h-[100dvh] bg-[#f3f5f2] px-4 py-7 text-[#263b47] sm:px-7 sm:py-10">
            <div className="mx-auto max-w-5xl">
                <button
                    type="button"
                    onClick={onBack}
                    className="mb-7 inline-flex items-center gap-2 rounded-md px-2 py-2 text-sm font-semibold text-[#526a72] transition-colors hover:bg-[#e6ece8] hover:text-[#173b4b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b87e3d]"
                >
                    <ArrowLeft size={16} aria-hidden="true" />
                    Back to tools
                </button>

                <header className="relative overflow-hidden rounded-2xl border border-[#d6dfdb] bg-[#e8efeb] px-6 py-8 sm:px-10 sm:py-10">
                    <div aria-hidden="true" className="absolute -right-10 -top-16 h-64 w-64 rounded-full border border-[#cbd8d2] sm:right-8 sm:top-[-5.5rem]">
                        <div className="absolute inset-7 rounded-full border border-[#d1ddd7]" />
                        <div className="absolute inset-14 rounded-full border border-[#d1ddd7]" />
                    </div>
                    <div className="relative max-w-3xl">
                        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d3ddd7] bg-[#f5f7f3] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#536d70]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#c18446]" />
                            Tool status · deactivated
                        </div>
                        <div className="flex items-start gap-4">
                            <div className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#173b4b] text-[#f1e5d2]">
                                <ArrowRight size={21} aria-hidden="true" />
                            </div>
                            <div>
                                <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#73817d]">
                                    Widget Pilot Tools
                                </p>
                                <h1 className="font-display text-3xl font-semibold tracking-[-0.04em] text-[#193b4a] sm:text-4xl">
                                    Reroute Calculator (October 2026)
                                </h1>
                                <p className="mt-4 max-w-2xl text-base leading-7 text-[#52676a] sm:text-lg">
                                    Unfortunately, I am removing this tool due to Delta&apos;s IT Policy which prohibits submitting Delta information to AI tools, which is the brains of this tool. My only aim is to help my fellow pilot (and myself) accurately navigate the complexity of our reroute rules, so I will still provide the core logic below for your own personal review.
                                </p>
                            </div>
                        </div>
                    </div>
                </header>

                <section
                    aria-labelledby="archive-heading"
                    className="mt-6 overflow-hidden rounded-2xl border border-[#d9dfdc] bg-[#fbfcf9] shadow-[0_10px_32px_rgba(27,55,61,0.045)]"
                >
                    <div className="flex flex-col gap-5 border-b border-[#e3e8e4] px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                        <div className="flex items-start gap-3">
                            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#e9efec] text-[#345c63]">
                                <BookOpen size={19} aria-hidden="true" />
                            </div>
                            <div>
                                <h2 id="archive-heading" className="text-lg font-semibold tracking-[-0.02em] text-[#263f49]">
                                    Archived Reroute Prompt
                                </h2>
                                <p className="mt-1 text-sm leading-6 text-[#71807d]">
                                    The original prompt is preserved below, in full, for personal study and reference.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={copyPrompt}
                            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#1d4b59] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#153c49] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b87e3d]"
                        >
                            {copyState === "copied" ? (
                                <Check size={17} aria-hidden="true" />
                            ) : (
                                <Clipboard size={17} aria-hidden="true" />
                            )}
                            Copy full prompt
                        </button>
                    </div>

                    <div className="px-6 py-5 sm:px-8">
                        <div
                            role="status"
                            aria-live="polite"
                            className={copyState === "idle" ? "sr-only" : `mb-4 text-sm font-medium ${copyState === "copied" ? "text-[#28664f]" : "text-[#885f2e]"}`}
                        >
                            {copyState === "copied" && "Full prompt copied to clipboard."}
                            {copyState === "manual" && (
                                <span>
                                    Clipboard access was unavailable. The full prompt is selected below; copy it manually with{" "}
                                    <kbd className="rounded border border-[#d7ddd7] bg-[#f3f5f1] px-1.5 py-0.5 text-xs">Ctrl+C</kbd>
                                    {" "}or{" "}
                                    <kbd className="rounded border border-[#d7ddd7] bg-[#f3f5f1] px-1.5 py-0.5 text-xs">⌘C</kbd>.
                                </span>
                            )}
                        </div>
                        {copyState === "manual" && (
                            <button
                                type="button"
                                onClick={selectPrompt}
                                className="mb-3 rounded-md text-sm font-semibold text-[#315d68] underline decoration-[#a9bcb6] underline-offset-4 hover:text-[#183e4c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b87e3d]"
                            >
                                Select full prompt again
                            </button>
                        )}
                        <details ref={promptDetailsRef} className="group">
                            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-[#315d68] transition-colors hover:bg-[#e9efec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b87e3d] [&::-webkit-details-marker]:hidden">
                                <span className="group-open:hidden">Show full prompt</span>
                                <span className="hidden group-open:inline">Hide full prompt</span>
                                <ChevronDown size={18} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180" />
                            </summary>
                            <div className="mt-4">
                                <textarea
                                    ref={promptRef}
                                    aria-label="Complete archived reroute system prompt"
                                    aria-describedby="prompt-guidance"
                                    readOnly
                                    value={REROUTE_SYSTEM_PROMPT}
                                    onFocus={(event) => event.currentTarget.select()}
                                    className="block min-h-[24rem] w-full resize-y rounded-lg border border-[#dfe5e0] bg-[#f5f7f4] px-4 py-4 font-mono text-[12px] leading-[1.7] text-[#40565d] focus:border-[#9eb5ad] focus:outline-none focus:ring-2 focus:ring-[#b8ccc3] sm:min-h-[30rem] sm:text-[13px]"
                                />
                                <p id="prompt-guidance" className="mt-3 text-xs leading-5 text-[#788480]">
                                    Read-only archive. Use the copy button, or focus and select this text to copy it manually.
                                </p>
                            </div>
                        </details>
                    </div>
                </section>

            </div>
        </main>
    );
};

export default RerouteCalculatorPage;

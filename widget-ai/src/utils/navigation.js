export const pageRoutes = {
    Home: { path: "/", title: "Widget Pilot Tools", description: "Tools for Widgets — time card summaries, payback calculations, PWA reference, seniority lookup, and AE analysis." },
    TimeCardSummarizer: { path: "/time-card-summarizer", title: "Time Card Summarizer", description: "Review and summarize your pilot time card with Widget Pilot Tools." },
    PaybackDayCalculator: { path: "/payback-calculator", title: "Payback Day Calculator", description: "Calculate reserve pilot payback days with Widget Pilot Tools." },
    ContractExpert: { path: "/pwa-expert", title: "PWA Expert", description: "Ask contract questions and review cited Pilot Working Agreement and Scheduling Reference Handbook sections." },
    RerouteCalculator: { path: "/reroute-calculator", title: "Reroute Calculator (Archived)", description: "The reroute calculator is deactivated due to Delta's IT policy. Read and copy its archived prompt for personal study." },
    PASAnalyzerPro: { path: "/pas-analyzer", title: "PAS Analyzer", description: "Review your Pilot Activity Statement with local browser-based parsing." },
    SeniorityAnalyzer: { path: "/seniority-analyzer", title: "Seniority Analyzer", description: "Explore pilot seniority, upgrade projections, bid data, and AE awards." },
    WidgetAccept: { path: "/widgetaccept", title: "WidgetAccept", description: "Learn how WidgetAccept responds to Quick Slip callouts and view the current Widget Pilot Tools offer." },
};

export function pageForPath(pathname = "/") {
    const normalized = pathname.replace(/\/+$/, "") || "/";
    return Object.keys(pageRoutes).find((page) => pageRoutes[page].path === normalized) || "Home";
}

export function pathForPage(page) {
    return (pageRoutes[page] || pageRoutes.Home).path;
}

export function applyPageMetadata(page, doc = document) {
    const metadata = pageRoutes[page] || pageRoutes.Home;
    const title = page === "Home" ? metadata.title : `${metadata.title} | Widget Pilot Tools`;
    doc.title = title;
    for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
        doc.querySelector(selector)?.setAttribute("content", title);
    }
    for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
        doc.querySelector(selector)?.setAttribute("content", metadata.description);
    }
}

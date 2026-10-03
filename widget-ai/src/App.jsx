import React, { useState, useMemo, useRef, useEffect } from "react";
import {
    Plane,
    Calculator,
    Users,
    Clock,
    FileText,
    Menu,
    X,
    ArrowRight,
    AlertTriangle,
    Briefcase,
    Table,
    ChevronsDown,
    ChevronsUp,
    DollarSign,
    Home,
    Send,
    BarChart3,
    TrendingUp,
    MessageSquare,
    ChevronDown,
    PhoneCall,
    ShieldCheck,
    ArrowUpRight,
    Check,
} from "lucide-react";
import {
    calculateBackOnDuty,
    calculateBankedDays,
    calculateInterruptedPBDays,
    formatDate,
    formatTime,
    formatDateTime,
} from "./paybackUtils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import PASAnalyzer from "./pas/PASAnalyzer";
import SeniorityAnalyzer from "./seniority/SeniorityAnalyzer";
import { trackEvent } from "./utils/analytics";

// --- TIME CARD DATA ---
const defaultTimeCardText = `*************SAMPLE TIME CARD****************


                MONTHLY TIME DATA           
                                                            11/19/25   16:48:09 
                                                                                
 BID PERIOD:   01OCT25 - 31OCT25                    ATL 320 A     INIT LOT: 0480
 NAME: DOE,JOHN                                     EMP NBR:xxxxx             
              TEMP IN BANK   BANK ADJ   IN BANK   ALV                           
                   4:16        0:00      4:16    77:45                          
                                                                                
                                                                 ADDTL          
         DAY    ROT      BLOCK      SKED      PAY                PAY            
 DATE    DES    NBR       HRS       TIME      TIME    CREDIT     ONLY           
                                                                                
 05OCT   REG    5280      9:03     15:45     15:45     15:45     0:14           
 09OCT   REG    0768      3:50      5:15      6:49      6:49     2:00           
 14OCT   REG    20WD                         10:00                              
 18OCT   REG    6089     16:25     27:09     27:09     27:09     2:21           
 23OCT   REG    0840      3:55      5:15      5:15      5:15                    
 24OCT   REG    VAC                           4:35                              
 26OCT   REG    4351     14:15     15:53     15:53     15:53     0:43           
 30OCT   REG    4874      8:15     21:56     21:56      9:03                    
                                                                                
            RES      OTHER   SUB TTL   PAYBACK   BANK OPT 1    TTL   BANK OPT 1 
 CREDIT     GUAR     GUAR    CREDIT    NEG BANK      AWD      CREDIT    LIMIT   
  58:46 +   0:00 +   0:00 =  58:46  -   0:00   +    5:41  =  58:46     82:00    
                                                                                
                              ____________________                              
                                                                                
 CREDIT APPLICABLE TO REG G/S SLIP PAY:  73:21         REG G/S TRIGGER:  72:00  
                              ____________________                              
                                                                                
              BANK DEP      TTL BANK     G/SLIP      OUT                        
                AWARD      OPTS AWARD    CREDIT      BANK                       
                0:00           0:00        0:00       4:16                      
                                                                                
 G/SLIP PAY :  15:53    IA/Q-SLIP PAY:  11:06   RES ASSIGN-G/Q SLIP PAY:   0:00  
 REROUTE PAY:   0:00                             RES LOOK BACK GUAR     :   0:00  
 S/SLIP PAY :   0:00                                                            
 PBS/PR PAY :   0:00                                                            
                                                                                
                                        ADDITIONAL S/C : 0                      
                                        ADDITIONAL ON-CALL-DAYS : 0             
                                                                                
 PREVIOUS 12 MONTHS SHORTAGE BEFORE BANK PROCESSING:   0:00                     
                                                                                
 BANK    BANK          REQUEST           REQUEST       AWARD                    
 PREF   OPTION       DESCRIPTION          AMOUNT       AMOUNT                   
 ----   ------    ------------------      -------      -------                  
              (NO BANK ACTIVITY TO REPORT)                                      
                                                                                
 PREVIOUS 12 MONTHS SHORTAGE AFTER BANK PROCESSING :   0:00                     
                                                                                
                                                                                
 VAC TIME IN   VAC DAYS IN   VAC PAYOFF   VAC TIME OUT   VAC DAYS OUT           
    32:05            7          0:00        27:30            6                  
                                                                                
 05OCT25 EQRH DISTRIBUTED TRNG PAY:   1:00                                      
 07OCT25 QC10 DISTRIBUTED TRNG PAY:   3:03                                      
                                                                                
 AUTHORIZED PERSONAL DROP AVAILABLE FOR USE: Y                                  
                                                                                
 INDIVIDUAL VACATION DAYS AVAILABLE: 3                                          
                                                                                
 INDIVIDUAL VACATION OCCASIONS AVAILABLE: 1                                     
                                                                                
 NBR PAYBACK DAYS AVAILABLE FOR USE: 0                                          
                                                                                
                                                                                
 END OF DISPLAY
`;

// --- UTILITIES ---

const timeToMinutes = (timeString) => {
    if (
        !timeString ||
        typeof timeString !== "string" ||
        !timeString.includes(":")
    )
        return 0;
    const [hours, minutes] = timeString.split(":").map(Number);
    if (isNaN(hours) || isNaN(minutes)) return 0;
    return hours * 60 + minutes;
};

const minutesToHHMM = (totalMinutes) => {
    if (typeof totalMinutes !== "number" || totalMinutes < 0) return "00:00";
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

const extractTimeValue = (value) => {
    const trimmed = String(value || "").trim();
    if (trimmed.match(/(\d{1,3}:\d{2})/) || trimmed === "TRANS") {
        return trimmed;
    }
    return "—";
};

// --- PARSING LOGIC ---

const parseTimeCard = (raw, is23M7SkippedSlip = false) => {
    const result = {
        pilot: "N/A",
        empNbr: "N/A",
        bidPeriod: "N/A",
        alv: 0,
        tempInBank: 0,
        inBank: 0,
        outBank: 0,
        scheduleType: "UNKNOWN",
        dailyRows: [],
        totalBlockMinutes: 0,
        totalPayMinutes: 0,
        totalCreditMinutes: 0,
        totalAddtlPayMinutes: 0,
        specialPayItems: [],
        totalSpecialPayMinutes: 0,
        cardTtlCreditMinutes: 0,
        resGuarMinutes: 0,
        totalAppliedPayMinutes: 0,
        totalFinalPayMinutes: 0,
        bankNegPaybackMinutes: 0,
        bankOptAwardMinutes: 0,
        bankDepositMinutes: 0,
    };

    const lines = raw.split("\n");

    const COL_INDICES = {
        DATE: [0, 9],
        DES: [9, 14],
        ROT_NBR: [14, 24],
        BLOCK: [24, 32],
        SKED: [32, 42],
        PAY: [42, 53],
        CREDIT: [53, 64],
        ADDTL_PAY: [64, 78],
    };

    const SPECIAL_PAY_KEYS = [
        "G/SLIP PAY",
        "IA/Q-SLIP PAY",
        "RES ASSIGN-G/Q SLIP PAY",
        "REROUTE PAY",
        "RES LOOK BACK GUAR",
        "S/SLIP PAY",
        "PBS/PR PAY",
    ];

    let dailyDataStartLine = -1;

    // PASS 1: Metadata, Daily Section Finder, and Special Pay Scan
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trimEnd();

        if (line.includes("NAME:")) {
            const nameMatch = line.match(/NAME:\s*([A-Z,]+)/);
            const empNbrMatch = line.match(/EMP NBR:\s*([A-Z0-9]+)/);
            if (nameMatch) result.pilot = nameMatch[1];
            if (empNbrMatch) result.empNbr = empNbrMatch[1];
        }
        if (line.includes("BID PERIOD:")) {
            const bidMatch = line.match(
                /BID PERIOD:\s*(\d{2}[A-Z]{3}\d{2})\s*-\s*(\d{2}[A-Z]{3}\d{2})/,
            );
            if (bidMatch) {
                result.bidPeriod = `${bidMatch[1]} - ${bidMatch[2]}`;
                const monthMap = {
                    JAN: 0,
                    FEB: 1,
                    MAR: 2,
                    APR: 3,
                    MAY: 4,
                    JUN: 5,
                    JUL: 6,
                    AUG: 7,
                    SEP: 8,
                    OCT: 9,
                    NOV: 10,
                    DEC: 11,
                };
                const endDay = parseInt(bidMatch[2].substring(0, 2));
                const endMon = monthMap[bidMatch[2].substring(2, 5)];
                const endYr = 2000 + parseInt(bidMatch[2].substring(5, 7));
                result.bidPeriodEndDate = new Date(endYr, endMon, endDay);
                result.bidPeriodYear = endYr;
            }
        }

        if (
            line.includes("DATE") &&
            line.includes("DES") &&
            line.includes("CREDIT")
        ) {
            dailyDataStartLine = i + 2;
        }

        if (dailyDataStartLine !== -1 && i >= dailyDataStartLine) {
            if (line.trim().match(/^\d{2}[A-Z]{3}/)) {
                const des = line
                    .substring(COL_INDICES.DES[0], COL_INDICES.DES[1])
                    .trim();
                if (des === "REG") result.scheduleType = "REG";
                else if (des === "RES") result.scheduleType = "RES";
            }
        }

        SPECIAL_PAY_KEYS.forEach((key) => {
            if (line.includes(key)) {
                const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                const regex = new RegExp(
                    `${escapedKey}\\s*:\\s*(\\d{1,3}:\\d{2})`,
                );
                const match = line.match(regex);
                if (match) {
                    const timeStr = match[1];
                    const mins = timeToMinutes(timeStr);
                    if (mins > 0) {
                        if (
                            !result.specialPayItems.some(
                                (item) =>
                                    item.name === key && item.time === timeStr,
                            )
                        ) {
                            const excluded =
                                key === "RES ASSIGN-G/Q SLIP PAY" &&
                                result.scheduleType === "RES";
                            result.specialPayItems.push({
                                name: key,
                                time: timeStr,
                                minutes: mins,
                                excluded,
                            });
                            if (!excluded) {
                                result.totalSpecialPayMinutes += mins;
                            }
                        }
                    }
                }
            }
        });

        if (line.includes("DISTRIBUTED TRNG PAY")) {
            const dtpMatch = line.match(/DISTRIBUTED TRNG PAY:\s*([0-9:]+)/);
            if (dtpMatch) {
                const m = timeToMinutes(dtpMatch[1]);
                // Capture the date if present (at start of line) to make the item unique
                const dateMatch = line.match(/^\s*(\d{2}[A-Z]{3})/);
                const itemName = dateMatch
                    ? `Distributed Training Pay (${dateMatch[1]})`
                    : "Distributed Training Pay";

                if (m > 0) {
                    // Always push found instances (summing logic handles total)
                    result.specialPayItems.push({
                        name: itemName,
                        time: dtpMatch[1],
                        minutes: m,
                    });
                    result.totalSpecialPayMinutes += m;
                }
            }
        }

        if (line.includes("TEMP IN BANK")) {
            const matches = line.match(/(\d+:\d{2})/g);
            if (matches && matches.length >= 2) {
                result.inBank = timeToMinutes(matches[1]);
            }
        }
        if (
            line.includes("OUT BANK") ||
            (line.includes("OUT") && line.includes("BANK") && i > 10)
        ) {
            const outM = line.match(/(\d+:\d{2})/g);
            if (outM && outM.length > 0)
                result.outBank = timeToMinutes(outM[outM.length - 1]);
        }
        if (line.includes("ALV")) {
            const alvMatch = line.match(/ALV\s*([0-9:]+)/);
            if (alvMatch) result.alv = timeToMinutes(alvMatch[1]);
        }

        // Credit formula data line: CREDIT + RES_GUAR + OTHER_GUAR = SUB_TTL - PAYBACK_NEG + BANK_OPT_AWD = TTL_CREDIT [LIMIT]
        // Identified by starting with a time value followed by +, and also containing - and =
        if (
            /^\s*\d{1,3}:\d{2}\s*\+/.test(line) &&
            line.includes(" - ") &&
            line.includes(" = ")
        ) {
            const times = line.match(/\d{1,3}:\d{2}/g);
            if (times && times.length >= 7) {
                result.resGuarMinutes = timeToMinutes(times[1]);
                result.bankNegPaybackMinutes = timeToMinutes(times[4]);
                result.bankOptAwardMinutes = timeToMinutes(times[5]);
                result.cardTtlCreditMinutes = timeToMinutes(times[6]);
            }
        }

        // BANK DEP AWARD: voluntary deposit into bank. The summary block header contains both
        // "BANK DEP" and "TTL BANK" on the same line — this distinguishes it from any
        // "BANK DEPOSIT" rows in the BANK PREF/OPTION transaction table below.
        if (line.includes("BANK DEP") && line.includes("TTL BANK")) {
            for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
                const dataLine = lines[j].trimEnd();
                const bankTimes = dataLine.match(/\d{1,3}:\d{2}/g);
                if (bankTimes && bankTimes.length >= 1) {
                    result.bankDepositMinutes = timeToMinutes(bankTimes[0]);
                    break;
                }
            }
        }
    }

    // PASS 2: Daily Rows
    if (dailyDataStartLine !== -1) {
        for (let i = dailyDataStartLine; i < lines.length; i++) {
            const line = lines[i];
            if (line.includes("SUB TTL") || line.trim() === "") {
                if (line.trim() === "") continue;
                break;
            }

            const dateStr = line
                .substring(COL_INDICES.DATE[0], COL_INDICES.DATE[1])
                .trim();
            if (!dateStr.match(/^\d{2}[A-Z]{3}$/)) continue;

            const des = line
                .substring(COL_INDICES.DES[0], COL_INDICES.DES[1])
                .trim();
            const rotNbr = line
                .substring(COL_INDICES.ROT_NBR[0], COL_INDICES.ROT_NBR[1])
                .trim();

            let block = extractTimeValue(
                line.substring(COL_INDICES.BLOCK[0], COL_INDICES.BLOCK[1]),
            );
            let sked = extractTimeValue(
                line.substring(COL_INDICES.SKED[0], COL_INDICES.SKED[1]),
            );
            let pay = extractTimeValue(
                line.substring(COL_INDICES.PAY[0], COL_INDICES.PAY[1]),
            );
            let credit = extractTimeValue(
                line.substring(COL_INDICES.CREDIT[0], COL_INDICES.CREDIT[1]),
            );
            let addtlPay = extractTimeValue(
                line.substring(
                    COL_INDICES.ADDTL_PAY[0],
                    COL_INDICES.ADDTL_PAY[1],
                ),
            );

            const isTransRow = line.includes("TRANS");
            if (isTransRow) {
                if (pay === "—" || !pay.includes("TRANS")) pay = "TRANS";
            }

            const blockMins = timeToMinutes(block);
            const payMins = timeToMinutes(pay);
            const creditMins = timeToMinutes(credit);
            const addtlPayMins = timeToMinutes(addtlPay);

            let appliedPayMins = 0;
            let logicUsed = "";

            if (result.scheduleType === "REG") {
                if (isTransRow) {
                    appliedPayMins = creditMins;
                    logicUsed = "TRANS → use CREDIT";
                } else if (
                    payMins !== creditMins &&
                    payMins > 0 &&
                    creditMins > 0
                ) {
                    appliedPayMins = creditMins;
                    logicUsed = "Split-Month Rule → use CREDIT";
                } else if (creditMins === 0 && payMins > 0) {
                    appliedPayMins = payMins;
                    logicUsed = "Pay-no-credit";
                } else if (payMins > 0) {
                    appliedPayMins = payMins;
                    logicUsed = "PAY & CREDIT";
                }
            } else if (result.scheduleType === "RES") {
                if (isTransRow) {
                    appliedPayMins = creditMins;
                    logicUsed = "TRANS → use CREDIT";
                } else if (
                    payMins !== creditMins &&
                    payMins > 0 &&
                    creditMins > 0
                ) {
                    let isTrueSplitMonth = true;
                    if (result.bidPeriodEndDate) {
                        const monthMap = {
                            JAN: 0,
                            FEB: 1,
                            MAR: 2,
                            APR: 3,
                            MAY: 4,
                            JUN: 5,
                            JUL: 6,
                            AUG: 7,
                            SEP: 8,
                            OCT: 9,
                            NOV: 10,
                            DEC: 11,
                        };
                        const rowDay = parseInt(dateStr.substring(0, 2));
                        const rowMon = monthMap[dateStr.substring(2, 5)];
                        const rowYear =
                            result.bidPeriodYear || new Date().getFullYear();
                        const tripStartDate = new Date(rowYear, rowMon, rowDay);
                        const tripDays = Math.floor(payMins / 315);
                        const tripEndDate = new Date(tripStartDate);
                        tripEndDate.setDate(
                            tripEndDate.getDate() + tripDays - 1,
                        );
                        isTrueSplitMonth =
                            tripEndDate > result.bidPeriodEndDate;
                    }
                    if (isTrueSplitMonth) {
                        appliedPayMins = creditMins;
                        logicUsed = "Split-Month Rule → use CREDIT";
                    } else {
                        appliedPayMins = payMins;
                        logicUsed = "RES/X-DAY Trip Split → use PAY";
                    }
                } else if (creditMins === 0 && payMins > 0) {
                    appliedPayMins = payMins;
                    if (rotNbr === "23M7" && is23M7SkippedSlip) {
                        logicUsed = "23M7 (Skipped Slip) → Pay-no-credit";
                    } else {
                        logicUsed = "Pay-no-credit";
                    }
                } else if (payMins > 0) {
                    appliedPayMins = creditMins;
                    logicUsed = "Credit applied towards GUAR";
                }
            }

            result.dailyRows.push({
                date: dateStr,
                des,
                rotNbr,
                block: block !== "—" ? block : "—",
                sked: sked.trim() || "—",
                pay: pay !== "—" ? pay : "—",
                credit: credit !== "—" ? credit : "—",
                addtlPay: addtlPay !== "—" ? addtlPay : "—",
                appliedPay: minutesToHHMM(appliedPayMins),
                appliedPayMins,
                logicUsed,
            });

            result.totalBlockMinutes += blockMins;
            result.totalPayMinutes += payMins;
            result.totalCreditMinutes += creditMins;
            result.totalAddtlPayMinutes += addtlPayMins;
        }
    }

    result.totalAppliedPayMinutes = result.dailyRows.reduce(
        (sum, row) => sum + row.appliedPayMins,
        0,
    );
    result.totalFinalPayMinutes =
        result.totalAppliedPayMinutes +
        result.resGuarMinutes +
        result.totalAddtlPayMinutes +
        result.totalSpecialPayMinutes -
        result.bankNegPaybackMinutes -
        result.bankDepositMinutes +
        result.bankOptAwardMinutes;

    return result;
};

// --- REACT COMPONENTS ---

const HomePage = ({ setCurrentPage }) => {
    const tools = [
        {
            id: "TimeCardSummarizer",
            name: "Time Card Summarizer",
            icon: Clock,
            description: "Sum up your time card",
            color: "bg-blue-50 border-blue-200",
        },
        {
            id: "PaybackDayCalculator",
            name: "Payback Day Calculator",
            icon: Calculator,
            description: "Determine payback days as a reserve pilot",
            color: "bg-green-50 border-green-200",
        },
        {
            id: "ContractExpert",
            name: "PWA Expert",
            icon: FileText,
            description: "Ask anything about the Pilot Working Agreement",
            color: "bg-purple-50 border-purple-200",
        },
        {
            id: "RerouteCalculator",
            name: "Reroute Calculator",
            icon: ArrowRight,
            description: "Calculate L4 & L8 Reroute Pay Due",
            color: "bg-orange-50 border-orange-200",
        },
        {
            id: "PASAnalyzerPro",
            name: "PAS Analyzer",
            icon: BarChart3,
            description:
                "Upload Pilot Activity Statement files for flight log and pay analysis",
            color: "bg-indigo-50 border-indigo-200",
        },
        {
            id: "SeniorityAnalyzer",
            name: "Seniority Analyzer",
            icon: TrendingUp,
            description:
                "Look up pilot seniority, upgrade projections, and AE award analysis",
            color: "bg-teal-50 border-teal-200",
        },
    ];

    return (
        <div className="space-y-8">
            <div className="text-center mb-8">
                <h1 className="text-4xl font-bold text-gray-900 mb-3">
                    Widget Pilot Tools
                </h1>
                <p className="text-lg text-gray-600">
                    Tools for Widgets
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {tools.map((tool) => (
                    <ToolCard
                        key={tool.id}
                        tool={tool}
                        onNavigate={setCurrentPage}
                    />
                ))}
            </div>

            <section aria-labelledby="optional-service-title" className="mt-10 border-t border-slate-200 pt-8">
                <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Optional service</p>
                        <h2 id="optional-service-title" className="mt-1 text-xl font-bold text-slate-900">A separate tool for Quick Slip coverage</h2>
                    </div>
                    <p className="text-sm text-slate-500">Not part of the free tools above</p>
                </div>
                <a
                    href="/widgetaccept"
                    onClick={(event) => {
                        event.preventDefault();
                        setCurrentPage("WidgetAccept");
                    }}
                    className="group flex flex-col gap-5 rounded-2xl border-2 border-blue-200 bg-blue-50/70 p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                    <div className="flex items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm">
                            <PhoneCall className="h-6 w-6" aria-hidden="true" />
                        </div>
                        <div>
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                                <h3 className="text-lg font-bold text-slate-900">WidgetAccept</h3>
                                <span className="rounded-full border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-800">Separate subscription</span>
                            </div>
                            <p className="text-sm text-slate-700">Auto accept for Quick Slip callouts.</p>
                        </div>
                    </div>
                    <span className="inline-flex items-center gap-2 self-start rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition group-hover:bg-blue-800 sm:self-auto">
                        Learn about WidgetAccept <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                </a>
            </section>
        </div>
    );
};

const ToolCard = ({ tool, onNavigate }) => {
    const Icon = tool.icon;
    return (
        <div
            onClick={() => {
                trackEvent("tool_opened", { tool: tool.id, location: "home_card" });
                onNavigate(tool.id);
            }}
            className={`${tool.color} border-2 rounded-xl p-6 shadow-lg hover:shadow-xl transition-shadow duration-200 cursor-pointer`}
        >
            <Icon className="w-10 h-10 text-blue-600 mb-3" />
            <h3 className="text-lg font-bold text-gray-900 mb-2">
                {tool.name}
            </h3>
            <p className="text-sm text-gray-700">{tool.description}</p>
        </div>
    );
};

const WIDGETACCEPT_OFFER_URL = "https://widgetaccept.com/offers/widgetpilot-tools";
const pageFromPath = () =>
    window.location.pathname === "/widgetaccept" ? "WidgetAccept" : "Home";

const WidgetAcceptPage = () => {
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
                            WidgetAccept answers ARCOS Quick Slip callouts on a private phone number and handles the acceptance steps for you. It is a separate subscription service; using Widget Pilot Tools does not require a WidgetAccept account.
                        </p>
                    </div>
                    <div className="hidden h-36 w-36 items-center justify-center rounded-[2rem] border border-blue-100 bg-white/80 text-blue-700 shadow-sm md:flex">
                        <PhoneCall className="h-16 w-16" strokeWidth={1.4} aria-hidden="true" />
                    </div>
                </div>
            </header>

            <section aria-labelledby="how-it-works" className="grid gap-6 md:grid-cols-[0.85fr_1.15fr]">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">A few simple steps</p>
                    <h2 id="how-it-works" className="mt-2 text-2xl font-bold text-slate-900">How it works</h2>
                    <ol className="mt-6 space-y-5">
                        {steps.map((step, index) => (
                            <li key={step} className="flex gap-4">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-800">{index + 1}</span>
                                <p className="pt-1 text-sm leading-6 text-slate-700">{step}</p>
                            </li>
                        ))}
                    </ol>
                </div>
                <aside className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-amber-50/80 p-6 sm:p-8" aria-label="Service scope">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-amber-800">Know the scope</p>
                        <h2 className="mt-2 text-2xl font-bold text-slate-900">Quick Slip callouts only.</h2>
                        <p className="mt-4 text-sm leading-6 text-slate-700">Other callout types are not accepted. WidgetAccept does not guarantee that you will be awarded a trip.</p>
                    </div>
                    <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200/80 bg-white/70 p-4 text-sm leading-6 text-slate-700">
                        <Check className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                        You decide when to turn coverage on.
                    </div>
                </aside>
            </section>

            <section aria-labelledby="community-offer" className="overflow-hidden rounded-2xl border-2 border-blue-200 bg-blue-50/70">
                <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-800">Widget Pilot Tools community rate</p>
                        <h2 id="community-offer" className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">$30<span className="text-lg font-semibold text-slate-600">/month</span></h2>
                        <p className="mt-1 text-sm font-semibold text-blue-800">40% below WidgetAccept's standard $50/month rate.</p>
                        <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-700">Eligible customers receive a 7-day free trial. After the trial, the subscription renews at $30/month unless canceled. A payment method is required.</p>
                    </div>
                    <div className="w-full rounded-xl border border-blue-200 bg-white p-5 lg:max-w-xs">
                        <p className="text-sm font-bold text-slate-900">Keep the rate while you continue</p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">Keep the $30/month rate for as long as your subscription continues, even after new enrollment closes.</p>
                    </div>
                </div>
                <div className="border-t border-blue-200 bg-white/65 px-6 py-5 sm:px-8">
                    <ul className="grid gap-x-8 gap-y-3 text-sm leading-6 text-slate-700 md:grid-cols-2">
                        <li>Enrollment is temporary, with no announced end date.</li>
                        <li>This is not a lifetime discount per person, and a new subscription after the previous one ends is not guaranteed the same rate.</li>
                        <li>Existing active subscribers are not automatically repriced by this link.</li>
                        <li>Cancel through WidgetAccept's Stripe billing portal. Cancel before the trial ends to avoid the first subscription charge.</li>
                    </ul>
                    <div className="mt-6">
                        <a
                            href={WIDGETACCEPT_OFFER_URL}
                            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-center text-base font-bold text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-blue-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 sm:w-auto"
                        >
                            Get the $30/month community offer
                            <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                        </a>
                        <p className="mt-3 max-w-xl text-xs leading-5 text-slate-600">You'll continue to WidgetAccept to create an account and confirm the current offer before checkout.</p>
                    </div>
                </div>
            </section>

            <section aria-labelledby="widgetaccept-faq" className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Good to know</p>
                <h2 id="widgetaccept-faq" className="mt-2 text-2xl font-bold text-slate-900">Questions, answered.</h2>
                <div className="mt-5 divide-y divide-slate-200">
                    {faqs.map(({ question, answer }) => (
                        <details key={question} className="group py-4">
                            <summary className="cursor-pointer list-none pr-8 text-sm font-semibold text-slate-900 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">
                                <span className="flex items-center justify-between gap-4">{question}<ChevronDown className="h-4 w-4 shrink-0 text-blue-600 transition-transform group-open:rotate-180" aria-hidden="true" /></span>
                            </summary>
                            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">{answer}</p>
                        </details>
                    ))}
                </div>
            </section>
        </article>
    );
};

const App = () => {
    const [currentPage, setCurrentPageState] = useState(pageFromPath);

    const setCurrentPage = (page) => {
        const targetPath = page === "WidgetAccept" ? "/widgetaccept" : "/";
        if (window.location.pathname !== targetPath) {
            window.history.pushState({ page }, "", targetPath);
        }
        setCurrentPageState(page);
    };

    useEffect(() => {
        const syncPageWithPath = () => setCurrentPageState(pageFromPath());
        window.addEventListener("popstate", syncPageWithPath);
        return () => window.removeEventListener("popstate", syncPageWithPath);
    }, []);

    const tools = [
        { id: "Home", name: "Home", icon: Home },
        { id: "TimeCardSummarizer", name: "Time Card Summarizer", icon: Clock },
        {
            id: "PaybackDayCalculator",
            name: "Payback Day Calculator",
            icon: Calculator,
        },
        { id: "ContractExpert", name: "PWA Expert", icon: FileText },
        {
            id: "RerouteCalculator",
            name: "Reroute Calculator",
            icon: ArrowRight,
        },
        { id: "PASAnalyzerPro", name: "PAS Analyzer", icon: BarChart3 },
        {
            id: "SeniorityAnalyzer",
            name: "Seniority Analyzer",
            icon: TrendingUp,
        },
        { id: "WidgetAccept", name: "WidgetAccept", icon: PhoneCall, separate: true },
    ];

    const renderCurrentPage = () => {
        switch (currentPage) {
            case "Home":
                return <HomePage setCurrentPage={setCurrentPage} />;
            case "WidgetAccept":
                return <WidgetAcceptPage />;
            case "TimeCardSummarizer":
                return <TimeCardSummarizer />;
            case "PaybackDayCalculator":
                return <PaybackDayCalculator />;
            case "ContractExpert":
                return <ContractExpert />;
            case "RerouteCalculator":
                return <RerouteCalculator />;
            case "PASAnalyzerPro":
                return (
                    <PASAnalyzer onBack={() => setCurrentPage("Home")} />
                );
            case "SeniorityAnalyzer":
                return <SeniorityAnalyzer />;
            default:
                return <HomePage setCurrentPage={setCurrentPage} />;
        }
    };

    const currentPageContent = renderCurrentPage();

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col lg:flex-row font-sans">
            <Sidebar
                currentPage={currentPage}
                setCurrentPage={setCurrentPage}
                tools={tools}
            />
            <main className="flex-1 p-4 sm:p-8 overflow-y-auto">
                <div className="max-w-7xl mx-auto">
                    {["SeniorityAnalyzer", "RerouteCalculator", "ContractExpert", "WidgetAccept"].includes(currentPage) ? (
                        currentPageContent
                    ) : (
                        <div className="bg-white p-6 rounded-xl shadow-2xl border border-gray-100">
                            {currentPageContent}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
};

const FeedbackPanel = ({ isOpen, onClose }) => {
    const [category, setCategory] = useState("Bug");
    const [message, setMessage] = useState("");
    const [name, setName] = useState("");
    const [contact, setContact] = useState("");
    const [status, setStatus] = useState("idle");
    const [errorMsg, setErrorMsg] = useState("");

    const resetForm = () => {
        setCategory("Bug");
        setMessage("");
        setName("");
        setContact("");
        setStatus("idle");
        setErrorMsg("");
    };

    useEffect(() => {
        if (!isOpen) {
            setTimeout(resetForm, 300);
        }
    }, [isOpen]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!message.trim()) return;
        setStatus("loading");
        setErrorMsg("");
        try {
            const res = await fetch("/api/feedback", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ category, message, name, contact }),
            });
            const data = await res.json();
            if (!res.ok) {
                const detail = data.details ? ` (${data.details})` : "";
                throw new Error((data.error || "Submission failed") + detail);
            }
            setStatus("success");
            trackEvent("feedback_submitted", { category });
            setTimeout(() => {
                onClose();
            }, 2000);
        } catch (err) {
            setStatus("error");
            setErrorMsg(
                err.message || "Something went wrong. Please try again.",
            );
        }
    };

    return (
        <>
            <div
                className={`fixed inset-0 bg-black/40 z-30 transition-opacity duration-300 ${isOpen ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                onClick={onClose}
            />
            <div
                className={`fixed top-0 right-0 h-full w-full max-w-md bg-gray-900 text-white shadow-2xl z-40 flex flex-col transition-transform duration-300 ease-in-out ${isOpen ? "translate-x-0" : "translate-x-full"}`}
            >
                <div className="flex items-center justify-between p-5 border-b border-gray-700">
                    <div className="flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-blue-400" />
                        <h2 className="text-lg font-bold">Send Feedback</h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1 rounded-lg hover:bg-gray-700 transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {status === "success" ? (
                    <div className="flex flex-col items-center justify-center flex-1 gap-4 p-8 text-center">
                        <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center">
                            <Send className="w-8 h-8 text-green-400" />
                        </div>
                        <h3 className="text-xl font-bold text-green-400">
                            Thank you!
                        </h3>
                        <p className="text-gray-400">
                            Your feedback has been received. This panel will
                            close shortly.
                        </p>
                    </div>
                ) : (
                    <form
                        onSubmit={handleSubmit}
                        className="flex flex-col flex-1 overflow-y-auto p-5 gap-5"
                    >
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">
                                Category
                            </label>
                            <div className="relative">
                                <select
                                    value={category}
                                    onChange={(e) =>
                                        setCategory(e.target.value)
                                    }
                                    className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2.5 text-white appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500 pr-9"
                                >
                                    <option value="Bug">Bug Report</option>
                                    <option value="Suggestion">
                                        Suggestion
                                    </option>
                                    <option value="General">General</option>
                                </select>
                                <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">
                                Message <span className="text-red-400">*</span>
                            </label>
                            <textarea
                                required
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                rows={6}
                                placeholder="Describe the bug or share your suggestion..."
                                className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">
                                Name{" "}
                                <span className="text-gray-500">
                                    (optional)
                                </span>
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Your name"
                                className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">
                                Contact info{" "}
                                <span className="text-gray-500">
                                    (optional)
                                </span>
                            </label>
                            <input
                                type="text"
                                value={contact}
                                onChange={(e) => setContact(e.target.value)}
                                placeholder="Email"
                                className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <p className="text-xs text-gray-500 mt-1.5">If you want me to respond, please provide your email.</p>
                        </div>

                        {status === "error" && (
                            <div className="bg-red-900/40 border border-red-600 rounded-lg p-3 text-sm text-red-300 flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        <div className="mt-auto pt-2">
                            <button
                                type="submit"
                                disabled={
                                    status === "loading" || !message.trim()
                                }
                                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition-colors"
                            >
                                {status === "loading" ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        Sending...
                                    </>
                                ) : (
                                    <>
                                        <Send className="w-4 h-4" />
                                        Submit Feedback
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </>
    );
};

const Sidebar = ({ currentPage, setCurrentPage, tools }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [feedbackOpen, setFeedbackOpen] = useState(false);
    const pilotTools = tools.filter((tool) => !tool.separate);
    const optionalTools = tools.filter((tool) => tool.separate);
    return (
        <div className="lg:w-72 lg:flex lg:flex-col bg-white shadow-xl border-r border-gray-200 p-4 relative z-20">
            <FeedbackPanel
                isOpen={feedbackOpen}
                onClose={() => setFeedbackOpen(false)}
            />
            <div className="flex items-center justify-between mb-4">
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className="lg:hidden p-2 text-gray-600 hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg"
                >
                    {isOpen ? (
                        <X className="w-6 h-6" />
                    ) : (
                        <Menu className="w-6 h-6" />
                    )}
                </button>
                <div className="px-2">
                    <img src="/logo.png" alt="Widget Pilot Tools" className="h-9 w-auto" />
                </div>
            </div>
            <nav
                className={`flex flex-col flex-1 space-y-2 ${isOpen ? "flex" : "hidden"} lg:flex`}
            >
                <div className="text-sm font-semibold text-gray-400 uppercase mb-3 px-4 pt-2">
                    Pilot Tools
                </div>
                {pilotTools.map((tool) => (
                    <button
                        key={tool.id}
                        onClick={() => {
                            if (tool.id !== "Home" && tool.id !== currentPage) {
                                trackEvent("tool_opened", { tool: tool.id, location: "sidebar" });
                            }
                            setCurrentPage(tool.id);
                            setIsOpen(false);
                        }}
                        className={`flex items-center w-full px-4 py-3 rounded-xl transition duration-200 ease-in-out text-left ${currentPage === tool.id ? "bg-blue-600 text-white font-bold shadow-lg shadow-blue-300/50" : "text-gray-700 hover:bg-gray-100 hover:text-blue-700"}`}
                    >
                        <tool.icon className="w-5 h-5 mr-3" />
                        <span className="truncate">{tool.name}</span>
                    </button>
                ))}
                {optionalTools.length > 0 && (
                    <div className="mt-3 border-t border-slate-200 pt-3">
                        <div className="mb-2 px-4 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-700">
                            Optional service
                        </div>
                        {optionalTools.map((tool) => (
                            <button
                                key={tool.id}
                                onClick={() => {
                                    setCurrentPage(tool.id);
                                    setIsOpen(false);
                                }}
                                aria-current={currentPage === tool.id ? "page" : undefined}
                                className={`flex w-full items-center rounded-xl border px-4 py-3 text-left transition duration-200 ease-in-out ${
                                    currentPage === tool.id
                                        ? "border-blue-600 bg-blue-600 font-bold text-white shadow-md shadow-blue-200"
                                        : "border-blue-100 bg-blue-50/70 text-blue-900 hover:border-blue-200 hover:bg-blue-100"
                                }`}
                            >
                                <tool.icon className="mr-3 h-5 w-5" aria-hidden="true" />
                                <span className="truncate">{tool.name}</span>
                                <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${currentPage === tool.id ? "bg-white/20 text-white" : "bg-white text-blue-800"}`}>Separate</span>
                            </button>
                        ))}
                    </div>
                )}
                <div className="border-t border-gray-200 pt-3 mt-1">
                    <button
                        onClick={() => {
                            setFeedbackOpen(true);
                            setIsOpen(false);
                        }}
                        className="flex items-center w-full px-4 py-3 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold transition duration-200 ease-in-out text-left"
                    >
                        <MessageSquare className="w-5 h-5 mr-3" />
                        <span className="truncate">Feedback</span>
                    </button>
                </div>
                <div className="flex-1" />
            </nav>
        </div>
    );
};

const CompactSummaryCard = ({ title, value, description, color }) => (
    <div className={`p-3 rounded-lg shadow-md border-2 ${color}`}>
        <p className="text-xs font-semibold uppercase opacity-75 tracking-tight">
            {title}
        </p>
        <p
            className={`mt-1 text-2xl font-bold ${color.includes("green") ? "text-green-900" : "text-gray-900"}`}
        >
            {value}
        </p>
        <p className="mt-1 text-xs opacity-85 italic">{description}</p>
    </div>
);

const TimeCardSummarizer = () => {
    const [rawTimeCard, setRawTimeCard] = useState(defaultTimeCardText);
    // is23M7SkippedSlip state is kept for parser signature compatibility, logic handled inside parser
    const [is23M7SkippedSlip, setIs23M7SkippedSlip] = useState(false);
    const [showSample, setShowSample] = useState(false);

    const parsedData = useMemo(
        () => parseTimeCard(rawTimeCard, is23M7SkippedSlip),
        [rawTimeCard, is23M7SkippedSlip],
    );
    const {
        pilot,
        empNbr,
        bidPeriod,
        scheduleType,
        dailyRows,
        specialPayItems,
        totalSpecialPayMinutes,
        totalAppliedPayMinutes,
        totalAddtlPayMinutes,
        totalFinalPayMinutes,
        resGuarMinutes,
        has23M7Entry,
        bankNegPaybackMinutes,
        bankOptAwardMinutes,
        bankDepositMinutes,
    } = parsedData;

    const totalFinalPayHHMM = minutesToHHMM(totalFinalPayMinutes);
    const totalAppliedPayHHMM = minutesToHHMM(totalAppliedPayMinutes);
    const totalAddtlPayHHMM = minutesToHHMM(totalAddtlPayMinutes);
    const totalSpecialPayHHMM = minutesToHHMM(totalSpecialPayMinutes);
    const resGuarHHMM = minutesToHHMM(resGuarMinutes);
    const hasBankActivity =
        bankNegPaybackMinutes > 0 ||
        bankOptAwardMinutes > 0 ||
        bankDepositMinutes > 0;

    const finalPayFormula = (
        <span className="text-xs font-mono text-green-800 break-words max-w-xs">
            {scheduleType === "RES"
                ? `Applied Pay + Reserve Guarantee + Additional Pay + Special Pay${hasBankActivity ? " ± Bank Activity" : ""}`
                : `Applied Pay + Additional Pay + Special Pay${hasBankActivity ? " ± Bank Activity" : ""}`}
        </span>
    );

    const hasText = rawTimeCard.length > 0;

    return (
        <div className="space-y-8">
            <h2 className="text-3xl font-bold text-gray-800">
                Time Card Summarizer
            </h2>
            <p className="text-gray-600">
                Paste the raw text content of your monthly time card below to
                generate your summary.
            </p>

            <div className="space-y-4">
                <div className="flex justify-between items-end">
                    <label className="text-sm font-medium text-gray-700">
                        Time Card Input
                    </label>
                    <button
                        onClick={() => setRawTimeCard("")}
                        disabled={!hasText}
                        className={`flex items-center text-sm font-medium transition-colors duration-200 ${hasText ? "text-red-600 hover:text-red-700" : "text-gray-300 cursor-not-allowed"}`}
                    >
                        <X className="w-4 h-4 mr-1" />
                        Clear Text
                    </button>
                </div>
                <textarea
                    className="w-full p-4 border border-gray-300 rounded-lg text-sm font-mono focus:ring-blue-500 focus:border-blue-500 min-h-[150px]"
                    placeholder="Paste your time card data here..."
                    value={rawTimeCard}
                    onChange={(e) => setRawTimeCard(e.target.value)}
                />
                <button
                    onClick={() => setShowSample(!showSample)}
                    className="flex items-center text-blue-600 hover:text-blue-800 font-semibold transition duration-150"
                >
                    {showSample ? (
                        <>
                            <ChevronsUp className="w-4 h-4 mr-2" /> Hide
                            Sample Card
                        </>
                    ) : (
                        <>
                            <FileText className="w-4 h-4 mr-2" /> Show
                            sample time card input
                        </>
                    )}
                </button>
                {showSample && (
                    <div className="bg-gray-50 border border-gray-200 p-4 rounded-lg overflow-x-auto shadow-inner">
                        <pre className="text-xs font-mono whitespace-pre">
                            {defaultTimeCardText}
                        </pre>
                    </div>
                )}
            </div>

            {pilot !== "N/A" && (
                <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 shadow-md">
                    <h3 className="text-lg font-bold text-blue-800 mb-2">
                        Pilot & Schedule Details
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm text-gray-700">
                        <div>
                            <span className="font-semibold">Pilot:</span>{" "}
                            {pilot}
                        </div>
                        <div>
                            <span className="font-semibold">Employee #:</span>{" "}
                            {empNbr}
                        </div>
                        <div>
                            <span className="font-semibold">Bid Period:</span>{" "}
                            {bidPeriod}
                        </div>
                        <div>
                            <span className="font-semibold">
                                Schedule Type:
                            </span>
                            <span
                                className={`ml-1 px-2 py-0.5 rounded-full text-xs font-bold ${
                                    scheduleType === "REG"
                                        ? "bg-green-100 text-green-700"
                                        : scheduleType === "RES"
                                          ? "bg-orange-100 text-orange-700"
                                          : "bg-gray-200 text-gray-700"
                                }`}
                            >
                                {scheduleType === "REG"
                                    ? "Regular Line"
                                    : scheduleType === "RES"
                                      ? "Reserve Line"
                                      : scheduleType}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            <div className="space-y-6">
                <h3 className="text-2xl font-bold text-gray-800 border-b pb-2">
                    <DollarSign className="inline w-6 h-6 mr-2 text-blue-600" />{" "}
                    Pay Summary
                </h3>

                <div className="bg-green-50 border-2 border-green-300 rounded-xl p-6 shadow-sm flex flex-col items-center text-center">
                    <p className="text-sm font-bold text-green-800 uppercase tracking-wide">
                        TOTAL PAY HOURS
                    </p>
                    <p className="text-5xl font-extrabold text-green-900 mt-2">
                        {totalFinalPayHHMM}
                    </p>
                    <p className="mt-2 text-sm text-green-700 italic">
                        {finalPayFormula}
                    </p>
                </div>

                {(totalAppliedPayMinutes > 0 ||
                    totalSpecialPayMinutes > 0 ||
                    totalAddtlPayMinutes > 0) && (
                    <div
                        className={`grid grid-cols-1 ${scheduleType === "RES" ? "md:grid-cols-4" : "md:grid-cols-3"} gap-3`}
                    >
                        <CompactSummaryCard
                            title="Applied Pay Time"
                            value={totalAppliedPayHHMM}
                            description={
                                scheduleType === "REG"
                                    ? "Summed 'in-month' pay"
                                    : "Accumulated Credit + Pay-no-credit"
                            }
                            color="bg-indigo-50 border-indigo-300 text-indigo-800"
                        />
                        {scheduleType === "RES" && (
                            <CompactSummaryCard
                                title="Reserve Guarantee"
                                value={resGuarHHMM}
                                description="Top-up to guarantee"
                                color="bg-orange-100 border-orange-300 text-orange-800"
                            />
                        )}
                        <CompactSummaryCard
                            title="Additional Pay"
                            value={totalAddtlPayHHMM}
                            description="ADDTL PAY ONLY Column (EDP, SIT, HOL, etc)"
                            color="bg-purple-50 border-purple-300 text-purple-800"
                        />
                        <CompactSummaryCard
                            title="Special Pay"
                            value={totalSpecialPayHHMM}
                            description="Premium Pay, Reroute L8, etc."
                            color="bg-orange-50 border-orange-300 text-orange-800"
                        />
                    </div>
                )}

                {hasBankActivity && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                        <h4 className="text-sm font-bold text-amber-800 uppercase tracking-wide">
                            Bank Activity — Effect on Pay This Month
                        </h4>
                        {bankDepositMinutes > 0 && (
                            <div className="flex justify-between items-start gap-4">
                                <div>
                                    <p className="text-sm font-medium text-gray-800">
                                        Voluntary Bank Deposit
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        Credit deposited into bank this month —
                                        reduces pay
                                    </p>
                                </div>
                                <span className="font-mono font-bold text-red-600 whitespace-nowrap">
                                    − {minutesToHHMM(bankDepositMinutes)}
                                </span>
                            </div>
                        )}
                        {bankNegPaybackMinutes > 0 && (
                            <div className="flex justify-between items-start gap-4">
                                <div>
                                    <p className="text-sm font-medium text-gray-800">
                                        Negative Bank Payback
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        Forced repayment of a negative bank
                                        balance — reduces pay
                                    </p>
                                </div>
                                <span className="font-mono font-bold text-red-600 whitespace-nowrap">
                                    − {minutesToHHMM(bankNegPaybackMinutes)}
                                </span>
                            </div>
                        )}
                        {bankOptAwardMinutes > 0 && (
                            <div className="flex justify-between items-start gap-4">
                                <div>
                                    <p className="text-sm font-medium text-gray-800">
                                        Bank Withdrawal (OPT 1 AWD)
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        Credit pulled from bank into this month
                                        — increases pay
                                    </p>
                                </div>
                                <span className="font-mono font-bold text-green-600 whitespace-nowrap">
                                    + {minutesToHHMM(bankOptAwardMinutes)}
                                </span>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {has23M7Entry && (
                <div className="bg-yellow-50 p-4 rounded-xl border border-yellow-300 shadow-md flex items-start space-x-3">
                    <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-yellow-800">
                        <span className="font-bold">23M7 Detected:</span> Verify
                        correct scheduler action. Depending on the skipped slip,
                        this can be "pay & credit" (W/S, Y/S) or "pay no credit"
                        (G/S). Contact scheduling if incorrect.
                    </p>
                </div>
            )}

            <div className="space-y-4">
                <h3 className="text-2xl font-bold text-gray-800">
                    <FileText className="inline w-6 h-6 mr-2 text-blue-600" />{" "}
                    Line-by-Line Pay Breakdown
                </h3>
                <div className="overflow-x-auto border border-gray-200 rounded-lg shadow-inner">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                {[
                                    "DATE",
                                    "ROT NBR/TYPE",
                                    "PAY TIME",
                                    "CREDIT",
                                    "ADDTL PAY",
                                    "APPLIED PAY",
                                    "LOGIC USED",
                                ].map((h) => (
                                    <th
                                        key={h}
                                        className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap"
                                    >
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200 text-sm">
                            {dailyRows.length > 0 ? (
                                dailyRows.map((row, index) => (
                                    <tr
                                        key={index}
                                        className={
                                            row.appliedPayMins > 0
                                                ? "hover:bg-blue-50"
                                                : "text-gray-500"
                                        }
                                    >
                                        <td className="px-4 py-2 whitespace-nowrap font-mono">
                                            {row.date}
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap font-mono">
                                            {row.rotNbr}
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap font-mono">
                                            {row.pay}
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap font-mono">
                                            {row.credit}
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap font-mono">
                                            {row.addtlPay === "00:00"
                                                ? "—"
                                                : row.addtlPay}
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap font-bold text-blue-600 font-mono">
                                            {row.appliedPay}
                                        </td>
                                        <td className="px-4 py-2 whitespace-normal text-xs text-gray-500 italic">
                                            {row.logicUsed}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan="7"
                                        className="px-4 py-4 text-center text-gray-500 italic"
                                    >
                                        No daily trip data detected. Please
                                        paste your time card text above.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="space-y-4">
                <h3 className="text-2xl font-bold text-gray-800">
                    <Briefcase className="inline w-6 h-6 mr-2 text-blue-600" />{" "}
                    Special Pay Breakdown
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl shadow-inner">
                        <div className="text-xl font-bold text-gray-700">
                            Total Special Pay Sum
                        </div>
                        <div className="text-3xl font-extrabold text-red-600 mt-1">
                            {minutesToHHMM(totalSpecialPayMinutes)}
                        </div>
                    </div>
                    <div className="col-span-1 sm:col-span-2 lg:col-span-2 space-y-2">
                        {specialPayItems.length > 0 ? (
                            specialPayItems.map((item, index) => (
                                <div
                                    key={index}
                                    className="p-3 bg-white border border-gray-200 rounded-lg shadow-sm"
                                >
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm font-medium text-gray-700">
                                            {item.name}
                                        </span>
                                        <span
                                            className={`font-semibold text-base font-mono ${item.excluded ? "text-gray-400" : "text-red-500"}`}
                                        >
                                            {item.time}
                                        </span>
                                    </div>
                                    {item.excluded && (
                                        <p className="text-xs text-amber-600 mt-1 italic">
                                            This is pay-no-credit (above
                                            guarantee) accounted for in the
                                            Applied Pay Time sum.
                                        </p>
                                    )}
                                </div>
                            ))
                        ) : (
                            <p className="p-3 text-gray-500 italic bg-white border border-gray-200 rounded-lg shadow-sm col-span-full">
                                No special pay items detected.
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* --- TOOL NOTES (NEW SECTION) --- */}
            <div className="mt-8 p-4 bg-blue-50 rounded-lg border border-blue-200 flex items-start space-x-3">
                <div className="flex-shrink-0 mt-0.5">
                    <svg
                        className="w-5 h-5 text-blue-600"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        xmlns="http://www.w3.org/2000/svg"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        ></path>
                    </svg>
                </div>
                <div>
                    <h4 className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-1">
                        Tool Notes
                    </h4>
                    <p className="text-sm text-blue-700">
                        A) The 'Total Pay Hours' sum is the value that should
                        appear on your Pilot Activity Statement.
                    </p>
                    <p className="text-sm text-blue-700">
                        B) **LIMITATION** - The time card, as shown on iCrew,
                        might misrepresent pay and credit on premium (G/slip,
                        etc) rotations that transition months. This tool will
                        add the values as shown, but your Pilot Activity
                        Statement/Paycheck may reflect a different value
                        depending on how the pay & credit values are split
                        across months.
                    </p>
                    <p className="text-sm text-blue-700">
                        C) **23M7** Verify the correct pay & credit (skipped
                        w/s,y/s) or pay-no-credit (skipped g/s) entry. It is
                        manual by the scheduler who processes it.
                    </p>
                </div>
            </div>
        </div>
    );
};

const SummaryCard = ({ title, value, description, color }) => (
    <div className={`p-4 rounded-xl shadow-lg ${color}`}>
        <p className="text-sm font-medium uppercase opacity-80">{title}</p>
        <p
            className={`mt-1 text-3xl font-extrabold ${color.includes("green") ? "text-green-900" : "text-gray-900"}`}
        >
            {value}
        </p>
        <p className="mt-2 text-xs opacity-90 italic">{description}</p>
    </div>
);

const splitDateTime = (dtString) => {
    if (!dtString) return { date: "", time: "" };
    const [date, time] = dtString.split("T");
    return { date: date || "", time: time || "" };
};
const combineDateTime = (date, time) => (date && time ? `${date}T${time}` : "");

const TimeSelect = ({ value, onChange, accentColor = "blue" }) => {
    const [hh, mm] = (value || "00:00").split(":");
    const hour = parseInt(hh) || 0;
    const minute = parseInt(mm) || 0;
    const ring =
        accentColor === "amber"
            ? "focus:ring-amber-400 focus:border-amber-400"
            : "focus:ring-blue-500 focus:border-blue-500";
    const base = `p-3 bg-slate-700 border border-slate-600 rounded-lg outline-none text-white shadow-sm [color-scheme:dark] focus:ring-2 ${ring}`;
    return (
        <div className="flex gap-1 items-center">
            <select
                value={hour}
                onChange={(e) =>
                    onChange(
                        `${String(e.target.value).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
                    )
                }
                className={`${base} w-20`}
            >
                {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>
                        {String(i).padStart(2, "0")}
                    </option>
                ))}
            </select>
            <span className="text-white font-bold">:</span>
            <select
                value={minute}
                onChange={(e) =>
                    onChange(
                        `${String(hour).padStart(2, "0")}:${String(e.target.value).padStart(2, "0")}`,
                    )
                }
                className={`${base} w-20`}
            >
                {Array.from({ length: 60 }, (_, i) => (
                    <option key={i} value={i}>
                        {String(i).padStart(2, "0")}
                    </option>
                ))}
            </select>
        </div>
    );
};

const PaybackDayCalculator = () => {
    const [releaseTime, setReleaseTime] = useState("");
    const [scenario, setScenario] = useState("STANDARD");
    const [interruptedDays, setInterruptedDays] = useState(1);
    const [remainingDays, setRemainingDays] = useState(0);
    const [result, setResult] = useState(null);
    const [hasOverlap, setHasOverlap] = useState(false);
    const [overlapDays, setOverlapDays] = useState(1);
    const [interruptedPBMode, setInterruptedPBMode] = useState(false);
    const [tripStartTime, setTripStartTime] = useState("");
    const [prEndTime, setPrEndTime] = useState("");

    const autoInterruptedDays = interruptedPBMode
        ? calculateInterruptedPBDays(tripStartTime, prEndTime)
        : null;
    const effectiveInterruptedDays = interruptedPBMode
        ? autoInterruptedDays
        : interruptedDays;
    const effectiveRemainingDays = interruptedPBMode ? 0 : remainingDays;

    useEffect(() => {
        const now = new Date();
        const localIsoString = new Date(
            now.getTime() - now.getTimezoneOffset() * 60000,
        )
            .toISOString()
            .slice(0, 16);
        setReleaseTime(localIsoString);
        setTripStartTime(localIsoString);
        setPrEndTime(localIsoString);
    }, []);

    useEffect(() => {
        if (
            releaseTime &&
            effectiveInterruptedDays >= 1 &&
            effectiveRemainingDays >= 0
        ) {
            const calc = calculateBackOnDuty(
                releaseTime,
                scenario,
                effectiveInterruptedDays,
                effectiveRemainingDays,
            );
            setResult(calc);
        } else {
            setResult(null);
        }
    }, [
        releaseTime,
        scenario,
        effectiveInterruptedDays,
        effectiveRemainingDays,
    ]);

    useEffect(() => {
        setHasOverlap(false);
        setOverlapDays(1);
    }, [
        releaseTime,
        scenario,
        effectiveInterruptedDays,
        effectiveRemainingDays,
    ]);

    const finalBackOnDutyTime =
        result && hasOverlap
            ? new Date(
                  result.backOnDutyTime.getTime() +
                      overlapDays * 24 * 60 * 60 * 1000,
              )
            : null;

    let displayBankedDays = 0;
    let displayNextBidPeriodName = null;

    if (result) {
        if (hasOverlap && finalBackOnDutyTime) {
            const banking = calculateBankedDays(
                result.restStartTime,
                finalBackOnDutyTime,
            );
            displayBankedDays = banking.bankedDays;
            displayNextBidPeriodName = banking.nextBidPeriodName;
        } else {
            displayBankedDays = result.bankedDays;
            displayNextBidPeriodName = result.nextBidPeriodName;
        }
    }

    return (
        <div className="space-y-6">
            <div className="bg-blue-600 p-6 text-white rounded-xl">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                    <Plane className="w-6 h-6" />
                    Payback Day Calculator
                </h2>
                <p className="text-blue-100 text-sm mt-1">
                    Determine when you're back on reserve status after flying on
                    an X-day.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="space-y-6">
                    {/* ── Always: late ops note ── */}
                    <div className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600">
                        <AlertTriangle className="w-5 h-5 text-slate-400 flex-shrink-0" />
                        <p>
                            If you (reserve pilot) flew into an X-day due to
                            late operations or if your IA or GS was cancelled,
                            your X-day(s) will begin immediately upon release.
                        </p>
                    </div>

                    {/* ── Always: Trip Scenario + PB toggle ── */}
                    <div className="space-y-3">
                        <p className="text-sm font-medium text-slate-700">
                            Select if applicable:
                        </p>
                        <div
                            className={`p-3 rounded-lg border transition-all ${
                                scenario === "OCEAN_CROSSING"
                                    ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500"
                                    : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                            }`}
                        >
                            <label className="flex items-center cursor-pointer group select-none w-full">
                                <input
                                    type="checkbox"
                                    checked={scenario === "OCEAN_CROSSING"}
                                    onChange={(e) =>
                                        setScenario(
                                            e.target.checked
                                                ? "OCEAN_CROSSING"
                                                : "STANDARD",
                                        )
                                    }
                                    className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                                />
                                <span className="ml-3 text-sm font-medium text-slate-700 group-hover:text-slate-900 flex items-center gap-2">
                                    Ocean Crossing
                                    <span className="text-xs text-blue-600 font-medium bg-blue-100 px-1.5 py-0.5 rounded">
                                        13h buffer
                                    </span>
                                </span>
                            </label>
                        </div>

                        <div
                            className={`p-4 rounded-lg border transition-all ${
                                interruptedPBMode
                                    ? "border-amber-400 bg-amber-50 ring-1 ring-amber-400"
                                    : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                            }`}
                        >
                            <label className="flex items-start cursor-pointer group select-none w-full gap-3">
                                <input
                                    type="checkbox"
                                    checked={interruptedPBMode}
                                    onChange={(e) =>
                                        setInterruptedPBMode(e.target.checked)
                                    }
                                    className="mt-0.5 w-4 h-4 text-amber-500 rounded border-gray-300 focus:ring-amber-400 cursor-pointer flex-shrink-0"
                                />
                                <span className="text-sm font-medium text-slate-700 group-hover:text-slate-900 leading-snug">
                                    Did you interrupt existing PB day(s)?{" "}
                                    <span className="font-normal text-slate-500">
                                        i.e. you have a PR at the end of your
                                        current X-day/PB block.
                                    </span>
                                </span>
                            </label>
                        </div>
                    </div>

                    {/* ── YES path: Trip Start → Release → PR End ── */}
                    {interruptedPBMode && (
                        <>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-2">
                                    Trip Start Time (Local)
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="date"
                                        value={
                                            splitDateTime(tripStartTime).date
                                        }
                                        onChange={(e) =>
                                            setTripStartTime(
                                                combineDateTime(
                                                    e.target.value,
                                                    splitDateTime(tripStartTime)
                                                        .time || "00:00",
                                                ),
                                            )
                                        }
                                        className="flex-1 p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-none text-white shadow-sm [color-scheme:dark]"
                                    />
                                    <TimeSelect
                                        value={
                                            splitDateTime(tripStartTime).time
                                        }
                                        onChange={(t) =>
                                            setTripStartTime(
                                                combineDateTime(
                                                    splitDateTime(tripStartTime)
                                                        .date,
                                                    t,
                                                ),
                                            )
                                        }
                                        accentColor="amber"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-2">
                                    Trip Release Time (Local)
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="date"
                                        value={splitDateTime(releaseTime).date}
                                        onChange={(e) =>
                                            setReleaseTime(
                                                combineDateTime(
                                                    e.target.value,
                                                    splitDateTime(releaseTime)
                                                        .time || "00:00",
                                                ),
                                            )
                                        }
                                        className="flex-1 p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-none text-white shadow-sm [color-scheme:dark]"
                                    />
                                    <TimeSelect
                                        value={splitDateTime(releaseTime).time}
                                        onChange={(t) =>
                                            setReleaseTime(
                                                combineDateTime(
                                                    splitDateTime(releaseTime)
                                                        .date,
                                                    t,
                                                ),
                                            )
                                        }
                                        accentColor="amber"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-2">
                                    PR End Time (Local)
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="date"
                                        value={splitDateTime(prEndTime).date}
                                        onChange={(e) =>
                                            setPrEndTime(
                                                combineDateTime(
                                                    e.target.value,
                                                    splitDateTime(prEndTime)
                                                        .time || "00:00",
                                                ),
                                            )
                                        }
                                        className="flex-1 p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-none text-white shadow-sm [color-scheme:dark]"
                                    />
                                    <TimeSelect
                                        value={splitDateTime(prEndTime).time}
                                        onChange={(t) =>
                                            setPrEndTime(
                                                combineDateTime(
                                                    splitDateTime(prEndTime)
                                                        .date,
                                                    t,
                                                ),
                                            )
                                        }
                                        accentColor="amber"
                                    />
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                    The back-on-duty time on the last
                                    interrupted PB day
                                </p>
                            </div>

                            <div className="flex items-center justify-between p-4 bg-amber-50 border border-amber-300 rounded-lg">
                                <span className="text-sm font-medium text-slate-700">
                                    Interrupted PB Days (auto-calculated)
                                </span>
                                <span className="text-2xl font-bold text-amber-600">
                                    {autoInterruptedDays > 0
                                        ? autoInterruptedDays
                                        : "—"}
                                </span>
                            </div>
                        </>
                    )}

                    {/* ── NO path: original flow ── */}
                    {!interruptedPBMode && (
                        <>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-2">
                                    Trip Release Time (Local)
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="date"
                                        value={splitDateTime(releaseTime).date}
                                        onChange={(e) =>
                                            setReleaseTime(
                                                combineDateTime(
                                                    e.target.value,
                                                    splitDateTime(releaseTime)
                                                        .time || "00:00",
                                                ),
                                            )
                                        }
                                        className="flex-1 p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-white shadow-sm [color-scheme:dark]"
                                    />
                                    <TimeSelect
                                        value={splitDateTime(releaseTime).time}
                                        onChange={(t) =>
                                            setReleaseTime(
                                                combineDateTime(
                                                    splitDateTime(releaseTime)
                                                        .date,
                                                    t,
                                                ),
                                            )
                                        }
                                        accentColor="blue"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-2">
                                        Interrupted X-Days
                                    </label>
                                    <div className="flex items-center">
                                        <button
                                            onClick={() =>
                                                setInterruptedDays(
                                                    Math.max(
                                                        1,
                                                        interruptedDays - 1,
                                                    ),
                                                )
                                            }
                                            className="w-10 h-10 rounded-l-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                                        >
                                            -
                                        </button>
                                        <input
                                            type="number"
                                            min="1"
                                            value={interruptedDays}
                                            onChange={(e) =>
                                                setInterruptedDays(
                                                    Math.max(
                                                        1,
                                                        parseInt(
                                                            e.target.value,
                                                        ) || 1,
                                                    ),
                                                )
                                            }
                                            className="w-full h-10 text-center border-y border-slate-600 bg-slate-700 text-white focus:ring-0 outline-none"
                                        />
                                        <button
                                            onClick={() =>
                                                setInterruptedDays(
                                                    interruptedDays + 1,
                                                )
                                            }
                                            className="w-10 h-10 rounded-r-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                                        >
                                            +
                                        </button>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-1">
                                        X-days touched by the trip
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-2">
                                        Remaining Whole X-Days
                                    </label>
                                    <div className="flex items-center">
                                        <button
                                            onClick={() =>
                                                setRemainingDays(
                                                    Math.max(
                                                        0,
                                                        remainingDays - 1,
                                                    ),
                                                )
                                            }
                                            className="w-10 h-10 rounded-l-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                                        >
                                            -
                                        </button>
                                        <input
                                            type="number"
                                            min="0"
                                            value={remainingDays}
                                            onChange={(e) =>
                                                setRemainingDays(
                                                    Math.max(
                                                        0,
                                                        parseInt(
                                                            e.target.value,
                                                        ) || 0,
                                                    ),
                                                )
                                            }
                                            className="w-full h-10 text-center border-y border-slate-600 bg-slate-700 text-white focus:ring-0 outline-none"
                                        />
                                        <button
                                            onClick={() =>
                                                setRemainingDays(
                                                    remainingDays + 1,
                                                )
                                            }
                                            className="w-10 h-10 rounded-r-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                                        >
                                            +
                                        </button>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-1">
                                        e.g. you flew a 1 day GS on the first
                                        day of a 4 day block of X-Days. You
                                        would select 3 Remaining Whole X-Days.
                                    </p>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                <div className="bg-slate-50 rounded-xl p-6 border border-slate-200 flex flex-col justify-between">
                    {!result ? (
                        <div className="flex flex-col items-center justify-center h-full text-slate-400">
                            <AlertTriangle className="w-12 h-12 mb-2 opacity-50" />
                            <p>Enter trip details to calculate</p>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            <div className="relative pl-8 border-l-2 border-slate-200 space-y-8">
                                <div className="relative">
                                    <div className="absolute -left-[41px] bg-slate-200 p-1.5 rounded-full ring-4 ring-slate-50">
                                        <Plane className="w-4 h-4 text-slate-600" />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                            Trip Release
                                        </h4>
                                        <p className="text-lg font-medium text-slate-900">
                                            {formatDateTime(result.releaseTime)}
                                        </p>
                                    </div>
                                </div>

                                <div className="relative">
                                    <div className="absolute -left-[41px] bg-orange-100 p-1.5 rounded-full ring-4 ring-slate-50">
                                        <Clock className="w-4 h-4 text-orange-600" />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                            Rest Buffer Period
                                        </h4>
                                        <p className="text-slate-700">
                                            {result.bufferHours === 0
                                                ? "Immediate Start"
                                                : `+${result.bufferHours} hours (${scenario === "OCEAN_CROSSING" ? "Ocean" : "Standard"})`}
                                        </p>
                                        <p className="text-sm text-slate-500 mt-1">
                                            X-Day clock starts at{" "}
                                            {formatTime(result.restStartTime)}{" "}
                                            on{" "}
                                            {formatDate(result.restStartTime)}
                                        </p>
                                    </div>
                                </div>

                                <div className="relative">
                                    <div className="absolute -left-[41px] bg-indigo-100 p-1.5 rounded-full ring-4 ring-slate-50">
                                        <Calculator className="w-4 h-4 text-indigo-600" />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                            Payback Duration
                                        </h4>
                                        <p className="text-slate-900 text-lg font-medium">
                                            {result.totalOffHours} Hours
                                        </p>
                                        <p className="text-sm text-slate-500">
                                            ({result.interruptedDays}{" "}
                                            interrupted + {result.remainingDays}{" "}
                                            remaining) x 24h
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div
                                className={`border rounded-lg p-5 mt-4 transition-all ${hasOverlap ? "bg-slate-50 border-slate-200" : "bg-green-50 border-green-200"}`}
                            >
                                <div className="flex items-start gap-4">
                                    <div
                                        className={`${hasOverlap ? "bg-slate-200" : "bg-green-100"} p-2 rounded-full`}
                                    >
                                        <Plane
                                            className={`w-6 h-6 ${hasOverlap ? "text-slate-500" : "text-green-600"}`}
                                        />
                                    </div>
                                    <div>
                                        <h4
                                            className={`${hasOverlap ? "text-slate-700" : "text-green-800"} font-semibold mb-1`}
                                        >
                                            {hasOverlap
                                                ? "Initial Back On Duty"
                                                : "Back On Duty"}
                                        </h4>
                                        <p
                                            className={`text-3xl font-bold ${hasOverlap ? "text-slate-700" : "text-green-700"}`}
                                        >
                                            {formatTime(result.backOnDutyTime)}
                                        </p>
                                        <p
                                            className={`${hasOverlap ? "text-slate-600" : "text-green-700"} font-medium`}
                                        >
                                            {formatDate(result.backOnDutyTime)}
                                        </p>
                                        {!hasOverlap && (
                                            <div className="mt-3 flex items-center text-xs text-green-600 gap-1 bg-green-100/50 w-fit px-2 py-1 rounded">
                                                <Clock className="w-3 h-3" />
                                                Reserve status resumes
                                                automatically
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="mt-6">
                                <div
                                    className={`rounded-xl border-2 p-4 transition-all ${hasOverlap ? "border-blue-500 bg-blue-50" : "border-blue-300 bg-blue-50 hover:border-blue-400"}`}
                                >
                                    <p className="text-xs font-bold uppercase tracking-wider text-blue-500 mb-2">
                                        Next Step
                                    </p>
                                    <label className="flex items-start gap-3 cursor-pointer group">
                                        <input
                                            type="checkbox"
                                            checked={hasOverlap}
                                            onChange={(e) =>
                                                setHasOverlap(e.target.checked)
                                            }
                                            className="mt-0.5 w-5 h-5 text-blue-600 rounded border-blue-300 focus:ring-blue-500 cursor-pointer flex-shrink-0"
                                        />
                                        <span className="text-blue-900 font-semibold group-hover:text-blue-700 transition-colors select-none text-sm leading-snug">
                                            Select if this new back on duty
                                            time, due to the payback days, now
                                            overlaps or skips your next
                                            scheduled X-day block.
                                        </span>
                                    </label>
                                </div>

                                {hasOverlap && (
                                    <div className="mt-4 pl-8 border-l-2 border-dashed border-slate-300 ml-2.5 space-y-6">
                                        <div className="relative">
                                            <div className="absolute -left-[43px] bg-slate-100 p-1.5 rounded-full ring-4 ring-white border border-slate-200">
                                                <ArrowRight className="w-4 h-4 text-slate-500" />
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-slate-700 mb-2">
                                                    How many days are in this
                                                    whole block of x-days? (not
                                                    just overlapped)
                                                </label>
                                                <div className="flex items-center max-w-[200px]">
                                                    <button
                                                        onClick={() =>
                                                            setOverlapDays(
                                                                Math.max(
                                                                    1,
                                                                    overlapDays -
                                                                        1,
                                                                ),
                                                            )
                                                        }
                                                        className="w-10 h-10 rounded-l-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors"
                                                    >
                                                        -
                                                    </button>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={overlapDays}
                                                        onChange={(e) =>
                                                            setOverlapDays(
                                                                Math.max(
                                                                    1,
                                                                    parseInt(
                                                                        e.target
                                                                            .value,
                                                                    ) || 1,
                                                                ),
                                                            )
                                                        }
                                                        className="w-full h-10 text-center border-y border-slate-300 bg-slate-700 text-white focus:ring-0 outline-none"
                                                    />
                                                    <button
                                                        onClick={() =>
                                                            setOverlapDays(
                                                                overlapDays + 1,
                                                            )
                                                        }
                                                        className="w-10 h-10 rounded-r-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                                <p className="text-xs text-slate-500 mt-2">
                                                    This adds {overlapDays * 24}{" "}
                                                    hours to the schedule.
                                                </p>
                                            </div>
                                        </div>

                                        {finalBackOnDutyTime && (
                                            <div className="relative">
                                                <div className="absolute -left-[43px] bg-green-100 p-1.5 rounded-full ring-4 ring-white border border-green-200 top-1/2 -translate-y-1/2">
                                                    <Calculator className="w-4 h-4 text-green-600" />
                                                </div>
                                                <div className="bg-green-600 text-white rounded-lg p-5 shadow-lg relative overflow-hidden">
                                                    <div className="absolute top-0 right-0 p-4 opacity-10">
                                                        <Calculator className="w-24 h-24 text-white" />
                                                    </div>
                                                    <div className="relative z-10">
                                                        <h4 className="text-green-100 font-medium mb-1 uppercase tracking-wider text-xs">
                                                            Final Adjusted
                                                            Return
                                                        </h4>
                                                        <p className="text-4xl font-bold text-white">
                                                            {formatTime(
                                                                finalBackOnDutyTime,
                                                            )}
                                                        </p>
                                                        <p className="text-green-50 font-medium text-lg mt-1">
                                                            {formatDate(
                                                                finalBackOnDutyTime,
                                                            )}
                                                        </p>
                                                        <div className="mt-4 pt-4 border-t border-green-500/50 flex items-center justify-between text-sm text-green-100">
                                                            <span>
                                                                Total Shift:{" "}
                                                                {result.totalOffHours +
                                                                    overlapDays *
                                                                        24}{" "}
                                                                Hours
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {displayBankedDays > 0 && (
                                <div className="bg-amber-50 border border-amber-200 rounded-lg p-5 relative overflow-hidden">
                                    <div className="absolute top-0 right-0 p-4 opacity-10">
                                        <DollarSign className="w-16 h-16 text-amber-600" />
                                    </div>
                                    <div className="flex items-start gap-4 relative z-10">
                                        <div className="bg-amber-100 p-2 rounded-full">
                                            <DollarSign className="w-6 h-6 text-amber-700" />
                                        </div>
                                        <div>
                                            <h4 className="text-amber-900 font-bold text-lg">
                                                {displayBankedDays} Day
                                                {displayBankedDays > 1
                                                    ? "s"
                                                    : ""}{" "}
                                                Banked
                                            </h4>
                                            <p className="text-amber-800 text-sm mt-1">
                                                Your payback period extends into
                                                the{" "}
                                                <strong>
                                                    {displayNextBidPeriodName}
                                                </strong>{" "}
                                                bid period. Instead of shifting
                                                schedule, these days are added
                                                to your bank.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const ChatBubble = ({ message }) => {
    const isUser = message.role === "user";
    return (
        <div
            className={`flex ${isUser ? "justify-end" : "justify-start"} mb-4`}
        >
            <div
                className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                    isUser
                        ? "bg-blue-600 text-white rounded-br-md"
                        : "bg-gray-100 text-gray-800 rounded-bl-md border border-gray-200"
                }`}
            >
                <p className="whitespace-pre-wrap text-sm leading-relaxed">
                    {message.content}
                </p>
            </div>
        </div>
    );
};

const TypingIndicator = () => (
    <div className="flex justify-start mb-4">
        <div className="bg-gray-100 px-4 py-3 rounded-2xl rounded-bl-md border border-gray-200">
            <div className="flex space-x-1">
                <div
                    className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                    style={{ animationDelay: "0ms" }}
                ></div>
                <div
                    className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                    style={{ animationDelay: "150ms" }}
                ></div>
                <div
                    className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                    style={{ animationDelay: "300ms" }}
                ></div>
            </div>
        </div>
    </div>
);

const ContractExpert = () => {
    const [input, setInput] = useState("");
    const [messages, setMessages] = useState([
        {
            id: "welcome",
            role: "assistant",
            content:
                "Hello! I'm your PWA Expert. I can answer questions about the Pilot Working Agreement, scheduling rules, reserve, and more. What's your question?",
        },
    ]);
    const [isLoading, setIsLoading] = useState(false);
    const [documentLoaded, setDocumentLoaded] = useState(null);
    const messagesEndRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isLoading]);

    const handleSend = async () => {
        if (!input.trim() || isLoading) return;

        const userMsg = {
            id: Date.now().toString(),
            role: "user",
            content: input,
        };

        const updatedMessages = [...messages, userMsg];
        setMessages(updatedMessages);
        setInput("");
        setIsLoading(true);

        try {
            const apiMessages = updatedMessages
                .filter((m) => m.id !== "welcome")
                .map((m) => ({ role: m.role, content: m.content }));

            const res = await fetch("/api/pwa-expert", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messages: apiMessages }),
            });

            if (!res.ok) {
                const errorData = await res.json();
                throw new Error(errorData.error || "Failed to get response");
            }

            const result = await res.json();
            const botMsg = {
                id: (Date.now() + 1).toString(),
                role: "assistant",
                content: result.answer,
            };
            setMessages((prev) => [...prev, botMsg]);
            setDocumentLoaded(result.documentLoaded);
            trackEvent("pwa_answered");
        } catch (error) {
            console.error(error);
            const errorMsg = {
                id: (Date.now() + 1).toString(),
                role: "assistant",
                content: "Sorry, I encountered an error. Please try again.",
            };
            setMessages((prev) => [...prev, errorMsg]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleClearChat = () => {
        setMessages([
            {
                id: "welcome",
                role: "assistant",
                content:
                    "Hello! I'm your PWA Expert. I can answer questions about the Pilot Working Agreement and the Scheduling Reference Handbook — scheduling rules, reserve, reroute, flight/duty limits, vacation, and more. What's your question?",
            },
        ]);
        setInput("");
    };

    return (
        <div className="flex flex-col h-[600px] bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-slate-800 p-4 flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-400" />
                <h3 className="text-white font-medium">PWA Expert</h3>
                <div className="ml-auto flex items-center gap-3">
                    {messages.length > 1 && (
                        <button
                            onClick={handleClearChat}
                            className="text-xs text-slate-300 hover:text-white px-2 py-1 border border-slate-600 rounded hover:bg-slate-700 transition-colors"
                        >
                            Clear Chat
                        </button>
                    )}
                </div>
            </div>

            {documentLoaded === false && (
                <div className="bg-yellow-50 border-b border-yellow-200 px-4 py-2 text-yellow-700 text-xs">
                    Note: PWA document not loaded. Responses may not be grounded
                    in the contract.
                </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
                {messages.map((msg) => (
                    <div
                        key={msg.id}
                        className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                        <div
                            className={`max-w-[85%] p-3 rounded-lg text-sm leading-relaxed ${
                                msg.role === "user"
                                    ? "bg-blue-600 text-white rounded-br-none"
                                    : "bg-white text-slate-800 border border-slate-200 rounded-bl-none shadow-sm"
                            }`}
                        >
                            <div className="flex items-center gap-2 mb-1 opacity-70 text-xs">
                                {msg.role === "assistant" ? (
                                    <FileText size={12} />
                                ) : (
                                    <Users size={12} />
                                )}
                                <span>
                                    {msg.role === "assistant"
                                        ? "Assistant"
                                        : "You"}
                                </span>
                            </div>
                            {msg.role === "assistant" ? (
                                <div className="prose prose-sm max-w-none prose-slate prose-headings:text-slate-800 prose-strong:text-slate-800 prose-table:text-sm">
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                        {msg.content}
                                    </ReactMarkdown>
                                </div>
                            ) : (
                                <div className="whitespace-pre-wrap">
                                    {msg.content}
                                </div>
                            )}
                        </div>
                    </div>
                ))}
                {isLoading && (
                    <div className="flex justify-start">
                        <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm rounded-bl-none flex items-center gap-2">
                            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                            <span className="text-xs text-slate-500">
                                Thinking...
                            </span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            <div className="p-3 bg-white border-t border-slate-200">
                <div className="relative">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Ask about the PWA, scheduling rules, reserve, and more..."
                        className="w-full pl-4 pr-12 py-3 bg-slate-700 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:bg-slate-600 transition-all outline-none text-white placeholder:text-slate-400"
                    />
                    <button
                        onClick={handleSend}
                        disabled={!input.trim() || isLoading}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 transition-colors"
                    >
                        <Send className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
};

const RerouteCalculator = () => {
    const [input, setInput] = useState("");
    const [messages, setMessages] = useState([
        {
            id: "welcome",
            role: "assistant",
            content:
                "Hello! I'm your Reroute Calculator. Paste your archived rotation text from iCrew → Preflight → Archived Rotation, and I'll calculate your reroute pay based on PWA Sections 23.L.4 and 23.L.8/9.",
        },
    ]);
    const [isLoading, setIsLoading] = useState(false);
    const messagesEndRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isLoading]);

    const handleSend = async () => {
        if (!input.trim() || isLoading) return;

        const userMsg = {
            id: Date.now().toString(),
            role: "user",
            content: input,
        };

        const updatedMessages = [...messages, userMsg];
        setMessages(updatedMessages);
        setInput("");
        setIsLoading(true);

        try {
            const apiMessages = updatedMessages.map((m) => ({
                role: m.role,
                content: m.content,
            }));
            const res = await fetch("/api/reroute-calculator", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messages: apiMessages }),
            });

            if (!res.ok) {
                const errorData = await res.json();
                throw new Error(errorData.error || "Failed to get response");
            }

            const result = await res.json();
            const botMsg = {
                id: (Date.now() + 1).toString(),
                role: "assistant",
                content: result.answer,
            };
            setMessages((prev) => [...prev, botMsg]);
            trackEvent("reroute_answered");
        } catch (error) {
            console.error(error);
            const errorMsg = {
                id: (Date.now() + 1).toString(),
                role: "assistant",
                content: "Sorry, I encountered an error. Please try again.",
            };
            setMessages((prev) => [...prev, errorMsg]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleClearChat = () => {
        setMessages([
            {
                id: "welcome",
                role: "assistant",
                content:
                    "Hello! I'm your Reroute Calculator. Paste your archived rotation text from iCrew → Preflight → Archived Rotation, and I'll calculate your reroute pay based on PWA Sections 23.L.4 and 23.L.8/9.",
            },
        ]);
        setInput("");
    };

    return (
        <div className="flex flex-col h-[600px] bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-slate-800 p-4 flex items-center gap-2">
                <ArrowRight className="w-5 h-5 text-orange-400" />
                <h3 className="text-white font-medium">Reroute Calculator</h3>
                <div className="ml-auto flex items-center gap-3">
                    {messages.length > 1 && (
                        <button
                            onClick={handleClearChat}
                            className="text-xs text-slate-300 hover:text-white px-2 py-1 border border-slate-600 rounded hover:bg-slate-700 transition-colors"
                        >
                            Clear Chat
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
                {messages.map((msg) => (
                    <div
                        key={msg.id}
                        className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                        <div
                            className={`max-w-[85%] p-3 rounded-lg text-sm leading-relaxed ${
                                msg.role === "user"
                                    ? "bg-blue-600 text-white rounded-br-none"
                                    : "bg-white text-slate-800 border border-slate-200 rounded-bl-none shadow-sm"
                            }`}
                        >
                            <div className="flex items-center gap-2 mb-1 opacity-70 text-xs">
                                {msg.role === "assistant" ? (
                                    <ArrowRight size={12} />
                                ) : (
                                    <Users size={12} />
                                )}
                                <span>
                                    {msg.role === "assistant"
                                        ? "Assistant"
                                        : "You"}
                                </span>
                            </div>
                            {msg.role === "assistant" ? (
                                <div className="prose prose-sm max-w-none prose-slate prose-headings:text-slate-800 prose-strong:text-slate-800 prose-table:text-sm">
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                        {msg.content}
                                    </ReactMarkdown>
                                </div>
                            ) : (
                                <div className="whitespace-pre-wrap">
                                    {msg.content}
                                </div>
                            )}
                        </div>
                    </div>
                ))}
                {isLoading && (
                    <div className="flex justify-start">
                        <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm rounded-bl-none flex items-center gap-2">
                            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                            <span className="text-xs text-slate-500">
                                Calculating...
                            </span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            <div className="p-3 bg-white border-t border-slate-200">
                <div className="relative">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Paste rotation or type your response..."
                        className="w-full pl-4 pr-12 py-3 bg-slate-700 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:bg-slate-600 transition-all outline-none text-white placeholder:text-slate-400"
                    />
                    <button
                        onClick={handleSend}
                        disabled={!input.trim() || isLoading}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 transition-colors"
                    >
                        <Send className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default App;

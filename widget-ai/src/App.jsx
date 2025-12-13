import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Plane, Calculator, Users, Clock, FileText, Menu, X, ArrowRight, AlertTriangle, Briefcase, Table, ChevronsDown, ChevronsUp, DollarSign, Home, Send } from 'lucide-react';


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
  58:46 +   0:00 +   0:00 =  58:46  -   0:00   +    0:00  =  58:46     82:00    
                                                                                
                              ____________________                              
                                                                                
 CREDIT APPLICABLE TO REG G/S SLIP PAY:  73:21         REG G/S TRIGGER:  72:00  
                              ____________________                              
                                                                                
              BANK DEP      TTL BANK     G/SLIP      OUT                        
                AWARD      OPTS AWARD    CREDIT      BANK                       
                0:00           0:00        0:00       4:16                      
                                                                                
 G/SLIP PAY :  15:53      ASSIGN PAY:   5:15     RES ASSIGN-G/SLIP PAY:   0:00  
 REROUTE PAY:   0:00                             RES LOOK BACK GUAR   :   0:00  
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
    if (!timeString || typeof timeString !== 'string' || !timeString.includes(':')) return 0;
    const [hours, minutes] = timeString.split(':').map(Number);
    if (isNaN(hours) || isNaN(minutes)) return 0;
    return hours * 60 + minutes;
};


const minutesToHHMM = (totalMinutes) => {
    if (typeof totalMinutes !== 'number' || totalMinutes < 0) return "00:00";
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};


const extractTimeValue = (value) => {
    const trimmed = String(value || '').trim();
    if (trimmed.match(/(\d{1,3}:\d{2})/) || trimmed === 'TRANS') {
        return trimmed;
    }
    return '—';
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
        scheduleType: 'UNKNOWN',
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
    };


    const lines = raw.split('\n');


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
        "ASSIGN PAY",
        "RES ASSIGN-G/SLIP PAY",
        "REROUTE PAY",
        "RES LOOK BACK GUAR",
        "S/SLIP PAY",
        "PBS/PR PAY"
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
            const bidMatch = line.match(/BID PERIOD:\s*([0-9A-Z-]+)/);
            if (bidMatch) result.bidPeriod = bidMatch[1];
        }


        if (line.includes("DATE") && line.includes("DES") && line.includes("CREDIT")) {
            dailyDataStartLine = i + 2;
        }
        
        if (dailyDataStartLine !== -1 && i >= dailyDataStartLine) {
             if (line.trim().match(/^\d{2}[A-Z]{3}/)) {
                 const des = line.substring(COL_INDICES.DES[0], COL_INDICES.DES[1]).trim();
                 if (des === 'REG') result.scheduleType = 'REG';
                 else if (des === 'RES') result.scheduleType = 'RES';
             }
        }


        SPECIAL_PAY_KEYS.forEach(key => {
            if (line.includes(key)) {
                const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const regex = new RegExp(`${escapedKey}\\s*:\\s*(\\d{1,3}:\\d{2})`);
                const match = line.match(regex);
                if (match) {
                    const timeStr = match[1];
                    const mins = timeToMinutes(timeStr);
                    if (mins > 0) {
                         if (!result.specialPayItems.some(item => item.name === key && item.time === timeStr)) {
                             result.specialPayItems.push({ name: key, time: timeStr, minutes: mins });
                             result.totalSpecialPayMinutes += mins;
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
                const itemName = dateMatch ? `Distributed Training Pay (${dateMatch[1]})` : "Distributed Training Pay";


                if (m > 0) {
                    // Always push found instances (summing logic handles total)
                    result.specialPayItems.push({ name: itemName, time: dtpMatch[1], minutes: m });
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
        if (line.includes("OUT BANK") || (line.includes("OUT") && line.includes("BANK") && i > 10)) {
             const outM = line.match(/(\d+:\d{2})/g);
             if (outM && outM.length > 0) result.outBank = timeToMinutes(outM[outM.length-1]);
        }
        if (line.includes("ALV")) {
            const alvMatch = line.match(/ALV\s*([0-9:]+)/);
            if (alvMatch) result.alv = timeToMinutes(alvMatch[1]);
        }
        
        if (line.includes(" + ") && line.includes(" = ")) {
            const parts = line.match(/(\d{1,3}:\d{2})/g);
            if (parts && parts.length >= 2) {
                result.resGuarMinutes = timeToMinutes(parts[1]);
            }
        }


        if (line.includes("SUB TTL") && line.includes("TTL")) {
             const parts = line.split('=');
             if (parts.length >= 3) {
                 const ttlStr = parts[2].trim().split(/\s+/)[0];
                 result.cardTtlCreditMinutes = timeToMinutes(ttlStr);
             }
        }
    }


    // PASS 2: Daily Rows
    if (dailyDataStartLine !== -1) {
        for (let i = dailyDataStartLine; i < lines.length; i++) {
            const line = lines[i];
            if (line.includes('SUB TTL') || line.trim() === '') {
                if (line.trim() === '') continue; 
                break;
            }


            const dateStr = line.substring(COL_INDICES.DATE[0], COL_INDICES.DATE[1]).trim();
            if (!dateStr.match(/^\d{2}[A-Z]{3}$/)) continue;


            const des = line.substring(COL_INDICES.DES[0], COL_INDICES.DES[1]).trim();
            const rotNbr = line.substring(COL_INDICES.ROT_NBR[0], COL_INDICES.ROT_NBR[1]).trim();
            
            let block = extractTimeValue(line.substring(COL_INDICES.BLOCK[0], COL_INDICES.BLOCK[1]));
            let sked = extractTimeValue(line.substring(COL_INDICES.SKED[0], COL_INDICES.SKED[1]));
            let pay = extractTimeValue(line.substring(COL_INDICES.PAY[0], COL_INDICES.PAY[1]));
            let credit = extractTimeValue(line.substring(COL_INDICES.CREDIT[0], COL_INDICES.CREDIT[1]));
            let addtlPay = extractTimeValue(line.substring(COL_INDICES.ADDTL_PAY[0], COL_INDICES.ADDTL_PAY[1]));


            const isTransRow = line.includes('TRANS');
            if (isTransRow) {
                if (pay === '—' || !pay.includes('TRANS')) pay = 'TRANS';
            }


            const blockMins = timeToMinutes(block);
            const payMins = timeToMinutes(pay);
            const creditMins = timeToMinutes(credit);
            const addtlPayMins = timeToMinutes(addtlPay);


            let appliedPayMins = 0;
            let logicUsed = '';


            if (result.scheduleType === 'REG') {
                if (isTransRow) {
                    appliedPayMins = creditMins;
                    logicUsed = 'TRANS → use CREDIT';
                } else if (payMins !== creditMins && payMins > 0 && creditMins > 0) {
                    appliedPayMins = creditMins;
                    logicUsed = 'Split-Month Rule → use CREDIT';
                } else if (creditMins === 0 && payMins > 0) {
                    appliedPayMins = payMins;
                    logicUsed = 'Pay-no-credit';
                } else if (payMins > 0) {
                    appliedPayMins = payMins;
                    logicUsed = 'PAY & CREDIT';
                }
            } else if (result.scheduleType === 'RES') {
                if (isTransRow) {
                    appliedPayMins = creditMins;
                    logicUsed = 'TRANS → use CREDIT';
                } else if (payMins !== creditMins && payMins > 0 && creditMins > 0) {
                    appliedPayMins = creditMins; 
                    logicUsed = 'Split-Month Rule → use CREDIT';
                } else if (creditMins === 0 && payMins > 0) {
                    appliedPayMins = payMins;
                    if (rotNbr === '23M7' && is23M7SkippedSlip) {
                        logicUsed = '23M7 (Skipped Slip) → Pay-no-credit';
                    } else {
                        logicUsed = 'Pay-no-credit';
                    }
                } else if (payMins > 0) {
                    appliedPayMins = creditMins;
                    logicUsed = 'Credit applied towards GUAR';
                }
            }


            result.dailyRows.push({
                date: dateStr,
                des,
                rotNbr,
                block: block !== '—' ? block : '—',
                sked: sked.trim() || '—',
                pay: pay !== '—' ? pay : '—',
                credit: credit !== '—' ? credit : '—',
                addtlPay: addtlPay !== '—' ? addtlPay : '—',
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


    let totalAppliedPayTime = 0;
    if (result.scheduleType === 'REG') {
        totalAppliedPayTime = result.dailyRows.reduce((sum, row) => sum + row.appliedPayMins, 0);
    } else if (result.scheduleType === 'RES') {
        const payNoCreditMins = result.dailyRows
            .filter(row => row.logicUsed.includes('Pay-no-credit') || (row.rotNbr === '23M7' && is23M7SkippedSlip))
            .reduce((sum, row) => sum + row.appliedPayMins, 0);
        totalAppliedPayTime = result.totalCreditMinutes + payNoCreditMins;
    }
    result.totalAppliedPayMinutes = totalAppliedPayTime;
    result.totalFinalPayMinutes = result.totalAppliedPayMinutes + result.resGuarMinutes + result.totalAddtlPayMinutes + result.totalSpecialPayMinutes;


    return result;
};


// --- REACT COMPONENTS ---


const HomePage = ({ setCurrentPage }) => {
    const tools = [
        { id: 'TimeCardSummarizer', name: 'Time Card Summarizer', icon: Clock, description: 'Parse and analyze your monthly time card data to calculate total pay hours and detailed breakdowns', color: 'bg-blue-50 border-blue-200' },
        { id: 'PaybackDayCalculator', name: 'Payback Day Calculator', icon: Calculator, description: 'Calculate payback day logistics and schedule planning', color: 'bg-green-50 border-green-200' },
        { id: 'ContractExpert', name: 'PWA Expert', icon: FileText, description: 'Ask questions about the pilot working agreement and get instant answers', color: 'bg-purple-50 border-purple-200' },
        { id: 'RerouteCalculator', name: 'Reroute Calculator', icon: ArrowRight, description: 'Calculate reroute scenarios and implications', color: 'bg-orange-50 border-orange-200' },
    ];

    return (
        <div className="space-y-8">
            <div className="text-center mb-8">
                <h1 className="text-4xl font-bold text-gray-900 mb-3">Welcome to Widget AI</h1>
                <p className="text-lg text-gray-600">Tools for Delta Pilots by Delta Pilots</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {tools.map(tool => (
                    <ToolCard key={tool.id} tool={tool} onNavigate={setCurrentPage} />
                ))}
            </div>
        </div>
    );
};


const ToolCard = ({ tool, onNavigate }) => {
    const Icon = tool.icon;
    return (
        <div onClick={() => onNavigate(tool.id)} className={`${tool.color} border-2 rounded-xl p-6 shadow-lg hover:shadow-xl transition-shadow duration-200 cursor-pointer`}>
            <Icon className="w-10 h-10 text-blue-600 mb-3" />
            <h3 className="text-lg font-bold text-gray-900 mb-2">{tool.name}</h3>
            <p className="text-sm text-gray-700">{tool.description}</p>
        </div>
    );
};


const App = () => {
    const [currentPage, setCurrentPage] = useState('Home');


    const tools = [
        { id: 'Home', name: 'Home', icon: Home },
        { id: 'TimeCardSummarizer', name: 'Time Card Summarizer', icon: Clock },
        { id: 'PaybackDayCalculator', name: 'Payback Day Calculator', icon: Calculator },
        { id: 'ContractExpert', name: 'PWA Expert', icon: FileText },
        { id: 'RerouteCalculator', name: 'Reroute Calculator', icon: ArrowRight },
    ];


    const CurrentComponent = useMemo(() => {
        switch (currentPage) {
            case 'Home': return () => <HomePage setCurrentPage={setCurrentPage} />;
            case 'TimeCardSummarizer': return TimeCardSummarizer;
            case 'PaybackDayCalculator': return PaybackDayCalculator;
            case 'ContractExpert': return ContractExpert;
            case 'RerouteCalculator': return RerouteCalculator;
            default: return () => <HomePage setCurrentPage={setCurrentPage} />;
        }
    }, [currentPage, setCurrentPage]);


    return (
        <div className="min-h-screen bg-gray-50 flex flex-col lg:flex-row font-sans">
            <Sidebar currentPage={currentPage} setCurrentPage={setCurrentPage} tools={tools} />
            <main className="flex-1 p-4 sm:p-8 overflow-y-auto">
                <div className="max-w-7xl mx-auto">
                    <h1 className="text-4xl font-extrabold text-blue-900 mb-6 flex items-center">
                        <Plane className="w-8 h-8 mr-3 text-blue-600" />
                        Widget AI <span className="text-xl text-gray-500 ml-3 font-medium">for Delta Pilots</span>
                    </h1>
                    <div className="bg-white p-6 rounded-xl shadow-2xl border border-gray-100">
                        <CurrentComponent />
                    </div>
                </div>
            </main>
        </div>
    );
};


const Sidebar = ({ currentPage, setCurrentPage, tools }) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <div className="lg:w-72 bg-white shadow-xl border-r border-gray-200 p-4 relative z-20">
            <button onClick={() => setIsOpen(!isOpen)} className="lg:hidden p-2 text-gray-600 hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg mb-4">
                {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
            <nav className={`space-y-2 ${isOpen ? 'block' : 'hidden'} lg:block`}>
                <div className="text-sm font-semibold text-gray-400 uppercase mb-3 px-4 pt-2">Pilot Tools</div>
                {tools.map(tool => (
                    <button key={tool.id} onClick={() => { setCurrentPage(tool.id); setIsOpen(false); }} className={`flex items-center w-full px-4 py-3 rounded-xl transition duration-200 ease-in-out text-left ${currentPage === tool.id ? 'bg-blue-600 text-white font-bold shadow-lg shadow-blue-300/50' : 'text-gray-700 hover:bg-gray-100 hover:text-blue-700'}`}>
                        <tool.icon className="w-5 h-5 mr-3" />
                        <span className="truncate">{tool.name}</span>
                    </button>
                ))}
            </nav>
        </div>
    );
};


const CompactSummaryCard = ({ title, value, description, color }) => (
    <div className={`p-3 rounded-lg shadow-md border-2 ${color}`}>
        <p className="text-xs font-semibold uppercase opacity-75 tracking-tight">{title}</p>
        <p className={`mt-1 text-2xl font-bold ${color.includes('green') ? 'text-green-900' : 'text-gray-900'}`}>{value}</p>
        <p className="mt-1 text-xs opacity-85 italic">{description}</p>
    </div>
);


const TimeCardSummarizer = () => {
    const [rawTimeCard, setRawTimeCard] = useState(defaultTimeCardText); 
    // is23M7SkippedSlip state is kept for parser signature compatibility, logic handled inside parser
    const [is23M7SkippedSlip, setIs23M7SkippedSlip] = useState(false); 
    const [showSample, setShowSample] = useState(false);


    const parsedData = useMemo(() => parseTimeCard(rawTimeCard, is23M7SkippedSlip), [rawTimeCard, is23M7SkippedSlip]);
    const { pilot, empNbr, bidPeriod, scheduleType, dailyRows, specialPayItems, totalSpecialPayMinutes, totalAppliedPayMinutes, totalAddtlPayMinutes, totalFinalPayMinutes, resGuarMinutes, has23M7Entry } = parsedData;


    const totalFinalPayHHMM = minutesToHHMM(totalFinalPayMinutes);
    const totalAppliedPayHHMM = minutesToHHMM(totalAppliedPayMinutes);
    const totalAddtlPayHHMM = minutesToHHMM(totalAddtlPayMinutes);
    const totalSpecialPayHHMM = minutesToHHMM(totalSpecialPayMinutes);
    const resGuarHHMM = minutesToHHMM(resGuarMinutes);


    const finalPayFormula = (
        <span className="text-xs font-mono text-green-800 break-words max-w-xs">
            {scheduleType === 'RES' ? 
                `Applied Pay + Reserve Guarantee + Additional Pay + Special Pay`
                : `Applied Pay + Additional Pay + Special Pay`
            }
        </span>
    );


    const hasText = rawTimeCard.length > 0;


    return (
        <div className="space-y-8">
            <h2 className="text-3xl font-bold text-gray-800">Time Card Summarizer</h2>
            <p className="text-gray-600">Paste the raw text content of your monthly time card below to generate your summary.</p>


            <div className="space-y-4">
                <div className="flex justify-between items-end">
                    <label className="text-sm font-medium text-gray-700">Time Card Input</label>
                    <button
                        onClick={() => setRawTimeCard('')}
                        disabled={!hasText}
                        className={`flex items-center text-sm font-medium transition-colors duration-200 ${hasText ? 'text-red-600 hover:text-red-700' : 'text-gray-300 cursor-not-allowed'}`}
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
                <button onClick={() => setShowSample(!showSample)} className="flex items-center text-blue-600 hover:text-blue-800 font-semibold transition duration-150">
                    {showSample ? <><ChevronsUp className="w-4 h-4 mr-2" /> Hide Sample Card</> : <><FileText className="w-4 h-4 mr-2" /> Show sample time card input</>}
                </button>
                {showSample && <div className="bg-gray-50 border border-gray-200 p-4 rounded-lg overflow-x-auto shadow-inner"><pre className="text-xs font-mono whitespace-pre">{defaultTimeCardText}</pre></div>}
            </div>


            {(pilot !== 'N/A') && (
                <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 shadow-md">
                    <h3 className="text-lg font-bold text-blue-800 mb-2">Pilot & Schedule Details</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm text-gray-700">
                        <div><span className="font-semibold">Pilot:</span> {pilot}</div>
                        <div><span className="font-semibold">Employee #:</span> {empNbr}</div>
                        <div><span className="font-semibold">Bid Period:</span> {bidPeriod}</div>
                        <div>
                            <span className="font-semibold">Schedule Type:</span> 
                            <span className={`ml-1 px-2 py-0.5 rounded-full text-xs font-bold ${
                                scheduleType === 'REG' ? 'bg-green-100 text-green-700' : 
                                scheduleType === 'RES' ? 'bg-orange-100 text-orange-700' : 'bg-gray-200 text-gray-700'
                            }`}>
                                {scheduleType === 'REG' ? 'Regular Line' : scheduleType === 'RES' ? 'Reserve Line' : scheduleType}
                            </span>
                        </div>
                    </div>
                </div>
            )}


            <div className="space-y-6">
                <h3 className="text-2xl font-bold text-gray-800 border-b pb-2"><DollarSign className="inline w-6 h-6 mr-2 text-blue-600"/> Pay Summary</h3>
                
                <div className="bg-green-50 border-2 border-green-300 rounded-xl p-6 shadow-sm flex flex-col items-center text-center">
                     <p className="text-sm font-bold text-green-800 uppercase tracking-wide">TOTAL PAY HOURS</p>
                     <p className="text-5xl font-extrabold text-green-900 mt-2">{totalFinalPayHHMM}</p>
                     <p className="mt-2 text-sm text-green-700 italic">{finalPayFormula}</p>
                </div>

                {(totalAppliedPayMinutes > 0 || totalSpecialPayMinutes > 0 || totalAddtlPayMinutes > 0) && (
                    <div className={`grid grid-cols-1 ${scheduleType === 'RES' ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-3`}>
                        <CompactSummaryCard title="Applied Pay Time" value={totalAppliedPayHHMM} description={scheduleType === 'REG' ? "Summed 'in-month' pay" : "Accumulated Credit + Pay-no-credit"} color="bg-indigo-50 border-indigo-300 text-indigo-800" />
                        {scheduleType === 'RES' && (
                            <CompactSummaryCard title="Reserve Guarantee" value={resGuarHHMM} description="Top-up to guarantee" color="bg-orange-100 border-orange-300 text-orange-800" />
                        )}
                        <CompactSummaryCard title="Additional Pay" value={totalAddtlPayHHMM} description="ADDTL PAY ONLY Column (EDP, SIT, HOL, etc)" color="bg-purple-50 border-purple-300 text-purple-800" />
                        <CompactSummaryCard title="Special Pay" value={totalSpecialPayHHMM} description="Premium Pay, Reroute L8, etc." color="bg-orange-50 border-orange-300 text-orange-800" />
                    </div>
                )}
            </div>


            {has23M7Entry && (
                <div className="bg-yellow-50 p-4 rounded-xl border border-yellow-300 shadow-md flex items-start space-x-3">
                    <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-yellow-800">
                        <span className="font-bold">23M7 Detected:</span> Verify correct scheduler action. Depending on the skipped slip, this can be "pay & credit" (W/S, Y/S) or "pay no credit" (G/S). Contact scheduling if incorrect.
                    </p>
                </div>
            )}


            <div className="space-y-4">
                <h3 className="text-2xl font-bold text-gray-800"><FileText className="inline w-6 h-6 mr-2 text-blue-600"/> Line-by-Line Pay Breakdown</h3>
                <div className="overflow-x-auto border border-gray-200 rounded-lg shadow-inner">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                {['DATE', 'ROT NBR/TYPE', 'PAY TIME', 'CREDIT', 'ADDTL PAY', 'APPLIED PAY', 'LOGIC USED'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">{h}</th>)}
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200 text-sm">
                            {dailyRows.length > 0 ? dailyRows.map((row, index) => (
                                <tr key={index} className={row.appliedPayMins > 0 ? 'hover:bg-blue-50' : 'text-gray-500'}>
                                    <td className="px-4 py-2 whitespace-nowrap font-mono">{row.date}</td>
                                    <td className="px-4 py-2 whitespace-nowrap font-mono">{row.rotNbr}</td>
                                    <td className="px-4 py-2 whitespace-nowrap font-mono">{row.pay}</td>
                                    <td className="px-4 py-2 whitespace-nowrap font-mono">{row.credit}</td>
                                    <td className="px-4 py-2 whitespace-nowrap font-mono">{row.addtlPay === '00:00' ? '—' : row.addtlPay}</td>
                                    <td className="px-4 py-2 whitespace-nowrap font-bold text-blue-600 font-mono">{row.appliedPay}</td>
                                    <td className="px-4 py-2 whitespace-normal text-xs text-gray-500 italic">{row.logicUsed}</td>
                                </tr>
                            )) : (
                                <tr><td colSpan="7" className="px-4 py-4 text-center text-gray-500 italic">No daily trip data detected. Please paste your time card text above.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>


            <div className="space-y-4">
                <h3 className="text-2xl font-bold text-gray-800"><Briefcase className="inline w-6 h-6 mr-2 text-blue-600"/> Special Pay Breakdown</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl shadow-inner">
                        <div className="text-xl font-bold text-gray-700">Total Special Pay Sum</div>
                        <div className="text-3xl font-extrabold text-red-600 mt-1">{minutesToHHMM(totalSpecialPayMinutes)}</div>
                    </div>
                    <div className="col-span-1 sm:col-span-2 lg:col-span-2 space-y-2">
                        {specialPayItems.length > 0 ? specialPayItems.map((item, index) => (
                            <div key={index} className="flex justify-between items-center p-3 bg-white border border-gray-200 rounded-lg shadow-sm">
                                <span className="text-sm font-medium text-gray-700">{item.name}</span>
                                <span className="font-semibold text-base text-red-500 font-mono">{item.time}</span>
                            </div>
                        )) : <p className="p-3 text-gray-500 italic bg-white border border-gray-200 rounded-lg shadow-sm col-span-full">No special pay items detected.</p>}
                    </div>
                </div>
            </div>
            
             {/* --- TOOL NOTES (NEW SECTION) --- */}
             <div className="mt-8 p-4 bg-blue-50 rounded-lg border border-blue-200 flex items-start space-x-3">
                <div className="flex-shrink-0 mt-0.5">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                </div>
                <div>
                    <h4 className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-1">Tool Notes</h4>
                             <p className="text-sm text-blue-700">
                                A) The 'Total Pay Hours' sum is the value that should appear on your Pilot Activity Statement. 
                    </p> 
                    <p className="text-sm text-blue-700">
                                B) **LIMITATION**
                        - The time card, as shown on iCrew, might misrepresent pay and credit on premium (G/slip, etc) rotations that transition months. This tool will add the values as shown, but your Pilot Activity Statement/Paycheck may reflect a different value depending on how the pay & credit values are split across months.
                    </p>                    
                    <p className="text-sm text-blue-700">
                                C) **23M7** Verify the correct pay & credit (skipped w/s,y/s) or pay-no-credit (skipped g/s) entry. It is manual by the scheduler who processes it.
                        
                    </p>
                </div>
            </div>

        </div>
    );
};


const SummaryCard = ({ title, value, description, color }) => (
    <div className={`p-4 rounded-xl shadow-lg ${color}`}>
        <p className="text-sm font-medium uppercase opacity-80">{title}</p>
        <p className={`mt-1 text-3xl font-extrabold ${color.includes('green') ? 'text-green-900' : 'text-gray-900'}`}>{value}</p>
        <p className="mt-2 text-xs opacity-90 italic">{description}</p>
    </div>
);


const PaybackDayCalculator = () => (
    <div className="space-y-4 p-4">
        <h2 className="text-3xl font-bold text-gray-800 mb-4">Payback Day Calculator</h2>
        <div className="bg-yellow-50 p-4 rounded-xl border border-yellow-300 text-yellow-800"><p className="font-semibold">Development Required:</p><p>Please provide the specific inputs and calculation logic for the Payback Day Tool.</p></div>
    </div>
);


const ChatBubble = ({ message }) => {
    const isUser = message.role === 'user';
    return (
        <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
            <div className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                isUser 
                    ? 'bg-blue-600 text-white rounded-br-md' 
                    : 'bg-gray-100 text-gray-800 rounded-bl-md border border-gray-200'
            }`}>
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
            </div>
        </div>
    );
};

const TypingIndicator = () => (
    <div className="flex justify-start mb-4">
        <div className="bg-gray-100 px-4 py-3 rounded-2xl rounded-bl-md border border-gray-200">
            <div className="flex space-x-1">
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
        </div>
    </div>
);

const ContractExpert = () => {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [documentLoaded, setDocumentLoaded] = useState(null);
    const messagesEndRef = useRef(null);
    const textareaRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isLoading]);

    const handleSend = async () => {
        if (!input.trim() || isLoading) return;
        
        const userMessage = { role: 'user', content: input.trim() };
        setMessages(prev => [...prev, userMessage]);
        setInput('');
        setIsLoading(true);
        
        try {
            const res = await fetch('/api/pwa-expert', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: userMessage.content })
            });
            
            if (!res.ok) {
                const errorData = await res.json();
                throw new Error(errorData.error || 'Failed to get response');
            }
            
            const result = await res.json();
            setMessages(prev => [...prev, { role: 'assistant', content: result.answer }]);
            setDocumentLoaded(result.documentLoaded);
        } catch (error) {
            setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${error.message}. Please try again.` }]);
        } finally {
            setIsLoading(false);
            textareaRef.current?.focus();
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="flex flex-col h-[600px]">
            <div className="mb-4">
                <h2 className="text-3xl font-bold text-gray-800">PWA Expert</h2>
                <p className="text-sm text-gray-600 mt-1">Ask questions about the pilot working agreement (PWA) and get answers grounded in the contract text.</p>
                {documentLoaded === false && (
                    <p className="text-yellow-600 text-sm mt-2 italic">Note: PWA document not loaded. Responses may not be grounded in the contract.</p>
                )}
            </div>
            
            <div className="flex-1 overflow-y-auto bg-gray-50 rounded-xl border border-gray-200 p-4 mb-4">
                {messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-gray-400">
                        <div className="text-center">
                            <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                            <p className="text-lg font-medium">Ask me anything about the PWA</p>
                            <p className="text-sm mt-1">I have access to the full contract document</p>
                        </div>
                    </div>
                ) : (
                    <>
                        {messages.map((msg, idx) => (
                            <ChatBubble key={idx} message={msg} />
                        ))}
                        {isLoading && <TypingIndicator />}
                        <div ref={messagesEndRef} />
                    </>
                )}
            </div>
            
            <div className="flex gap-2">
                <textarea 
                    ref={textareaRef}
                    className="flex-1 p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none" 
                    value={input} 
                    onChange={(e) => setInput(e.target.value)} 
                    onKeyDown={handleKeyDown}
                    rows="2" 
                    placeholder="Type your question... (Enter to send, Shift+Enter for new line)"
                    disabled={isLoading}
                />
                <button 
                    onClick={handleSend} 
                    disabled={isLoading || !input.trim()} 
                    className="px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition duration-150 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                    title="Send message"
                >
                    <Send className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
};


const RerouteCalculator = () => {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const messagesEndRef = useRef(null);
    const textareaRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isLoading]);

    const handleSend = async () => {
        if (!input.trim() || isLoading) return;
        
        const userMessage = { role: 'user', content: input.trim() };
        const updatedMessages = [...messages, userMessage];
        setMessages(updatedMessages);
        setInput('');
        setIsLoading(true);
        
        try {
            const res = await fetch('/api/reroute-calculator', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: updatedMessages })
            });
            
            if (!res.ok) {
                const errorData = await res.json();
                throw new Error(errorData.error || 'Failed to get response');
            }
            
            const result = await res.json();
            setMessages(prev => [...prev, { role: 'assistant', content: result.answer }]);
        } catch (error) {
            setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${error.message}. Please try again.` }]);
        } finally {
            setIsLoading(false);
            textareaRef.current?.focus();
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleClearChat = () => {
        setMessages([]);
        setInput('');
    };

    return (
        <div className="flex flex-col h-[600px]">
            <div className="mb-4 flex justify-between items-start">
                <div>
                    <h2 className="text-3xl font-bold text-gray-800">Reroute Calculator</h2>
                    <p className="text-sm text-gray-600 mt-1">Paste your archived rotation text and I'll calculate your reroute pay based on PWA Sections 23.L.4 and 23.L.8/9.</p>
                </div>
                {messages.length > 0 && (
                    <button 
                        onClick={handleClearChat}
                        className="text-sm text-gray-500 hover:text-gray-700 px-3 py-1 border border-gray-300 rounded-lg"
                    >
                        Clear Chat
                    </button>
                )}
            </div>
            
            <div className="flex-1 overflow-y-auto bg-gray-50 rounded-xl border border-gray-200 p-4 mb-4">
                {messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-gray-400">
                        <div className="text-center max-w-md">
                            <ArrowRight className="w-12 h-12 mx-auto mb-3 opacity-50" />
                            <p className="text-lg font-medium">Paste Your Rotation Display</p>
                            <p className="text-sm mt-2">Copy from iCrew → Preflight → Archived Rotation</p>
                            <p className="text-xs mt-3 text-gray-400">I'll parse it, show you a segment table, then ask which legs were rerouted to calculate your pay.</p>
                        </div>
                    </div>
                ) : (
                    <>
                        {messages.map((msg, idx) => (
                            <ChatBubble key={idx} message={msg} />
                        ))}
                        {isLoading && <TypingIndicator />}
                        <div ref={messagesEndRef} />
                    </>
                )}
            </div>
            
            <div className="flex gap-2">
                <textarea 
                    ref={textareaRef}
                    className="flex-1 p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none" 
                    value={input} 
                    onChange={(e) => setInput(e.target.value)} 
                    onKeyDown={handleKeyDown}
                    rows="3" 
                    placeholder="Paste your rotation display here... (Enter to send, Shift+Enter for new line)"
                    disabled={isLoading}
                />
                <button 
                    onClick={handleSend} 
                    disabled={isLoading || !input.trim()} 
                    className="px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition duration-150 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                    title="Send message"
                >
                    <Send className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
};


export default App;


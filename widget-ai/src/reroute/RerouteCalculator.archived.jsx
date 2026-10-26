import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Send, Users } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { trackEvent } from "../utils/analytics";

// Archived legacy component. Intentionally unimported and not part of the active app.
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

export default RerouteCalculator;

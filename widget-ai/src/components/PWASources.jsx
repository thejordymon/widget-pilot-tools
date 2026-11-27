export default function PWASources({ sources = [] }) {
    if (!sources.length) return null;
    return (
        <details className="mt-3 border-t border-slate-200 pt-2">
            <summary className="cursor-pointer text-xs font-semibold text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                View supporting excerpts ({sources.length})
            </summary>
            <div className="mt-2 space-y-3" aria-label="Supporting source excerpts">
                {sources.map((source, index) => (
                    <blockquote key={`${source.id}-${index}`} className="border-l-2 border-blue-300 pl-3">
                        <div className="text-xs font-semibold text-slate-700">
                            [{source.id}] {source.title}
                        </div>
                        {source.heading && <div className="mt-1 text-xs text-slate-500">{source.heading}</div>}
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{source.quote}</p>
                        {source.context && (
                            <details className="mt-2">
                                <summary className="cursor-pointer text-xs font-medium text-blue-700">Read retrieved passage</summary>
                                <p className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs leading-5 text-slate-600">
                                    {source.context}
                                </p>
                            </details>
                        )}
                    </blockquote>
                ))}
            </div>
        </details>
    );
}

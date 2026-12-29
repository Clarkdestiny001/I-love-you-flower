import { useMemo, useState } from "react";
import { X, Search, Code2, List } from "lucide-react";
import { LOVE_PHRASES } from "../data/languages";

interface LanguageExplorerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LanguageExplorer({ isOpen, onClose }: LanguageExplorerProps) {
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"json" | "list">("json");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LOVE_PHRASES;
    return LOVE_PHRASES.filter(
      (item) =>
        item.lang.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        item.font.toLowerCase().includes(q)
    );
  }, [query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="All 117 languages of I love you"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[82vh] flex flex-col rounded-xl border border-rose-200/20 overflow-hidden shadow-2xl"
        style={{ backgroundColor: "rgba(10, 6, 9, 0.96)" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-rose-200/12">
          <div>
            <h2 className="text-xl sm:text-2xl font-medium tracking-wide text-rose-100 leading-tight">
              “I love you” in 117 languages
            </h2>
            <p className="text-xs text-rose-200/60 mt-0.5 font-code tabular-nums">
              Showing {filtered.length} of {LOVE_PHRASES.length} entries
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close languages dialog"
            className="p-2 rounded-lg text-rose-200/70 hover:text-rose-50 hover:bg-rose-200/10 transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-rose-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & View Switch */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-rose-200/10">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-rose-200/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language, phrase, or script..."
              aria-label="Search languages"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white/5 border border-rose-200/15 text-rose-50 placeholder:text-rose-200/40 focus:outline-none focus:border-rose-300/60 font-code"
            />
          </div>

          <div
            className="flex items-center gap-1 p-1 rounded-lg border border-rose-200/15 bg-white/5"
            role="group"
            aria-label="Display format"
          >
            <button
              type="button"
              onClick={() => setViewMode("json")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 font-code ${
                viewMode === "json"
                  ? "bg-rose-300/20 text-rose-100"
                  : "text-rose-200/65 hover:text-rose-100"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 font-code ${
                viewMode === "list"
                  ? "bg-rose-300/20 text-rose-100"
                  : "text-rose-200/65 hover:text-rose-100"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 rose-scroll">
          {filtered.length === 0 ? (
            <p className="text-center text-sm text-rose-200/55 py-12 font-code">
              No matching languages found for “{query}”.
            </p>
          ) : viewMode === "json" ? (
            <div className="font-code text-xs leading-relaxed space-y-1 text-emerald-200/85 overflow-x-auto">
              {filtered.map((item, idx) => (
                <div
                  key={item.lang}
                  className="whitespace-nowrap px-2 py-0.5 rounded hover:bg-rose-200/5"
                >
                  <span className="text-rose-200/35">{"{ "}</span>
                  <span className="text-rose-300/90">"lang"</span>
                  <span className="text-rose-200/45">: </span>
                  <span className="text-amber-100/90">"{item.lang}"</span>
                  <span className="text-rose-200/45">, </span>
                  <span className="text-rose-300/90">"text"</span>
                  <span className="text-rose-200/45">: </span>
                  <span className="text-emerald-200/95">"{item.text}"</span>
                  <span className="text-rose-200/45">, </span>
                  <span className="text-rose-300/90">"font"</span>
                  <span className="text-rose-200/45">: </span>
                  <span className="text-rose-100/80">"{item.font}"</span>
                  <span className="text-rose-200/35">
                    {idx < filtered.length - 1 ? " }," : " }"}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
              {filtered.map((item) => (
                <div
                  key={item.lang}
                  className="flex items-baseline justify-between gap-3 py-1.5 border-b border-rose-200/8"
                >
                  <span className="text-base text-rose-50">{item.text}</span>
                  <span className="text-xs text-rose-200/55 shrink-0 font-code">
                    {item.lang}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

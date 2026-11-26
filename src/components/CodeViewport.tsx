import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CodeLanguage, HeatmapBucket, StudioTheme } from '../types/studio';
import { inferLineLanguage, tokenColor, tokenizeCodeLine } from '../utils/syntaxHighlight';

interface CodeViewportProps {
  displayedCode: string;
  targetBuffer: string;
  cursorIndex: number;
  wordWrap: boolean;
  autoScroll: boolean;
  isThinking: boolean;
  isStreaming: boolean;
  hasTransientError: boolean;
  theme: StudioTheme;
  heatmapBuckets: HeatmapBucket[];
  jumpToLineSignal: { line: number; seq: number } | null;
  onJumpToLine: (line: number) => void;
}

const LINE_HEIGHT_PX = 22;
const OVERSCAN_LINES = 14;

export const CodeViewport: React.FC<CodeViewportProps> = ({
  displayedCode,
  cursorIndex,
  wordWrap,
  autoScroll,
  isThinking,
  isStreaming,
  hasTransientError,
  theme,
  heatmapBuckets,
  jumpToLineSignal,
  onJumpToLine,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [viewportHeight, setViewportHeight] = useState(720);
  const [scrollTop, setScrollTop] = useState(0);
  const [hoveredBucket, setHoveredBucket] = useState<HeatmapBucket | null>(null);
  const [hoverY, setHoverY] = useState(0);

  // Track user manual scrolling mid-line; re-engage auto-scroll on next line advance
  const manualScrollHoldRef = useRef(false);
  const programmaticScrollRef = useRef(false);

  const lines = useMemo(() => {
    if (!displayedCode) return [''];
    return displayedCode.split('\n');
  }, [displayedCode]);

  const activeLineIndex = lines.length - 1;
  const prevLineCountRef = useRef(lines.length);

  // Compute language per line cleanly
  const lineLanguages = useMemo<CodeLanguage[]>(() => {
    const langs: CodeLanguage[] = new Array(lines.length);
    let current: CodeLanguage = 'TypeScript';
    for (let i = 0; i < lines.length; i++) {
      current = inferLineLanguage(lines[i], current);
      langs[i] = current;
    }
    return langs;
  }, [lines]);

  // Measure viewport height
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setViewportHeight(el.clientHeight || 720);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Re-engage auto-scroll when a new line is added
  useEffect(() => {
    if (lines.length !== prevLineCountRef.current) {
      prevLineCountRef.current = lines.length;
      manualScrollHoldRef.current = false;
    }
  }, [lines.length]);

  // Automatic Next-Line Auto-Scroll (S)
  useEffect(() => {
    if (!autoScroll || manualScrollHoldRef.current) return;
    const el = scrollRef.current;
    if (!el) return;

    programmaticScrollRef.current = true;
    if (wordWrap) {
      el.scrollTop = el.scrollHeight;
    } else {
      const targetTop = Math.max(0, (activeLineIndex + 2) * LINE_HEIGHT_PX - el.clientHeight * 0.72);
      if (Math.abs(el.scrollTop - targetTop) > 4) {
        el.scrollTop = targetTop;
      }
    }
    requestAnimationFrame(() => {
      programmaticScrollRef.current = false;
    });
  }, [activeLineIndex, autoScroll, wordWrap, displayedCode.length]);

  // External Jump-to-line navigation (from Heatmap or Symbol Analyzer)
  useEffect(() => {
    if (!jumpToLineSignal) return;
    const el = scrollRef.current;
    if (!el) return;
    const targetLine = Math.max(1, Math.min(lines.length, jumpToLineSignal.line));
    manualScrollHoldRef.current = true;
    programmaticScrollRef.current = true;
    el.scrollTop = Math.max(0, (targetLine - 4) * LINE_HEIGHT_PX);
    requestAnimationFrame(() => {
      programmaticScrollRef.current = false;
    });
  }, [jumpToLineSignal, lines.length]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollTop(el.scrollTop);
    if (!programmaticScrollRef.current) {
      const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - LINE_HEIGHT_PX * 2.5;
      manualScrollHoldRef.current = !nearBottom;
    }
  };

  // Virtual window calculation
  const totalLines = lines.length;
  const visibleCount = Math.ceil(viewportHeight / LINE_HEIGHT_PX);

  let startIdx = 0;
  let endIdx = totalLines;

  if (!wordWrap) {
    startIdx = Math.max(0, Math.floor(scrollTop / LINE_HEIGHT_PX) - OVERSCAN_LINES);
    endIdx = Math.min(totalLines, startIdx + visibleCount + OVERSCAN_LINES * 2);
  } else if (totalLines > 220) {
    // Keep O(viewport) DOM size even when wordWrap is enabled on large buffers
    const approxLine = Math.floor((scrollTop / Math.max(1, scrollRef.current?.scrollHeight ?? 1)) * totalLines);
    startIdx = Math.max(0, approxLine - 70);
    endIdx = Math.min(totalLines, approxLine + 130);
  }

  const visibleSlice = useMemo(() => {
    const out: Array<{ index: number; text: string; lang: CodeLanguage }> = [];
    for (let i = startIdx; i < endIdx; i++) {
      out.push({
        index: i,
        text: lines[i] ?? '',
        lang: lineLanguages[i] ?? 'TypeScript',
      });
    }
    return out;
  }, [startIdx, endIdx, lines, lineLanguages]);

  const topSpacerHeight = !wordWrap ? startIdx * LINE_HEIGHT_PX : startIdx * LINE_HEIGHT_PX;
  const bottomSpacerHeight = !wordWrap ? Math.max(0, (totalLines - endIdx) * LINE_HEIGHT_PX) : 0;

  const gutterWidthCh = Math.max(3, String(totalLines).length + 1);

  return (
    <div
      className="relative flex-1 min-h-0 flex overflow-hidden select-text"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      {/* Main virtualized code scroll area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 min-w-0 overflow-auto studio-scroll pr-6"
        aria-label="Live code stream viewport"
      >
        <div
          className="font-mono-code text-[13.5px] leading-[22px] min-h-full"
          style={{ paddingTop: 16, paddingBottom: 64 }}
        >
          {topSpacerHeight > 0 && <div style={{ height: topSpacerHeight }} aria-hidden="true" />}

          {visibleSlice.map(({ index, text, lang }) => {
            const isActiveLine = index === activeLineIndex;
            const tokens = tokenizeCodeLine(text, lang);

            return (
              <div
                key={index}
                className="flex items-start transition-colors duration-75"
                style={{
                  minHeight: LINE_HEIGHT_PX,
                  backgroundColor: isActiveLine ? theme.activeLine : 'transparent',
                }}
              >
                {/* Synced Line Number Gutter */}
                <span
                  aria-hidden="true"
                  className="shrink-0 select-none text-right pr-4 pl-3 tabular-nums"
                  style={{
                    width: `${gutterWidthCh + 2}ch`,
                    color: isActiveLine ? theme.accent : theme.muted,
                    opacity: isActiveLine ? 1 : 0.45,
                    backgroundColor: theme.gutter,
                    borderRight: `1px solid ${theme.border}`,
                    minHeight: LINE_HEIGHT_PX,
                  }}
                >
                  {index + 1}
                </span>

                {/* Code Line */}
                <span
                  className={`flex-1 pl-4 pr-4 ${
                    wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                  }`}
                >
                  {tokens.map((tok, tIdx) => (
                    <span key={tIdx} style={{ color: tokenColor(tok.type, theme) }}>
                      {tok.text}
                    </span>
                  ))}

                  {/* Caret Cursor on active streaming line */}
                  {isActiveLine && (
                    <span
                      aria-hidden="true"
                      className={`inline-block align-middle ml-[1px] rounded-[1px] ${
                        isStreaming && isThinking
                          ? 'animate-caret-thinking'
                          : 'animate-caret-blink'
                      }`}
                      style={{
                        width: '2px',
                        height: '16px',
                        backgroundColor: hasTransientError
                          ? '#EF4444'
                          : isThinking
                            ? theme.accentSecondary
                            : theme.accent,
                        boxShadow: `0 0 8px ${
                          hasTransientError
                            ? 'rgba(239, 68, 68, 0.7)'
                            : isThinking
                              ? theme.accentSecondary
                              : theme.accent
                        }`,
                      }}
                    />
                  )}
                </span>
              </div>
            );
          })}

          {bottomSpacerHeight > 0 && <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />}
        </div>
      </div>

      {/* 96-Bucket Typing Intensity Heatmap Right-Edge Overlay */}
      <aside
        aria-label="96-bucket typing intensity heatmap"
        className="w-4 shrink-0 flex flex-col py-1.5 px-[2px] border-l select-none relative z-10"
        style={{
          backgroundColor: theme.gutter,
          borderColor: theme.border,
        }}
        onMouseLeave={() => setHoveredBucket(null)}
      >
        {heatmapBuckets.map((bucket) => {
          const isStreamed = bucket.streamedRatio > 0.01;
          const intensity = 0.22 + bucket.complexity * 0.78;
          const bg = isStreamed
            ? theme.accent
            : theme.muted;

          return (
            <button
              key={bucket.index}
              type="button"
              onClick={() => {
                if (isStreamed) {
                  onJumpToLine(bucket.startLine);
                } else {
                  manualScrollHoldRef.current = false;
                  onJumpToLine(activeLineIndex + 1);
                }
              }}
              onMouseEnter={(e) => {
                setHoveredBucket(bucket);
                const rect = e.currentTarget.getBoundingClientRect();
                setHoverY(rect.top);
              }}
              aria-label={`Lines ${bucket.startLine} to ${bucket.endLine}, ${bucket.symbolCount} symbols, ${bucket.domainLabel}`}
              className="w-full flex-1 my-[0.5px] rounded-[1px] transition-transform hover:scale-x-125 focus-visible:outline-none focus-visible:ring-1"
              style={{
                backgroundColor: bg,
                opacity: isStreamed ? intensity : 0.14 + bucket.complexity * 0.2,
                boxShadow: bucket.hasCursor ? `0 0 0 1px ${theme.accentSecondary}` : undefined,
              }}
            >
              {bucket.hasCursor && (
                <span
                  className="block w-full h-[2px]"
                  style={{ backgroundColor: theme.accentSecondary }}
                />
              )}
            </button>
          );
        })}

        {/* Floating Heatmap Hover Tooltip */}
        {hoveredBucket && (
          <div
            role="tooltip"
            className="fixed right-6 z-40 pointer-events-none px-3 py-2 rounded-lg text-xs shadow-lg border whitespace-nowrap"
            style={{
              top: Math.max(56, Math.min(window.innerHeight - 90, hoverY - 16)),
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
              color: theme.text,
            }}
          >
            <div className="font-medium">{hoveredBucket.domainLabel}</div>
            <div className="tabular-nums mt-0.5" style={{ color: theme.muted }}>
              Lines {hoveredBucket.startLine}–{hoveredBucket.endLine} · {hoveredBucket.symbolCount} symbols ·{' '}
              {hoveredBucket.streamedRatio > 0 ? 'Click to jump' : 'Click to return to cursor'}
            </div>
            <div className="tabular-nums mt-0.5 text-[11px]" style={{ color: theme.accent }}>
              Cursor @ {cursorIndex.toLocaleString()} chars
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};

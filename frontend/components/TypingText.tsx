"use client";

import { useEffect, useMemo, useState } from "react";

type TypingTextProps = {
  text: string;
  speed?: number;
  className?: string;
};

export function TypingText({ text, speed = 12, className }: TypingTextProps) {
  const [visibleCount, setVisibleCount] = useState(text.length);

  const normalized = useMemo(() => text ?? "", [text]);

  useEffect(() => {
    setVisibleCount(0);
    if (!normalized.length) {
      return;
    }
    const timer = setInterval(() => {
      setVisibleCount((prev) => {
        if (prev >= normalized.length) {
          clearInterval(timer);
          return normalized.length;
        }
        return prev + 1;
      });
    }, speed);
    return () => clearInterval(timer);
  }, [normalized, speed]);

  return <span className={className}>{normalized.slice(0, visibleCount)}</span>;
}


"use client";
import { useEffect, useRef, useState } from "react";

export function ScrollReveal({
  children,
  direction = "up",
  delay = 0,
  className = ""
}: {
  children: React.ReactNode;
  direction?: "left" | "right" | "up";
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const rect = el.getBoundingClientRect();
    // Elements already near/inside initial viewport appear instantaneously with zero delay
    if (rect.top < window.innerHeight * 1.1) {
      setVisible(true);
      return;
    }
    setVisible(false);
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.02 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const cappedDelay = Math.min(delay, 90);
  const hiddenTransform =
    direction === "left"
      ? "-translate-x-5 opacity-0"
      : direction === "right"
      ? "translate-x-5 opacity-0"
      : "translate-y-4 opacity-0";

  return (
    <div
      ref={ref}
      style={{ transitionDelay: visible ? "0ms" : `${cappedDelay}ms` }}
      className={`transition-all duration-200 ease-out ${
        visible ? "translate-x-0 translate-y-0 opacity-100" : hiddenTransform
      } ${className}`}
    >
      {children}
    </div>
  );
}

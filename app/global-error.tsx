"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          fontFamily: "system-ui, sans-serif",
          color: "#0f172a",
          padding: "1.5rem",
          textAlign: "center",
        }}
      >
        <h1 style={{ fontSize: "1.125rem", fontWeight: 600 }}>The app crashed</h1>
        <p style={{ color: "#64748b", fontSize: "0.875rem", maxWidth: "24rem" }}>
          Reload the page. If it keeps happening, check the server logs.
          {error.digest ? ` (ref: ${error.digest})` : ""}
        </p>
        <button
          onClick={reset}
          style={{
            minHeight: 44,
            padding: "0 1.25rem",
            borderRadius: 12,
            background: "#0C62C5",
            color: "#fff",
            border: 0,
            fontSize: "0.95rem",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}

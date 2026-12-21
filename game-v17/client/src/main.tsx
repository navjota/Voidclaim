import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./base.css";
import "./theme.css";

// Standalone build: the Muse runtime's shared spaceQueryClient is replaced
// with a stock React Query client using the same conservative defaults the
// SDK documented (bounded retries, no refetch-on-focus storms). The load
// query in App.tsx sets its own staleTime/retry on top of these.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 0, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
});

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

// The `hatch-space-root` class + `data-hatch-space-root` attribute are kept
// (base.css now supplies the styles the Muse shell used to inject):
// mobile safe-area insets and full-viewport sizing hang off them.
createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <div className="hatch-space-root" data-hatch-space-root>
        <App />
      </div>
    </QueryClientProvider>
  </StrictMode>,
);

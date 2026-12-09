import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { getApiErrorMessage } from "./lib/api";
import { useUIStore } from "./store/uiStore";
import { useAuthStore } from "./store/authStore";
import "./styles/globals.css";

function makeClient() {
  return new QueryClient({
  defaultOptions: {
    queries: { staleTime: 1000 * 60 * 5, retry: 1 },
    mutations: {
      onError: (error) => useUIStore.getState().addToast(getApiErrorMessage(error), "error")
    }
  }
  });
}

function SchoolWorkspace() {
  const [client] = React.useState(makeClient);
  return <QueryClientProvider client={client}><App /></QueryClientProvider>;
}

function Root() {
  const scope = useAuthStore(state => JSON.stringify([state.sessionVersion, state.activeSchoolId]));
  return <SchoolWorkspace key={scope} />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);

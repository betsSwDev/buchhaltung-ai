"use client";
import { useEffect } from "react";
import { broadcastResponseToMainFrame } from "@azure/msal-browser/redirect-bridge";
let response: Promise<void> | undefined;
export default function Callback() {
  useEffect(() => {
    response ??= broadcastResponseToMainFrame();
    response.catch(() => location.replace("/"));
  }, []);
  return <main>Anmeldung wird abgeschlossen …</main>;
}

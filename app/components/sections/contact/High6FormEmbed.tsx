"use client";

import { useEffect, useRef } from "react";
import { ConsentGate } from "@/app/components/consent/ConsentGate";
import { useConsent } from "@/app/components/consent/ConsentProvider";

const formKey = "1dfde68b7fa3de73ad7229792b06aa";
const formOrigin = "https://high6-forms-app-production.up.railway.app";

type High6FormControl = {
  value: boolean;
  setters: Array<(value: boolean) => void>;
  setAnalyticsConsent: (value: boolean) => void;
};

declare global {
  interface Window {
    High6Forms?: Record<string, High6FormControl>;
  }
}

function High6FormFrame({
  analyticsConsent,
}: {
  analyticsConsent: boolean;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame) return;

    const url = new URL(`/f/${formKey}`, formOrigin);
    url.searchParams.set("embed", "1");
    url.searchParams.set("parent_origin", window.location.origin);

    window.High6Forms = window.High6Forms || {};
    let control = window.High6Forms[formKey];
    if (!control) {
      control = {
        value: false,
        setters: [],
        setAnalyticsConsent(value) {
          this.value = value === true;
          this.setters.forEach((set) => set(this.value));
        },
      };
      window.High6Forms[formKey] = control;
    }

    let analyticsConsent = control.value;
    let formReady = false;
    const sendConsent = () => {
      if (!formReady) return;

      frame.contentWindow?.postMessage(
        {
          type: "high6-form-consent",
          version: 1,
          key: formKey,
          analytics: analyticsConsent,
        },
        url.origin,
      );
    };
    const setAnalyticsConsent = (value: boolean) => {
      analyticsConsent = value;
      sendConsent();
    };
    control.setters.push(setAnalyticsConsent);

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow || event.origin !== url.origin) {
        return;
      }

      const data = event.data;
      if (!data || data.version !== 1 || data.key !== formKey) return;

      if (data.type === "high6-form-ready") {
        formReady = true;
        sendConsent();
        frame.contentWindow?.postMessage(
          {
            type: "high6-form-attribution",
            version: 1,
            key: formKey,
            page_url: window.location.href,
          },
          url.origin,
        );
      }

      if (data.type === "high6-form-resize") {
        const height = Number(data.height);
        if (Number.isFinite(height) && height >= 80 && height <= 6000) {
          frame.style.height = `${Math.ceil(height)}px`;
        }
      }
    };

    window.addEventListener("message", handleMessage);
    frame.src = url.href;

    return () => {
      window.removeEventListener("message", handleMessage);
      const setterIndex = control.setters.indexOf(setAnalyticsConsent);
      if (setterIndex !== -1) control.setters.splice(setterIndex, 1);
    };
  }, []);

  useEffect(() => {
    window.High6Forms?.[formKey]?.setAnalyticsConsent(analyticsConsent);
  }, [analyticsConsent]);

  return (
    <iframe
      ref={iframeRef}
      data-high6-form={formKey}
      title="Form"
      width="100%"
      height="800"
      style={{ border: 0, display: "block" }}
      scrolling="no"
      loading="lazy"
    />
  );
}

export default function High6FormEmbed() {
  const { consent } = useConsent();

  return (
    <ConsentGate
      category="embedded"
      fallbackTitle="Form blocked"
      fallbackDescription="Please allow embedded content to view this form."
    >
      <High6FormFrame analyticsConsent={consent.analytics} />
    </ConsentGate>
  );
}

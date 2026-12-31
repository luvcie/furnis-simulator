declare global {
  interface Window {
    MEDIA?: Record<string, string>;
    MEDIA_BYTES?: Record<string, Uint8Array>;
  }
}

export {};

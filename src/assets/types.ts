export interface AssetEntry {
  readonly name: string;
  readonly type: string;
  readonly start: number;
  readonly length: number;
}

export interface AssetPack {
  readonly url: string;
  readonly size: number;
  readonly entries: readonly AssetEntry[];
}

export interface ApartmentAssets {
  readonly cover: string;
  readonly packs: readonly AssetPack[];
  readonly images: Readonly<Record<string, string>>;
}

declare global {
  interface Window {
    MEDIA?: Record<string, string>;
    MEDIA_BYTES?: Record<string, Uint8Array>;
  }
}

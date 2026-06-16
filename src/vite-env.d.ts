/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** PartyKit host for online play, e.g. "127.0.0.1:1999" (dev) or "<proj>.<user>.partykit.dev". */
  readonly VITE_PARTYKIT_HOST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

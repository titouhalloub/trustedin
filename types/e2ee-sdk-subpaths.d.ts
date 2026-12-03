// tsconfig uses classic node module resolution, which ignores the package "exports" map.
// Declares the one subpath the app imports; the bundler resolves the real file.
declare module '@open-e2ee/signal-protocol-sdk/local/store/web-sqlite' {
  export function webSqliteStore(options?: { convertPlaintext?: boolean }): Promise<unknown>;
}

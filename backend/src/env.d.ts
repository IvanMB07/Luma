export {};

declare global {
  interface Env {
    AI: {
      run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
    };
    VAPID_PUBLIC_KEY?: string;
    VAPID_PRIVATE_KEY?: string;
    VAPID_SUBJECT?: string;
  }
}

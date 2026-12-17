export interface CorsOptions {
  nodeEnv: string;
  corsOrigins: string[];
  corsPreviewOrigins: string[];
}

export function isOriginAllowed(origin: string | undefined, options: CorsOptions): boolean {
  // Allow requests with no origin (like mobile apps, curl, health checks)
  if (!origin) return true;

  // Exact match in configured production or explicitly approved preview origins
  if (options.corsOrigins.includes(origin) || options.corsPreviewOrigins.includes(origin)) {
    return true;
  }

  // Allow localhost in development only (strict hostname check)
  if (options.nodeEnv === 'development') {
    try {
      const parsed = new URL(origin);
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

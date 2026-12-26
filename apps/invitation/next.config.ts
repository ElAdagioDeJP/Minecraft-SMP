import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [
      // Link directo al formulario: misma web, sin intro y con foco en #invitacion.
      { source: "/formulario", destination: "/?directo=formulario" },
    ];
  },
};

export default nextConfig;

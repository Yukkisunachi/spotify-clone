/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "etjirjfvztfeeutavjuv.supabase.co",
      },
    ],
  },
};

module.exports = nextConfig;
/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
    dangerouslyAllowSVG: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
  experimental: {
    optimizeCss: true,
    // Resolve the ffmpeg binary from node_modules at runtime instead of bundling it
    serverComponentsExternalPackages: ['@ffmpeg-installer/ffmpeg'],
    // The binary is spawned (not imported), so file tracing must include it explicitly
    outputFileTracingIncludes: {
      '/api/v1/shares': ['./node_modules/@ffmpeg-installer/linux-x64/**'],
      '/api/v1/shares/[shortId]/variants': ['./node_modules/@ffmpeg-installer/linux-x64/**'],
      '/api/v1/fragments/suggest': ['./node_modules/@ffmpeg-installer/linux-x64/**'],
    },
  },
  webpack: (config, { isServer }) => {
    // Optimize bundle splitting
    if (!isServer) {
      config.optimization.splitChunks = {
        chunks: 'all',
        cacheGroups: {
          vendor: {
            test: /[\\/]node_modules[\\/]/,
            name: 'vendors',
            chunks: 'all',
          },
          firebase: {
            test: /[\\/]node_modules[\\/](firebase|@firebase)[\\/]/,
            name: 'firebase',
            chunks: 'all',
            priority: 10,
          },
          radix: {
            test: /[\\/]node_modules[\\/]@radix-ui[\\/]/,
            name: 'radix',
            chunks: 'all',
            priority: 10,
          },
        },
      }
    }

    return config
  },
  // Enable compression
  compress: true,

  // PoweredByHeader removal for security
  poweredByHeader: false,

  // Enable React strict mode
  reactStrictMode: true,
}

export default nextConfig

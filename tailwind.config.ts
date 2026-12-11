import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Space Grotesk"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        arcade: {
          bg: '#070913',
          surface: '#0e1326',
          card: '#131933',
          border: '#1f294d',
          cyan: '#00f0ff',
          magenta: '#ff2e97',
          lime: '#39ff14',
          amber: '#ffb800',
        },
      },
      boxShadow: {
        'neon-cyan': '0 0 20px rgba(0, 240, 255, 0.35), 0 0 40px rgba(0, 240, 255, 0.12)',
        'neon-magenta': '0 0 20px rgba(255, 46, 151, 0.35), 0 0 40px rgba(255, 46, 151, 0.12)',
        'neon-lime': '0 0 20px rgba(57, 255, 20, 0.35), 0 0 40px rgba(57, 255, 20, 0.12)',
      },
      keyframes: {
        dropIn: {
          '0%': { transform: 'translateY(var(--drop-start, -300%))', opacity: '0.85' },
          '75%': { transform: 'translateY(4%)', opacity: '1' },
          '90%': { transform: 'translateY(-2%)', opacity: '1' },
          '100%': { transform: 'translateY(0%)', opacity: '1' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.55', transform: 'scale(0.95)' },
        },
      },
      animation: {
        'drop-in': 'dropIn 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'pulse-glow': 'pulseGlow 1.1s ease-in-out infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;

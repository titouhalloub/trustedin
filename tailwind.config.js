// Colours come from the design tokens in styles/design-system, so every shade follows light and dark mode.
const token = (name) => `hsla(var(--ds-${name}-value), <alpha-value>)`;
const semantic = (name) => `hsl(var(--${name}))`;

// Tailwind's shade numbers mapped to the token steps with the same job:
// low = backgrounds, middle = borders, high = text.
const scale = (hue) => ({
  50: token(`${hue}-100`), 100: token(`${hue}-200`), 200: token(`${hue}-400`), 300: token(`${hue}-500`),
  400: token(`${hue}-600`), 500: token(`${hue}-700`), 600: token(`${hue}-800`), 700: token(`${hue}-900`),
  800: token(`${hue}-900`), 900: token(`${hue}-1000`), 950: token(`${hue}-1000`),
});
const gray = {
  50: token('background-200'), 100: token('gray-100'), 200: token('gray-400'), 300: token('gray-500'),
  400: token('gray-700'), 500: token('gray-900'), 600: token('gray-900'), 700: token('gray-1000'),
  800: token('gray-1000'), 900: token('gray-1000'), 950: token('gray-1000'),
};
const pair = (name) => ({ DEFAULT: semantic(name), foreground: semantic(`${name}-foreground`) });

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: ['./pages/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: "1.5rem", screens: { "2xl": "1400px" } },
    extend: {
      fontFamily: { sans: ['var(--font-sans)'], mono: ['var(--font-mono)'], arabic: ['var(--font-sans)', '"Segoe UI"', '"SF Arabic"', '"Noto Sans Arabic"', 'Tahoma', 'sans-serif'] },
      colors: {
        gray, slate: gray, zinc: gray, neutral: gray, stone: gray,
        blue: scale('blue'), indigo: scale('blue'), sky: scale('blue'),
        red: scale('red'), rose: scale('red'),
        amber: scale('amber'), yellow: scale('amber'), orange: scale('amber'),
        green: scale('green'), emerald: scale('green'),
        teal: scale('teal'), cyan: scale('teal'),
        purple: scale('purple'), violet: scale('purple'),
        pink: scale('pink'), fuchsia: scale('pink'),
        border: semantic('border'), input: semantic('input'), ring: semantic('ring'), link: semantic('link'),
        background: semantic('background'), foreground: semantic('foreground'),
        primary: { ...pair('primary'), hover: semantic('solid-hover') },
        secondary: pair('secondary'), destructive: pair('destructive'), muted: pair('muted'),
        accent: pair('accent'), popover: pair('popover'), card: pair('card'),
        trust: pair('trust'), free: pair('free'), spark: pair('spark'), success: pair('success'),
      },
      borderRadius: { sm: "4px", md: "6px", lg: "8px", xl: "12px", "2xl": "12px", "3xl": "16px" },
      boxShadow: {
        // "raised" already contains the hairline border of the design system.
        raised: 'var(--ds-shadow-border-small)', card: 'var(--ds-shadow-border-medium)',
        menu: 'var(--ds-shadow-menu)', modal: 'var(--ds-shadow-modal)', tooltip: 'var(--ds-shadow-tooltip)',
        field: '0 0 0 1px var(--ds-gray-alpha-400)', 'field-hover': '0 0 0 1px var(--ds-gray-alpha-600)',
        'field-focus': 'var(--ds-focus-border)', 'field-error': '0 0 0 1px var(--ds-red-700)',
      },
      keyframes: {
        "accordion-down": { from: { height: 0 }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: 0 } },
      },
      animation: { "accordion-down": "accordion-down 0.2s ease-out", "accordion-up": "accordion-up 0.2s ease-out" },
    },
  },
  plugins: [require("tailwindcss-animate")],
}

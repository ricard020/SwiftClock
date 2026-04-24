tailwind.config = {
    darkMode: "class",
    theme: {
        extend: {
            colors: {
                "primary": "#d2bdff",
                "on-primary": "#381E72",
                "secondary": "#CCC2DC",
                "background-light": "#f6f5f8",
                "background-dark": "#150f23",
                "surface-dark": "#231b36",
                "surface-variant": "#49454F",
                "surface-highlight": "#2d2342",
            },
            fontFamily: {
                "display": ["Space Grotesk", "sans-serif"],
                "body": ["Noto Sans", "sans-serif"],
            },
            borderRadius: { "DEFAULT": "0.5rem", "lg": "1rem", "xl": "1.5rem", "2xl": "2rem", "full": "9999px" },
            animation: {
                'fade-in': 'fadeIn 0.3s ease-out forwards',
                'fade-out': 'fadeOut 0.3s ease-in forwards',
            },
            keyframes: {
                fadeIn: {
                    '0%': { opacity: '0', transform: 'translateY(10px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                fadeOut: {
                    '0%': { opacity: '1', transform: 'translateY(0)' },
                    '100%': { opacity: '0', transform: 'translateY(-10px)' },
                }
            }
        }
    }
}

import { MotionProps, Transition, clamp } from "framer-motion";
import { birthday, darkTheme, lightTheme } from "./constants";

export function fade(
	transition: Transition = {},
	disable = false,
): MotionProps {
	if (disable) return {};

	return {
		initial: { opacity: 0 },
		animate: { opacity: 1 },
		transition,
	};
}

export function objectIf<T>(condition: any, object: T, def = {}) {
	return condition ? object : def;
}

export function yearsFromBirthday() {
	const msDiff = new Date().getTime() - birthday.getTime();
	return Math.floor(
		msDiff / // milliseconds
			(1000 * // seconds
				60 * // minutes
				60 * // hours
				24 * // days
				365), // years
	);
}

// color logic from https://css-tricks.com/snippets/javascript/lighten-darken-color/
// positive amount = lighten, negative amount = darken, range -100 to 100
export function lumenColor(color: string, amount: number) {
	const usePound = color[0] == "#";
	if (usePound) color = color.slice(1);

	const hexColor = parseInt(color, 16);
	const r = clamp(0, 255, (hexColor >> 16) + amount);
	const g = clamp(0, 255, (hexColor & 0x0000ff) + amount);
	const b = clamp(0, 255, ((hexColor >> 8) & 0x00ff) + amount);

	return (
		(usePound ? "#" : "") +
		(g | (b << 8) | (r << 16)).toString(16).padStart(6, "0")
	);
}

// WCAG relative luminance of a #rrggbb color
function luminance(color: string) {
	const hexColor = parseInt(color.slice(1), 16);
	const [r, g, b] = [
		hexColor >> 16,
		(hexColor >> 8) & 0xff,
		hexColor & 0xff,
	].map(channel => {
		const value = channel / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});

	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// WCAG contrast ratio, from 1 (same color) to 21 (black on white)
function contrast(a: string, b: string) {
	const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (lighter + 0.05) / (darker + 0.05);
}

// the accent is kept when the theme is toggled, so a random
// color is only returned if it is readable on both backgrounds
export function randomColor() {
	for (;;) {
		const color = `#${Math.floor(Math.random() * 0x1000000)
			.toString(16)
			.padStart(6, "0")}` as const;

		const readable = [darkTheme, lightTheme].every(
			theme => contrast(color, theme.background) >= 3,
		);
		if (readable) return color;
	}
}

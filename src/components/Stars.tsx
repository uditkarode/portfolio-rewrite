import { css } from "@linaria/core";
import { useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { useThemeStore } from "@/stores/theme-store";

interface Star {
	// position, as a fraction of the width and height of the layer
	x: number;
	y: number;
	// brightest level the star reaches, from 1 to 3
	maxLevel: number;
	// duration of one blink in milliseconds
	period: number;
	// point of the blink the star starts at, from 0 to 1
	phase: number;
}

interface Area {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

// one star is drawn for this many square pixels
const AREA_PER_STAR = 16000;

// milliseconds between two updates of the stars
const TICK = 120;

// distance in pixels kept between a star and the content
const BOX_MARGIN = { x: 20, y: 20 };
const LINE_MARGIN = { x: 24, y: 10 };

// mulberry32. the seed is fixed so that the stars
// are at the same positions on every visit and resize
function createRandom(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function createStars(count: number): Star[] {
	const random = createRandom(11);

	return Array.from({ length: count }, () => {
		const kind = random();

		return {
			maxLevel: kind < 0.62 ? 1 : kind < 0.9 ? 2 : 3,
			x: 0.015 + random() * 0.97,
			y: 0.015 + random() * 0.97,
			period: 2600 + random() * 5200,
			phase: random(),
		};
	});
}

// the brightness is a sine wave over the period, eased
// so that the star is lit for most of the period
function levelAt(star: Star, time: number) {
	const wave =
		(Math.sin((time / star.period + star.phase) * 2 * Math.PI) + 1) / 2;
	return Math.round((1 - (1 - wave) ** 3) * star.maxLevel);
}

// area of the viewport in which the content of `element` is
// visible, given the ancestors that clip or scroll their content
function visibleArea(element: Element, root: Element) {
	const area = {
		left: -Infinity,
		top: -Infinity,
		right: Infinity,
		bottom: Infinity,
	};

	for (
		let parent = element.parentElement;
		parent && parent != root;
		parent = parent.parentElement
	) {
		if (getComputedStyle(parent).overflow == "visible") continue;

		const rect = parent.getBoundingClientRect();
		area.left = Math.max(area.left, rect.left);
		area.top = Math.max(area.top, rect.top);
		area.right = Math.min(area.right, rect.right);
		area.bottom = Math.min(area.bottom, rect.bottom);
	}

	return area;
}

// areas of the viewport that the stars are kept out of. an element is
// marked with `data-no-stars` to keep the stars out of its box, or with
// `data-no-stars="lines"` to keep them out of each line of its text.
function clearAreas(root: Element) {
	const areas: Area[] = [];

	for (const element of root.querySelectorAll("[data-no-stars]")) {
		const lines = element.getAttribute("data-no-stars") == "lines";
		const margin = lines ? LINE_MARGIN : BOX_MARGIN;
		const visible = visibleArea(element, root);

		let rects: Iterable<DOMRect> = [element.getBoundingClientRect()];
		if (lines) {
			const range = document.createRange();
			range.selectNodeContents(element);
			rects = range.getClientRects();
		}

		for (const rect of rects) {
			const left = Math.max(rect.left, visible.left);
			const top = Math.max(rect.top, visible.top);
			const right = Math.min(rect.right, visible.right);
			const bottom = Math.min(rect.bottom, visible.bottom);
			if (left >= right || top >= bottom) continue;

			areas.push({
				left: left - margin.x,
				top: top - margin.y,
				right: right + margin.x,
				bottom: bottom + margin.y,
			});
		}
	}

	return areas;
}

export default function Stars() {
	const { theme } = useThemeStore();
	const reducedMotion = useReducedMotion();
	const layerRef = useRef<HTMLDivElement>(null);
	const [count, setCount] = useState(0);
	const stars = useMemo(() => createStars(count), [count]);

	useEffect(() => {
		const observer = new ResizeObserver(([entry]) => {
			const { width, height } = entry.contentRect;
			setCount(Math.round((width * height) / AREA_PER_STAR));
		});

		observer.observe(layerRef.current!);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const layer = layerRef.current!;
		const root = layer.parentElement!;

		const update = () => {
			const bounds = layer.getBoundingClientRect();
			const areas = clearAreas(root);
			const time = reducedMotion ? 0 : performance.now();

			stars.forEach((star, index) => {
				const x = bounds.left + star.x * bounds.width;
				const y = bounds.top + star.y * bounds.height;
				const covered = areas.some(
					area =>
						x > area.left && x < area.right && y > area.top && y < area.bottom,
				);

				const level = String(covered ? 0 : levelAt(star, time));
				const element = layer.children[index] as HTMLElement;
				if (element.dataset.level != level) element.dataset.level = level;
			});
		};

		update();
		const interval = setInterval(update, TICK);
		// scroll events do not bubble, so they are captured on the root
		root.addEventListener("scroll", update, { capture: true, passive: true });

		return () => {
			clearInterval(interval);
			root.removeEventListener("scroll", update, { capture: true });
		};
	}, [stars, reducedMotion]);

	return (
		<div
			ref={layerRef}
			className={styles.layer}
			style={{ color: theme.text }}
			aria-hidden
		>
			{stars.map((star, index) => (
				<span
					key={index}
					className={styles.star}
					style={{ left: `${star.x * 100}%`, top: `${star.y * 100}%` }}
				/>
			))}
		</div>
	);
}

const styles = {
	layer: css`
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		font-family: "Roboto Mono", monospace;
		font-size: 15px;
		line-height: 1;
	`,
	star: css`
		position: absolute;
		transform: translate(-50%, -50%);

		&[data-level="1"]::before {
			content: ".";
			opacity: 0.5;
		}

		&[data-level="2"]::before {
			content: "+";
			color: var(--accent-color);
			opacity: 0.7;
		}

		&[data-level="3"]::before {
			content: "*";
			color: var(--accent-color);
		}
	`,
};

// Looping step demos on the home page (Features.astro, Mission.astro). Imported for its side effect: an
// Astro <script> module runs once per page however many components import it.
//
// Steps each [data-demo] through data-s1…data-sN on the delays in its data-steps, then fades it out,
// resets it and starts again. Only runs while the demo is on screen. With reduced motion it shows the
// final state and stays there.
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

for (const demo of document.querySelectorAll<HTMLElement>("[data-demo]")) {
	const delays = (demo.dataset.steps ?? "").split(",").map(Number);
	const last = delays.length - 1;
	const setStep = (n: number) => {
		for (let i = 1; i <= last; i++) demo.toggleAttribute(`data-s${i}`, i <= n);
	};

	if (reduce) {
		setStep(last);
		continue;
	}

	let step = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const tick = () => {
		if (step < last) {
			setStep(++step);
			timer = setTimeout(tick, delays[step]);
			return;
		}
		demo.toggleAttribute("data-fading", true);
		timer = setTimeout(() => {
			// Snap back to the start with transitions off, under the fade, then fade back in.
			demo.toggleAttribute("data-reset", true);
			setStep((step = 0));
			void demo.offsetWidth;
			demo.toggleAttribute("data-reset", false);
			demo.toggleAttribute("data-fading", false);
			timer = setTimeout(tick, delays[0]);
		}, 300);
	};

	new IntersectionObserver(([entry]) => {
		if (entry.isIntersecting && timer === undefined) timer = setTimeout(tick, delays[step]);
		else if (!entry.isIntersecting) {
			clearTimeout(timer);
			timer = undefined;
		}
	}).observe(demo);
}

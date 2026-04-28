import { useCallback } from "react";

export function useConfetti() {
  const fire = useCallback(async (big = false) => {
    const confetti = (await import("canvas-confetti")).default;

    if (big) {
      const end = Date.now() + 3500;
      const colors = ["#f3d76f", "#8fb86a", "#79a8ce", "#ad86bf", "#7a3427"];
      const frame = () => {
        confetti({
          particleCount: 6,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors,
        });
        confetti({
          particleCount: 6,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors,
        });
        if (Date.now() < end) requestAnimationFrame(frame);
      };
      frame();
      setTimeout(() => {
        confetti({
          particleCount: 180,
          spread: 100,
          origin: { y: 0.55 },
          colors,
        });
      }, 400);
    } else {
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#f3d76f", "#8fb86a", "#79a8ce", "#ad86bf"],
      });
    }
  }, []);

  return fire;
}

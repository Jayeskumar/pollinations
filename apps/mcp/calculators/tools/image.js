import { z } from "zod";

const pixels = z.number().int().min(1).max(1_000_000);
const size = z.object({ width: pixels, height: pixels });
const alignment = z.number().min(0).max(1).default(0.5);

// Largest rectangle with the requested aspect ratio inside the box.
// Round once to the nearest pixel and never collapse a thin side to zero.
function inside(box, ratio, x, y) {
    const wide = box.width * ratio.height > box.height * ratio.width;
    const width = wide
        ? Math.max(1, Math.round((box.height * ratio.width) / ratio.height))
        : box.width;
    const height = wide
        ? box.height
        : Math.max(1, Math.round((box.width * ratio.height) / ratio.width));
    return {
        x: Math.round((box.width - width) * x),
        y: Math.round((box.height - height) * y),
        width,
        height,
    };
}

export const imageTools = [
    [
        "image_fit",
        "Plan a resize using pixel dimensions only. Returns a source crop rectangle and its placement on the target canvas. Cover fills the target by cropping. Contain keeps the whole source and leaves margins. Coordinates are integer pixels from the top left, rounded to the nearest pixel.",
        {
            source: size,
            target: size,
            mode: z.enum(["cover", "contain"]),
            align_x: alignment.describe(
                "Position the crop or placement from left (0) to right (1). Defaults to center.",
            ),
            align_y: alignment.describe(
                "Position the crop or placement from top (0) to bottom (1). Defaults to center.",
            ),
        },
        ({ source, target, mode, align_x, align_y }) =>
            mode === "cover"
                ? {
                      crop: inside(source, target, align_x, align_y),
                      placement: { x: 0, y: 0, ...target },
                  }
                : {
                      crop: { x: 0, y: 0, ...source },
                      placement: inside(target, source, align_x, align_y),
                  },
    ],
];

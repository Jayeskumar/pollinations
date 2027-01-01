import { z } from "zod";

function milliseconds(text) {
    if (!/^\d{2,6}:[0-5]\d:[0-5]\d,\d{3}$/.test(text))
        throw new Error("Expected an SRT timestamp HH:MM:SS,mmm");
    const [h, m, s, ms] = text.split(/[:,]/).map(Number);
    return ((h * 60 + m) * 60 + s) * 1000 + ms;
}

function timestamp(ms) {
    const parts = [
        Math.floor(ms / 3600000),
        Math.floor(ms / 60000) % 60,
        Math.floor(ms / 1000) % 60,
    ];
    return (
        parts.map((v) => String(v).padStart(2, "0")).join(":") +
        "," +
        String(ms % 1000).padStart(3, "0")
    );
}

function shift({ srt, offset_ms, duration_ms }) {
    const newline = srt.includes("\r\n") ? "\r\n" : "\n";
    const bom = srt.startsWith("\uFEFF") ? "\uFEFF" : "";
    const lines = srt.slice(bom.length).split(/\r\n?|\n/);
    const cues = [];
    let dropped = 0;
    let i = 0;
    while (i < lines.length) {
        if (!lines[i].trim()) {
            i++;
            continue;
        }
        const index = lines[i++].trim();
        const timing = lines[i++]?.trim().split(/[ \t]+/);
        if (!/^\d+$/.test(index) || timing?.length !== 3 || timing[1] !== "-->")
            throw new Error("Expected a numbered SubRip cue and timing line");
        const start = milliseconds(timing[0]) + offset_ms;
        const end = milliseconds(timing[2]) + offset_ms;
        const body = [];
        while (i < lines.length && lines[i].trim()) {
            if (/^\s*\d+:\d+:\d+,\d+\s+-->/.test(lines[i]))
                throw new Error("Separate cues with a blank line");
            body.push(lines[i++]);
        }
        if (start >= end || !body.length)
            throw new Error("Each cue needs text and a positive duration");

        const from = Math.max(0, start);
        const to = Math.min(duration_ms ?? Infinity, end);
        if (from >= to) {
            dropped++;
            continue;
        }
        const range = `${timestamp(from)} --> ${timestamp(to)}`;
        cues.push([cues.length + 1, range, ...body].join(newline));
    }
    if (!cues.length && !dropped) throw new Error("No SubRip cues");
    return {
        srt: cues.length ? bom + cues.join(newline + newline) + newline : "",
        kept: cues.length,
        dropped,
    };
}

export const subtitlesTools = [
    [
        "shift_subtitles",
        "Shift numbered SubRip (SRT) captions in milliseconds. Positive offsets delay captions. Optionally trim to the output clip duration. Clips partial cues, drops cues outside the clip and renumbers the rest. Returns SRT text with kept and dropped counts.",
        {
            srt: z.string().min(1).max(64000),
            offset_ms: z.number().int().min(-86400000).max(86400000),
            duration_ms: z
                .number()
                .int()
                .positive()
                .optional()
                .describe(
                    "Output duration in milliseconds, measured from zero after shifting.",
                ),
        },
        shift,
    ],
];

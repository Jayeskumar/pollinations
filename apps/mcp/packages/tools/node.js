import { Range, rcompare, valid } from "semver";
import { z } from "zod";
import { fetchJson } from "../fetch.js";

async function nodeReleases({ range, artifact, moduleAbi, ltsOnly, limit }) {
    const versions = new Range(range);
    const index = await fetchJson(
        "https://nodejs.org/dist/index.json",
        undefined,
        2,
    );
    if (
        !Array.isArray(index) ||
        !index.every((row) => valid(row?.version) && Array.isArray(row.files))
    )
        throw new Error("nodejs.org returned an unexpected response");

    const matches = index.filter(
        (row) =>
            versions.test(row.version) &&
            (!ltsOnly || row.lts) &&
            (!artifact || row.files.includes(artifact)) &&
            // Older indexes include hexadecimal ABI strings, e.g. 0x000B.
            (moduleAbi === undefined || Number(row.modules) === moduleAbi),
    );
    matches.sort((a, b) => rcompare(a.version, b.version));
    return {
        total: matches.length,
        releases: matches.slice(0, limit).map((row) => ({
            version: row.version,
            date: row.date,
            moduleAbi: row.modules == null ? null : Number(row.modules),
            lts: row.lts,
            npm: row.npm ?? null,
            v8: row.v8,
            files: row.files,
        })),
    };
}

export const nodeTools = [
    [
        "node_releases",
        "Find official Node.js builds that meet a project's engine range, native addon ABI or platform requirements. Returns the highest matching versions first with bundled npm and V8 versions and published build identifiers. The LTS codename describes the release at publication, not current support. For support dates use product_lifecycle.",
        {
            range: z
                .string()
                .trim()
                .min(1)
                .max(100)
                .default("*")
                .describe(
                    "npm SemVer range or exact version, e.g. ^22.13.0. Prereleases require an explicit prerelease range.",
                ),
            artifact: z
                .string()
                .trim()
                .min(1)
                .max(64)
                .optional()
                .describe(
                    "Exact build identifier such as linux-arm64, win-x64-msi or osx-arm64-tar.",
                ),
            moduleAbi: z
                .number()
                .int()
                .positive()
                .optional()
                .describe(
                    "Native module ABI from process.versions.modules, e.g. 127.",
                ),
            ltsOnly: z.boolean().default(false),
            limit: z.number().int().min(1).max(50).default(10),
        },
        nodeReleases,
    ],
];

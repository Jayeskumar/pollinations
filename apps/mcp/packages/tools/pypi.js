import { z } from "zod";
import { fetchJson } from "../fetch.js";

// PEP 425 allows each of the three tag fields to contain multiple values
// separated by dots. Match one tuple without expanding the Cartesian product.
function matchesTag(filename, tag) {
    const fields = filename.slice(0, -4).split("-").slice(-3);
    return tag.every((part, i) => fields[i].split(".").includes(part));
}

async function pypiWheels({ name, version, tag, offset, limit }) {
    // Pin a release to avoid fetching the entire project history.
    const data = await fetchJson(
        `https://pypi.org/pypi/${encodeURIComponent(name)}/${encodeURIComponent(version)}/json`,
    );
    if (
        !data?.info?.name ||
        !data.info.version ||
        !Array.isArray(data.urls) ||
        !data.urls.every(
            (file) => typeof file?.filename === "string" && file.packagetype,
        )
    )
        throw new Error("PyPI returned an unexpected response");
    const wheels = data.urls.filter(
        (file) => file.packagetype === "bdist_wheel",
    );
    const parts = tag?.split("-");
    const matches = parts
        ? wheels.filter((file) => matchesTag(file.filename, parts))
        : wheels;
    return {
        name: data.info.name,
        version: data.info.version,
        registryUrl: `https://pypi.org/project/${encodeURIComponent(data.info.name)}/${encodeURIComponent(data.info.version)}/#files`,
        hasSource: data.urls.some((file) => file.packagetype === "sdist"),
        totalWheels: wheels.length,
        matches: matches.length,
        nextOffset: offset + limit < matches.length ? offset + limit : null,
        wheels: matches.slice(offset, offset + limit).map((file) => ({
            filename: file.filename,
            size: file.size,
            requiresPython: file.requires_python ?? null,
            yanked: file.yanked,
            yankedReason: file.yanked_reason ?? null,
        })),
    };
}

export const pypiTools = [
    [
        "pypi_wheels",
        "List wheel filenames, sizes in bytes, Python requirements and yank status for a specific PyPI release. Reports whether a source archive exists. Filter by one exact wheel tag, including matches in compressed tags. This does not resolve full interpreter compatibility or download files. Use package_lookup to find a release version.",
        {
            name: z
                .string()
                .trim()
                .max(214)
                .regex(/^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/),
            version: z
                .string()
                .trim()
                .max(100)
                .regex(/^[A-Za-z0-9][A-Za-z0-9.+!_-]*$/)
                .describe("Exact PyPI release, e.g. 2.1.0."),
            tag: z
                .string()
                .trim()
                .max(150)
                .regex(/^[a-zA-Z0-9_]+-[a-zA-Z0-9_]+-[a-zA-Z0-9_]+$/)
                .optional()
                .describe(
                    "One Python-ABI-platform tag such as cp311-cp311-manylinux_2_17_x86_64 or py3-none-any.",
                ),
            limit: z.number().int().min(1).max(50).default(20),
            offset: z.number().int().min(0).default(0),
        },
        pypiWheels,
    ],
];

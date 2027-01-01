import { z } from "zod";

function summarize({ organization }) {
    const name = organization?.names?.find((entry) =>
        entry.types?.includes("ror_display"),
    )?.value;
    if (
        typeof name !== "string" ||
        !name.trim() ||
        typeof organization.id !== "string" ||
        !/^https:\/\/ror\.org\/0[a-z0-9]{6}\d{2}$/.test(organization.id)
    )
        throw new Error("Invalid ROR organization record.");
    const place = organization.locations?.[0]?.geonames_details;
    return {
        id: organization.id,
        name,
        city: place?.name ?? null,
        country_code: place?.country_code ?? null,
    };
}

export const rorTools = [
    [
        "ror_affiliation",
        "Match a published institutional affiliation to the Research Organization Registry (ROR). Returns a canonical ROR ID, display name and first location. A null match means ROR did not choose a record. Review alternatives manually. Send only public affiliation text, without personal contact details.",
        {
            affiliation: z.string().trim().min(1).max(300),
            limit: z
                .number()
                .int()
                .min(1)
                .max(5)
                .default(3)
                .describe("Maximum number of alternative records."),
        },
        async ({ affiliation, limit }, fetchJson) => {
            const params = new URLSearchParams({ affiliation });
            const data = await fetchJson(
                `https://api.ror.org/v2/organizations?${params}`,
            );
            if (
                !Array.isArray(data?.items) ||
                data.items.some((item) => typeof item?.chosen !== "boolean")
            )
                throw new Error("Invalid ROR affiliation response.");

            // https://ror.readme.io/docs/api-affiliation warns against
            // inferring a match from position or score alone.
            const chosen = data.items.find((item) => item?.chosen === true);
            return {
                match: chosen ? summarize(chosen) : null,
                alternatives: data.items
                    .filter((item) => item?.chosen === false)
                    .slice(0, limit)
                    .map(summarize),
            };
        },
    ],
];

import { z } from "zod";

const id = z.string().trim().min(1).max(64);
const task = z.strictObject({
    id,
    duration: z.number().int().min(0).max(1_000_000_000),
    after: z
        .array(id)
        .max(199)
        .default([])
        .describe("IDs that must finish before this task starts."),
});

function schedule({ tasks }) {
    const nodes = new Map(
        tasks.map((item) => [
            item.id,
            { ...item, pending: item.after.length, next: [], start: 0 },
        ]),
    );
    if (nodes.size !== tasks.length) throw new Error("Task IDs must be unique");
    for (const node of nodes.values()) {
        if (new Set(node.after).size !== node.after.length)
            throw new Error(`Duplicate dependency for ${node.id}`);
        for (const key of node.after) {
            const parent = nodes.get(key);
            if (!parent) throw new Error(`Unknown dependency: ${key}`);
            parent.next.push(node);
        }
    }

    // Append a task only after all its predecessors have supplied a finish time.
    const order = [...nodes.values()].filter((node) => !node.pending);
    let duration = 0;
    for (const node of order) {
        node.finish = node.start + node.duration;
        duration = Math.max(duration, node.finish);
        for (const child of node.next) {
            child.start = Math.max(child.start, node.finish);
            if (--child.pending === 0) order.push(child);
        }
    }
    if (order.length !== nodes.size)
        throw new Error("Task dependencies contain a cycle");

    // The tightest successor deadline determines how far a task can slip.
    for (const node of order.reverse()) {
        const deadline = Math.min(
            duration,
            ...node.next.map((child) => child.latestStart),
        );
        node.latestStart = deadline - node.duration;
    }
    return {
        duration,
        tasks: [...nodes.values()].map(
            ({ id, start, finish, latestStart }) => ({
                id,
                start,
                finish,
                slack: latestStart - start,
            }),
        ),
    };
}

export const criticalTools = [
    [
        "critical_path",
        "Plan up to 200 tasks with unlimited parallelism and finish-to-start dependencies. Use whole durations in a single unit such as minutes, or zero for milestones. Returns total duration and each task's earliest start and finish from time zero, in input order. Slack is how long the task can slip without delaying completion. Zero slack marks every critical path, including ties.",
        { tasks: z.array(task).min(1).max(200) },
        schedule,
    ],
];

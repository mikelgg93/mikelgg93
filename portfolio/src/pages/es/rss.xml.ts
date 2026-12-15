import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { buildRssXml } from "@/lib/rss";

export const GET: APIRoute = async ({ site }) => {
	const posts = await getCollection("blog");
	const xml = buildRssXml({
		site: site ?? new URL("https://mgg.contact"),
		lang: "es",
		posts,
	});
	return new Response(xml, {
		headers: {
			"Content-Type": "application/rss+xml; charset=utf-8",
		},
	});
};

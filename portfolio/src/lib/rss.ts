import type { CollectionEntry } from "astro:content";

function escapeXml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");
}

export function buildRssXml(options: {
	site: URL;
	lang: "en" | "es";
	posts: CollectionEntry<"blog">[];
}): string {
	const { site, lang, posts } = options;
	const isEs = lang === "es";
	const selfPath = isEs ? "/es/rss.xml" : "/rss.xml";
	const blogPath = isEs ? "/es/blog/" : "/blog/";
	const selfUrl = new URL(selfPath, site).href;
	const blogUrl = new URL(blogPath, site).href;

	const published = posts
		.filter((p) => p.data.published)
		.filter((p) =>
			isEs ? p.data.lang === "es" : !p.data.lang || p.data.lang === "en",
		)
		.sort(
			(a, b) =>
				new Date(b.data.date || 0).valueOf() -
				new Date(a.data.date || 0).valueOf(),
		);

	const lastBuildDate = published[0]?.data.date
		? new Date(published[0].data.date).toUTCString()
		: new Date().toUTCString();

	const itemsXml = published
		.map((post) => {
			const slug = post.id.replace(/-es$/, "");
			const link = new URL(isEs ? `/es/blog/${slug}/` : `/blog/${slug}/`, site)
				.href;
			const pubDate = post.data.date
				? new Date(post.data.date).toUTCString()
				: lastBuildDate;
			const categories = (post.data.tags ?? [])
				.map((tag) => `      <category>${escapeXml(tag)}</category>`)
				.join("\n");
			return [
				"    <item>",
				`      <title>${escapeXml(post.data.title)}</title>`,
				`      <link>${escapeXml(link)}</link>`,
				`      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
				`      <pubDate>${pubDate}</pubDate>`,
				`      <description>${escapeXml(post.data.description || "")}</description>`,
				categories,
				"    </item>",
			]
				.filter(Boolean)
				.join("\n");
		})
		.join("\n");

	const channelTitle = isEs ? "Miguel García — Blog" : "Miguel García — Blog";
	const channelDesc = isEs
		? "Ensayos interactivos sobre óptica visual, neurociencia y código."
		: "Interactive essays on visual optics, neuroscience, and code.";

	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
		"  <channel>",
		`    <title>${escapeXml(channelTitle)}</title>`,
		`    <link>${escapeXml(blogUrl)}</link>`,
		`    <description>${escapeXml(channelDesc)}</description>`,
		`    <language>${isEs ? "es" : "en"}</language>`,
		`    <lastBuildDate>${lastBuildDate}</lastBuildDate>`,
		`    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml" />`,
		itemsXml,
		"  </channel>",
		"</rss>",
		"",
	].join("\n");
}

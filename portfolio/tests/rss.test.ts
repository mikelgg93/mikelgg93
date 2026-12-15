import type { CollectionEntry } from "astro:content";
import { expect, test } from "bun:test";
import { buildRssXml } from "../src/lib/rss";

function mockPost(overrides: {
	id: string;
	title: string;
	published: boolean;
	lang: "en" | "es";
	date?: Date;
	description?: string;
	tags?: string[];
}): CollectionEntry<"blog"> {
	return {
		id: overrides.id,
		collection: "blog",
		data: {
			title: overrides.title,
			published: overrides.published,
			lang: overrides.lang,
			date: overrides.date,
			description: overrides.description ?? "",
			tags: overrides.tags ?? [],
		},
	} as unknown as CollectionEntry<"blog">;
}

test("buildRssXml excludes unpublished drafts, separates EN/ES, and escapes XML entities", () => {
	const posts = [
		mockPost({
			id: "webgl-eye-04-retina",
			title: "Modelling & Testing <Retina>",
			published: true,
			lang: "en",
			date: new Date("2026-12-06"),
			description: 'Rods & cones "live"',
			tags: ["webgl", "retina"],
		}),
		mockPost({
			id: "webgl-eye-05-motility",
			title: "Draft post",
			published: false,
			lang: "en",
			date: new Date("2026-12-20"),
		}),
		mockPost({
			id: "webgl-eye-04-retina-es",
			title: "Modelando la retina",
			published: true,
			lang: "es",
			date: new Date("2026-12-06"),
		}),
	];

	const enXml = buildRssXml({
		site: new URL("https://mgg.contact"),
		lang: "en",
		posts,
	});
	expect(enXml).toContain("Modelling &amp; Testing &lt;Retina&gt;");
	expect(enXml).toContain("Rods &amp; cones &quot;live&quot;");
	expect(enXml).toContain("https://mgg.contact/blog/webgl-eye-04-retina/");
	expect(enXml).not.toContain("Draft post");
	expect(enXml).not.toContain("Modelando la retina");

	const esXml = buildRssXml({
		site: new URL("https://mgg.contact"),
		lang: "es",
		posts,
	});
	expect(esXml).toContain("Modelando la retina");
	expect(esXml).toContain("https://mgg.contact/es/blog/webgl-eye-04-retina/");
	expect(esXml).toContain('href="https://mgg.contact/es/rss.xml"');
});

// History articles and guides: Markdown files in src/content/articles/. The file name is the
// page address (discovermesilla.com/<file-name>/), so never rename a published one.
const files = import.meta.glob('../content/articles/*.md', { eager: true });

export const articles = Object.entries(files)
  .map(([file, mod]) => {
    const slug = file.split('/').pop().replace(/\.md$/, '');
    return { slug, path: `/${slug}/`, ...mod.frontmatter, Content: mod.Content };
  })
  .sort((a, b) => String(b.published).localeCompare(String(a.published)));

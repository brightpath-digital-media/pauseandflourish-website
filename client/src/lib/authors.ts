// PauseAndFlourish.com - Editorial Author Personas
// Pen-name authors. No fabricated credentials or certifications.

export interface Author {
  id: string;
  slug: string;
  name: string;
  role: string;
  bio: string;           // short bio shown on byline tooltip / author page
  bioLong: string;       // longer bio shown on /author/[slug] page
  photoPlaceholder: string;  // initials for avatar placeholder
  url: string;           // canonical author page URL
}

export const authors: Author[] = [
  {
    id: "diane-kessler",
    slug: "diane-kessler",
    name: "Diane Kessler",
    role: "Editorial Pen Name",
    bio: "Diane Kessler is an editorial pen name used on PauseAndFlourish. No credentials or personal experience are claimed.",
    bioLong: `Diane Kessler is an editorial pen name used on PauseAndFlourish. No professional credentials or personal experience are claimed under this byline.

Content published under this byline is research-based editorial, drawn from ingredient information and published research. It is not medical advice.`,
    photoPlaceholder: "DK",
    url: "https://pauseandflourish.com/author/diane-kessler",
  },
  {
    id: "carol-beaumont",
    slug: "carol-beaumont",
    name: "Carol Beaumont",
    role: "Editorial Pen Name",
    bio: "Carol Beaumont is an editorial pen name used on PauseAndFlourish. No credentials or personal experience are claimed.",
    bioLong: `Carol Beaumont is an editorial pen name used on PauseAndFlourish. No professional credentials or personal experience are claimed under this byline.

Content published under this byline is research-based editorial, drawn from ingredient information and published research. It is not medical advice.`,
    photoPlaceholder: "CB",
    url: "https://pauseandflourish.com/author/carol-beaumont",
  },
];

export const authorsBySlug: Record<string, Author> = Object.fromEntries(
  authors.map(a => [a.slug, a])
);

export const authorsById: Record<string, Author> = Object.fromEntries(
  authors.map(a => [a.id, a])
);

/** Returns the author for a given author id, falling back to Diane Kessler */
export function getAuthor(authorId: string): Author {
  return authorsById[authorId] ?? authors[0];
}

export function Tags({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return <ul className="tags" aria-label="Topics">{tags.map((tag) => <li key={tag}>{tag}</li>)}</ul>;
}

export function Stage({ text }: { text: string }) {
  if (!text) return null;
  return <span className="stage"><span aria-hidden />{text}</span>;
}

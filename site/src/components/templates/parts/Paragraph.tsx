// A plain paragraph of text, such as a feat's "You gain the following benefits." line
// (docs/site/templates.md#templates). The text is not markdown.
export default function Paragraph({ text }: { text: string }) {
  return <p>{text}</p>;
}
